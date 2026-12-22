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

## 3. The hourly schedule

Run `db/schedule.sql` in Supabase with your address and `CRON_SECRET`.

## 4. Google and Gemini

The desk's Settings page walks through both. You need a Google OAuth client of type _Web application_ with the redirect address shown there, and a free Gemini API key.

Publish the OAuth app ("In production"). Google expires access after seven days while an app is in "Testing".

## 5. Your PC

Download the companion from Settings, extract it, double click `start.bat` and enter a pairing code. Run `setup.bat` once if you want to cut Shorts.
