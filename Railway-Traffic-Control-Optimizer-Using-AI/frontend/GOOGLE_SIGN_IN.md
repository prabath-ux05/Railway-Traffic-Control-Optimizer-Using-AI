# Turning on "Continue with Google"

Signing in is optional. Without these steps the dashboard still works as a guest, and people can create an account with a username, email and password. The Google button only needs two keys from Google.

1. Go to https://console.cloud.google.com/ and create (or pick) a project.
2. Open **APIs & Services → OAuth consent screen**. Choose **External**, fill in the app name and your email, and save. While the app is in "Testing", add the Google accounts that may sign in under **Test users**.
3. Open **APIs & Services → Credentials → Create credentials → OAuth client ID**.
   - Application type: **Web application**
   - Authorised JavaScript origins: `http://localhost:3000`
   - Authorised redirect URIs: `http://localhost:3000/api/auth/callback/google`
4. Copy the **Client ID** and **Client secret**.
5. In `frontend/`, copy `.env.local.example` to `.env.local` and set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `NEXTAUTH_SECRET`.
6. Restart the frontend (`npm run dev`). The Google button now opens Google's sign-in page.

Until both keys are set, the Google button stays hidden, so the login page never shows a broken button.

## On Vercel

1. In the same OAuth client, also add:
   - Authorised JavaScript origins: `https://<your-app>.vercel.app`
   - Authorised redirect URIs: `https://<your-app>.vercel.app/api/auth/callback/google`
2. In Vercel, open **Project → Settings → Environment Variables** and add `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `NEXTAUTH_SECRET` and `NEXTAUTH_URL=https://<your-app>.vercel.app`.
3. Redeploy. The Google button appears.

If you use a custom domain, add that domain the same way.

## Where accounts are stored

Accounts made with a username and password are stored with hashed passwords:
- in Postgres when `DATABASE_URL` is set (for example Supabase: the table `railsense_users` is created automatically), or
- in `frontend/.data/users.json` on the machine running the dashboard when it isn't. On Vercel the disk can't keep files, so set `DATABASE_URL` there.
