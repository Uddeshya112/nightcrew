import type { Scene } from './schemas.ts';

/** Average pace of a narrated story in Hindi or English. */
export const WORDS_PER_MINUTE = 130;

export interface Shot {
  n: number;
  label: string;
  start: number;
  end: number;
  voice: string;
  visual: string;
  sound: string;
  delivery?: string;
}
export interface Caption {
  from: number;
  to: number;
  text: string;
}

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const tenth = (n: number) => Math.round(n * 10) / 10;

/** When each scene starts and ends. With the length of the real voiceover, the plan stretches to fit it. */
export function shotsOf(scenes: Scene[], seconds?: number | null): Shot[] {
  const total = scenes.reduce((n, s) => n + Math.max(1, words(s.voice)), 0);
  const length = seconds && seconds > 0 ? seconds : (total / WORDS_PER_MINUTE) * 60;
  let before = 0;
  // Rounding the end points and not the lengths keeps the shots touching and the total exact.
  return scenes.map((s, i) => {
    const start = tenth((before / total) * length);
    before += Math.max(1, words(s.voice));
    return {
      n: i + 1,
      label: s.label || `Scene ${i + 1}`,
      start,
      end: tenth((before / total) * length),
      voice: s.voice,
      visual: s.visual,
      sound: s.sound,
      ...(s.delivery && { delivery: s.delivery }),
    };
  });
}

/** Captions of up to five words, sharing each part's time by word length and never crossing a sentence. */
export function captionsFrom<T extends { text: string; seconds: number }>(parts: T[]): (Caption & { part: number })[] {
  const out: (Caption & { part: number })[] = [];
  let at = 0;
  parts.forEach((p, part) => {
    const groups: string[] = [];
    let line: string[] = [];
    for (const w of p.text.split(/\s+/).filter(Boolean)) {
      line.push(w);
      if (line.length === 5 || line.join(' ').length > 24 || /[.!?।,]$/.test(w)) {
        groups.push(line.join(' '));
        line = [];
      }
    }
    if (line.length) groups.push(line.join(' '));
    const total = groups.reduce((n, g) => n + g.length, 0) || 1;
    let t = at;
    for (const g of groups) {
      const to = t + (g.length / total) * p.seconds;
      out.push({ from: t, to, text: g, part });
      t = to;
    }
    at += p.seconds;
  });
  return out;
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');
function srtTime(t: number): string {
  const ms = Math.round(t * 1000);
  return `${pad(Math.floor(ms / 3_600_000))}:${pad(Math.floor(ms / 60_000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
}
export const toSrt = (c: Caption[]) =>
  c.map((x, i) => `${i + 1}\n${srtTime(x.from)} --> ${srtTime(x.to)}\n${x.text}\n`).join('\n');

export interface Chapter {
  at: number;
  title: string;
}
/**
 * Chapters YouTube will accept: at least three, the first at 0:00, each ten seconds or longer.
 * Returns none when the scenes have no names, since “Scene 4” helps nobody.
 */
export function chaptersOf(shots: Shot[]): Chapter[] {
  if (!shots.length || shots.some((s) => s.label === `Scene ${s.n}`)) return [];
  const out: Chapter[] = [];
  const end = shots.at(-1)!.end;
  for (const s of shots) {
    const last = out.at(-1);
    if (last && s.start - last.at < 10) continue;
    if (last && end - s.start < 10) break;
    out.push({ at: last ? Math.floor(s.start) : 0, title: s.label });
  }
  return out.length >= 3 ? out : [];
}

/** "4:12" or "252" to seconds. */
export function readClock(text: string): number | null {
  const parts = text.trim().split(':');
  if (!parts.length || parts.length > 3 || !parts.every((p) => /^\d+(\.\d+)?$/.test(p))) return null;
  const seconds = parts.reduce((n, p) => n * 60 + Number(p), 0);
  return seconds > 0 ? seconds : null;
}
