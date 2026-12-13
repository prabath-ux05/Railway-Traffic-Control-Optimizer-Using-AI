import "server-only";
import { promises as fs } from "fs";
import path from "path";
import { randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { Pool } from "pg";

/**
 * Account store for the optional username/password sign-in.
 * Passwords are salted and hashed with scrypt; plain text is never written.
 *
 * Where accounts are kept:
 * - DATABASE_URL set (any Postgres: Neon, Supabase, Render Postgres...): table railsense_users, created on first use.
 *   Use this when deployed, because Vercel's file system is read-only and wiped between requests.
 * - Otherwise: frontend/.data/users.json (gitignored). Fine for running on your own computer.
 */

export interface StoredUser {
  id: string;
  username: string;
  /** Added with email sign-up; accounts created before that have none. */
  email?: string;
  name: string;
  salt: string;
  hash: string;
  createdAt: string;
}

const DATABASE_URL = process.env.DATABASE_URL?.trim() || "";

/** True when accounts go to Postgres instead of the local JSON file. */
export const usingDatabase = Boolean(DATABASE_URL);

/** Sign-up can't work on a serverless host (Vercel) without a database: the disk isn't writable or kept. */
export const accountsWritable = usingDatabase || !process.env.VERCEL;

// ---------- Postgres store ----------

let pool: Pool | null = null;
let ready: Promise<void> | null = null;

function db(): Pool {
  if (!pool) {
    const local = /@(localhost|127\.0\.0\.1)(:|\/)/.test(DATABASE_URL) || /sslmode=disable/.test(DATABASE_URL);
    pool = new Pool({ connectionString: DATABASE_URL, max: 3, ssl: local ? undefined : { rejectUnauthorized: false } });
  }
  if (!ready) {
    ready = pool
      .query(
        `CREATE TABLE IF NOT EXISTS railsense_users (
          id TEXT PRIMARY KEY,
          username TEXT NOT NULL UNIQUE,
          email TEXT UNIQUE,
          name TEXT NOT NULL,
          salt TEXT NOT NULL,
          hash TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )`,
      )
      .then(() => undefined)
      .catch((e) => {
        ready = null;
        throw e;
      });
  }
  return pool;
}

type Row = { id: string; username: string; email: string | null; name: string; salt: string; hash: string; created_at: Date | string };

function fromRow(r: Row): StoredUser {
  return {
    id: r.id,
    username: r.username,
    email: r.email ?? undefined,
    name: r.name,
    salt: r.salt,
    hash: r.hash,
    createdAt: new Date(r.created_at).toISOString(),
  };
}

async function dbFind(username: string, email?: string): Promise<{ byUsername: StoredUser | null; byEmail: StoredUser | null }> {
  const p = db();
  await ready;
  const res = await p.query<Row>("SELECT * FROM railsense_users WHERE username = $1 OR ($2::text IS NOT NULL AND email = $2)", [username, email ?? null]);
  const rows = res.rows.map(fromRow);
  return {
    byUsername: rows.find((u) => u.username === username) ?? null,
    byEmail: email ? rows.find((u) => u.email === email) ?? null : null,
  };
}

async function dbInsert(u: StoredUser): Promise<void> {
  const p = db();
  await ready;
  await p.query("INSERT INTO railsense_users (id, username, email, name, salt, hash, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)", [
    u.id,
    u.username,
    u.email ?? null,
    u.name,
    u.salt,
    u.hash,
    u.createdAt,
  ]);
}

// ---------- Local JSON file store ----------

const DATA_DIR = path.join(process.cwd(), ".data");
const FILE = path.join(DATA_DIR, "users.json");

async function readAll(): Promise<StoredUser[]> {
  try {
    const raw = await fs.readFile(FILE, "utf8");
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

async function writeAll(users: StoredUser[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(users, null, 2), { encoding: "utf8", mode: 0o600 });
  await fs.rename(tmp, FILE);
}

function hashPassword(password: string, salt: string): string {
  return scryptSync(password, salt, 64).toString("hex");
}

export const USERNAME_RE = /^[a-z0-9._-]{3,32}$/;

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateCredentials(username: string, password: string, email?: string): string | null {
  if (!USERNAME_RE.test(username)) return "Usernames are 3–32 characters: lowercase letters, numbers, dots, dashes or underscores.";
  if (email !== undefined && (email.length > 254 || !EMAIL_RE.test(email))) return "Enter a valid email address, like name@example.com.";
  if (password.length < 8) return "Passwords need at least 8 characters.";
  if (password.length > 128) return "Passwords can be at most 128 characters.";
  return null;
}

export async function createUser(usernameRaw: string, emailRaw: string, password: string, nameRaw = ""): Promise<StoredUser> {
  const username = usernameRaw.trim().toLowerCase();
  const email = emailRaw.trim().toLowerCase();
  const problem = validateCredentials(username, password, email);
  if (problem) throw new Error(problem);
  if (!accountsWritable) {
    throw new Error("Account sign-up isn't set up on this server yet: it needs a database (DATABASE_URL). Continue as a guest for now.");
  }
  const salt = randomBytes(16).toString("hex");
  const user: StoredUser = {
    id: `local_${randomBytes(8).toString("hex")}`,
    username,
    email,
    name: (nameRaw || username).trim().slice(0, 80),
    salt,
    hash: hashPassword(password, salt),
    createdAt: new Date().toISOString(),
  };
  if (usingDatabase) {
    const found = await dbFind(username, email);
    if (found.byUsername) throw new Error("That username is taken. Pick another, or sign in instead.");
    if (found.byEmail) throw new Error("An account with that email is already taken. Sign in instead.");
    try {
      await dbInsert(user);
    } catch (e: unknown) {
      // A unique-constraint race (two sign-ups at once) reads the same as "taken".
      if ((e as { code?: string })?.code === "23505") throw new Error("That username or email is taken. Pick another, or sign in instead.");
      throw e;
    }
    return user;
  }
  const users = await readAll();
  if (users.some((u) => u.username === username)) throw new Error("That username is taken. Pick another, or sign in instead.");
  if (users.some((u) => u.email === email)) throw new Error("An account with that email is already taken. Sign in instead.");
  users.push(user);
  await writeAll(users);
  return user;
}

/** Sign in with either the username or the email address. */
export async function verifyUser(identifierRaw: string, password: string): Promise<StoredUser | null> {
  const id = identifierRaw.trim().toLowerCase();
  let user: StoredUser | undefined;
  if (usingDatabase) {
    const found = await dbFind(id, id);
    user = found.byUsername ?? found.byEmail ?? undefined;
  } else {
    const users = await readAll();
    user = users.find((u) => u.username === id || (u.email !== undefined && u.email === id));
  }
  if (!user) {
    hashPassword(password, "0".repeat(32)); // equalise timing for unknown usernames
    return null;
  }
  const a = Buffer.from(hashPassword(password, user.salt), "hex");
  const b = Buffer.from(user.hash, "hex");
  return a.length === b.length && timingSafeEqual(a, b) ? user : null;
}
