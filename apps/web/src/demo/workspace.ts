import {
  addDays,
  type CurvePoint,
  closest,
  compareWindows,
  type DayRow,
  DEFAULT_CADENCE,
  type Evidence,
  type Forecast,
  findDrops,
  isoDay,
  type Known,
  type Memory,
  type MemoryKind,
  outcomeOf,
  STEP_IDS,
  type StepsDone,
  trackRecord,
  upcomingSlots,
  watchingAt,
} from '@nightcrew/core';
import type { Find, Item, Profile, RunView, Video, Workspace } from '@/server/types.ts';
import { packOf, STORIES } from './stories.ts';

/**
 * The public demo. Every channel, video and number here is invented; the analysis is not: drops, comparisons,
 * checks, forecasts, timing and the map of the memory are computed by the same code the live app uses.
 */
const ZONE = 'Asia/Kolkata';
const PROFILE: Profile = {
  niche: 'Animated suspense stories',
  keywords: 'scary story animated, horror animation, true scary stories',
  rules: '- One continuous story, never split into parts\n- One big twist, planted early\n- No gore',
  style: '2D illustrated animation, low light, long shadows',
  voice: 'My own voiceover, slow and close',
  language: 'English',
  region: 'US',
  mix: 'both',
  watch: 3,
  autopilot: false,
  cadence: { ...DEFAULT_CADENCE, short: { days: [2, 5], time: '18:00' } },
  skills: ['dialogue', 'originality', 'policy', 'thumbnail'],
};
const CHANNEL = { title: 'Lantern Tales', ...PROFILE };
const TOWN =
  'Every night at 2:00 a repairman turns the town clock back one hour, because the last man who did not was never found. Tonight his watch and the tower disagree, and people are already walking to work in the dark hour.';
const CAMERA = 'A guard sees four people on his screen. There are three in the room.';

/** Everything a new idea is held against: the stories already told, and what is out there in the niche. */
export const storiesKnown = (ws: Pick<Workspace, 'memories' | 'finds'>): Known[] => [
  ...ws.memories
    .filter((m) => m.kind === 'story')
    .map((m): Known => ({ id: m.evidence[0]!.id, type: 'item', label: m.evidence[0]!.note, text: m.text })),
  ...ws.finds.map(
    (f): Known => ({
      id: f.id,
      type: 'find',
      label: f.title,
      text: [f.title, f.notes?.hook, f.notes?.avoid].filter(Boolean).join('. '),
    }),
  ),
];

function curve(end: number, dips: [number, number][]): CurvePoint[] {
  return Array.from({ length: 100 }, (_, i) => {
    const x = (i + 1) / 100;
    const base = 1 - ((1 - end) * (1 - Math.exp(-3 * x))) / (1 - Math.exp(-3));
    return [
      x,
      Math.round(
        Math.max(
          0.03,
          dips.reduce((y, [at, size]) => y - size / (1 + Math.exp(-(x - at) * 160)), base),
        ) * 1e4,
      ) / 1e4,
    ];
  });
}

export function demoWorkspace(now = new Date()): Workspace {
  const at = now.getTime();
  const ago = (days: number, hour = 13) =>
    new Date(new Date(at - days * 86_400_000).setUTCHours(hour, 30, 0, 0)).toISOString();
  const minutesAgo = (n: number) => new Date(at - n * 60_000).toISOString();
  const slots = upcomingSlots(PROFILE.cadence, ZONE, 21, at);
  const long = slots.filter((s) => s.kind === 'long').map((s) => s.at);
  const short = slots.filter((s) => s.kind === 'short').map((s) => s.at);

  const last = addDays(isoDay(now), -3);
  const wobble = [0, 40, 90, 60, -30, -70, 20];
  const days: DayRow[] = Array.from({ length: 56 }, (_, i) => {
    const launch = [9, 24, 41].reduce((t, d) => t + (i >= d ? 900 * Math.exp(-(i - d) / 2.4) : 0), 0);
    const views = Math.round(520 + i * 7 + wobble[i % 7]! + launch);
    return {
      day: addDays(last, i - 55),
      views,
      minutes: Math.round(views * 2.3),
      subsGained: Math.round(views / 90),
      subsLost: Math.round(views / 700),
    };
  });

  const USUAL = 7_800;
  const video = (
    id: string,
    title: string,
    old: number,
    duration: number,
    views: number,
    avgPercent: number,
    ctr: number,
    c: CurvePoint[],
    why?: [string, string, string],
  ): Video => {
    const drops = findDrops(c, duration);
    return {
      id,
      title,
      publishedAt: ago(old, 1),
      duration,
      short: duration < 180,
      privacy: 'public',
      retention: c,
      drops,
      at30: watchingAt(c, duration, 30),
      ratio: Math.round((views / USUAL) * 10) / 10,
      pace: Math.round(views / (old * 6)),
      stats: {
        views,
        likes: Math.round(views / 24),
        comments: Math.round(views / 170),
        avgPercent,
        avgSeconds: Math.round((duration * avgPercent) / 100),
        ctr,
        impressions: Math.round((views / ctr) * 62),
        subs: Math.round(views / 130),
      },
      reasons: why && drops[0] ? [{ at: drops[0].from, scene: why[0], why: why[1], fix: why[2] }] : [],
    };
  };
  const videos = [
    video('demo-0', 'The Choir With One Voice Too Many', 1, 388, 2_140, 51, 5.8, curve(0.44, [[0.62, 0.06]])),
    video('demo-5', 'He Knocked From the Inside', 2, 402, 3_900, 46, 5.1, curve(0.4, [[0.3, 0.05]])),
    video(
      'demo-1',
      'The Lift Only Goes Down',
      9,
      412,
      5_420,
      38,
      4.1,
      curve(0.32, [
        [0.07, 0.13],
        [0.52, 0.09],
      ]),
      [
        'A slow pan across the building while the narrator describes its history',
        'The question from the first line is left hanging for twenty seconds',
        'Keep the history, but tell it while the lift is already moving',
      ],
    ),
    video('demo-2', 'Room 409 Was Never Built', 16, 366, 15_300, 48, 6.3, curve(0.42, [[0.71, 0.08]])),
    video('demo-3', 'She Knocks at 3:33', 21, 48, 41_200, 71, 3.2, curve(0.62, [])),
    video(
      'demo-4',
      'The Last Bus Has Four Passengers',
      33,
      540,
      5_110,
      28,
      2.6,
      curve(0.24, [
        [0.05, 0.17],
        [0.33, 0.07],
      ]),
    ),
  ];

  const memory = (
    id: number,
    kind: MemoryKind,
    text: string,
    strength: number,
    old: number,
    evidence: Evidence[],
    uses = 0,
    pinned = false,
  ): Memory => ({
    id,
    kind,
    text,
    strength,
    confirmedAt: ago(old),
    pinned,
    evidence,
    uses,
    usedAt: uses ? ago(1) : null,
    createdAt: ago(old + 20),
  });
  const saw = (id: string, note: string): Evidence => ({ type: 'video', id, note });
  const did = (id: number, note: string): Evidence => ({ type: 'item', id: String(id), note });
  const told = (id: number, item: number, story: string, title: string) =>
    memory(id, 'story', `“${title}”: ${story}`, 1, 3, [did(item, title)]);
  const memories: Memory[] = [
    memory(
      1,
      'rule',
      'One narrator per story. No second voice reading letters or diaries.',
      1,
      40,
      [{ type: 'you', id: '', note: 'You wrote this' }],
      9,
      true,
    ),
    memory(
      2,
      'rule',
      'Never open with weather or a description of a place',
      1,
      31,
      [{ type: 'you', id: '', note: 'You agreed to this in a conversation' }],
      7,
      true,
    ),
    memory(
      3,
      'insight',
      'Long videos hold viewers best when the strange thing is in the first sentence, before any place or name',
      0.74,
      2,
      [
        saw('demo-2', '“Room 409” kept 71% at 0:30'),
        saw('demo-1', '“The Lift” lost 13% during the building’s history'),
        saw('demo-4', '“The Last Bus” lost 17% in its introduction'),
      ],
      6,
    ),
    memory(
      4,
      'insight',
      'Ordinary jobs at night do better than haunted places: the viewer has to know the routine before it breaks',
      0.66,
      5,
      [
        saw('demo-2', '“Room 409” at 2x your usual'),
        { type: 'find', id: 'f1', note: '“The Night Guard’s Second Shadow” at 8.8x' },
      ],
      5,
    ),
    memory(
      5,
      'insight',
      'Thumbnails with one lit window or door get clicked more than faces',
      0.44,
      30,
      [saw('demo-2', '6.3% click rate'), saw('demo-4', '2.6% click rate with a face')],
      3,
    ),
    memory(
      6,
      'taste',
      'Prefers silence and a wrong detail over jump scares',
      0.82,
      6,
      [did(4, 'Asked for silence before the last line'), did(8, 'Approved without a change')],
      8,
    ),
    memory(
      7,
      'taste',
      'Turns down dolls, mirrors and old mansions as used up',
      0.7,
      9,
      [{ type: 'you', id: '', note: 'Turned down “Haunted Doll Returns”: seen it a hundred times' }],
      4,
    ),
    memory(
      8,
      'taste',
      'Wants the twist to change who the story was about, not only what was behind the door',
      0.58,
      4,
      [did(7, 'Approved the twist in “The Night Nurse”'), did(5, 'Asked for a turn that points back at Mara')],
      3,
    ),
    memory(
      9,
      'taste',
      'Likes numbers that do not add up as a running clue',
      0.35,
      70,
      [did(6, '“The counting scene is the best thing in it”')],
      2,
    ),
    memory(
      10,
      'audience',
      'Viewers rewatch to check planted details, and say so in the comments',
      0.6,
      3,
      [{ type: 'comment', id: 'demo-2', note: '“the numbers skip on the door plates, I rewatched it three times”' }],
      2,
    ),
    memory(
      11,
      'audience',
      'People ask for stories set on trains and night buses',
      0.4,
      26,
      [{ type: 'comment', id: 'demo-4', note: '“more bus stories please, I take the last one home every day”' }],
      1,
    ),
    told(12, 4, STORIES.flatZero.story, 'The Customer at Flat Zero'),
    told(13, 5, STORIES.lighthouse.story, 'The Lighthouse That Faces Inland'),
    told(14, 6, STORIES.seat12.story, 'Nobody Sits in Seat 12'),
    told(15, 7, STORIES.nurse.story, 'The Night Nurse Signs Twice'),
    told(16, 8, STORIES.map.story, 'A Map of Our House'),
  ];

  const finds: Find[] = [
    {
      id: 'f1',
      rivalId: 'a',
      rival: 'Sample Channel A',
      title: 'The Night Guard’s Second Shadow',
      views: 184_000,
      usual: 21_000,
      ratio: 8.8,
      pace: 21_300,
      publishedAt: ago(4),
      duration: 640,
      short: false,
      notes: {
        hook: 'The shadow moves before he does, in the first four seconds, with no narration',
        structure: 'A new clue about every 35 seconds; the room gets smaller each time',
        style: 'Quiet voice, long silences, one warm light source',
        why: 'It starts from an ordinary job that viewers know',
        demand: 'Fear inside everyday routines',
        avoid: 'The guard, the shadow and the warehouse plot',
      },
    },
    {
      id: 'f2',
      rivalId: 'b',
      rival: 'Sample Channel B',
      title: 'Never Take the Night Shift',
      views: 96_000,
      usual: 18_500,
      ratio: 5.2,
      pace: 4_100,
      publishedAt: ago(7),
      duration: 512,
      short: false,
      notes: null,
    },
    {
      id: 'f3',
      rivalId: 'c',
      rival: 'Sample Channel C',
      title: 'Someone Else Was in the Lift',
      views: 410_000,
      usual: 98_000,
      ratio: 4.2,
      pace: 9_800,
      publishedAt: ago(9),
      duration: 52,
      short: true,
      notes: null,
    },
    {
      id: 'f4',
      rivalId: 'a',
      rival: 'Sample Channel A',
      title: 'The Old Phone Rang',
      views: 61_000,
      usual: 21_000,
      ratio: 2.9,
      pace: 1_200,
      publishedAt: ago(15),
      duration: 585,
      short: false,
      notes: null,
    },
  ];
  const known = storiesKnown({ memories, finds });
  const near = (story: string, own?: number) =>
    closest(
      story,
      known.filter((k) => k.id !== String(own)),
    );

  const blank: Omit<Item, 'id' | 'kind' | 'status' | 'title'> = {
    idea: {},
    pack: null,
    clip: null,
    steps: {},
    voiceSeconds: null,
    plannedFor: null,
    videoId: null,
    error: null,
    forecast: null,
    outcome: null,
    used: [],
    closest: null,
    versions: [],
    result: null,
    updatedAt: ago(0, 0),
  };
  const done = (...steps: (typeof STEP_IDS)[number][]): StepsDone => Object.fromEntries(steps.map((s) => [s, ago(1)]));
  const live = (id: number, videoId: string, forecast: Forecast, used: number[]): Item => {
    const v = videos.find((x) => x.id === videoId)!;
    return {
      ...blank,
      id,
      kind: v.short ? 'short' : 'long',
      status: 'done',
      title: v.title,
      videoId,
      forecast,
      used,
      steps: done(...STEP_IDS),
      result: { views: v.stats.views, avgPercent: v.stats.avgPercent, ratio: v.ratio },
      outcome: outcomeOf(v.stats.views, USUAL, (at - Date.parse(v.publishedAt)) / 86_400_000, forecast),
    };
  };
  const made = (
    id: number,
    story: keyof typeof STORIES,
    plannedFor: string | undefined,
    steps: StepsDone,
    more: Partial<Item> = {},
  ): Item => {
    const s = STORIES[story];
    return {
      ...blank,
      id,
      kind: s.kind as 'long' | 'short',
      status: 'ready',
      title: s.titles[0]!,
      idea: { title: s.titles[0], minutes: s.minutes },
      pack: packOf(story, CHANNEL, near(s.story, id)),
      plannedFor: plannedFor ?? null,
      steps,
      ...more,
    };
  };
  const guard = { id: 'f1', title: 'The Night Guard’s Second Shadow', rival: 'Sample Channel A', ratio: 8.8 };
  const items: Item[] = [
    {
      ...blank,
      id: 1,
      kind: 'long',
      status: 'needs_you',
      title: 'The Town That Sets Its Clocks Back',
      idea: {
        title: 'The Town That Sets Its Clocks Back',
        minutes: 6,
        score: 8,
        evidence: [guard],
        story: TOWN,
        hook: 'The clock strikes two for the second time, and he is the only one who counts.',
        why: 'Ordinary night jobs lead your niche, and your own viewers stay when the strange thing comes first.',
      },
      forecast: { low: 1.1, high: 2.2 },
      used: [4, 9],
      closest: near(TOWN),
    },
    {
      ...blank,
      id: 2,
      kind: 'short',
      status: 'needs_you',
      title: 'Camera Four',
      idea: {
        title: 'Camera Four',
        story: CAMERA,
        hook: '“Look at camera four. Now turn around.”',
        why: 'Shorts bring you the most new viewers.',
        minutes: 0.8,
        score: 6,
        evidence: [{ id: 'f3', title: 'Someone Else Was in the Lift', rival: 'Sample Channel C', ratio: 4.2 }],
      },
      forecast: { low: 0.7, high: 1.6 },
      used: [9],
      closest: near(CAMERA),
    },
    {
      ...blank,
      id: 3,
      kind: 'long',
      status: 'making',
      title: 'The Interpreter',
      idea: { title: 'The Interpreter' },
      plannedFor: long[5] ?? null,
    },
    made(7, 'nurse', long[0], done(...STEP_IDS), { forecast: { low: 1, high: 2 }, used: [2, 6, 8], voiceSeconds: 131 }),
    made(8, 'map', long[1], done(...STEP_IDS), { forecast: { low: 0.8, high: 1.8 }, used: [3, 6] }),
    made(4, 'flatZero', short[0], done('voice', 'visuals', 'edit'), {
      forecast: { low: 0.8, high: 1.5 },
      used: [1, 6],
      versions: [{ id: 1, note: 'Silence before the last line', at: ago(2) }],
    }),
    made(6, 'seat12', long[2], done('voice'), { forecast: { low: 1, high: 2.4 }, used: [3, 9, 11] }),
    made(
      5,
      'lighthouse',
      long[3],
      {},
      {
        forecast: { low: 0.9, high: 1.9 },
        used: [2, 3, 8],
        versions: [{ id: 2, note: 'Make the ending point back at Mara', at: ago(1) }],
      },
    ),
    { ...live(9, 'demo-0', { low: 0.9, high: 1.8 }, [3]) },
    { ...live(10, 'demo-2', { low: 1.2, high: 2.4 }, [2, 6]) },
    { ...live(11, 'demo-1', { low: 1, high: 2 }, [5]) },
    { ...live(12, 'demo-3', { low: 2, high: 6 }, [6]) },
  ];

  const log = (
    start: number,
    lines: [number, RunView['crew'], string, RunView['log'][number]['level']?][],
  ): RunView['log'] =>
    lines.map(([after, crew, text, level = 'step']) => ({ at: minutesAgo(start - after / 60), crew, text, level }));
  const shift = 190;
  const runs: RunView[] = [
    {
      id: 41,
      kind: 'pack',
      crew: 'penn',
      status: 'running',
      step: 'Writing the script for “The Interpreter”',
      error: null,
      runAfter: null,
      startedAt: minutesAgo(2),
      finishedAt: null,
      createdAt: minutesAgo(2),
      log: log(2, [[4, 'penn', 'Writing the script for “The Interpreter”']]),
    },
    {
      id: 40,
      kind: 'daily',
      crew: 'marshal',
      status: 'done',
      step: null,
      error: null,
      runAfter: null,
      startedAt: minutesAgo(shift),
      finishedAt: minutesAgo(shift - 7.4),
      createdAt: minutesAgo(shift),
      log: log(shift, [
        [0, 'ledger', 'Reading your channel'],
        [3, 'ledger', 'Reading analytics for 6 videos'],
        [11, 'ledger', '“The Lift Only Goes Down” is at 0.7x your usual after 9 days, forecast was 1x to 2x'],
        [16, 'scout', 'Checking Sample Channel A'],
        [19, 'scout', 'Checking Sample Channel B'],
        [22, 'scout', 'Checking Sample Channel C'],
        [31, 'scout', '4 videos beat their channel’s usual'],
        [33, 'scout', 'Watching “The Night Guard’s Second Shadow”'],
        [96, 'scout', 'Gemini is too busy right now. Trying again in a few minutes.', 'skip'],
        [101, 'echo', 'Reading new comments'],
        [118, 'ledger', 'Watching “The Lift Only Goes Down”'],
        [204, 'penn', 'Writing today’s report and ideas'],
        [371, 'marshal', 'Thinking over 7 things that happened'],
        [440, 'marshal', 'Made 3 changes to the memory'],
      ]),
    },
    {
      id: 38,
      kind: 'research',
      crew: 'scout',
      status: 'failed',
      step: null,
      error: 'YouTube is not answering our server right now. Try again in a few minutes.',
      runAfter: null,
      startedAt: ago(1),
      finishedAt: ago(1),
      createdAt: ago(1),
      log: [
        { at: ago(1), crew: 'scout', text: 'Checking Sample Channel A', level: 'step' },
        {
          at: ago(1),
          crew: 'scout',
          text: 'YouTube is not answering our server right now. Try again in a few minutes.',
          level: 'fail',
        },
      ],
    },
  ];

  return {
    demo: true,
    now: now.toISOString(),
    stamp: 'demo',
    channels: [{ id: 'demo', title: CHANNEL.title, thumb: null }],
    channel: {
      id: 'demo',
      title: CHANNEL.title,
      thumb: null,
      profile: PROFILE,
      syncedAt: minutesAgo(shift),
      stats: {
        source: 'owner',
        subs: 2_840,
        views: 184_300,
        videos: 23,
        days,
        windows: compareWindows(days, last),
        missing: [],
        traffic: [
          { source: 'SHORTS', views: 14_100 },
          { source: 'RELATED_VIDEO', views: 7_900 },
          { source: 'YT_SEARCH', views: 6_200 },
          { source: 'SUBSCRIBER', views: 3_100 },
          { source: 'EXT_URL', views: 700 },
        ],
        bestTimes: [
          { hour: 18, ratio: 1.9, count: 14 },
          { hour: 21, ratio: 1.6, count: 11 },
        ],
      },
    },
    report: {
      day: isoDay(now),
      brain: 'claude',
      headline: 'Views are up, but slow openings still cost you viewers',
      fell: 'Viewers watch 71% of your Shorts but only 28 to 51% of your long videos.',
      leave: '“The Lift Only Goes Down” loses 13% of its viewers in half a minute, during the building’s history.',
      fix: 'Start the next long video in the middle of the strange event and move the background later.',
      topics: [
        { topic: 'Horror in everyday jobs', why: 'guards, couriers and night shifts lead the niche this month' },
      ],
    },
    items,
    videos,
    finds,
    rivals: [
      { id: 'a', title: 'Sample Channel A', subs: 312_000 },
      { id: 'b', title: 'Sample Channel B', subs: 88_000 },
      { id: 'c', title: 'Sample Channel C', subs: 1_240_000 },
    ],
    memories,
    changes: [
      {
        id: 9,
        action: 'strengthen',
        memoryId: 3,
        text: memories[2]!.text,
        why: '“The Lift” lost viewers during a description, like “The Last Bus” before it',
        undone: false,
        at: minutesAgo(shift - 7),
      },
      {
        id: 8,
        action: 'merge',
        memoryId: 6,
        text: memories[5]!.text,
        why: 'Three separate notes said the same thing',
        undone: false,
        at: minutesAgo(shift - 7),
      },
      {
        id: 7,
        action: 'add',
        memoryId: 8,
        text: memories[7]!.text,
        why: 'You approved two endings that do this and asked for a third',
        undone: false,
        at: minutesAgo(shift - 7),
      },
      {
        id: 6,
        action: 'retire',
        memoryId: null,
        text: 'Longer videos do better on this channel',
        why: 'Four results in a row say otherwise',
        undone: false,
        at: ago(2),
      },
    ],
    waitingEvents: 2,
    record: trackRecord(items),
    comments: [
      {
        id: 'c1',
        videoId: 'demo-2',
        video: 'Room 409 Was Never Built',
        author: 'Sample viewer',
        text: 'The way the numbers skip on the door plates, I rewatched it three times',
        likes: 41,
        reply: 'Three times is one more than the lift operator managed. Glad you caught the plates.',
        at: ago(2),
      },
      {
        id: 'c2',
        videoId: 'demo-1',
        video: 'The Lift Only Goes Down',
        author: 'Sample viewer',
        text: 'who else is taking the stairs from now on',
        likes: 28,
        reply: 'Stairs are safe. Mostly. Count the floors.',
        at: ago(3),
      },
    ],
    messages: [
      { id: 1, role: 'you', text: 'Why did The Lift do worse than Room 409?', sources: [], offer: null, at: ago(1) },
      {
        id: 2,
        role: 'crew',
        text: 'The opening. “Room 409” states the impossible thing in its first sentence and still has 71% of its viewers at 0:30. “The Lift” spends twenty seconds on the building’s history first, and 13% leave right there. The clicks were similar, so it was not the thumbnail.',
        sources: ['m3', 'demo-1', 'demo-2'],
        offer: {
          do: 'remember',
          text: 'History and background may only be told while something is already happening',
          title: '',
          kind: 'long',
        },
        at: ago(1),
      },
    ],
    runs,
    usage: [{ model: 'gemini-3.8-flash', calls: 14, spent: false }],
    approvals: 6,
    companions: [
      {
        id: 1,
        name: 'Studio PC',
        online: true,
        lastSeen: now.toISOString(),
        info: {
          version: '2.0.0',
          platform: 'Windows',
          claude: true,
          ffmpeg: true,
          whisper: true,
          gpu: 'NVIDIA GeForce',
          footage: [
            { name: 'room-409-final.mp4', mb: 412, srt: true },
            { name: 'the-lift-final.mp4', mb: 508, srt: false },
          ],
        },
      },
    ],
    setup: {
      secrets: { google_client_id: true, google_client_secret: true, google_api_key: true, gemini_key: true },
      redirectUri: 'https://your-app.onrender.com/api/youtube/callback',
      publicUrl: 'https://your-app.onrender.com',
      brain: 'auto',
      dailyOn: true,
      dailyHour: 7,
      timeZone: ZONE,
    },
  };
}
