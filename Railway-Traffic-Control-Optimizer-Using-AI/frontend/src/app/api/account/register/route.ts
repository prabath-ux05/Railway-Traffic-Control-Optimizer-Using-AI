import { NextResponse } from "next/server";
import { createUser } from "@/lib/auth/users";

export const runtime = "nodejs";

export async function POST(req: Request) {
  let body: { username?: string; email?: string; password?: string; confirmPassword?: string; name?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Send a JSON body with username, email, password and confirmPassword." }, { status: 400 });
  }
  if (body.confirmPassword !== undefined && body.confirmPassword !== body.password) {
    return NextResponse.json({ error: "The two passwords don't match." }, { status: 400 });
  }
  try {
    const user = await createUser(String(body.username || ""), String(body.email || ""), String(body.password || ""), String(body.name || ""));
    return NextResponse.json({ ok: true, username: user.username, email: user.email, name: user.name }, { status: 201 });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Couldn't create the account.";
    const status = message.includes("taken") ? 409 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
