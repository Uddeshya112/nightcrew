import type { Forecast } from './forecast.ts';

/** From idea to published: the stages of a video, its publishing slots, and how far ahead the channel is. */
export const STAGES = {
  decide: { name: 'Decide', about: 'Ideas waiting for your yes or no' },
  write: { name: 'Write', about: 'The crew is writing and checking' },
  make: { name: 'Make', about: 'Voice, visuals, edit and thumbnail' },
  publish: { name: 'Publish', about: 'Finished and waiting for its slot' },
  live: { name: 'Live', about: 'On YouTube, being measured' },
} as const;
export type Stage = keyof typeof STAGES;
export const STAGE_IDS = Object.keys(STAGES) as Stage[];

export const STEPS = {
  voice: { name: 'Voice', todo: 'Record or generate the voiceover', lead: 3 },
  visuals: { name: 'Visuals', todo: 'Make every shot on the shot list', lead: 2 },
  edit: { name: 'Edit', todo: 'Cut picture to voice, add sound and captions', lead: 1 },
  thumbnail: { name: 'Thumbnail', todo: 'Make the thumbnail and check it small', lead: 1 },
} as const;
export type StepId = keyof typeof STEPS;
export const STEP_IDS = Object.keys(STEPS) as StepId[];
export type StepsDone = Partial<Record<StepId, string>>;

export interface WorkItem {
  id: number;
  kind: 'long' | 'short' | 'clip';
  status: 'needs_you' | 'making' | 'ready' | 'done' | 'rejected';
  steps: StepsDone;
  plannedFor: string | null;
  forecast?: Forecast | null;
}
export function stageOf(i: Pick<WorkItem, 'kind' | 'status' | 'steps'>): Stage {
  if (i.status === 'needs_you') return 'decide';
  if (i.status === 'making') return i.kind === 'clip' ? 'make' : 'write';
  if (i.status === 'done') return 'live';
  return i.kind === 'clip' || STEP_IDS.every((s) => i.steps[s]) ? 'publish' : 'make';
}
/** The first thing still to do, or null when it only has to be published. */
export const nextStep = (i: Pick<WorkItem, 'kind' | 'status' | 'steps'>): StepId | null =>
  stageOf(i) === 'make' && i.kind !== 'clip' ? (STEP_IDS.find((s) => !i.steps[s]) ?? null) : null;

const DAY = 86_400_000;
export const dueAt = (step: StepId, publishAt: string) =>
  new Date(Date.parse(publishAt) - STEPS[step].lead * DAY).toISOString();
export function isLate(i: Pick<WorkItem, 'kind' | 'status' | 'steps' | 'plannedFor'>, now = Date.now()): boolean {
  const step = nextStep(i);
  return Boolean(i.plannedFor && step && Date.parse(dueAt(step, i.plannedFor)) < now);
}

// ---- publishing slots

export interface SlotRule {
  /** 0 is Sunday. */
  days: number[];
  /** 24 hour local time, such as 07:00. */
  time: string;
}
export type Cadence = Record<'long' | 'short', SlotRule>;
export const DEFAULT_CADENCE: Cadence = {
  long: { days: [0, 1, 2, 3, 4, 5, 6], time: '07:00' },
  short: { days: [], time: '18:00' },
};
export const slotKind = (kind: WorkItem['kind']) => (kind === 'long' ? 'long' : 'short');

function localDay(at: number, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
}
function offsetAt(at: number, timeZone: string): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(at)
      .map((x) => [x.type, Number(x.value)]),
  ) as Record<string, number>;
  return Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!) - Math.floor(at / 1000) * 1000;
}
/** A local wall-clock time as an instant, right on both sides of a daylight saving change. */
export function zoned(day: string, time: string, timeZone: string): Date {
  const wall = Date.parse(`${day}T${time}:00Z`);
  const guess = wall - offsetAt(wall, timeZone);
  return new Date(wall - offsetAt(guess, timeZone));
}
const nextDay = (day: string, n = 1) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

export interface Slot {
  at: string;
  day: string;
  kind: 'long' | 'short';
}
export function upcomingSlots(cadence: Cadence, timeZone: string, days = 14, now = Date.now()): Slot[] {
  const out: Slot[] = [];
  for (let i = 0, day = localDay(now, timeZone); i < days; i++, day = nextDay(day)) {
    const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
    for (const kind of ['long', 'short'] as const) {
      const rule = cadence[kind];
      if (!rule.days.includes(weekday)) continue;
      const at = zoned(day, rule.time, timeZone);
      if (at.getTime() > now) out.push({ at: at.toISOString(), day, kind });
    }
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

/** The first slot nobody has, leaving time to make the video. Falls back to an earlier one if every later slot is taken. */
export function nextFreeSlot(
  kind: WorkItem['kind'],
  cadence: Cadence,
  timeZone: string,
  taken: string[],
  leadDays = 1,
  now = Date.now(),
): string | null {
  const used = new Set(taken.map((t) => Date.parse(t)));
  const free = upcomingSlots(cadence, timeZone, 60, now).filter(
    (s) => s.kind === slotKind(kind) && !used.has(Date.parse(s.at)),
  );
  return (free.find((s) => Date.parse(s.at) - now >= leadDays * DAY) ?? free[0])?.at ?? null;
}

export interface RunwaySlot extends Slot {
  itemId: number | null;
  state: 'ready' | 'working' | 'empty';
}
export interface Runway {
  slots: RunwaySlot[];
  /** Finished videos in a row from now, before the first gap. */
  ready: number;
  readyUntil: string | null;
  /** The first slot that has nothing finished for it. */
  gap: string | null;
}
/** How long the channel can keep publishing if nobody made another video. */
export function runway(items: WorkItem[], cadence: Cadence, timeZone: string, days = 14, now = Date.now()): Runway {
  const planned = items.filter((i) => i.plannedFor && (i.status === 'ready' || i.status === 'making'));
  const slots = upcomingSlots(cadence, timeZone, days, now).map((s): RunwaySlot => {
    const i = planned.find((p) => Date.parse(p.plannedFor!) === Date.parse(s.at) && slotKind(p.kind) === s.kind);
    return { ...s, itemId: i?.id ?? null, state: !i ? 'empty' : stageOf(i) === 'publish' ? 'ready' : 'working' };
  });
  const firstGap = slots.findIndex((s) => s.state !== 'ready');
  const ready = firstGap === -1 ? slots.length : firstGap;
  return {
    slots,
    ready,
    readyUntil: ready ? slots[ready - 1]!.at : null,
    gap: firstGap === -1 ? null : slots[firstGap]!.at,
  };
}
