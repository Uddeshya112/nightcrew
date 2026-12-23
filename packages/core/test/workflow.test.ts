import { describe, expect, it } from 'vitest';
import {
  allowanceReturns,
  captionsFrom,
  chaptersOf,
  DEFAULT_CADENCE,
  describeRecord,
  dueAt,
  embeddingModel,
  flashModels,
  gainedPerDay,
  imagePrompt,
  isLate,
  joinFeeds,
  measuredBriefing,
  nextFreeSlot,
  nextStep,
  oneFile,
  outcomeOf,
  pace,
  paceRatio,
  parseFeed,
  productionFiles,
  readBusy,
  readClock,
  runway,
  STEP_IDS,
  safeName,
  shortVector,
  shotsOf,
  stageOf,
  tidyForecast,
  toSrt,
  trackRecord,
  upcomingSlots,
  usualFor,
  usualViews,
  type VideoPack,
  type WorkItem,
  zoned,
} from '../src/index.ts';

const NOW = Date.parse('2026-12-22T06:00:00Z'); // 11:30 in India
const IST = 'Asia/Kolkata';
const all = Object.fromEntries(STEP_IDS.map((s) => [s, '2026-12-20T00:00:00Z']));
const item = (id: number, more: Partial<WorkItem> = {}): WorkItem => ({
  id,
  kind: 'long',
  status: 'ready',
  steps: {},
  plannedFor: null,
  ...more,
});

describe('stages', () => {
  it('follow what has really been done', () => {
    expect(stageOf(item(1, { status: 'needs_you' }))).toBe('decide');
    expect(stageOf(item(1, { status: 'making' }))).toBe('write');
    expect(stageOf(item(1))).toBe('make');
    expect(stageOf(item(1, { steps: all }))).toBe('publish');
    expect(stageOf(item(1, { status: 'done' }))).toBe('live');
    expect(stageOf(item(1, { kind: 'clip' }))).toBe('publish');
    expect(nextStep(item(1, { steps: { voice: 'x', edit: 'x' } }))).toBe('visuals');
    expect(nextStep(item(1, { steps: all }))).toBeNull();
  });
  it('are late when the next step should have been finished', () => {
    const at = '2026-12-24T01:30:00.000Z';
    expect(dueAt('voice', at)).toBe('2026-12-21T01:30:00.000Z');
    expect(isLate(item(1, { plannedFor: at }), NOW)).toBe(true);
    expect(isLate(item(1, { plannedFor: at, steps: { voice: 'x', visuals: 'x' } }), NOW)).toBe(false);
  });
});

describe('slots', () => {
  it('are local times, also across a clock change', () => {
    expect(zoned('2026-12-23', '07:00', IST).toISOString()).toBe('2026-12-23T01:30:00.000Z');
    expect(zoned('2026-03-07', '07:00', 'America/New_York').toISOString()).toBe('2026-03-07T12:00:00.000Z');
    expect(zoned('2026-03-08', '07:00', 'America/New_York').toISOString()).toBe('2026-03-08T11:00:00.000Z');
    expect(upcomingSlots(DEFAULT_CADENCE, IST, 3, NOW).map((s) => s.at)).toEqual([
      '2026-12-23T01:30:00.000Z',
      '2026-12-24T01:30:00.000Z',
    ]);
  });
  it('give a new video the first free one with time to make it', () => {
    const taken = ['2026-12-24T01:30:00.000Z'];
    expect(nextFreeSlot('long', DEFAULT_CADENCE, IST, taken, 1, NOW)).toBe('2026-12-25T01:30:00.000Z');
    expect(nextFreeSlot('short', DEFAULT_CADENCE, IST, [], 1, NOW)).toBeNull();
  });
  it('show how many days the channel can run on finished videos', () => {
    const items = [
      item(1, { steps: all, plannedFor: '2026-12-23T01:30:00.000Z' }),
      item(2, { steps: all, plannedFor: '2026-12-24T01:30:00+00:00' }),
      item(3, { plannedFor: '2026-12-25T01:30:00.000Z' }),
    ];
    const r = runway(items, DEFAULT_CADENCE, IST, 6, NOW);
    expect(r).toMatchObject({ ready: 2, readyUntil: '2026-12-24T01:30:00.000Z', gap: '2026-12-25T01:30:00.000Z' });
    expect(r.slots.map((s) => s.state)).toEqual(['ready', 'ready', 'working', 'empty', 'empty']);
    expect(runway([], DEFAULT_CADENCE, IST, 3, NOW)).toMatchObject({ ready: 0, readyUntil: null });
  });
});

describe('forecasts', () => {
  it('are tidied, checked and scored', () => {
    expect(tidyForecast({ low: 2, high: 1 })).toEqual({ low: 1, high: 2 });
    expect(tidyForecast({ low: 0, high: 1 })).toBeNull();
    expect(outcomeOf(300, 200, 3, { low: 1, high: 2 })).toBeNull();
    expect(outcomeOf(300, 200, 8.4, { low: 1, high: 2 })).toEqual({ ratio: 1.5, views: 300, days: 8, inside: true });
    const miss = { forecast: { low: 2, high: 3 }, outcome: { ratio: 0.5, views: 1, days: 9, inside: false } };
    expect(trackRecord([miss, miss, miss, { forecast: null, outcome: null }])).toEqual({
      checked: 3,
      inside: 0,
      lean: 'high',
    });
    expect(describeRecord(trackRecord([miss, miss, miss]))).toContain('Lower them');
  });
});

const scenes = [
  { label: 'The gate', voice: 'word '.repeat(60).trim(), visual: 'Ravi at a gate', sound: 'Wind' },
  { label: 'The door', voice: 'word '.repeat(30).trim(), visual: 'A door', sound: '' },
  { label: 'The name', voice: 'word '.repeat(40).trim(), visual: 'An order', sound: 'Bell' },
];
const pack: VideoPack = {
  scenes,
  characters: [
    { name: 'Ravi the courier', look: 'red jacket' },
    { name: 'Sudha', look: 'grey sari' },
  ],
  twist: '',
  titles: ['A', 'B'],
  description: 'Desc',
  tags: ['x', 'y'],
  thumbnails: [{ text: 'NO', idea: 'i', prompt: 'p' }],
  pinned: 'pin',
  checks: [{ name: 'Hook', ok: false, note: 'slow, "very"' }],
  verdict: 'v',
  minutes: 1,
  prompt: 'PROMPT',
  story: '',
  closest: null,
};
const channel = { title: 'Kaali', niche: '', language: 'Hindi', rules: '', style: 'ink', voice: '' };

describe('production files', () => {
  it('time the shots by words, and fit them to the real voiceover', () => {
    expect(shotsOf(scenes).at(-1)!.end).toBeCloseTo(60);
    const fitted = shotsOf(scenes, 90);
    expect(fitted.at(-1)!.end).toBe(90);
    expect(fitted[1]!.start).toBe(fitted[0]!.end);
  });
  it('make chapters YouTube accepts, or none', () => {
    expect(chaptersOf(shotsOf(scenes))).toEqual([
      { at: 0, title: 'The gate' },
      { at: 27, title: 'The door' },
      { at: 41, title: 'The name' },
    ]);
    expect(chaptersOf(shotsOf(scenes, 20))).toEqual([]);
    expect(chaptersOf(shotsOf(scenes.map((s) => ({ ...s, label: '' }))))).toEqual([]);
  });
  it('describe only the people in the shot', () => {
    const [first, second] = shotsOf(scenes);
    expect(imagePrompt(first!, pack, channel, 'long')).toContain('red jacket');
    expect(imagePrompt(first!, pack, channel, 'long')).not.toContain('grey sari');
    expect(imagePrompt(second!, pack, channel, 'short')).toContain('9:16');
  });
  it('put the whole video in one file', () => {
    const f = oneFile({ channel, kind: 'short', title: 'T', pack, voiceSeconds: 65 });
    for (const part of ['9:16', 'Ravi at a gate', 'Sound: Bell', '## Voiceover', '## Tags', 'Hook: slow'])
      expect(f).toContain(part);
  });
  it('open in ordinary tools', () => {
    const f = productionFiles({ channel, kind: 'long', title: 'T', pack, voiceSeconds: 65 });
    expect(Object.keys(f)).toHaveLength(9);
    expect(f['3 Shot list.csv']!.startsWith('\uFEFF"Shot","Name"')).toBe(true);
    expect(f['7 Upload.txt']).toContain('0:00 The gate');
    expect(f['7 Upload.txt']).toContain('- Hook: slow, "very"');
    expect(f['5 Captions.srt']!.startsWith('1\n00:00:00,000 --> ')).toBe(true);
    expect(JSON.parse(f['video.json']!)).toMatchObject({ seconds: 65, width: 1920 });
  });
  it('name folders safely in any script', () => {
    expect(safeName('झूले वाली: रात 12:10 / क्या?')).toBe('झूले वाली रात 12 10 क्या');
    expect(safeName('../../etc')).toBe('etc');
    expect(safeName('😱')).toBe('video');
  });
  it('read a length typed by hand', () => {
    expect(['4:12', '252', '1:00:05', 'four', '', '1:2:3:4', '0'].map(readClock)).toEqual([
      252,
      252,
      3605,
      null,
      null,
      null,
      null,
    ]);
  });
  it('never cross a sentence in a caption', () => {
    const c = captionsFrom([{ text: 'वो गया। फिर लौटा', seconds: 4 }]);
    expect(c.map((x) => x.text)).toEqual(['वो गया।', 'फिर लौटा']);
    expect(c.at(-1)!.to).toBeCloseTo(4);
    expect(toSrt(c)).toContain('00:00:04,000');
  });
});

const entry = (id: string, title: string, views: number, published: string, short = false) =>
  `<entry><yt:videoId>${id}</yt:videoId><title>${title}</title><link rel="alternate" href="https://www.youtube.com/${short ? 'shorts/' : 'watch?v='}${id}"/><published>${published}</published><media:group><media:community><media:starRating count="4" average="5.00"/><media:statistics views="${views}"/></media:community></media:group></entry>`;
describe('the public feed', () => {
  it('is read as YouTube writes it', () => {
    const f = parseFeed(
      `<feed><title>Kaali &amp; Co</title>${entry('klPJ4MeeU24', '3 Log &quot;4&quot; &#128561;', 45, '2026-12-22T06:02:24+00:00')}${entry('GxCdHZloDe0', 'S', 369, '2026-12-13T14:47:57+00:00', true)}<entry><title>broken</title></entry></feed>`,
    );
    expect(f.title).toBe('Kaali & Co');
    expect(f.videos).toHaveLength(2);
    expect(f.videos[0]).toEqual({
      id: 'klPJ4MeeU24',
      title: '3 Log "4" 😱',
      views: 45,
      likes: 4,
      publishedAt: '2026-12-22T06:02:24+00:00',
      short: false,
    });
    expect(f.videos[1]!.short).toBe(true);
    expect(joinFeeds([f, f])).toHaveLength(2);
    expect(parseFeed('<html>sorry</html>').videos).toEqual([]);
  });
  it('gives a pace once there are two readings', () => {
    const r = [
      ['a', '2026-12-20', 100],
      ['a', '2026-12-22', 300],
      ['b', '2026-12-22', 50],
      ['a', '2026-12-18', 1],
    ].map(([id, day, views]) => ({ id: String(id), day: String(day), views: Number(views) }));
    expect([...pace(r)]).toEqual([['a', 100]]);
    expect(gainedPerDay(r)).toEqual([
      { day: '2026-12-20', views: 50 },
      { day: '2026-12-22', views: 125 },
    ]);
    expect(
      paceRatio(
        'a',
        new Map([
          ['a', 90],
          ['b', 30],
          ['c', 30],
          ['d', 30],
        ]),
      ),
    ).toBe(3);
    expect(paceRatio('a', new Map([['a', 90]]))).toBeNull();
  });
  it('judges small channels on all their videos together', () => {
    const v = (views: number, short: boolean) => ({
      id: '',
      title: '',
      channelId: '',
      channelTitle: '',
      publishedAt: '2026-12-01T00:00:00Z',
      duration: 0,
      short,
      views,
      likes: 0,
      comments: 0,
      live: false,
      privacy: 'public',
    });
    const usual = usualViews([v(100, true), v(200, false), v(300, false), v(400, false)], NOW);
    expect(usual).toEqual({ any: 250 });
    expect(usualFor({ duration: 0, short: true }, usual)).toBe(250);
  });
});

describe('a briefing without AI', () => {
  const v = (title: string, ratio: number | null, ageDays: number) => ({
    title,
    duration: 0,
    short: false,
    views: 100,
    ageDays,
    ratio,
    at30: null,
    ctr: null,
    drops: [],
  });
  it('says what the numbers say and nothing more', () => {
    const b = measuredBriefing({
      videos: [v('New one', 0.1, 0.3), v('Four Voices | Hindi Horror #x', 3.2, 7), v('Flat 104', 0.2, 9)],
      usual: { long: 394 },
      windows: null,
      finds: [{ title: 'A find', rival: 'R', ratio: 5 }],
      publicOnly: true,
    });
    expect(b.headline).toBe('“Four Voices” got 3.2x your usual views.');
    expect(b.fell).toContain('Flat 104');
    expect(b.leave).toContain('Connect it in Settings');
    expect(b.topics).toEqual([{ topic: 'A find', why: '5x the usual of R' }]);
  });
  it('has something to say to a new channel', () => {
    expect(measuredBriefing({ videos: [], usual: {}, windows: null, finds: [], publicOnly: false }).headline).toContain(
      'too little history',
    );
  });
});

describe('Gemini', () => {
  const models = [
    'gemini-3.8-flash',
    'gemini-3.10-flash',
    'gemini-3.10-flash-lite',
    'gemini-2.5-flash',
    'gemini-4.0-flash-preview',
    'gemini-embedding-001',
    'gemini-embedding-2-preview',
  ].map((n) => ({
    name: `models/${n}`,
    supportedGenerationMethods: [n.includes('embed') ? 'embedContent' : 'generateContent'],
  }));
  it('has more than one free helping', () => {
    expect(flashModels(models)).toEqual([
      'gemini-3.10-flash',
      'gemini-3.8-flash',
      'gemini-3.10-flash-lite',
      'gemini-2.5-flash',
    ]);
    expect(embeddingModel(models)).toBe('gemini-embedding-001');
    expect(flashModels([])).toEqual([]);
  });
  it('tells a spent day from a busy minute', () => {
    const body = (quotaId: string, retryDelay: string) =>
      JSON.stringify({ error: { details: [{ violations: [{ quotaId }] }, { retryDelay }] } });
    expect(readBusy(body('GenerateRequestsPerDayPerProjectPerModel-FreeTier', '30s'))).toEqual({ kind: 'day' });
    expect(readBusy(body('GenerateRequestsPerMinutePerProjectPerModel-FreeTier', '7.5s'))).toEqual({
      kind: 'wait',
      seconds: 9,
    });
    expect(readBusy('{"error":{"code":429,"message":"Resource has been exhausted"}}')).toEqual({
      kind: 'wait',
      seconds: 15,
    });
    expect(readBusy('<html>')).toEqual({ kind: 'wait', seconds: 15 });
  });
  it('comes back just after midnight in California', () => {
    expect(allowanceReturns(Date.parse('2026-12-22T06:00:00Z')).toISOString()).toBe('2026-12-22T08:05:00.000Z');
    expect(allowanceReturns(Date.parse('2026-12-22T09:00:00Z')).toISOString()).toBe('2026-12-23T08:05:00.000Z');
  });
  it('gives vectors of one length', () => {
    expect(Math.hypot(...shortVector(Array.from({ length: 3072 }, (_, i) => Math.sin(i))))).toBeCloseTo(1, 3);
    expect(shortVector([3, 4])).toEqual([0.6, 0.8]);
  });
});
