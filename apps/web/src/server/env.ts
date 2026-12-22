import { z } from 'zod';

const Env = z.object({
  DATABASE_URL: z.string().min(1),
  /** Signs the owner cookie and encrypts stored keys. Changing it makes stored keys unreadable. */
  APP_SECRET: z.string().min(32),
  /** The private link is <PUBLIC_URL>/open#<OWNER_KEY>. */
  OWNER_KEY: z.string().min(24),
  CRON_SECRET: z.string().min(24),
  PUBLIC_URL: z.url(),
  YOUTUBE_API: z.url().default('https://www.googleapis.com/youtube/v3'),
  ANALYTICS_API: z.url().default('https://youtubeanalytics.googleapis.com/v2/reports'),
  GOOGLE_TOKEN_URL: z.url().default('https://oauth2.googleapis.com/token'),
  YOUTUBE_WEB: z.url().default('https://www.youtube.com'),
  GEMINI_API: z.url().default('https://generativelanguage.googleapis.com/v1beta'),
});

let cached: z.output<typeof Env> | undefined;
/** Read on first use, not at import, so `next build` needs no secrets. */
export function env() {
  if (!cached) {
    const r = Env.safeParse({ ...process.env, PUBLIC_URL: process.env.PUBLIC_URL ?? process.env.RENDER_EXTERNAL_URL });
    if (!r.success)
      throw new Error(`Missing or invalid environment: ${r.error.issues.map((i) => i.path.join('.')).join(', ')}`);
    cached = { ...r.data, PUBLIC_URL: r.data.PUBLIC_URL.replace(/\/$/, '') };
  }
  return cached;
}
