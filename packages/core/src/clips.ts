import type { Segment } from './captions.ts';
import { fitTags } from './pack.ts';
import type { ClipPick } from './schemas.ts';

export const CLIP_MIN_SECONDS = 18;
export const CLIP_MAX_SECONDS = 58;

export interface ClipPlan {
  from: number;
  to: number;
  hook: string;
  title: string;
  description: string;
  tags: string[];
  why: string;
}

/**
 * Turns the model's rough times into cuts: snapped to whole spoken lines so nobody is cut
 * off mid-sentence, within Shorts length, and never overlapping.
 */
export function planClips(picks: ClipPick[], segments: Segment[], max: number): ClipPlan[] {
  const taken: [number, number][] = [];
  const out: ClipPlan[] = [];
  for (const p of picks) {
    const inside = segments.filter((s) => s.end > p.start + 0.3 && s.start < p.end - 0.3);
    while (inside.length && inside.at(-1)!.end - inside[0]!.start > CLIP_MAX_SECONDS) inside.pop();
    if (!inside.length) continue;
    const [first, last] = [inside[0]!.start, inside.at(-1)!.end];
    if (last - first < 8 || taken.some(([a, b]) => first < b && last > a)) continue;
    taken.push([first, last]);
    const nextLine = Math.min(...segments.filter((s) => s.start >= last).map((s) => s.start), last + 0.35);
    out.push({
      from: Math.round(Math.max(0, first - 0.15) * 100) / 100,
      to: Math.round(Math.max(last, nextLine) * 100) / 100,
      hook: p.hook.slice(0, 60),
      title: p.title.slice(0, 100),
      description: p.description.slice(0, 1000),
      tags: fitTags(p.tags),
      why: p.why,
    });
    if (out.length === max) break;
  }
  return out;
}
