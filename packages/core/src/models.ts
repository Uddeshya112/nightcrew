export interface ModelInfo {
  name: string;
  supportedGenerationMethods?: string[];
}
interface Version {
  name: string;
  major: number;
  minor: number;
}
const newestFirst = (a: Version, b: Version) => b.major - a.major || b.minor - a.minor;

function matching(models: ModelInfo[], pattern: RegExp, method: string): Version[] {
  return models
    .flatMap((m) => {
      const v = pattern.exec(m.name);
      return v && m.supportedGenerationMethods?.includes(method)
        ? [{ name: v[1]!, major: Number(v[2] ?? 0), minor: Number(v[3] ?? 0) }]
        : [];
    })
    .sort(newestFirst);
}

/**
 * The models to write with, best first. The newest stable Flash leads, so nothing breaks when an old model is
 * retired. The free allowance is counted per model, so the others are a second and third helping.
 */
export function flashModels(models: ModelInfo[]): string[] {
  const full = matching(models, /^models\/(gemini-(\d+)(?:\.(\d+))?-flash)$/, 'generateContent').map((m) => m.name);
  const lite = matching(models, /^models\/(gemini-(\d+)(?:\.(\d+))?-flash-lite)$/, 'generateContent').map(
    (m) => m.name,
  );
  return [full[0], full[1], lite[0], full[2]].filter((m): m is string => Boolean(m));
}
/**
 * The models to watch videos with. The light ones have a far larger free allowance, which leaves the better
 * models for the ideas and scripts. The others are used only by a key that has no light model.
 */
export function watchModels(models: ModelInfo[]): string[] {
  const lite = matching(models, /^models\/(gemini-(\d+)(?:\.(\d+))?-flash-lite)$/, 'generateContent').map(
    (m) => m.name,
  );
  return lite.length ? lite.slice(0, 2) : flashModels(models);
}

/** How many videos one run watches at most. */
export const STUDY_SHORTS = 50;
export const STUDY_LONG = 15;

/**
 * Seconds from the start of one video to the start of the next. The free allowance also counts words per
 * minute, and a watched second is about a hundred of them, so long videos need more room.
 */
export const studyGap = (duration: number) => Math.max(5, Math.ceil((duration || 600) * 0.03));

/** The newest stable model that turns text into numbers for comparing meaning. */
export function embeddingModel(models: ModelInfo[]): string | undefined {
  return matching(models, /^models\/(gemini-embedding-(\d+)(?:\.(\d+))?)$/, 'embedContent')[0]?.name;
}
/** Kept for the Studio, which asks one model from the browser. */
export const newestFlash = (models: ModelInfo[]) => flashModels(models)[0];

/** Vectors are cut to this many numbers. These models put the most telling ones first, so little is lost. */
export const VECTOR_SIZE = 768;
export function shortVector(values: number[]): number[] {
  const v = values.slice(0, VECTOR_SIZE);
  const size = Math.hypot(...v) || 1;
  return v.map((x) => Math.round((x / size) * 1e6) / 1e6);
}

export type Busy = { kind: 'day' } | { kind: 'wait'; seconds: number };
/**
 * Why Gemini answered 429. A spent daily allowance is over until midnight Pacific time. A limit per minute, or
 * a busy service that gives no reason at all, only needs patience.
 */
export function readBusy(body: string): Busy {
  let details: { violations?: { quotaId?: string }[]; retryDelay?: string }[] = [];
  try {
    details = (JSON.parse(body) as { error?: { details?: typeof details } }).error?.details ?? [];
  } catch {
    /* not JSON, treated as a busy service */
  }
  if (details.some((d) => d.violations?.some((v) => /PerDay/i.test(v.quotaId ?? '')))) return { kind: 'day' };
  const delay = Number.parseFloat(details.find((d) => d.retryDelay)?.retryDelay ?? '');
  return { kind: 'wait', seconds: Math.min(90, Math.max(2, Number.isFinite(delay) ? Math.ceil(delay) + 1 : 15)) };
}

/** Google counts the free allowance per day in Pacific time. */
export function allowanceReturns(now = Date.now()): Date {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles',
      hourCycle: 'h23',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(now)
      .map((p) => [p.type, Number(p.value)]),
  ) as Record<string, number>;
  const passed = (parts.hour! * 3600 + parts.minute! * 60 + parts.second!) * 1000;
  return new Date(Math.floor(now / 1000) * 1000 - passed + 86_400_000 + 5 * 60_000);
}
