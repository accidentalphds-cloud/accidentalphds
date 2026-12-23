# The Accidental PhDs: website

The podcast's website with its own backend. It has these parts:

- **Public site:** latest and upcoming episodes (linked to YouTube), insights from episodes, the hosts, and the guest application form.
- **Guest area (`/account`):**
  - sign up with email and password, or Google
  - apply (with optional CV extraction)
  - live chat with the hosts, and accept a recording date
  - edit the episode questions together with the hosts
- **Insights (`/insights`):** searchable guides and takeaways. Hosts write, publish and take off articles in Admin → Articles; the first drafts are in `src/content/article-drafts.ts`.
- **Ask the hosts:** listeners send questions without an account; hosts sort them in Admin → Questions (`listener_questions` collection).
- **Host pages (`/hosts/basil` …):** text comes from `HOSTS` in `src/content/seed-data.ts`; add `background`, `journey` and `links` there.
- **Newsletter:** sign-up form, list and download in Admin → Newsletter. The site does not send emails.
- **Publishing schedule:** the first Sunday of every month (`DEFAULT_SCHEDULE` in `src/content/site.ts`) until a host changes or hides it in Admin → Schedule.
- **Host dashboard (`/admin`):** every application with search, status, private notes, chat, date proposals, the questions document and the episode's recordings.
- **Recording room (`/call/<application id>`):**
  - video call in the browser between the hosts and the guest
  - the episode is recorded on the hosts' computers, saved every second and uploaded to Cloudflare R2 while the call runs

## Stack

| Part | What it uses |
|---|---|
| Framework | Next.js 16 (App Router, Turbopack), React 19, TypeScript |
| Database | MongoDB (official driver) |
| Cache and live updates | Redis: sessions, rate limits, and pub/sub that pushes chat and call messages to the browser over Server-Sent Events |
| Login | Better Auth: email and password, plus Google; a role (host or guest) on every account |
| Validation | zod on every API input |
| File uploads | Episode recordings go to Cloudflare R2 in 5 MB pieces as they are recorded |
| Local services | Docker Compose: MongoDB 8, Redis 8, and RustFS (an S3-compatible stand-in for R2) |

**CVs are private.** A CV is read in the browser and its details are filled into the form. When the guest submits, those details are saved with the application and the original file (up to 4 MB) goes into the `cv_files` collection. Only that guest and the hosts can open it.

## Run it locally

You need Node.js 20 or newer, and Docker Desktop running.

```powershell
npm install
```

```powershell
Copy-Item .env.example .env.local
```

Fill in `.env.local`:

- Set `BETTER_AUTH_SECRET` to a long random string. This command makes one:
  ```powershell
  node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
  ```
- Set `SEED_HOST_PASSWORD`.
- Fill in the local R2 settings:
  ```
  R2_ENDPOINT=http://127.0.0.1:9000
  R2_ACCESS_KEY_ID=devaccesskey
  R2_SECRET_ACCESS_KEY=devsecretkey123
  R2_REGION=us-east-1
  ```

Then start the services, load the demo data, and start the site:

```powershell
npm run services:up
```

```powershell
npm run seed
```

```powershell
npm run dev
```

Open http://localhost:3000. The seed prints the development logins:

- **Hosts:** basil@, alok@ and kartik@example.com, with the `SEED_HOST_PASSWORD` you set
- **Demo guest:** maya.chen@example.com / `demo-guest-2026`. Maya has an application, a chat, a pending date proposal and draft questions.

`npm run seed:reset` wipes everything (database, Redis, stored recordings) and seeds again. The RustFS console is at http://localhost:9001.

### Scripts

| Script | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Development server / production build / run the build |
| `npm run services:up` / `services:down` | Start / stop MongoDB, Redis and RustFS |
| `npm run seed` / `seed:reset` | Load the demo data / wipe it and load it again |
| `npm run storage:cors` | Let the website upload to the storage bucket |
| `npm run typecheck` / `lint` | TypeScript check / ESLint |

## Hosts and roles

- An account gets the **host** role when its email is in `HOST_EMAILS` at the moment the account is created. Everyone else is a **guest**.
- The browser can never set the role.
- To add a host later, add their email to `HOST_EMAILS` before they sign up. If they already have an account, set `role: "host"` on their document in the `user` collection.

## Google login

1. In [Google Cloud Console](https://console.cloud.google.com/apis/credentials), create an OAuth client ID of type **Web application**.
2. Add the authorised redirect URI `<BETTER_AUTH_URL>/api/auth/callback/google` (locally `http://localhost:3000/api/auth/callback/google`).
3. Put the client ID and secret in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

The "Continue with Google" buttons appear only when both are set. Someone who signed up with a password can later use Google with the same email address.

## Recordings in Google Drive

When Google Drive is connected, new recordings go there instead of R2. It uses the same Google client as the login:

1. In Google Cloud Console, enable the **Google Drive API** for the project.
2. On the OAuth client, add the authorised redirect URI `<BETTER_AUTH_URL>/api/drive/callback`.
3. Keep the OAuth app **In production** (in *Testing*, Google ends the connection after 7 days).
4. In the admin page, open a guest's Recordings tab and click **Connect Google Drive**. Only a Google account listed in `HOST_EMAILS` is accepted.

- The site asks only for `drive.file`: it can see and change only files it created. Google's key is stored encrypted (with `BETTER_AUTH_SECRET`; changing that secret means connecting again).
- Only the main recording uploads by itself (about 1.2 GB per hour). Backup copies stay on the hosts' computers; **Save to Drive** sends one when needed.
- Delete moves the file to the Drive bin, where Google keeps it for 30 days.

## Recordings and Cloudflare R2

- **While a call runs:**
  - Each host's browser records the call and saves it to the computer every second, so a crash keeps everything recorded so far.
  - At the same time, the browser uploads the recording to R2 in 5 MB pieces. Each piece goes straight to R2 through a signed link that lasts a few minutes. The R2 keys stay on the server, and the pieces don't pass through it (Vercel refuses requests over 4.5 MB).
  - The bucket therefore needs a CORS rule that lets the website upload (see below).
  - The room's top bar shows the cloud status.
- **When recording stops:** the pieces are joined into one file in R2.
- **Finding them:** the **🎬 Recordings** tab of each application in the host dashboard lists:
  - the cloud copies, with Watch, Download (a link that lasts one hour) and Delete
  - the copies saved in this browser
- **If a host's computer dies mid-call:**
  - After 2 minutes without new pieces, the upload shows as interrupted.
  - Any host can click **Save what arrived** to turn the uploaded pieces into a playable file.
  - The complete local copy stays in the recording host's browser.

To set up R2 for production:

1. In the Cloudflare dashboard, go to **R2** and create a bucket, for example `accidental-phds-recordings`.
2. Under **R2 → Manage API tokens**, create a token with *Object Read & Write* on that bucket.
3. Set these environment variables:
   ```
   R2_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com
   R2_ACCESS_KEY_ID=...
   R2_SECRET_ACCESS_KEY=...
   R2_BUCKET=accidental-phds-recordings
   R2_REGION=auto
   ```
4. In the bucket's **Settings → CORS policy**, add this rule. Use your site's address; keep the localhost line only if you test locally against this bucket.
   ```json
   [
     {
       "AllowedOrigins": ["https://your-site.vercel.app", "http://localhost:3000"],
       "AllowedMethods": ["PUT"],
       "AllowedHeaders": ["*"],
       "ExposeHeaders": ["ETag"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```
   Alternatively, `npm run storage:cors` sets the same rule, but it needs a key with *Admin Read & Write*. Locally, `npm run seed` sets it on RustFS for you.

If R2 isn't configured, recording still works but stays local only.

## Deploying on Vercel

1. **Code:** push the repository to GitHub, then in Vercel choose **Add New → Project** and import it. Vercel detects Next.js; keep the default build settings.
2. **Database and Redis:** in the Vercel project, open **Storage** and add **MongoDB Atlas** and **Redis** from the Marketplace.
   - They fill in `MONGODB_URI` and `REDIS_URL` for you.
   - Other providers work too; paste their connection strings into those two variables.
   - If you created the Atlas cluster yourself, allow access from anywhere (`0.0.0.0/0`), because Vercel's addresses change.
3. **Environment variables** (Project → Settings → Environment Variables), set before the first build:
   - `BETTER_AUTH_SECRET`: a new long random string (not the one in your `.env.local`)
   - `BETTER_AUTH_URL` and `NEXT_PUBLIC_SITE_URL`: the site's address, for example `https://accidental-phds.vercel.app`
   - `HOST_EMAILS`: the hosts' real email addresses, comma-separated
   - `MONGODB_DB`: `accidental_phds`
   - the `R2_*` settings from the section above
   - `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` if you use Google login, with the redirect URI `https://<your address>/api/auth/callback/google`
4. **Hosts:** each host signs up once at `/account` with their address from `HOST_EMAILS`. That account becomes a host account and can open `/admin`.
5. **Content:** with an empty database the site shows the episodes, insights and host bios from `src/content/seed-data.ts`. Don't run the seed script against production: its passwords are for development.

**How live updates run on Vercel:**
- Live chat, the dashboard and the call room keep a connection open to `/api/stream`. Vercel ends a function after 300 seconds, so the stream closes itself after 270 seconds.
- The browser then reconnects within a second, and each screen re-checks for anything sent in the gap.
- Calls that are already connected aren't affected: video travels directly between the browsers.

**Other hosting:** any Node.js host works (`npm run build`, then `npm start`), for example a VPS, Railway, Render or Fly.io.
- Put it behind a proxy that sets `X-Forwarded-For`. Login rate limits are counted per visitor IP; without that header, all visitors share one limit.
- If nginx sits in front, keep response buffering off for `/api/stream`.

**TURN relay:** for guests on very strict networks (some university or corporate Wi-Fi), add a TURN server in the `NEXT_PUBLIC_TURN_*` settings.

## Where things are

```
src/app/           pages (/, /account, /admin, /call/[id]) and API routes (src/app/api)
src/lib/           server code: env check, MongoDB, Redis, auth, validation, live updates, R2
src/content/       site settings and the starting content for episodes, insights and hosts
src/client/        the browser screens (home page, guest area, dashboard, chat, questions, call room)
scripts/seed.ts    demo data
docker-compose.yml local MongoDB, Redis and RustFS
```

Episodes, insights and host bios live in MongoDB (`episodes`, `insights`, `hosts`). The site caches them for a few minutes. If the database can't be reached, it shows the starting content from `src/content/seed-data.ts`.
