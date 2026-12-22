# Nightcrew

A YouTube crew that works while you sleep. Six AI specialists read your channel's analytics, study what is working in your niche, and leave a report, three ideas and a finished script on your desk. Nothing moves without your yes.

**[Live site](https://nightcrew.onrender.com)**, **[demo with sample data](https://nightcrew.onrender.com/demo)** and **[free Studio](https://nightcrew.onrender.com/studio)**. The free server sleeps when unused, so the first visit can take up to a minute.

![The Nightcrew landing page](docs/images/home.png)

![The Nightcrew desk with sample data](docs/images/desk.png)

## What it does

| Crew        | Job                                                                                                                              |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **Ledger**  | Reads YouTube Analytics and finds the exact second viewers leave. Gemini then watches those seconds and says what was on screen. |
| **Scout**   | Finds videos beating _their own channel's_ usual views, so an idea stands out and not an audience.                               |
| **Penn**    | Turns an approved idea into a script, scenes, titles, thumbnail prompts, description and tags.                                   |
| **Marshal** | Checks hook, pace, originality and YouTube's rules before you spend days on production.                                          |
| **Splice**  | Cuts captioned 9:16 Shorts from your long videos, on your own PC.                                                                |
| **Echo**    | Drafts replies to new comments.                                                                                                  |

Every rejection and change request is remembered and read before the next idea.

## The Studio

![The Studio playing a 360p storyboard](docs/images/studio.png)

A second workspace at `/studio` that needs no account or database. It turns a topic into a script, a playable 360p storyboard, title and thumbnail variants, policy checks and an export bundle.

- **53 agents.** Each one is a set of rules in [`agents.ts`](packages/core/src/studio/agents.ts). Switch them on and off, load a preset, or rewrite their rules. They shape the prompts; they do not run Blender or render video themselves.
- **Your own key or none.** With a Gemini key the browser talks to Google directly: research, writing, then a second reader that rewrites weak lines. Without one, you copy a complete pack into any chat app and paste the reply back.
- **Local only.** Projects, screenshots, learned rules and the key stay in the browser (IndexedDB and localStorage). Backups are a JSON file and never contain the key.

## How it runs

```mermaid
flowchart LR
  you([You]) --> desk
  subgraph cloud [Cloud, day and night]
    desk[Next.js desk and worker<br/>Render]
    db[(Postgres<br/>Supabase)]
    db -- hourly call --> desk
    desk <--> db
  end
  desk --> yt[YouTube APIs<br/>read-only]
  desk --> gem[Gemini]
  subgraph pc [Your PC, when it is on]
    comp[Companion] --> cc[Claude Code]
    comp --> ff[ffmpeg and Whisper<br/>on your GPU]
  end
  comp -- polls for work --> desk
```

Claude Code writes when your PC is on. Gemini takes over when it is off. The companion only makes outgoing requests, so no port is opened on your machine and your footage stays there.

## Parts worth reading

- [`packages/core/src/analysis.ts`](packages/core/src/analysis.ts): telling a real drop from ordinary decline in a retention curve, and measuring a video against its own channel
- [`apps/web/src/server/queue.ts`](apps/web/src/server/queue.ts): a durable Postgres job queue with leases that survives restarts
- [`apps/web/src/server/think.ts`](apps/web/src/server/think.ts): falling back between two AI providers with validated replies
- [`packages/core/src/studio/compile.ts`](packages/core/src/studio/compile.ts): one prompt from a brief, the enabled agents and everything learned
- [`apps/web/src/ui/landing/night-scene.tsx`](apps/web/src/ui/landing/night-scene.tsx): the moon that turns into a retention curve, in plain WebGL
- [`e2e/journey.spec.ts`](e2e/journey.spec.ts): the owner's whole journey, with a real database, browser and companion

More in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Run it yourself

You need Node.js 22 and Postgres. [docs/SETUP.md](docs/SETUP.md) covers Supabase, Render and Google.

```bash
npm install
createdb nightcrew
MIGRATE_DATABASE_URL=postgres://localhost/nightcrew npm run migrate
cp .env.example apps/web/.env.local   # fill it in
npm run build && npm run dev
```

Open `http://localhost:3000/open#YOUR_OWNER_KEY` once.

```bash
npm run check   # types and unit tests
npm run e2e     # full journey, needs Postgres and ffmpeg
```

## Limits

- It is built for one owner, not for many accounts.
- Access to YouTube is read-only. It cannot upload, edit or delete.
- It writes a production prompt for the full video. It does not animate it.
- It makes no promise of views.

## Credits

The connections diagram adapts [Animated Beam](https://21st.dev/@dillionverma/components/animated-beam) by Magic UI. The live decision on the landing page takes its idea from [Bento Features](https://21st.dev/@sarmaasis/components/bento-features) by Caliper UI. Both were found on [21st.dev](https://21st.dev).

## Licence

MIT. The Mukta font is under the SIL Open Font License.
