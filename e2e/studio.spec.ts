import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';

test.describe.configure({ mode: 'serial' });
const LINE = 'यह लिफ्ट कभी तेरहवीं मंज़िल पर नहीं रुकती। '.repeat(3).trim();
const REPLY = {
  title: 'The Skipped Floor',
  beats: ['Hook', 'Rise', 'Turn', 'End'].map((name) => ({
    name,
    seconds: 5,
    voice: LINE,
    visual: 'A lift',
    sound: 'Hum',
  })),
  variants: [{ title: 'This lift skips a floor', text: 'WHO LIVES THERE', idea: 'Curiosity', prompt: 'lift door' }],
  description: 'Desc',
  tags: ['horror'],
  pinned: 'Hi',
  findings: [{ name: 'Originality', ok: true, note: 'New' }],
};
const KEY = 'test-key-test-key-test-key';
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

let page: Page;
const errors: string[] = [];
const outside: string[] = [];
/** What the browser sent to Gemini. */
const asked: { prompt: string; search: boolean; images: number }[] = [];
let gemini: 'ok' | 'spent' | 'search-off' = 'ok';
let fixed = '';

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage({ acceptDownloads: true });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.protocol.startsWith('http') && u.hostname !== '127.0.0.1') outside.push(u.hostname);
  });
  await page.route('https://generativelanguage.googleapis.com/**', async (route) => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (route.request().headers()['x-goog-api-key'] !== KEY)
      return route.fulfill({ status: 400, headers, json: { error: { message: 'API key not valid' } } });
    if (route.request().url().includes('models?'))
      return route.fulfill({
        headers,
        json: {
          models: [
            { name: 'models/gemini-9.5-flash', supportedGenerationMethods: ['generateContent'] },
            { name: 'models/gemini-10-flash', supportedGenerationMethods: ['generateContent'] },
          ],
        },
      });
    const body = route.request().postDataJSON() as {
      contents: { parts: { text?: string; inlineData?: object }[] }[];
      tools?: object[];
    };
    const parts = body.contents[0]!.parts;
    const prompt = parts.map((p) => p.text ?? '').join('');
    asked.push({ prompt, search: Boolean(body.tools), images: parts.filter((p) => p.inlineData).length });
    if (gemini === 'spent' || (gemini === 'search-off' && body.tools))
      return route.fulfill({ status: 429, headers, json: { error: { message: 'quota' } } });
    const text = body.tools
      ? 'Nobody asks who lives on 13.'
      : prompt.startsWith('You did not write this')
        ? JSON.stringify({
            findings: [{ name: 'Hook', ok: true, note: 'Quick' }],
            rewrites: [{ n: 3, voice: 'और फिर दरवाज़ा खुला।' }],
          })
        : prompt.startsWith('Read these screenshots')
          ? JSON.stringify({
              findings: [
                { metric: 'Drop at 0:12', state: 'weak', reading: '31% left in four seconds', fix: 'Cut the logo' },
              ],
            })
          : JSON.stringify(REPLY);
    await route.fulfill({
      headers,
      json: {
        candidates: [
          {
            content: { parts: [{ text }] },
            groundingMetadata: { groundingChunks: [{ web: { title: 'example.org', uri: 'https://example.org' } }] },
          },
        ],
      },
    });
  });
});
test.afterAll(async () => {
  await page?.close();
});
const tab = (name: string) => page.getByRole('tab', { name }).click();
const finished = () => expect(page.getByRole('button', { name: /^Run \d+ agents/ })).toBeVisible({ timeout: 20_000 });

test('without a key: a pack out, a pasted reply back in', async () => {
  await page.goto('/studio');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: /Switch to Horror/ }).click();
  await page.getByLabel('Topic').fill('A lift that skips a floor');
  await page.getByLabel(/Channel or repo link/).fill('youtube.com/@rival');
  await page.getByRole('button', { name: 'Run 18 agents' }).click();
  await expect(page.locator('.pack')).toContainText('A lift that skips a floor');
  const pack = await page.locator('.pack').innerText();
  expect(pack).toContain('160,000 views (8x usual)');
  expect(pack).toContain('Jugnu 24fps Code Animation Engine');
  expect(pack).not.toContain('Manim');
  expect(asked).toHaveLength(0);
  await tab('360p Preview');
  await expect(page.getByRole('button', { name: /Approve and export/ })).toBeDisabled();
  await tab('Master Pack');
  await page.getByLabel(/Paste the reply here/).fill('Sorry, I cannot help.');
  await page.getByRole('button', { name: 'Read reply' }).click();
  await expect(page.getByText('No script was found in that text')).toBeVisible();
  await page.getByLabel(/Paste the reply here/).fill(`Sure!\n\`\`\`json\n${JSON.stringify(REPLY)}\n\`\`\``);
  await page.getByRole('button', { name: 'Read reply' }).click();
  await expect(page.locator('.voice')).toHaveCount(4);
  await expect(page.getByRole('heading', { name: 'The Skipped Floor' })).toBeVisible();
});

test('the preview plays, moves and seeks', async () => {
  await tab('360p Preview');
  const canvas = page.locator('.player canvas');
  const picture = () => canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL());
  const first = await picture();
  await page.getByRole('slider', { name: 'Position' }).fill('20');
  await expect.poll(picture).not.toBe(first);
  await page.getByRole('button', { name: 'Play' }).click();
  await expect(page.locator('.player .figure')).toContainText('0:22 /', { timeout: 8_000 });
  await expect.poll(() => page.locator('meter').evaluate((m: HTMLMeterElement) => m.value)).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Pause' }).click();
});

test('approving downloads the whole bundle', async () => {
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Approve and export/ }).click(),
  ]);
  expect(file.suggestedFilename()).toBe('The-Skipped-Floor.zip');
  const zip = (await readFile((await file.path())!)).toString('utf8');
  for (const part of [
    'production.json',
    'captions.srt',
    'post_details.txt',
    'loudnorm=I=-14:TP=-1',
    '"width": 1080',
    'WHO LIVES THERE',
  ])
    expect(zip).toContain(part);
  await expect(page.locator('.output > header')).toContainText('Approved');
});

test('a wrong key is refused and a right one is kept on the device', async () => {
  await page.getByRole('button', { name: 'API key' }).click();
  await page.getByLabel('API key', { exact: true }).last().fill('wrong-key-wrong-key-wrong');
  await page.getByRole('button', { name: 'Save key' }).click();
  await expect(page.getByText('Gemini did not accept this key')).toBeVisible();
  await page.locator('dialog input').fill(KEY);
  await page.getByRole('button', { name: 'Save key' }).click();
  await expect(page.getByText('Using gemini-10-flash')).toBeVisible();
});

test('with a key: research, writing and a second reader', async () => {
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByRole('switch', { name: /Deep research/ }).check();
  await page.locator('.brief input[type=file]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.locator('.shots img')).toHaveCount(1);
  await page.getByRole('button', { name: /^Run/ }).click();
  await finished();
  expect(asked.map((a) => [a.search, a.images])).toEqual([
    [true, 0],
    [false, 1],
    [false, 0],
  ]);
  expect(asked[1]!.prompt).toContain('Nobody asks who lives on 13.');
  expect(asked[1]!.prompt).toContain('do not repeat these\n- The Skipped Floor');
  await expect(page.locator('.voice').last()).toHaveText('और फिर दरवाज़ा खुला।');
  await expect(page.locator('.bench p[role=alert]')).toHaveCount(0);
});

test('rejecting teaches the brain and rewrites the draft', async () => {
  asked.length = 0;
  await tab('360p Preview');
  await page.getByRole('button', { name: 'Reject and revise' }).click();
  await page.getByLabel('Reason').fill('Ending explains too much');
  await page.getByRole('button', { name: 'Save and revise' }).click();
  await expect.poll(() => asked.length).toBe(2);
  await finished();
  expect(asked[0]!.prompt).toContain('I rejected it. Reason: Ending explains too much');
  await page.getByRole('link', { name: 'Local Brain & History' }).click();
  await expect(page.locator('.lines').first()).toContainText('Ending explains too much');
});

test('a spent allowance keeps the pack and says why', async () => {
  gemini = 'spent';
  await page.getByRole('link', { name: 'Studio', exact: true }).click();
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByLabel('Topic').fill('Second story');
  await page.getByRole('button', { name: /^Run/ }).click();
  await finished();
  await expect(page.locator('.bench p[role=alert]')).toContainText('free Gemini allowance is used up');
  await tab('Master Pack');
  await expect(page.locator('.pack')).toContainText('Ending explains too much');
  gemini = 'ok';
});

test('agents can be found, switched and rewritten', async () => {
  await page.getByRole('link', { name: 'All 53 Agents' }).click();
  await expect(page.locator('.registry li')).toHaveCount(53);
  await page.getByRole('button', { name: /Web and GSAP/ }).click();
  await expect(page.locator('.filter [role=status]')).toHaveText('10 on');
  await page.getByLabel('Search agents').fill('manim');
  await expect(page.locator('.registry li')).toHaveCount(1);
  await page.getByRole('switch').check();
  await page.getByRole('button', { name: /^Rules/ }).click();
  await page.locator('textarea.rules').fill('Only blue graphs');
  await page.getByRole('button', { name: 'Save rules' }).click();
  await expect(page.getByText('Rules saved on this device')).toBeVisible();
  await page.reload();
  await expect(page.locator('.filter [role=status]')).toHaveText('11 on');
  await page.getByLabel('Search agents').fill('only blue graphs');
  await expect(page.getByRole('button', { name: /Edited rules/ })).toBeVisible();
});

test('an audit becomes a rule for the next script', async () => {
  await page.getByRole('link', { name: 'Analytics Audit' }).click();
  await page.getByLabel(/Swiped away/).fill('55');
  await page.locator('.brief input[type=file]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG });
  await page.getByRole('button', { name: 'Find what to fix' }).click();
  await expect(page.getByText('31% left in four seconds')).toBeVisible();
  await expect(page.getByText('55% swiped past')).toBeVisible();
  await page.getByRole('button', { name: 'Send fix to Studio' }).click();
  await expect(page.locator('.carry')).toContainText('Cut the logo');
  fixed = await page.locator('.carry').innerText();
  expect(fixed).toContain('55% swiped past');
});

test('a backup restores a wiped device and never holds the key', async () => {
  await page.getByRole('link', { name: 'Local Brain & History' }).click();
  const projects = page.locator('.halves section').nth(1).locator('li');
  const n = 3;
  await expect(projects).toHaveCount(n);
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export backup' }).click(),
  ]);
  const text = await readFile((await file.path())!, 'utf8');
  expect(text).not.toContain(KEY);
  for (let i = 0; i < n; i++) {
    await projects.first().getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('button', { name: 'Delete for good' }).click();
    await expect(projects).toHaveCount(n - 1 - i);
  }
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"kind":"other"}') });
  await expect(page.getByText('not a Studio backup')).toBeVisible();
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  await expect(projects).toHaveCount(3);
  await page.reload();
  await expect(projects).toHaveCount(3);
});

test('the channel lookup only ever asks YouTube', async ({ request }) => {
  for (const link of [
    'http://127.0.0.1:9911/web/@kaali',
    'https://youtube.com.evil.test/@kaali',
    'https://youtube.com/watch?v=1',
    'file:///etc/passwd',
    '@../../x',
  ])
    expect((await request.get(`/api/channel?link=${encodeURIComponent(link)}`)).status(), link).toBe(400);
  expect(await (await request.get('/api/channel?link=@kaali')).json()).toMatchObject({ title: 'Kaali & Test' });
});

test('nothing broke and nothing left the device except to Gemini', async () => {
  expect(errors).toEqual([]);
  expect([...new Set(outside)]).toEqual(['generativelanguage.googleapis.com']);
});
