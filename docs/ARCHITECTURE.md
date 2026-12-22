# Architecture

```
packages/core    Pure logic: analysis, prompts, reply schemas, captions, clip planning, wire protocol
apps/web         Next.js: landing page, demo, desk, API routes, and the worker that runs jobs
apps/companion   Node program for the owner's PC: Claude Code, speech to text, rendering
db               Migrations, the app's restricted role, the hourly schedule
e2e              Stand-in services and the full journey test
```

## Decisions

**One process for site and worker.** The worker starts with the server (`instrumentation.ts`). A separate worker would cost money on Render and buy little for one owner.

**Postgres is the queue.** Jobs are claimed with `for update skip locked` and held by a lease that is renewed while they run. If the server restarts, the lease runs out and the job is claimed again, up to three times. A partial unique index stops the same job being queued twice.

**The schedule lives in the database.** Free web services sleep, so they cannot keep time. `pg_cron` calls `/api/cron` each hour, which wakes the service. The app then starts each channel at most once per local day. During a job the app requests its own health page every five minutes so it is not put to sleep halfway.

**The PC pulls work.** The companion long-polls for tasks. Nothing connects to the PC. If it goes quiet for two minutes, the waiting job stops with an explanation, or moves to Gemini when the task was writing.

**Drops are relative.** Every retention curve falls, fastest at the start. A drop is reported only when it is clearly steeper than the slope around it.

**Models never have the last word on facts.** Replies are parsed against schemas. Cited videos that do not exist are removed. Title length, script length and tag limits are measured in code.

**The demo runs the real code.** `/demo` renders the same components. Its drops, comparisons and checks are computed by `packages/core` from invented numbers.

## The Studio

`/studio` is static pages plus code that runs in the visitor's browser. Its only server call is `GET /api/channel`, because browsers may not read YouTube's public feed themselves. That accepts YouTube channel addresses only, asks no other host, keeps results in memory for ten minutes and allows 20 lookups a minute.

- Prompts, timing, checks and exports are pure functions in `packages/core/src/studio`, so they are unit tested.
- Reading time comes from the number of words. A model's own estimate of seconds is ignored.
- Text from search results goes into the prompt marked as reference material.
- Anyone can use the Studio, since it costs the server almost nothing. The desk stays private.

## Security

- One owner. A private link sets a signed, HTTP-only cookie. The key travels after `#`, so it does not reach server logs. Changing `OWNER_KEY` signs every device out.
- API keys and YouTube refresh tokens are encrypted with AES-256-GCM before they are stored, and are never sent to the browser.
- Google sign-in uses PKCE and asks only for read-only scopes.
- The app's database role can reach only the `nightcrew` schema, which Supabase's REST API does not expose.
- Titles, comments and transcripts are treated as untrusted: they are fenced off in prompts, and Claude Code runs without tools, MCP servers or personal settings.
- The companion opens only files directly inside its `footage` folder. Its token is stored hashed on the server and can be revoked from Settings.

## Known limits

- Rate limits on the private link and pairing are kept in memory, which is enough for a single instance.
- Short previews are stored in Postgres (about 2 to 5 MB each) and deleted after 14 days, or once the Short is uploaded.
