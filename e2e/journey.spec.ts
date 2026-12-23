import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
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
  await fake('');
  await sql`truncate settings, channels, baselines, jobs, companions, pairing_codes, companion_tasks, usage, readings restart identity cascade`;
  page = await browser.newPage({ acceptDownloads: true });
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('dialog', (d) => {
    problems.push(`dialog: ${d.message()}`);
    void d.dismiss();
  });
  await page.route('https://accounts.google.com/**', (route) => {
    const u = new URL(route.request().url());
    expect(u.searchParams.get('scope')).not.toContain('force-ssl');
    expect(u.searchParams.get('scope')).not.toContain('upload');
    expect(u.searchParams.get('code_challenge_method')).toBe('S256');
    return route.fulfill({
      status: 302,
      headers: { location: `${u.searchParams.get('redirect_uri')}?code=abc&state=${u.searchParams.get('state')}` },
    });
  });
});
test.afterAll(async () => {
  pc?.kill();
  await sql.end();
  expect(problems).toEqual([]);
});

/** Does something that queues a job, then waits until one more job has ended and nothing is left to do now. */
async function untilDone(start: () => Promise<unknown>, timeout = 60_000) {
  const ended = async () =>
    (await sql`select count(*)::int as n from jobs where status in ('done', 'failed')`)[0]!.n as number;
  const before = await ended();
  await start();
  await expect
    .poll(
      async () =>
        (await ended()) > before &&
        !(await sql`select 1 from jobs where status = 'running' or (status = 'waiting' and run_after is null)`).length,
      { timeout },
    )
    .toBe(true);
}
const toast = (text: string | RegExp) => expect(page.locator('.toast')).toContainText(text);
const _section = (heading: string) =>
  page.locator('section', { has: page.getByRole('heading', { name: heading, exact: true }) });

test('visitors see the homepage and the sample channel, never the desk', async ({ request }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Go to sleep. Your channel stays up.');
  const card = page.locator('.try');
  await card.getByRole('button', { name: 'Turn down' }).click();
  await card.getByLabel('Why not').fill('Clocks are used up');
  await card.getByRole('button', { name: 'Turn down' }).click();
  await expect(card).toContainText('Clocks are used up');
  await card.getByRole('button', { name: 'Start over' }).click();
  await card.getByRole('button', { name: 'Approve' }).click();
  await expect(card).toContainText('It takes the slot on');
  await expect(card.getByRole('link', { name: 'Open a finished one' })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText('Too close. The crew would send this one back.')).toBeVisible();
  await page.getByLabel('An idea of yours').fill('A tailor sews clothes for people who have not been born yet');
  await expect(page.getByText('New enough to pitch.')).toBeVisible();
  await page.getByLabel('What is your next video about?').fill('A lift that skips a floor');
  await page.getByRole('button', { name: 'Take it to the Studio' }).click();
  await expect(page).toHaveURL(/\/studio$/);
  await expect(page.getByLabel('Topic')).toHaveValue('A lift that skips a floor');

  await page.goto('/desk/settings');
  await expect(page).toHaveURL(/\/open$/);
  expect((await request.get('/api/live')).status()).toBe(401);
  expect((await request.get('/api/preview/1')).status()).toBe(401);
  expect((await request.post('/api/cron')).status()).toBe(401);
  expect((await request.post('/api/companion/next', { headers: { authorization: 'Bearer nope' } })).status()).toBe(401);
  expect((await request.get('/demo/nope')).status()).toBe(404);
});

test('every page fits a phone', async ({ browser }) => {
  const phone = await browser.newPage({ viewport: { width: 360, height: 740 } });
  for (const path of [
    '/',
    '/demo',
    '/demo/videos',
    '/demo/autopilot',
    '/demo/videos/1',
    '/demo/videos/6',
    '/demo/brain',
    '/demo/channel',
    '/demo/research',
    '/demo/comments',
    '/demo/shorts',
    '/demo/runs',
    '/demo/settings',
    '/studio',
    '/studio/agents',
    '/studio/audit',
    '/studio/brain',
  ]) {
    await phone.goto(path);
    if (path.startsWith('/demo'))
      await expect(phone.getByText('Sample channel.', { exact: false }).first()).toBeVisible();
    expect(
      await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      `${path} hangs over the edge`,
    ).toBeLessThanOrEqual(0);
  }
  await phone.close();
});

test('the private link opens the desk and leaves nothing in the address', async () => {
  await page.goto('/open#wrong-key');
  await expect(page.getByText('That key is not right.')).toBeVisible();
  await page.goto(`/open#${TEST_ENV.OWNER_KEY}`);
  await expect(page).toHaveURL(/\/desk$/);
  await expect(page.getByRole('heading', { name: 'Which channel should the crew work for?' })).toBeVisible();
});

test('a handle is enough to start', async () => {
  await page.getByLabel('Channel handle or link').fill('@nobody');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await toast('YouTube has no channel called “@nobody”');
  await untilDone(async () => {
    await page.getByLabel('Channel handle or link').fill('@kaali');
    await page.getByRole('button', { name: 'Start', exact: true }).click();
  });
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Nothing is ready for', { timeout: 15_000 });
  await expect(page.getByText('from the numbers alone')).toBeVisible({ timeout: 15_000 });
  await page.goto('/desk/channel');
  await expect(page.getByRole('heading', { name: 'Kaali & Test' })).toBeVisible();
  await expect(page.getByText('These are the public numbers.')).toBeVisible();
  await expect(page.locator('.videos tbody tr')).toHaveCount(5); // the private one stays private
  await expect(page.locator('.videos tbody tr').first()).toContainText('Video m0 <b>&"</b> </data>');
  await expect(page.locator('.videos tbody tr').first()).toContainText('Short');
  const [c] = await sql`select profile->>'language' as language, refresh_token from channels`;
  expect(c).toMatchObject({ language: 'Hindi', refresh_token: null });
});

test('a night without any AI still leaves a report, and says what it left out', async () => {
  await untilDone(() => page.getByRole('button', { name: 'Run the shift now' }).click());
  await page.goto('/desk/runs');
  const run = page.locator('.runs details').first();
  await expect(run).toContainText('Night shift');
  await expect(run).toContainText('left out');
  await expect(run).toContainText('Add channels to watch on the Research page first.');
  await expect(run).toContainText('Writing the report from the numbers alone');
});

test('keys are stored encrypted and never sent back', async () => {
  await page.goto('/desk/settings');
  await expect(page.getByLabel('Gemini API key')).toHaveCount(0); // nobody is shown a key box by default
  await expect(page.getByLabel('Client secret')).toHaveCount(0);
  await page.goto('/desk/settings?advanced=1');
  await page.getByLabel('Gemini API key').fill('test-gemini-key');
  await page.locator('#gemini').getByRole('button', { name: 'Save' }).click();
  await page.getByRole('button', { name: 'Test it' }).click();
  await toast('Gemini works. Writing with gemini-3.10-flash, remembering by meaning');
  const youtube = page.locator('#youtube');
  await youtube.getByLabel('API key', { exact: true }).fill('test-api-key');
  await youtube.getByRole('button', { name: 'Save' }).first().click();
  await toast('Saved');
  await youtube.getByLabel('Client ID').fill('test-client-id');
  await youtube.getByLabel('Client secret').fill('test-client-secret');
  await youtube.getByRole('button', { name: 'Save' }).last().click();
  await expect(page.getByRole('button', { name: 'Connect YouTube' })).toBeVisible();
  const stored = JSON.stringify(await sql`select * from settings`);
  const html = await (await page.request.get('/desk/settings?advanced=1')).text();
  for (const s of ['test-gemini-key', 'test-client-secret', 'test-api-key']) {
    expect(stored).not.toContain(s);
    expect(html).not.toContain(s);
  }
});

test('the crew suggests channels, and only real, living ones are added', async () => {
  await page.goto('/desk/research');
  await untilDone(() => page.getByRole('button', { name: 'Find channels for me' }).click());
  await page.reload();
  await expect(page.locator('#rivals li')).toHaveText([/Friend f/]);
  await page.getByLabel('Channel handle or link').fill('https://www.youtube.com/@rival');
  await page.locator('#rivals').getByRole('button', { name: 'Add' }).click();
  await toast('Watching Rival a');
  await expect(page.locator('#rivals li')).toHaveCount(2);
});

test('a forged Google answer is refused, a real one adds the private numbers', async () => {
  await page.goto('/api/youtube/callback?code=abc&state=forged');
  await toast('This connection attempt has expired');
  await untilDone(() => page.getByRole('button', { name: 'Connect YouTube' }).click());
  await expect(page.locator('#youtube')).toContainText('Private numbers connected', { timeout: 15_000 });
  expect(await sql`select id from channels`).toHaveLength(1);
  await page.goto('/desk/channel');
  await expect(page.locator('.numbers > div').first()).toContainText('560');
  await expect(page.locator('.numbers > div').first()).toContainText('Up 100%');
  await expect(page.locator('.videos tbody tr')).toHaveCount(6);
  await expect(page.locator('.videos tbody tr').nth(1)).toContainText('4.3%');
  await expect(page.locator('.videos tbody tr').nth(1)).toContainText('at 2:');
});

test('the shift reads, researches, brings ideas with real evidence and learns', async () => {
  await fake('first-spent'); // the day's allowance of the best model is gone, the next one takes over
  await page.goto('/desk');
  await untilDone(async () => {
    await page.getByRole('button', { name: 'Run the shift now' }).click();
    await expect(page.locator('.live[data-busy="true"]')).toBeVisible();
  });
  await fake('');
  await page.goto('/desk');
  await expect(page.getByRole('heading', { name: 'Openings are slow' })).toBeVisible();
  await expect(page.locator('.decision')).toHaveCount(3);
  await expect(page.locator('.decision').first()).toContainText(/\d+(\.\d)?x.*on (Rival|Friend)/);
  await expect(page.locator('.decision').first()).toContainText('0.8x to 2x your usual views');
  await expect(page.locator('.changes')).toContainText('Openings that start on the strange thing');
  expect(await sql`select 1 from memories where text like 'A belief nobody%'`).toHaveLength(0); // no source, no memory
  const [idea] = await sql`select idea->'evidence' as evidence, used from items limit 1`;
  expect(idea!.evidence).toHaveLength(1); // the made-up source is dropped
  expect(idea!.used).toHaveLength(1); // so is the made-up memory
  expect(await sql`select 1 from memories where id = any(${idea!.used as number[]})`).toHaveLength(1);
  const [v] = await sql`select reasons from videos where reasons is not null`;
  expect(v!.reasons[0]).toMatchObject({ why: 'Nothing happens' });
  expect(
    (await sql`select 1 from memories where kind = 'story' and vector_model = 'gemini-embedding-2'`).length,
  ).toBeGreaterThan(0);

  await page.goto('/desk/research');
  await expect(page.locator('.finds > li').first()).toContainText('9x');
  await page.getByText('What made it work').first().click();
  await expect(page.getByText('Door opens by itself').first()).toBeVisible();
  await page.goto('/desk/runs?advanced=1');
  await expect(page.locator('li', { hasText: /gemini-3\.10-flash(?!-)/ })).toContainText('used up until tomorrow');
  await expect(page.locator('li', { hasText: 'gemini-3.10-flash-lite' })).toContainText('requests'); // videos are watched here
  await expect(page.locator('li', { hasText: 'gemini-3.9-flash' })).toContainText('requests');
});

test('an approved idea gets a slot, a script and a list of what to do', async () => {
  await sql`update usage set spent = false`;
  await page.goto('/desk');
  await untilDone(() =>
    page.locator('.decision', { hasText: 'Idea 3' }).getByRole('button', { name: 'Approve' }).click(),
  );
  await page.goto('/desk/videos');
  const card = page.locator('a.clip[data-stage="make"]', { hasText: 'Idea 3' });
  await expect(card).toContainText('1 flagged');
  await expect(card).toContainText('7:00 AM');
  await card.click();
  await expect(page.getByText('Fix the overlap')).toBeVisible();
  await expect(page.locator('.checks li')).toHaveCount(5);
  await expect(page.locator('.checks')).toContainText('Unlike anything before');

  await page.getByRole('tab', { name: 'Voice' }).click();
  await page.getByLabel('How long is the finished recording?').fill('five');
  await page.getByRole('button', { name: 'Fit the timing' }).click();
  await toast('Write the length as minutes and seconds');
  await page.getByLabel('How long is the finished recording?').fill('5:00');
  await page.getByRole('button', { name: 'Fit the timing' }).click();
  await toast('Shots and captions now fit your voiceover');
  await page.getByRole('button', { name: 'Voice is done' }).click();
  await expect(page.getByRole('checkbox', { name: /^Voice/ })).toBeChecked();

  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download all files' }).click(),
  ]);
  expect(file.suggestedFilename()).toBe('Idea 3.zip');
  const zip = (await readFile((await file.path())!)).toString('utf8');
  for (const part of ['Ravi in a room', 'Blue shirt', '--> 00:05:00,000', 'ghost story']) expect(zip).toContain(part);

  await page.getByRole('tab', { name: 'Upload' }).click();
  await page.getByRole('button', { name: 'Use this one' }).first().click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('A good title');
});

test('a change keeps the version before it, and the reason is remembered', async () => {
  await page.getByRole('tab', { name: 'Script' }).click();
  await page.getByLabel('What should change?').fill('Shorten scene 3');
  await untilDone(() => page.getByRole('button', { name: 'Rewrite it' }).click());
  await page.reload();
  await expect(page.locator('.scenes li').first()).toContainText('Shorten scene 3');
  await page.getByRole('button', { name: 'Bring back' }).click();
  await toast('Earlier version restored');
  await expect(page.locator('.scenes li').first()).not.toContainText('Shorten scene 3');
  await page.goto('/desk/brain');
  await expect(page.locator('.memories')).toContainText('Shorten scene 3');
});

test('turning an idea down teaches the memory, and what it learns can be undone', async () => {
  await page.goto('/desk');
  await page.locator('.decision', { hasText: 'Idea 1' }).getByRole('button', { name: 'Turn down' }).click();
  await page.locator('dialog textarea').fill('Tailors are too common');
  await page.locator('dialog').getByRole('button', { name: 'Turn down' }).click();
  await expect(page.locator('.decision', { hasText: 'Idea 1' })).toHaveCount(0);
  await page.goto('/desk/brain');
  await expect(page.locator('.memories')).toContainText('Tailors are too common');
  await page.getByLabel('A rule for the crew').fill('Never open with weather');
  await page.getByRole('button', { name: 'Add rule' }).click();
  await expect(page.locator('.memories li').first()).toContainText('Never open with weather');

  await untilDone(() => page.getByRole('button', { name: 'Think it over now' }).click());
  await page.reload();
  // The same belief again, from new events, makes the first one firmer instead of longer.
  await expect(page.locator('.changes li').first()).toContainText('More sure');
  await page.locator('.changes').getByRole('button', { name: 'Undo' }).last().click();
  await expect(page.locator('.changes li').last()).toContainText('Undone');
  await expect(page.locator('.memories')).not.toContainText('Openings that start on the strange thing');
  // Autopilot is a plain switch.
  await page.goto('/desk/autopilot');
  await page.getByRole('button', { name: 'Turn on' }).click();
  await expect(page.getByRole('heading', { name: 'Autopilot is on' })).toBeVisible();
  await page.getByRole('button', { name: 'Turn off' }).click();
  await expect(page.getByRole('heading', { name: 'Autopilot is off' })).toBeVisible();
});

test('an own idea goes into the empty slot it was meant for', async () => {
  await page.goto('/desk');
  const slot = page.getByRole('button', { name: /^Empty slot/ }).last();
  const when = /Empty slot, (.+)\. Add/.exec((await slot.getAttribute('aria-label'))!)![1]!;
  await slot.click();
  await expect(page.getByRole('heading', { name: `A video for ${when}` })).toBeVisible();
  await page.getByLabel('What happens in it?').fill('A school where one roll number is never absent');
  await untilDone(() => page.getByRole('button', { name: 'Write it' }).click());
  await page.reload();
  await expect(
    page.locator(`.timeline a[aria-label="A school where one roll number is never absent, Make, ${when}"]`),
  ).toBeVisible();
});

test('a published video is held against its forecast', async () => {
  await page.goto('/desk/videos');
  await page.locator('a.clip', { hasText: 'A good title' }).click();
  for (const step of ['Voice', 'Visuals', 'Edit', 'Thumbnail'])
    await page.getByRole('checkbox', { name: new RegExp(`^${step}`) }).check();
  await expect(page.locator('.stage-name')).toHaveText('Publish');
  await page.goto('/desk');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    /You are covered until|goes out|Nothing is ready/,
  );
  await page.goBack();
  await page.getByRole('button', { name: 'I uploaded it' }).click();
  await page.locator('dialog textarea').fill('https://youtu.be/m0000000003');
  await page.locator('dialog').getByRole('button', { name: 'Mark as uploaded' }).click();
  await expect(page.locator('.stage-name')).toHaveText('Live');
  await expect(page.locator('.production > header')).toContainText('1,200 views');
  await page.goto('/desk/channel');
  await untilDone(() => page.getByRole('button', { name: 'Read again' }).click());
  await page.goto('/desk/brain');
  await expect(page.getByText('1 of 1 landed inside the range.')).toBeVisible();
});

test('comments are drafted, and hostile names stay text', async () => {
  await page.goto('/desk/comments');
  await untilDone(() => page.getByRole('button', { name: 'Read new comments' }).click());
  await page.reload();
  await expect(page.getByText('Thank you!').first()).toBeVisible();
  await expect(page.getByText('<img src=x').first()).toBeVisible();
});

test('the crew answers from what it knows, and offers to do something about it', async () => {
  await page.keyboard.press('Control+k');
  await page.getByLabel('Your question').fill('What was my biggest mistake?');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Your openings are slow.')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.sources li')).toHaveCount(1); // the invented source is not shown
  await page.getByRole('button', { name: 'Remember it' }).click();
  await toast('Added to your rules');
  await expect(page.locator('.offer')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.goto('/desk/brain');
  await expect(page.locator('.memories')).toContainText('Start on the strange thing, never on the place');
});

test('running out of allowance waits for the next day by itself and loses nothing', async () => {
  await fake('all-spent');
  await page.goto('/desk');
  await page.locator('.decision', { hasText: 'Idea 2' }).getByRole('button', { name: 'Approve' }).click();
  await expect
    .poll(async () => (await sql`select run_after > now() as later, attempts from jobs where status = 'waiting'`)[0], {
      timeout: 30_000,
    })
    .toEqual({ later: true, attempts: 0 });
  await page.goto('/desk/videos');
  await expect(page.locator('a.clip[data-stage="write"]', { hasText: 'Idea 2' })).toContainText('It comes back at');
  await fake('');
  await sql`update usage set spent = false`;
  await untilDone(() => sql`update jobs set run_after = now() where status = 'waiting'`);
  await page.goto('/desk/videos');
  await expect(page.locator('a.clip[data-stage="make"]', { hasText: 'Idea 2' })).toBeVisible();

  await fake('quota');
  await page.goto('/desk/channel');
  await untilDone(() => page.getByRole('button', { name: 'Read again' }).click());
  await expect(page.locator('.live')).toContainText('Today’s free YouTube quota is used up', { timeout: 15_000 });
  await fake('');
  await untilDone(() => page.locator('.live').getByRole('button', { name: 'Try again' }).click());
});

test('a job survives the server stopping halfway', async () => {
  await sql`insert into jobs (kind, crew, channel_id, dedupe, status, attempts, lease_until) select 'sync', 'ledger', id, 'stuck', 'running', 1, now() - interval '1 minute' from channels`;
  await expect
    .poll(async () => (await sql`select status, attempts from jobs where dedupe = 'stuck'`)[0], { timeout: 30_000 })
    .toEqual({ status: 'done', attempts: 2 });
});

test('the bell rings only when there is work, and starts each channel once a day', async ({ request }) => {
  const due = async () => (await sql`select work_due() as due`)[0]!.due as boolean;
  await sql`insert into settings (key, value) values ('preferences', '{"dailyHour": 0}') on conflict (key) do update set value = settings.value || excluded.value`;
  await sql`update channels set last_daily = null`;
  expect(await due()).toBe(true);
  const ring = async () =>
    (await (
      await request.post('/api/cron', { headers: { authorization: `Bearer ${TEST_ENV.CRON_SECRET}` } })
    ).json()) as object;
  await untilDone(async () => {
    expect(await ring()).toEqual({ started: 1 });
    expect(await ring()).toEqual({ started: 0 });
  });
  expect(await due()).toBe(false);
});

test('the paired PC writes with Claude Code, saves the files and cuts captioned Shorts', async ({ request }) => {
  test.setTimeout(240_000);
  const home = mkdtempSync(join(tmpdir(), 'companion-'));
  for (const f of ['hear.py', 'Mukta-ExtraBold.ttf']) copyFileSync(`apps/companion/assets/${f}`, join(home, f));
  copyFileSync('apps/companion/dist/companion.mjs', join(home, 'companion.mjs'));

  await page.goto('/desk/settings?advanced=1');
  await page.getByRole('button', { name: 'Get a pairing code' }).click();
  const code = await page.locator('.code strong').innerText();
  pc = spawn('node', ['companion.mjs', TEST_ENV.PUBLIC_URL, code], {
    cwd: home,
    env: { ...process.env, PATH: `${process.cwd()}/e2e/bin:${process.env.PATH}` },
    stdio: 'inherit',
  });
  await expect
    .poll(async () => (await sql`select 1 from companions where info is not null`).length, { timeout: 30_000 })
    .toBe(1);
  // The code works once.
  expect((await request.post('/api/companion/pair', { data: { code, name: 'second' } })).status()).toBe(400);

  await page.goto('/desk/videos');
  await page.locator('a.clip[data-stage="make"]').first().click();
  await page.getByRole('button', { name: /^Save on / }).click();
  await toast('Saved on your PC in');
  const [folder] = readdirSync(join(home, 'videos'));
  expect(readFileSync(join(home, 'videos', folder!, '1 Script.md'), 'utf8')).toContain('Scene 1');
  expect(existsSync(join(home, 'videos', folder!, 'Open in Claude Code.bat'))).toBe(true);

  const lines = [
    'गाँव के बाहर एक पुराना कुआँ था',
    'कोई उसके पास नहीं जाता था',
    'एक रात रवि ने अपनी ही आवाज़ सुनी',
    'उसने पूछा कौन है वहाँ',
    'जवाब आया मैं रवि हूँ',
    'सुबह गाँव में दो रवि थे',
    'दोनों को माँ का नाम याद था',
    'माँ ने दरवाज़ा खोला',
    'उसका बेटा मर चुका था',
    'तो ये दोनों कौन थे',
  ];
  const t = (s: number) =>
    `00:00:${String(Math.floor(s)).padStart(2, '0')},${String(Math.round((s % 1) * 1000)).padStart(3, '0')}`;
  writeFileSync(
    join(home, 'footage', 'my film (1).srt'),
    lines.map((l, i) => `${i + 1}\n${t(i * 4.5)} --> ${t(i * 4.5 + 4.1)}\n${l}\n`).join('\n'),
  );
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=s=1280x720:r=24:d=46',
    '-f',
    'lavfi',
    '-i',
    'sine=220:d=46',
    '-c:v',
    'libx264',
    '-preset',
    'ultrafast',
    '-c:a',
    'aac',
    '-shortest',
    join(home, 'footage', 'my film (1).mp4'),
  ]);

  await page.goto('/desk/shorts');
  await expect(async () => {
    await page.reload();
    await expect(page.getByText('my film (1).mp4')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 60_000 });
  await untilDone(() => page.getByRole('button', { name: 'Cut' }).click(), 180_000);
  expect(await sql`select step, error from jobs where kind = 'clips' and status = 'failed'`).toHaveLength(0);
  await page.goto('/desk/shorts');
  await expect(page.locator('.clips .decision')).toHaveCount(2);
  await expect
    .poll(() =>
      page
        .locator('video')
        .first()
        .evaluate((v: HTMLVideoElement) => v.videoHeight),
    )
    .toBe(640);
  const made = readdirSync(join(home, 'shorts'));
  expect(made).toHaveLength(2);
  const shape = JSON.parse(
    execFileSync(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'json', join(home, 'shorts', made[0]!)],
      { encoding: 'utf8' },
    ),
  ) as { streams: { width?: number; height?: number }[] };
  expect(shape.streams[0]).toMatchObject({ width: 1080, height: 1920 });
  const [task] = await sql`select count(*)::int as n from companion_tasks where kind = 'think' and status = 'done'`;
  expect(task!.n).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Keep it' }).first().click();
  await expect(page.locator('.clips .decision')).toHaveCount(1);
});

test('removing a channel removes everything stored for it', async () => {
  await page.goto('/desk/settings');
  await page.locator('#youtube').getByRole('button', { name: 'Remove' }).click();
  await page.locator('dialog textarea').fill('Something else');
  await page.locator('dialog').getByRole('button', { name: 'Remove' }).click();
  await toast('The name did not match');
  await page.locator('#youtube').getByRole('button', { name: 'Remove' }).click();
  await page.locator('dialog textarea').fill('Kaali & Test');
  await page.locator('dialog').getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByText('No channel yet')).toBeVisible();
  const [left] =
    await sql`select (select count(*) from videos) + (select count(*) from items) + (select count(*) from previews) + (select count(*) from comments) + (select count(*) from memories) + (select count(*) from messages) as n`;
  expect(Number(left!.n)).toBe(0);
});
