import { expect, type Page, test } from '@playwright/test';
import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import postgres from 'postgres';
import { TEST_ENV } from '../playwright.config.ts';

/** One owner's whole journey, in order, against a real database, a real browser and the real companion. */
test.describe.configure({ mode: 'serial' });
const sql = postgres(TEST_ENV.DATABASE_URL, { max: 1, onnotice: () => {}, connection: { search_path: 'nightcrew' } });
const fake = (mode: string) => fetch('http://127.0.0.1:9911/mode', { method: 'POST', body: mode });
let page: Page;
let pc: ChildProcess | undefined;
const problems: string[] = [];

test.beforeAll(async ({ browser }) => {
  await sql`truncate settings, channels, baselines, jobs, companions, pairing_codes, companion_tasks restart identity cascade`;
  page = await browser.newPage();
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('dialog', (d) => { problems.push(`dialog: ${d.message()}`); void d.dismiss(); });
  await page.route('https://accounts.google.com/**', (route) => {
    const u = new URL(route.request().url());
    expect(u.searchParams.get('scope')).not.toContain('force-ssl');
    expect(u.searchParams.get('scope')).not.toContain('upload');
    expect(u.searchParams.get('code_challenge_method')).toBe('S256');
    return route.fulfill({ status: 302, headers: { location: `${u.searchParams.get('redirect_uri')}?code=abc&state=${u.searchParams.get('state')}` } });
  });
});
test.afterAll(async () => {
  pc?.kill();
  await sql.end();
  expect(problems).toEqual([]);
});
/** Does something that queues a job, then waits until one more job has ended and nothing is left to do. */
async function untilDone(start: () => Promise<unknown>, timeout = 60_000) {
  const ended = async () => (await sql`select count(*)::int as n from jobs where status in ('done', 'failed')`)[0]!.n as number;
  const before = await ended();
  await start();
  await expect.poll(async () => (await ended()) > before && !(await sql`select 1 from jobs where status in ('waiting', 'running')`).length, { timeout }).toBe(true);
}

test('visitors see the landing page and demo, never the desk', async ({ request }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Go to sleep. Your channel stays up.');
  await page.locator('.try').getByRole('button', { name: 'Approve' }).click();
  await expect(page.locator('.try')).toContainText('Marshal’s notes on top', { timeout: 10_000 });
  await page.getByRole('tab', { name: 'Research' }).click();
  await expect(page.locator('.tour-frame [data-on="true"]')).toHaveAttribute('src', '/tour/research.webp');
  await expect.poll(() => page.locator('.tour-frame img').first().evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(1000);
  for (const p of ['', '/channel', '/research', '/shorts', '/inbox', '/memory', '/settings']) {
    await page.goto(`/demo${p}`);
    await expect(page.getByText('You are looking at sample data')).toBeVisible();
  }
  await page.goto('/desk/settings');
  await expect(page).toHaveURL(/\/open$/);
  expect((await request.get('/api/live')).status()).toBe(401);
  expect((await request.get('/api/preview/1')).status()).toBe(401);
  expect((await request.post('/api/cron')).status()).toBe(401);
  expect((await request.post('/api/companion/next', { headers: { authorization: 'Bearer nope' } })).status()).toBe(401);
  expect((await request.get('/demo/nope')).status()).toBe(404);
});

test('the private link opens the desk and leaves nothing in the address', async () => {
  await page.goto('/open#wrong-key');
  await expect(page.getByText('That key is not right.')).toBeVisible();
  await page.goto(`/open#${TEST_ENV.OWNER_KEY}`);
  await expect(page).toHaveURL(/\/desk$/);
  await expect(page.getByText('Connect your channel to start the first shift')).toBeVisible();
});

test('keys are stored encrypted and never sent back', async () => {
  await page.goto('/desk/settings');
  await page.getByLabel('Gemini API key').fill('test-gemini-key');
  await page.locator('section', { hasText: 'Gemini watches videos' }).getByRole('button', { name: 'Save' }).click();
  await page.getByRole('button', { name: 'Test it' }).click();
  await expect(page.getByText('Gemini works (gemini-3.10-flash)')).toBeVisible();
  await page.getByLabel('Client ID').fill('test-client-id');
  await page.getByLabel('Client secret').fill('test-client-secret');
  await page.getByLabel('API key', { exact: false }).last().fill('test-api-key');
  await page.locator('section', { hasText: 'Read-only access' }).getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('button', { name: 'Connect channel' })).toBeVisible();
  const stored = JSON.stringify(await sql`select * from settings`);
  const html = await (await page.request.get('/desk/settings')).text();
  for (const s of ['test-gemini-key', 'test-client-secret', 'test-api-key']) {
    expect(stored).not.toContain(s);
    expect(html).not.toContain(s);
  }
});

test('a forged Google answer is refused, a real one connects the channel', async () => {
  await page.goto('/api/youtube/callback?code=abc&state=forged');
  await expect(page.getByText('This connection attempt has expired')).toBeVisible();
  await untilDone(() => page.getByRole('button', { name: 'Connect channel' }).click());
  await expect(page.getByText('1 connected')).toBeVisible();
  await page.goto('/desk/channel');
  await expect(page.getByRole('heading', { name: 'Kaali Test' })).toBeVisible();
  await expect(page.locator('.tile').first()).toContainText('560');
  await expect(page.locator('.tile').first()).toContainText('Up 100%');
  await expect(page.locator('tbody tr')).toHaveCount(6);
  await expect(page.locator('tbody tr').nth(1)).toContainText('4.3%');
  await expect(page.locator('tbody tr').nth(1)).toContainText('leave at 2:');
});

test('the shift reads, researches and leaves ideas with real evidence', async () => {
  await page.goto('/desk/settings');
  await page.getByRole('button', { name: 'Hindi horror' }).click();
  await page.locator('section', { hasText: 'Fixed rules' }).getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await page.goto('/desk/research');
  await page.getByLabel('Channel handle or link').fill('https://www.youtube.com/@rival');
  await page.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByText('Watching Rival a')).toBeVisible();
  await untilDone(async () => {
    await page.getByRole('button', { name: 'Run tonight’s shift' }).click();
    await expect(page.locator('.windows [data-lit="true"]')).toHaveCount(1);
  });
  await page.goto('/desk/research');
  await expect(page.locator('.finds > li > b')).toHaveText(['8x', '6x']);
  await page.getByText('What made it work').first().click();
  await expect(page.getByText('Door opens by itself').first()).toBeVisible();
  await page.goto('/desk');
  await expect(page.getByRole('heading', { name: 'Openings are slow' })).toBeVisible();
  await expect(page.locator('.card .evidence')).toHaveCount(3); // the made-up source is dropped
  const [v] = await sql`select reasons from videos where reasons is not null`;
  expect(v!.reasons[0]).toMatchObject({ why: 'Nothing happens' });
});

test('approving writes a checked pack, changes and rejections are remembered', async () => {
  await untilDone(() => page.locator('.card', { hasText: 'Idea 3 <script>' }).getByRole('button', { name: 'Approve' }).click());
  const ready = page.locator('.card', { hasText: 'Marshal flagged 1' });
  await expect(ready).toBeVisible({ timeout: 15_000 });
  await ready.getByRole('button', { name: 'Open' }).click();
  await expect(page.getByText('Fix the overlap')).toBeVisible();
  await expect(page.locator('dialog .checks li')).toHaveCount(4);
  await page.getByRole('tab', { name: 'Titles and thumbnails' }).click();
  await expect(page.getByText('A good title')).toBeVisible();
  await page.getByRole('tab', { name: 'Checks' }).click();
  await page.getByLabel('What should change').fill('Shorten scene 3');
  await untilDone(() => page.getByRole('button', { name: 'Rewrite' }).click());
  await page.locator('.card', { hasText: 'Idea 1' }).getByRole('button', { name: 'Reject' }).click();
  await page.locator('dialog textarea').fill('Too common');
  await page.locator('dialog').getByRole('button', { name: 'Reject' }).click();
  await expect(page.locator('.card', { hasText: 'Idea 1' })).toHaveCount(0);
  await page.goto('/desk/memory');
  await expect(page.getByText('Too common')).toBeVisible();
  await expect(page.getByText('Shorten scene 3')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Turn on' })).toBeDisabled();
});

test('an uploaded video shows its result', async () => {
  await page.goto('/desk');
  await page.getByRole('button', { name: 'Mark uploaded' }).click();
  await page.locator('dialog textarea').fill('https://youtu.be/m0000000001');
  await page.locator('dialog').getByRole('button', { name: 'Mark uploaded' }).click();
  await expect(page.getByText('1,000 views, 42% watched on average')).toBeVisible();
});

test('comments are drafted, and hostile names stay text', async () => {
  await page.goto('/desk/inbox');
  await untilDone(() => page.getByRole('button', { name: 'Read new comments' }).click());
  await expect(page.getByText('Thank you!')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('<img src=x').first()).toBeVisible();
});

test('running out of allowance is explained and loses nothing', async () => {
  await fake('no-gemini');
  await page.goto('/desk');
  await untilDone(() => page.getByRole('button', { name: 'Approve' }).first().click());
  await expect(page.locator('.card', { hasText: 'Gemini’s free allowance is used up' })).toBeVisible({ timeout: 15_000 });
  await fake('quota');
  await page.goto('/desk/channel');
  await page.getByRole('button', { name: 'Read again' }).click();
  await expect(page.getByText('Today’s free YouTube quota is used up')).toBeVisible({ timeout: 15_000 });
  await fake('');
});

test('a job survives the server stopping halfway', async () => {
  await sql`insert into jobs (kind, crew, channel_id, dedupe, status, attempts, lease_until) select 'sync', 'ledger', id, 'stuck', 'running', 1, now() - interval '1 minute' from channels`;
  await expect.poll(async () => (await sql`select status, attempts from jobs where dedupe = 'stuck'`)[0], { timeout: 30_000 }).toEqual({ status: 'done', attempts: 2 });
});

test('the hourly call starts each channel once a day', async ({ request }) => {
  await sql`update channels set last_daily = null`;
  await sql`update settings set value = value || '{"dailyHour": 0}' where key = 'preferences'`;
  const call = async () => (await (await request.post('/api/cron', { headers: { authorization: `Bearer ${TEST_ENV.CRON_SECRET}` } })).json()) as object;
  await untilDone(async () => {
    expect(await call()).toEqual({ started: 1 });
    expect(await call()).toEqual({ started: 0 });
  });
});

test('the paired PC writes with Claude Code and cuts captioned Shorts', async ({ request }) => {
  test.setTimeout(240_000);
  const home = mkdtempSync(join(tmpdir(), 'companion-'));
  for (const f of ['hear.py', 'Mukta-ExtraBold.ttf']) copyFileSync(`apps/companion/assets/${f}`, join(home, f));
  copyFileSync('apps/companion/dist/companion.mjs', join(home, 'companion.mjs'));

  await page.goto('/desk/settings');
  await page.getByRole('button', { name: 'Get a pairing code' }).click();
  const code = (await page.locator('.code').innerText()).slice(0, 11);
  pc = spawn('node', ['companion.mjs', TEST_ENV.PUBLIC_URL, code], { cwd: home, env: { ...process.env, PATH: `${process.cwd()}/e2e/bin:${process.env.PATH}` }, stdio: 'inherit' });
  await expect.poll(async () => (await sql`select 1 from companions where info is not null`).length, { timeout: 30_000 }).toBe(1);
  // The code works once.
  expect((await request.post('/api/companion/pair', { data: { code, name: 'second' } })).status()).toBe(400);

  const lines = ['गाँव के बाहर एक पुराना कुआँ था', 'कोई उसके पास नहीं जाता था', 'एक रात रवि ने अपनी ही आवाज़ सुनी', 'उसने पूछा कौन है वहाँ', 'जवाब आया मैं रवि हूँ', 'सुबह गाँव में दो रवि थे', 'दोनों को माँ का नाम याद था', 'माँ ने दरवाज़ा खोला', 'उसका बेटा मर चुका था', 'तो ये दोनों कौन थे'];
  const t = (s: number) => `00:00:${String(Math.floor(s)).padStart(2, '0')},${String(Math.round((s % 1) * 1000)).padStart(3, '0')}`;
  writeFileSync(join(home, 'footage', 'my film (1).srt'), lines.map((l, i) => `${i + 1}\n${t(i * 4.5)} --> ${t(i * 4.5 + 4.1)}\n${l}\n`).join('\n'));
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=24:d=46', '-f', 'lavfi', '-i', 'sine=220:d=46', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', join(home, 'footage', 'my film (1).mp4')]);

  await page.goto('/desk/shorts');
  await expect(async () => { await page.reload(); await expect(page.getByText('my film (1).mp4')).toBeVisible({ timeout: 1000 }); }).toPass({ timeout: 60_000 });
  await untilDone(() => page.getByRole('button', { name: 'Cut' }).click(), 180_000);
  expect(await sql`select step, error from jobs where kind = 'clips' and status = 'failed'`).toHaveLength(0);
  await page.goto('/desk/shorts');
  await expect(page.locator('.clips .card')).toHaveCount(2);
  await expect.poll(() => page.locator('video').first().evaluate((v: HTMLVideoElement) => v.videoHeight)).toBe(640);
  const made = readdirSync(join(home, 'shorts'));
  expect(made).toHaveLength(2);
  const shape = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'json', join(home, 'shorts', made[0]!)], { encoding: 'utf8' })) as { streams: { width?: number; height?: number }[] };
  expect(shape.streams[0]).toMatchObject({ width: 1080, height: 1920 });
  const [task] = await sql`select count(*)::int as n from companion_tasks where kind = 'think' and status = 'done'`;
  expect(task!.n).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Keep it' }).first().click();
  await expect(page.locator('.clips .card')).toHaveCount(1);

  await page.getByLabel('Ask the crew').fill('What was my biggest mistake?');
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  await expect(page.getByText('Your openings are slow.')).toBeVisible({ timeout: 20_000 });
});

test('disconnecting a channel removes everything stored for it', async () => {
  await page.goto('/desk/settings');
  await page.getByRole('button', { name: 'Disconnect' }).click();
  await page.locator('dialog textarea').fill('Kaali Test');
  await page.locator('dialog').getByRole('button', { name: 'Disconnect' }).click();
  await expect(page.getByText('Not connected')).toBeVisible();
  const [left] = await sql`select (select count(*) from videos) + (select count(*) from items) + (select count(*) from previews) + (select count(*) from comments) as n`;
  expect(Number(left!.n)).toBe(0);
});
