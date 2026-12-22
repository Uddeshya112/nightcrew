import { addDays, buildPack, compareWindows, type CurvePoint, type DayRow, findDrops, isoDay, watchingAt } from '@nightcrew/core';
import type { Video, Workspace } from '@/server/types.ts';

/**
 * The public demo. Every channel, video and number here is invented; the analysis is not:
 * drops, comparisons and checks are computed by the same code the live app uses.
 */
const PROFILE = {
  niche: 'Animated suspense stories', keywords: 'scary story animated, horror animation, true scary stories', rules: '- One continuous story, never split into parts\n- One big twist, planted early\n- No gore', style: '2D illustrated animation, low light, long shadows',
  voice: 'My own voiceover, slow and close', language: 'English' as const, region: 'US', mix: 'both' as const, watch: 3, autopilot: false,
};

function curve(end: number, dips: [number, number][]): CurvePoint[] {
  return Array.from({ length: 100 }, (_, i) => {
    const x = (i + 1) / 100;
    const base = 1 - ((1 - end) * (1 - Math.exp(-3 * x))) / (1 - Math.exp(-3));
    return [x, Math.round(Math.max(0.03, dips.reduce((y, [at, size]) => y - size / (1 + Math.exp(-(x - at) * 160)), base)) * 1e4) / 1e4];
  });
}

export function demoWorkspace(now = new Date()): Workspace {
  const daysAgo = (n: number, hour = 14) => new Date(new Date(now.getTime() - n * 86_400_000).setUTCHours(hour, 0, 0, 0)).toISOString();
  const last = addDays(isoDay(now), -3);
  const wobble = [0, 40, 90, 60, -30, -70, 20];
  const days: DayRow[] = Array.from({ length: 56 }, (_, i) => {
    const launch = [9, 24, 41].reduce((t, d) => t + (i >= d ? 900 * Math.exp(-(i - d) / 2.4) : 0), 0);
    const views = Math.round(520 + i * 7 + wobble[i % 7]! + launch);
    return { day: addDays(last, i - 55), views, minutes: Math.round(views * 2.3), subsGained: Math.round(views / 90), subsLost: Math.round(views / 700) };
  });

  const video = (id: string, title: string, old: number, duration: number, views: number, avgPercent: number, ctr: number, c: CurvePoint[], why?: [string, string, string]): Video => {
    const drops = findDrops(c, duration);
    return {
      id, title, publishedAt: daysAgo(old), duration, privacy: 'public', retention: c, drops, at30: watchingAt(c, duration, 30),
      stats: { views, likes: Math.round(views / 24), comments: Math.round(views / 170), avgPercent, avgSeconds: Math.round((duration * avgPercent) / 100), ctr, impressions: Math.round((views / ctr) * 62), subs: Math.round(views / 130) },
      reasons: why && drops[0] ? [{ at: drops[0].from, scene: why[0], why: why[1], fix: why[2] }] : [],
    };
  };
  const videos = [
    video('demo-1', 'The Lift Only Goes Down', 6, 412, 8_420, 38, 4.1, curve(0.32, [[0.07, 0.13], [0.52, 0.09]]), ['A slow pan across the building while the narrator describes its history', 'The question from the first line is left hanging for twenty seconds', 'Keep the history, but tell it while the lift is already moving']),
    video('demo-2', 'Room 409 Was Never Built', 14, 366, 15_300, 48, 6.3, curve(0.42, [[0.71, 0.08]])),
    video('demo-3', 'She Knocks at 3:33', 21, 48, 41_200, 71, 3.2, curve(0.62, [])),
    video('demo-4', 'The Last Bus Has Four Passengers', 33, 540, 5_110, 28, 2.6, curve(0.24, [[0.05, 0.17], [0.33, 0.07]])),
  ];

  const idea = {
    title: 'The Delivery to Flat Zero', story: 'A night courier gets the same order from a building that burned down years ago. He leaves it at the gate and it is always gone by morning. On the fifth night the name on the order is his own.',
    hook: 'A voice on the phone: “Come on up, the door is open.” The building has no stairs.', why: 'Everyday-place horror is running at up to 8.8x in your niche, and your own viewers leave during slow introductions. This one opens mid-delivery.', minutes: 6, score: 8,
    evidence: [{ id: 'f1', title: 'The Night Guard’s Second Shadow', rival: 'Sample Channel A', ratio: 8.8 }],
  };
  const scenes = [
    { voice: 'The first time I delivered to Flat Zero, I didn’t notice there was no building.', visual: 'A courier’s scooter light on a locked gate. Behind it, only sky.', sound: 'Engine ticking as it cools' },
    { voice: 'The app said I had arrived. The customer said, come on up, the door is open. So I looked up. And there was nothing to go up into.', visual: 'Slow tilt from the gate to an empty lot with a single standing door frame', sound: 'Phone line hiss, then silence' },
    { voice: 'I left the food by the gate, the way you do. In the morning the box was back on my own doorstep. Washed. Folded. With a note that said, thank you, see you tomorrow.', visual: 'Close on a neatly folded paper bag on a doormat at dawn', sound: 'Birds, one distant bell' },
    { voice: 'By the fourth night I knew the order by heart. By the fifth, I knew the name on it too. It was mine.', visual: 'The order screen reflected in his visor; the name resolves letter by letter', sound: 'A single notification chime' },
  ];
  const pack = {
    ...buildPack({
      channel: { title: 'Lantern Tales', ...PROFILE }, kind: 'short', targetMinutes: 0.9,
      script: { title: idea.title, scenes, twist: 'The orders are his own, sent after the fire.', characters: [{ name: 'Arun, the courier', look: 'Late twenties, red jacket with a torn left cuff, white helmet with one long scratch' }] },
      pack: {
        titles: ['The Customer at Flat Zero', 'I Delivered to a Building That Burned Down', 'He Ordered Every Night. I Never Saw a Door.'],
        description: 'The app said I had arrived. There was no building.\nA night courier keeps delivering to an address that should not exist.\n\n#horrorstory #animation #scarystories',
        tags: ['scary story animated', 'horror animation', 'delivery driver horror', 'night shift stories', 'animated scary stories', 'creepypasta', 'suspense story'],
        thumbnails: [{ text: 'NO DOOR', idea: 'One lit door frame standing alone in an empty lot, courier tiny in front of it', prompt: 'Night, an empty lot, a single free-standing door frame glowing warm from within, tiny courier with a red jacket seen from behind, 2D illustration, long shadows, 16:9, no text' }],
        pinned: 'Would you have gone back on the fifth night?',
      },
      verdict: {
        checks: [
          { name: 'hook', ok: true, note: 'The missing building lands in the first sentence' }, { name: 'pace', ok: true, note: 'Every scene adds a fact' }, { name: 'twist', ok: true, note: 'The returned box plants it in scene 3' },
          { name: 'original', ok: true, note: 'Shares a setting with one studied video, not its plot' }, { name: 'title_true', ok: false, note: 'Title 3 promises every night, the story covers five' }, { name: 'safe', ok: true, note: 'No gore or real people' },
        ],
        verdict: 'Ready to make. Drop the third title.',
      },
    }),
    brain: 'claude',
  };
  const item = { pack: null, clip: null, plannedFor: null, videoId: null, error: null, result: null, updatedAt: daysAgo(0) };

  return {
    demo: true,
    stamp: 'demo',
    channels: [{ id: 'demo', title: 'Lantern Tales', thumb: null }],
    channel: {
      id: 'demo', title: 'Lantern Tales', profile: PROFILE, syncedAt: new Date(now.getTime() - 3 * 3_600_000).toISOString(),
      stats: {
        subs: 2_840, views: 184_300, videos: 23, days, windows: compareWindows(days, last), missing: [],
        traffic: [{ source: 'SHORTS', views: 14_100 }, { source: 'RELATED_VIDEO', views: 7_900 }, { source: 'YT_SEARCH', views: 6_200 }, { source: 'SUBSCRIBER', views: 3_100 }, { source: 'EXT_URL', views: 700 }],
        bestTimes: [{ hour: 18, ratio: 1.9, count: 14 }, { hour: 21, ratio: 1.6, count: 11 }],
      },
    },
    report: {
      day: isoDay(now), brain: 'claude', headline: 'Views are up, but slow openings are costing you viewers.', fell: 'Viewers watch 71% of your Shorts but only 28 to 48% of your long videos.',
      leave: '“The Lift Only Goes Down” loses 16% of viewers in the first half minute, during the building’s history.', fix: 'Open the next long video in the middle of the strange event and move the background later.',
      topics: [{ topic: 'Horror in everyday places', why: 'lifts, deliveries and night shifts lead the niche this month' }],
    },
    items: [
      { ...item, id: 1, kind: 'long', status: 'needs_you', title: idea.title, idea },
      { ...item, id: 2, kind: 'short', status: 'needs_you', title: 'Camera Four', idea: { title: 'Camera Four', story: 'A guard sees four people on his screen. There are three in the room.', hook: '“Look at camera four. Now turn around.”', why: 'Shorts bring you the most new viewers.', minutes: 0.8, score: 7, evidence: [{ id: 'f3', title: 'Someone Else Was in the Lift', rival: 'Sample Channel C', ratio: 4.2 }] } },
      { ...item, id: 3, kind: 'long', status: 'making', title: 'The Town That Sets Its Clocks Back', idea: { title: 'The Town That Sets Its Clocks Back' } },
      { ...item, id: 4, kind: 'short', status: 'ready', title: 'The Customer at Flat Zero', idea: { ...idea, minutes: 0.9 }, pack },
      { ...item, id: 5, kind: 'long', status: 'done', title: 'Room 409 Was Never Built', idea: {}, videoId: 'demo-2', result: { views: 15_300, avgPercent: 48 } },
    ],
    videos,
    finds: [
      { id: 'f1', rivalId: 'a', rival: 'Sample Channel A', title: 'The Night Guard’s Second Shadow', views: 184_000, usual: 21_000, ratio: 8.8, publishedAt: daysAgo(4), duration: 640, notes: { hook: 'The shadow moves before he does, in the first four seconds, with no narration', structure: 'A new clue about every 35 seconds; the room gets smaller each time', style: 'Quiet voice, long silences, one warm light source', why: 'It starts from an ordinary job that viewers know', demand: 'Fear inside everyday routines', avoid: 'The guard, the shadow and the warehouse plot' } },
      { id: 'f2', rivalId: 'b', rival: 'Sample Channel B', title: 'Never Take the Night Shift', views: 96_000, usual: 18_500, ratio: 5.2, publishedAt: daysAgo(7), duration: 512, notes: null },
      { id: 'f3', rivalId: 'c', rival: 'Sample Channel C', title: 'Someone Else Was in the Lift', views: 410_000, usual: 98_000, ratio: 4.2, publishedAt: daysAgo(9), duration: 52, notes: null },
      { id: 'f4', rivalId: 'a', rival: 'Sample Channel A', title: 'The Old Phone Rang', views: 61_000, usual: 21_000, ratio: 2.9, publishedAt: daysAgo(15), duration: 585, notes: null },
    ],
    rivals: [{ id: 'a', title: 'Sample Channel A', subs: 312_000 }, { id: 'b', title: 'Sample Channel B', subs: 88_000 }, { id: 'c', title: 'Sample Channel C', subs: 1_240_000 }],
    lessons: [
      { id: 3, text: 'Did not like “Haunted Doll Returns”: seen it a hundred times', source: 'rejection' }, { id: 2, text: 'Asked to change “Room 409”: hide the twist better in scene 2', source: 'change' }, { id: 1, text: 'Fewer jump scares, more silence', source: 'you' },
    ],
    comments: [
      { id: 'c1', videoId: 'demo-2', video: 'Room 409 Was Never Built', author: 'Sample viewer', text: 'The way the numbers skip on the door plates, I rewatched it three times', likes: 41, reply: 'Three times is one more than the lift operator managed. Glad you caught the plates.', at: daysAgo(2) },
      { id: 'c2', videoId: 'demo-1', video: 'The Lift Only Goes Down', author: 'Sample viewer', text: 'who else is taking the stairs from now on', likes: 28, reply: 'Stairs are safe. Mostly. Count the floors.', at: daysAgo(3) },
    ],
    jobs: [{ id: 1, kind: 'pack', crew: 'penn', status: 'running', step: 'Writing the script for “The Town That Sets Its Clocks Back”', error: null }],
    approvals: 6,
    companions: [{ id: 1, name: 'Studio PC', online: true, lastSeen: now.toISOString(), info: { version: '1.0.0', platform: 'Windows', claude: true, ffmpeg: true, whisper: true, gpu: 'NVIDIA GeForce', footage: [{ name: 'room-409-final.mp4', mb: 412, srt: true }, { name: 'the-lift-final.mp4', mb: 508, srt: false }] } }],
    setup: { secrets: { google_client_id: true, google_client_secret: true, google_api_key: true, gemini_key: true }, redirectUri: 'https://your-app.onrender.com/api/youtube/callback', publicUrl: 'https://your-app.onrender.com', brain: 'auto', dailyOn: true, dailyHour: 7, timeZone: 'America/New_York' },
  };
}
