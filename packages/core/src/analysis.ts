import { ageInDays } from './format.ts';

/** YouTube counts vertical videos up to three minutes as Shorts. */
export const SHORT_MAX_SECONDS = 180;

export type CurvePoint = [ratio: number, watching: number];
export interface Drop {
  from: number;
  to: number;
  before: number;
  after: number;
  lost: number;
}
export interface VideoFacts {
  id: string;
  title: string;
  channelId: string;
  channelTitle: string;
  publishedAt: string;
  duration: number;
  views: number;
  likes: number;
  comments: number;
  live: boolean;
  privacy: string;
  /** Set when the source says so itself. Otherwise the length decides. */
  short?: boolean;
}
export interface DayRow {
  day: string;
  views: number;
  minutes: number;
  subsGained: number;
  subsLost: number;
}
export interface WindowTotals {
  views: number;
  minutes: number;
  subs: number;
}

export function median(values: number[]): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** ISO 8601 duration ("PT6M40S") to seconds. */
export function isoSeconds(iso: string | undefined): number {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(iso ?? '');
  if (!m) return 0;
  const [d, h, min, s] = m.slice(1).map((x) => Number(x ?? 0)) as [number, number, number, number];
  return d * 86_400 + h * 3600 + min * 60 + s;
}

/**
 * The sharpest falls in an audience retention curve.
 *
 * Every curve declines, fastest at the start, so a raw "biggest loss" always points at the
 * opening seconds. A fall is reported only when it is clearly steeper than the slope of the
 * curve around it, which is what makes it something the creator can act on.
 */
export function findDrops(curve: CurvePoint[], duration: number, top = 3): Drop[] {
  if (curve.length < 20 || !duration) return [];
  const pts = [...curve].sort((a, b) => a[0] - b[0]);
  const win = Math.max(1, Math.round(pts.length * 0.03));
  const falls = pts.slice(0, pts.length - win).map((p, i) => p[1] - pts[i + win]![1]);

  const sharp: { i: number; loss: number; excess: number }[] = [];
  falls.forEach((loss, i) => {
    const near = falls.filter((_, j) => Math.abs(i - j) > win && Math.abs(i - j) <= win * 5);
    const usual = Math.max(median(near), 0);
    if (loss >= 0.02 && loss - usual >= 0.015 && loss >= usual * 1.6) sharp.push({ i, loss, excess: loss - usual });
  });

  const picked: typeof sharp = [];
  for (const s of sharp.sort((a, b) => b.excess - a.excess)) {
    if (picked.every((p) => Math.abs(p.i - s.i) > win * 2)) picked.push(s);
    if (picked.length === top) break;
  }
  const pct = (x: number) => Math.round(x * 1000) / 10;
  return picked
    .sort((a, b) => a.i - b.i)
    .map(({ i, loss }) => ({
      from: Math.round(pts[i]![0] * duration),
      to: Math.round(pts[i + win]![0] * duration),
      before: pct(pts[i]![1]),
      after: pct(pts[i + win]![1]),
      lost: pct(loss),
    }));
}

/** Percent of viewers still watching at a given second, or null when the video is shorter. */
export function watchingAt(curve: CurvePoint[] | null, duration: number, second: number): number | null {
  if (!curve?.length || !duration || second > duration) return null;
  const p = curve.reduce((a, b) => (Math.abs(b[0] * duration - second) < Math.abs(a[0] * duration - second) ? b : a));
  return Math.round(p[1] * 1000) / 10;
}

export const isShort = (v: { duration: number; short?: boolean | null }) =>
  v.short ?? (v.duration > 0 && v.duration <= SHORT_MAX_SECONDS);

export interface Usual {
  short?: number;
  long?: number;
  /** Both kinds together, for a channel too small to judge each on its own. */
  any?: number;
}
/**
 * A channel's usual views: the median, kept apart for Shorts and long videos because they
 * behave like two different channels. Fresh uploads are left out since they are still climbing.
 */
export function usualViews(videos: VideoFacts[], now = Date.now()): Usual {
  const out: Usual = {};
  const settled = videos.filter((v) => !v.live && ageInDays(v.publishedAt, now) >= 4);
  for (const kind of ['short', 'long'] as const) {
    const views = settled.filter((v) => isShort(v) === (kind === 'short')).map((v) => v.views);
    if (views.length >= 4) out[kind] = Math.round(median(views));
  }
  if (settled.length >= 4) out.any = Math.round(median(settled.map((v) => v.views)));
  return out;
}
export const usualFor = (v: { duration: number; short?: boolean | null }, usual: Usual) =>
  (isShort(v) ? usual.short : usual.long) ?? usual.any;

export interface Outlier extends VideoFacts {
  usual: number;
  ratio: number;
}
export function outlier(v: VideoFacts, usual: Usual): Outlier | null {
  const base = usualFor(v, usual);
  if (!base || v.views < 500 || v.live) return null;
  return { ...v, usual: base, ratio: Math.round((v.views / base) * 10) / 10 };
}

export interface TimeSlot {
  hour: number;
  ratio: number;
  count: number;
}
/** Three-hour upload slots ranked by the median result. A slot needs five videos to count. */
export function bestTimes(rows: { publishedAt: string; ratio: number }[], timeZone: string): TimeSlot[] {
  const hourOf = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone });
  const slots = new Map<number, number[]>();
  for (const r of rows) {
    const h = Math.floor(Number(hourOf.format(new Date(r.publishedAt))) / 3) * 3;
    slots.set(h, [...(slots.get(h) ?? []), r.ratio]);
  }
  return [...slots]
    .filter(([, r]) => r.length >= 5)
    .map(([hour, r]) => ({ hour, ratio: Math.round(median(r) * 100) / 100, count: r.length }))
    .sort((a, b) => b.ratio - a.ratio)
    .slice(0, 3);
}

export function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}
export function addDays(day: string, n: number): string {
  return isoDay(new Date(Date.parse(day) + n * 86_400_000));
}

/** Two back-to-back 28 day totals ending on `last`. */
export function compareWindows(days: DayRow[], last: string): { now: WindowTotals; before: WindowTotals } {
  const cut = addDays(last, -27);
  const sum = (rows: DayRow[]): WindowTotals => ({
    views: rows.reduce((t, d) => t + d.views, 0),
    minutes: rows.reduce((t, d) => t + d.minutes, 0),
    subs: rows.reduce((t, d) => t + d.subsGained - d.subsLost, 0),
  });
  return { now: sum(days.filter((d) => d.day >= cut)), before: sum(days.filter((d) => d.day < cut)) };
}

/**
 * The Analytics API has returned click-through rate both as a fraction and as a percentage.
 * No channel has every video under 1%, so the largest value tells which one this is.
 */
export function normaliseRates(rates: (number | null)[]): (number | null)[] {
  const max = Math.max(0, ...rates.map((r) => r ?? 0));
  return max > 0 && max <= 1 ? rates.map((r) => (r == null ? null : r * 100)) : rates;
}
