/** Page names shared by the routes and the client shell. */
export const PAGE_IDS = [
  'today',
  'videos',
  'autopilot',
  'brain',
  'channel',
  'research',
  'comments',
  'shorts',
  'runs',
  'settings',
] as const;
export type Page = (typeof PAGE_IDS)[number];
export interface Place {
  page: Page;
  /** Set on the page of a single video. */
  item?: number;
}
export function placeFrom(segments: string[] | undefined): Place | null {
  const [first, second, ...rest] = segments ?? [];
  if (!first) return { page: 'today' };
  if (rest.length) return null;
  if (first === 'videos' && second) return /^\d{1,9}$/.test(second) ? { page: 'videos', item: Number(second) } : null;
  return second || first === 'today' ? null : (PAGE_IDS.find((p) => p === first) ?? null) && { page: first as Page };
}
