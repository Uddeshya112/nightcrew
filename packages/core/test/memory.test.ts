import { describe, expect, it } from 'vitest';
import {
  closest,
  cosine,
  fadedAway,
  holdOf,
  Lexicon,
  type Memory,
  type MemoryEvent,
  MemoryReview,
  MOST_CHANGES_A_NIGHT,
  placeMap,
  planReview,
  recall,
  sameAs,
  startingStrength,
  strengthNow,
  stronger,
  weaker,
} from '../src/index.ts';

const NOW = Date.parse('2026-12-22T06:00:00Z');
const daysAgo = (n: number) => new Date(NOW - n * 86_400_000).toISOString();
let next = 1;
const memory = (text: string, more: Partial<Memory> = {}): Memory => ({
  id: next++,
  kind: 'taste',
  text,
  strength: 0.6,
  confirmedAt: daysAgo(1),
  pinned: false,
  evidence: [],
  uses: 0,
  usedAt: null,
  createdAt: daysAgo(1),
  ...more,
});

describe('strength', () => {
  it('halves over the half-life of its kind, unless it is a rule or pinned', () => {
    expect(strengthNow(memory('x', { strength: 0.8, confirmedAt: daysAgo(120) }), NOW)).toBeCloseTo(0.4);
    expect(strengthNow(memory('x', { kind: 'audience', strength: 0.8, confirmedAt: daysAgo(120) }), NOW)).toBeCloseTo(
      0.2,
    );
    expect(strengthNow(memory('x', { kind: 'rule', strength: 1, confirmedAt: daysAgo(900) }), NOW)).toBe(1);
    expect(strengthNow(memory('x', { pinned: true, strength: 0.7, confirmedAt: daysAgo(900) }), NOW)).toBe(0.7);
  });
  it('never reaches certainty from one event and fades when nothing confirms it', () => {
    expect(stronger(0.35)).toBeLessThan(0.6);
    expect(weaker(0.8)).toBeCloseTo(0.44);
    expect([1, 2, 3, 9].map(startingStrength)).toEqual([0.35, 0.5, 0.65, 0.8].map((n) => expect.closeTo(n)));
    const old = memory('x', { kind: 'insight', strength: 0.5, confirmedAt: daysAgo(200) });
    expect(holdOf(old, NOW)).toBe('fading');
    expect(fadedAway(old, NOW)).toBe(true);
    expect(fadedAway({ ...old, pinned: true }, NOW)).toBe(false);
  });
});

describe('likeness', () => {
  it('sees through word order and endings, in Latin and Devanagari', () => {
    const w = new Lexicon([
      'Fewer jump scares, more silence',
      'Open in the middle of the event',
      'डरावनी कहानियाँ धीमी शुरुआत से हारती हैं',
    ]);
    expect(w.alike('More silence and fewer jump scares', 'Fewer jump scares, more silence')).toBeGreaterThan(0.8);
    expect(w.alike('Fewer jump scares, more silence', 'Open in the middle of the event')).toBeLessThan(0.1);
    expect(w.alike('डरावनी कहानी धीमी शुरुआत', 'डरावनी कहानियाँ धीमी शुरुआत से हारती हैं')).toBeGreaterThan(0.45);
    expect(w.alike('', 'anything')).toBe(0);
  });
  it('compares vectors only when they come from the same model', () => {
    expect(cosine([1, 0], [1, 0])).toBeCloseTo(1);
    expect(cosine([1, 0], [1, 0, 0])).toBeNull();
    expect(cosine(null, [1])).toBeNull();
  });
});

describe('recall', () => {
  const rule = memory('Never split a story into parts', { kind: 'rule', strength: 1 });
  const silence = memory('Fewer jump scares, more silence');
  const openings = memory('Long videos hold viewers when they open inside the event', { kind: 'insight' });
  const thumbs = memory('Thumbnails with one lit window get more clicks', { kind: 'insight' });
  it('always brings the rules and puts what concerns the task first', () => {
    const got = recall([thumbs, silence, rule, openings], 'How should this long video open? Which event starts it?', {
      limit: 2,
      now: NOW,
    }).map((r) => r.memory.id);
    expect(got[0]).toBe(rule.id);
    expect(got[1]).toBe(openings.id);
    expect(got).toHaveLength(3);
  });
  it('passes over a repeat for something new', () => {
    const again = memory('More silence and fewer jump scares, please');
    const got = recall([silence, again, thumbs], 'jump scares and silence', { limit: 2, now: NOW }).map(
      (r) => r.memory.id,
    );
    expect(got).toContain(thumbs.id);
  });
  it('uses meaning when both sides have it', () => {
    const [a, b] = [memory('alpha', { vector: [1, 0, 0] }), memory('beta', { vector: [0, 1, 0] })];
    expect(recall([a, b], 'nothing shared', { vector: [0.1, 0.9, 0], limit: 1, now: NOW })[0]!.memory.id).toBe(b.id);
  });
  it('finds the memory that already says it', () => {
    expect(sameAs('Fewer jump scares and more silence', [openings, silence, thumbs])?.id).toBe(silence.id);
    expect(sameAs('Use a female narrator', [openings, silence, thumbs])).toBeNull();
  });
});

describe('novelty', () => {
  const known = [
    {
      id: '4',
      type: 'item' as const,
      label: 'Berth 47',
      text: 'A girl on a night train at 2:10 finds berth 47 already taken by herself. It opens with the ticket checker counting one passenger too many. The twist: she died on the last trip.',
    },
    {
      id: 'v9',
      type: 'find' as const,
      label: 'The Old Well',
      text: 'A village well answers in the voice of whoever leans over it.',
    },
  ];
  it('names the nearest story and flags a retelling', () => {
    const copy = closest(
      'A girl on the 2:10 night train finds her berth 47 taken by herself, and the ticket checker counts one passenger too many. She died on the last trip.',
      known,
    );
    expect(copy).toMatchObject({ id: '4', tooClose: true });
    const fresh = closest(
      'A tailor sews clothes for people who have not been born yet, and one day the measurements are his own.',
      known,
    );
    expect(fresh!.tooClose).toBe(false);
    expect(fresh!.alike).toBeLessThan(25);
    expect(closest('anything', [])).toBeNull();
  });

  // Where the line between a retelling and a new story runs, without any model. English and Hindi.
  const told = [
    [
      'flat',
      '“The Customer at Flat Zero”: A night courier keeps delivering to an address with no building. It opens at the locked gate. The twist: the orders are his own, sent after the fire.',
    ],
    [
      'lighthouse',
      '“The Lighthouse That Faces Inland”: A new lighthouse keeper finds the lamp facing the village and is told never to turn it back. It opens on the beam sweeping rooftops. The twist: the light marks who will be taken.',
    ],
    [
      'seat',
      '“Nobody Sits in Seat 12”: A night bus conductor may never sell ticket twelve, and a boy boards with it. It opens on the folded ticket roll. The twist: whoever deals with the seat ends up in it.',
    ],
    [
      'nurse',
      '“The Night Nurse Signs Twice”: A night nurse finds a second signature in her own name and patients who were already served. It opens on the ward book. The twist: the narrator is the one who was replaced.',
    ],
    [
      'basement',
      '“बेसमेंट -2: नकलची छाया”: एक गार्ड बेसमेंट में अपनी नकल करती छाया देखता है। कहानी लिफ्ट के -2 पर रुकने से खुलती है। मोड़: नकल अब ऊपर ड्यूटी पर है।',
    ],
  ].map(([id, text]) => ({ id: id!, type: 'item' as const, label: id!, text: text! }));
  it.each([
    ['A night courier delivers food to a gate, but there is no building behind it', 'flat'],
    ['The keeper of a lighthouse sees the beam pointing at the village instead of the sea', 'lighthouse'],
    ['A bus conductor is told never to sell seat twelve. One night a child sits there.', 'seat'],
    ['A nurse sees her own signature twice in the ward register on the night shift', 'nurse'],
    ['एक गार्ड की छाया बेसमेंट में उसकी नकल करती है', 'basement'],
  ])('sends back a retelling: %s', (idea, id) => expect(closest(idea, told)).toMatchObject({ id, tooClose: true }));
  it.each([
    'Every night at 2:00 a repairman turns the town clock back one hour, because the last man who did not was never found.',
    'A guard sees four people on his screen. There are three in the room.',
    'A night watchman at a school hears roll call from the locked classroom, and one name is his daughter’s',
    'A nurse on her last night shift finds the hospital has one floor more than the lift shows',
    'एक चौकीदार को स्कूल की बंद कक्षा से हाज़िरी की आवाज़ आती है',
  ])('lets a new story through: %s', (idea) => expect(closest(idea, told)!.tooClose).toBe(false));
});

describe('nightly review', () => {
  const taste = memory('Fewer jump scares, more silence', { strength: 0.5 });
  const twin = memory('Silence scares more than noise', { strength: 0.4 });
  const rule = memory('Never split a story into parts', { kind: 'rule', strength: 1 });
  const pinned = memory('Use my own voice', { pinned: true });
  const events: MemoryEvent[] = ['e1', 'e2', 'e3'].map((id) => ({
    id,
    text: id,
    evidence: { type: 'video', id: `video-${id}`, note: id },
  }));
  const plan = (changes: unknown[]) =>
    planReview(MemoryReview.parse({ changes }), [taste, twin, rule, pinned], events, NOW);

  it('adds a belief only with a source that exists, firmer with more of them', () => {
    const got = plan([
      {
        action: 'add',
        kind: 'insight',
        text: 'Openings inside the event keep viewers',
        because: ['e1', 'e2', 'made-up'],
        why: 'two videos',
      },
      { action: 'add', kind: 'insight', text: 'Nothing supports this one at all', because: ['e9'] },
      { action: 'add', kind: 'rule', text: 'The crew may not write rules', because: ['e1'] },
    ]);
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ action: 'add', kind: 'insight', strength: 0.5 });
    expect((got[0] as { evidence: unknown[] }).evidence).toHaveLength(2);
  });
  it('strengthens instead of adding the same thing twice', () => {
    expect(
      plan([{ action: 'add', kind: 'taste', text: 'More silence, fewer jump scares', because: ['e1'] }]),
    ).toMatchObject([{ action: 'strengthen', id: taste.id }]);
  });
  it('leaves rules and pinned memories alone and touches each memory once', () => {
    expect(
      plan([
        { action: 'retire', ids: [`m${rule.id}`], why: 'old' },
        { action: 'weaken', ids: [`m${pinned.id}`], because: ['e1'] },
      ]),
    ).toEqual([]);
    expect(
      plan([
        { action: 'weaken', ids: [`m${taste.id}`], because: ['e1'] },
        { action: 'retire', ids: [`m${taste.id}`], why: 'again' },
      ]),
    ).toHaveLength(1);
  });
  it('merges only what is of one kind', () => {
    const got = plan([
      {
        action: 'merge',
        ids: [`m${taste.id}`, String(twin.id)],
        text: 'Silence scares this audience more than noise',
        why: 'same point',
      },
    ]);
    expect(got).toMatchObject([{ action: 'merge', ids: [taste.id, twin.id], kind: 'taste' }]);
    expect(plan([{ action: 'merge', ids: [`m${taste.id}`, `m${rule.id}`], text: 'Not allowed to do this' }])).toEqual(
      [],
    );
  });
  it('stops at a sensible number and survives nonsense', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({
      action: 'add',
      kind: 'insight',
      text: `Belief ${'abcdefghijklmnopqrst'[i]!.repeat(6)} number ${i * 7919}`,
      because: ['e1'],
    }));
    expect(plan(many)).toHaveLength(MOST_CHANGES_A_NIGHT);
    expect(plan([null, 'x', { action: 'dance' }, { action: 'retire', ids: ['m99999'], why: 'x' }])).toEqual([]);
    expect(MemoryReview.parse({}).changes).toEqual([]);
  });
});

describe('map', () => {
  it('puts linked things closer than unlinked ones, the same way every time', () => {
    const nodes = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id, type: 'taste' as const, label: id, size: 1 }));
    const links = [
      { from: 'a', to: 'b' },
      { from: 'c', to: 'd' },
      { from: 'e', to: 'missing' },
    ];
    const at = placeMap(nodes, links);
    const far = (i: number, j: number) => Math.hypot(at[i]!.x - at[j]!.x, at[i]!.y - at[j]!.y);
    expect(far(0, 1)).toBeLessThan(far(0, 3));
    expect(far(2, 3)).toBeLessThan(far(1, 2));
    expect(at.every((p) => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1)).toBe(true);
    expect(placeMap(nodes, links)).toEqual(at);
    expect(placeMap([], [])).toEqual([]);
    expect(placeMap([nodes[0]!], [])[0]).toMatchObject({ x: 0.5, y: 0.5 });
  });
});
