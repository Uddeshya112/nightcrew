/** Page names shared by the routes and the client shell. */
export const PAGE_IDS = ['board', 'channel', 'research', 'shorts', 'inbox', 'memory', 'settings'] as const;
export function pageFrom(segments: string[] | undefined): (typeof PAGE_IDS)[number] | null {
  if (!segments?.length) return 'board';
  return segments.length === 1 ? (PAGE_IDS.find((p) => p === segments[0]) ?? null) : null;
}
