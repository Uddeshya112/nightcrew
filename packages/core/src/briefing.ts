import { type Drop, isShort, type Usual, type WindowTotals } from './analysis.ts';
import { clock, count, percent } from './format.ts';

export interface BriefVideo {
  title: string;
  short?: boolean;
  duration: number;
  views: number;
  ageDays: number;
  ratio: number | null;
  at30: number | null;
  ctr: number | null;
  drops: Drop[];
}
export interface Briefing {
  headline: string;
  fell: string;
  leave: string;
  fix: string;
  topics: { topic: string; why: string }[];
}
const cut = (s: string, n = 58) => {
  const t = s.replace(/\s*[|#].*$/u, '').trim() || s.trim();
  return [...t].length > n
    ? `${[...t]
        .slice(0, n - 1)
        .join('')
        .trim()}…`
    : t;
};

/**
 * The morning report without any AI: only what the numbers say. It is what the owner gets when no model
 * is connected or the free allowance has run out, so a shift never ends with nothing.
 */
export function measuredBriefing(p: {
  videos: BriefVideo[];
  usual: Usual;
  windows: { now: WindowTotals; before: WindowTotals } | null;
  finds: { title: string; rival: string; ratio: number }[];
  /** True when only public numbers are connected. */
  publicOnly: boolean;
}): Briefing {
  const settled = p.videos.filter((v) => v.ageDays >= 3 && v.ratio != null).slice(0, 12);
  const best = [...settled].sort((a, b) => b.ratio! - a.ratio!)[0];
  const worst = [...settled].sort((a, b) => a.ratio! - b.ratio!)[0];
  const w = p.windows;
  const change = w?.before.views ? Math.round(((w.now.views - w.before.views) / w.before.views) * 100) : null;
  const usual = p.usual.long ?? p.usual.short ?? p.usual.any;

  let headline = 'Your channel has been read. There is too little history to compare yet.';
  if (change != null && Math.abs(change) >= 10)
    headline = `Views are ${change > 0 ? 'up' : 'down'} ${Math.abs(change)}% on the 28 days before.`;
  else if (best && best.ratio! >= 1.5) headline = `“${cut(best.title)}” got ${best.ratio}x your usual views.`;
  else if (usual) headline = `A typical video of yours gets about ${count(usual)} views.`;

  const fell =
    worst && best && worst !== best && worst.ratio! < 0.7
      ? `“${cut(worst.title)}” is the weakest of your last ${settled.length} settled uploads, at ${worst.ratio}x your usual.`
      : best && best.ratio! >= 1.5
        ? `“${cut(best.title)}” leads your recent uploads with ${count(best.views)} views.`
        : 'Nothing stands out from the last uploads, up or down.';

  const open = p.videos.filter((v) => v.at30 != null && !isShort(v)).slice(0, 6);
  const at30 = open.length ? open.reduce((n, v) => n + v.at30!, 0) / open.length : null;
  const sharpest = p.videos.flatMap((v) => v.drops.map((d) => ({ v, d }))).sort((a, b) => b.d.lost - a.d.lost)[0];
  const leave = sharpest
    ? `The sharpest fall is in “${cut(sharpest.v.title)}” at ${clock(sharpest.d.from)}, where ${percent(sharpest.d.lost)} of viewers leave.`
    : p.publicOnly
      ? 'YouTube shows this only to the channel’s owner. Connect it in Settings to see the second viewers leave.'
      : 'No single moment stands out in the videos with enough views.';

  const clicks = p.videos.filter((v) => v.ctr != null && !isShort(v)).slice(0, 6);
  const ctr = clicks.length ? clicks.reduce((n, v) => n + v.ctr!, 0) / clicks.length : null;
  const quiet = p.videos[0]?.ageDays ?? 0;
  let fix = 'Add channels to watch on the Research page, so there is something to compare with.';
  if (at30 != null && at30 < 55)
    fix = `Rebuild the first 30 seconds. On average only ${percent(at30)} are still watching at 0:30.`;
  else if (ctr != null && ctr < 3)
    fix = `Work on titles and thumbnails. ${percent(ctr)} of the people who see them click.`;
  else if (quiet >= 7) fix = `Publish again. Your last upload was ${Math.floor(quiet)} days ago.`;
  else if (best && best.ratio! >= 1.5)
    fix = `Make the next one with the same kind of promise as “${cut(best.title)}”. It is your clearest signal so far.`;

  return {
    headline,
    fell,
    leave,
    fix,
    topics: p.finds.slice(0, 2).map((f) => ({ topic: cut(f.title), why: `${f.ratio}x the usual of ${f.rival}` })),
  };
}
