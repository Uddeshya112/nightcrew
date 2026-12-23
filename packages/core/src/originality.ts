/**
 * The originality engine. A model asked for "something new" goes back to the same village, the same young man
 * and the same twist, so every story leaves a fingerprint and code, not the model, compares the next one with it.
 */
export interface StoryDna {
  setting: string;
  lead: string;
  names: string[];
  conflict: string;
  twist: string;
  opening: string;
}

/** Stories are what repeat. A cooking channel is meant to stay in its kitchen. */
export const tellsStories = (about: string) => /horror|ghost|bhoot|stor(y|ies)|kahani|कहानी|हॉरर|भूत|डरावन/i.test(about);

// Hindi too: a model asked for English often answers in the channel's language.
const FILLER = new Set(
  'एक और या का की के को में पर से है हैं था थी थे वह वो यह ये उस उसकी उसका उसके अपनी अपना अपने पुराना पुरानी पुराने युवा बूढ़ा बूढ़ी नया नई भी तो ही कि जो हुआ हुई रहा रही खुद अचानक साथ वाला वाली वाले a an the of in on at to for from with by and or but is are was were be his her their its he she they who whom which that this as into after before when while not no young old aged middle small big new one some own'.split(
    ' ',
  ),
);
const words = (s: string) =>
  new Set(
    (s.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [])
      .filter((w) => !FILLER.has(w))
      .map((w) => (w.length > 3 ? w.replace(/s$/, '') : w)),
  );
/** Half of the shorter description found in the other: "village" and "a remote village in Bihar" are one place. */
function same(a: string, b: string): boolean {
  const x = words(a);
  const y = words(b);
  const least = Math.min(x.size, y.size);
  return least > 0 && [...x].filter((w) => y.has(w)).length / least >= 0.5;
}

const PARTS = [
  ['setting', 'place'],
  ['lead', 'main character'],
  ['conflict', 'threat'],
  ['twist', 'twist'],
  ['opening', 'way of opening'],
] as const;

/** Why this story is one already told, or nothing when it is new. `past` is newest first. */
export function repeats(dna: StoryDna | undefined, past: StoryDna[]): string[] {
  if (!dna?.setting || !dna.conflict || !dna.twist) return ['it came without its fingerprint'];
  const recent = past.slice(0, 30);
  const found: string[] = PARTS.flatMap(([key, label]) => {
    const old = recent.find((p) => same(dna[key], p[key]));
    return old ? [`the ${label} "${dna[key]}" repeats "${old[key]}"`] : [];
  });
  const used = new Set(recent.flatMap((p) => p.names.map((n) => n.toLowerCase())));
  const names = dna.names.filter((n) => used.has(n.toLowerCase()));
  if (names.length) found.push(`names already used: ${names.join(', ')}`);
  return found;
}

export const describeDna = (past: StoryDna[]) =>
  past
    .slice(0, 30)
    .map(
      (p) =>
        `- place: ${p.setting}; lead: ${p.lead} (${p.names.join(', ')}); threat: ${p.conflict}; twist: ${p.twist}; opening: ${p.opening}`,
    )
    .join('\n');

const RUN = 6;
const spoken = (s: string) => s.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
/** Sentences carried over from an earlier script, found as runs of six words. */
export function recycledLines(script: string, past: string[]): string[] {
  const runs = (w: string[]) => w.slice(RUN - 1).map((_, i) => w.slice(i, i + RUN).join(' '));
  const old = new Set(past.flatMap((p) => runs(spoken(p))));
  const found: string[] = [];
  let next = 0;
  runs(spoken(script)).forEach((run, i) => {
    if (i >= next && old.has(run)) {
      found.push(run);
      next = i + RUN;
    }
  });
  return found.slice(0, 3);
}
