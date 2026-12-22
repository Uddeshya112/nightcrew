# Setup

## 1. Supabase

1. Create a project.
2. Apply the migrations with the project's owner connection string:
   `MIGRATE_DATABASE_URL="postgres://..." npm run migrate`
3. Run `db/role.sql` in the SQL editor with a long password in place of `:password`.
4. Copy the **session pooler** connection string and replace the user with `nightcrew_app.<project-ref>` and that password. This is `DATABASE_URL`.

## 2. Render

Create a Blueprint from this repository (`render.yaml`) and enter `DATABASE_URL`. Render generates the other secrets.

Open `https://<your-app>.onrender.com/open#<OWNER_KEY>` once on each device. `OWNER_KEY` is on the service's Environment page.

## 3. The bell

Run `db/schedule.sql` in Supabase with your address and `CRON_SECRET`.

Optional: copy the Deploy Hook from the service's Settings page in Render into a GitHub Actions secret named `RENDER_DEPLOY_HOOK`. Then every green build on `main` goes live, and a server that got stuck while waking is deployed again before the morning shift.

Run `npm run migrate` before deploying a version with a new file in `db/migrations`.

## 4. Your channel, Gemini and Google

Open the desk and enter your channel's `@handle`. Then add a free Gemini key in Settings. Google is optional: Settings explains the API key and the read-only sign-in, which needs an OAuth client of type _Web application_.

Publish the OAuth app ("In production"). Google expires access after seven days while an app is in "Testing".

## 5. Your PC

Download the companion from Settings, extract it, double click `start.bat` and enter a pairing code. Run `setup.bat` once if you want to cut Shorts.
