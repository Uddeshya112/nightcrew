/** A forecast is written down before a video is made and checked against what happened, so the crew learns how far to trust itself. */
export interface Forecast {
  /** Views as a multiple of the channel's usual. */
  low: number;
  high: number;
}
export interface Outcome {
  ratio: number;
  views: number;
  /** Age of the video when it was measured. */
  days: number;
  inside: boolean | null;
}
/** Views settle slowly, so results are read once a video is this old. */
export const MEASURE_AFTER_DAYS = 7;

export function tidyForecast(f: { low: number; high: number } | null | undefined): Forecast | null {
  if (!f || !(f.low > 0) || !(f.high > 0)) return null;
  const [low, high] = [Math.min(f.low, f.high), Math.max(f.low, f.high)];
  if (high > 100) return null;
  return { low: Math.round(low * 10) / 10, high: Math.round(Math.max(high, low * 1.2) * 10) / 10 };
}
export function outcomeOf(
  views: number,
  usual: number | undefined,
  days: number,
  forecast: Forecast | null | undefined,
): Outcome | null {
  if (!usual || days < MEASURE_AFTER_DAYS) return null;
  const ratio = Math.round((views / usual) * 10) / 10;
  return {
    ratio,
    views,
    days: Math.floor(days),
    inside: forecast ? ratio >= forecast.low && ratio <= forecast.high : null,
  };
}

export interface TrackRecord {
  checked: number;
  inside: number;
  /** Which way the misses lean. */
  lean: 'high' | 'low' | 'even';
}
export function trackRecord(results: { forecast?: Forecast | null; outcome?: Outcome | null }[]): TrackRecord {
  const seen = results.flatMap((r) =>
    r.forecast && r.outcome ? [{ f: r.forecast, ratio: r.outcome.ratio, inside: r.outcome.inside }] : [],
  );
  const over = seen.filter((s) => s.ratio < s.f.low).length;
  const under = seen.filter((s) => s.ratio > s.f.high).length;
  return {
    checked: seen.length,
    inside: seen.filter((s) => s.inside).length,
    lean: over > under + 1 ? 'high' : under > over + 1 ? 'low' : 'even',
  };
}
export function describeRecord(r: TrackRecord): string {
  if (!r.checked) return 'none checked yet, so keep the ranges wide';
  const lean = {
    high: ' They have been too hopeful. Lower them.',
    low: ' They have been too careful. Raise them.',
    even: '',
  }[r.lean];
  return `${r.inside} of ${r.checked} landed inside the range.${lean}`;
}
