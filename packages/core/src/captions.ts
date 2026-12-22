export type Word = [start: number, end: number, text: string];
export interface Segment {
  start: number;
  end: number;
  text: string;
  words: Word[];
}

/** Reads an .srt file. It has no word timings, so each line's time is shared out by word length. */
export function parseSrt(raw: string): Segment[] {
  const time = (s: string) => {
    const [h, m, sec] = s.replace(',', '.').split(':').map(Number) as [number, number, number];
    return h * 3600 + m * 60 + sec;
  };
  const out: Segment[] = [];
  const body = raw.replace(/^\uFEFF/, '').replace(/\r/g, '');
  for (const m of body.matchAll(
    /(\d+:\d\d:\d\d[,.]\d+)\s*-->\s*(\d+:\d\d:\d\d[,.]\d+)[^\n]*\n([\s\S]*?)(?=\n\s*\n|$(?![\s\S]))/g,
  )) {
    const [start, end] = [time(m[1]!), time(m[2]!)];
    const text = m[3]!
      .replace(/<[^>]+>/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text || end <= start) continue;
    const tokens = text.split(' ');
    const total = tokens.reduce((n, w) => n + w.length + 1, 0);
    let at = start;
    const words = tokens.map((w): Word => {
      const next = at + ((end - start) * (w.length + 1)) / total;
      const word: Word = [round(at), round(next), w];
      at = next;
      return word;
    });
    out.push({ start, end, text, words });
  }
  return out;
}

const round = (n: number) => Math.round(n * 100) / 100;
const stamp = (t: number) => {
  const cs = Math.max(0, Math.round(t * 100));
  const two = (n: number) => String(n).padStart(2, '0');
  return `${Math.floor(cs / 360_000)}:${two(Math.floor(cs / 6000) % 60)}:${two(Math.floor(cs / 100) % 60)}.${two(cs % 100)}`;
};
/** Braces and backslashes are commands in ASS, so they must never come through from spoken text. */
const plain = (s: string) => s.replace(/\\/g, '').replace(/\{/g, '(').replace(/\}/g, ')').replace(/\s+/g, ' ');

/** Captions for one vertical clip: up to three words at a time with the spoken one lit. */
export function buildCaptions(
  segments: Segment[],
  from: number,
  to: number,
  hook: string,
  font = 'Mukta ExtraBold',
): string {
  const lines = [
    '[Script Info]',
    'ScriptType: v4.00+',
    'PlayResX: 1080',
    'PlayResY: 1920',
    'WrapStyle: 0',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding',
    `Style: Cap,${font},92,&H00FFFFFF,&H00FFFFFF,&H00101010,&H80000000,0,0,0,0,100,100,0,0,1,7,2,2,90,90,520,1`,
    `Style: Hook,${font},84,&H002B1610,&H002B1610,&H007AD2FF,&H007AD2FF,0,0,0,0,100,100,0,0,3,22,0,8,110,110,260,1`,
    '',
    '[Events]',
    'Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text',
  ];
  if (hook)
    lines.push(`Dialogue: 1,${stamp(0)},${stamp(Math.min(3.2, to - from))},Hook,,0,0,0,,{\\fad(0,200)}${plain(hook)}`);

  const groups: Word[][] = [];
  for (const w of segments.flatMap((s) => s.words).filter((w) => w[1] > from && w[0] < to)) {
    const g = groups.at(-1);
    const full =
      !g || g.length === 3 || w[0] - g.at(-1)![1] > 0.6 || g.reduce((n, x) => n + x[2].length, w[2].length) > 18;
    if (full) groups.push([w]);
    else g.push(w);
  }
  groups.forEach((g, gi) => {
    const limit = groups[gi + 1]?.[0]?.[0] ?? to;
    g.forEach((w, i) => {
      const start = Math.max(w[0], from) - from;
      const end = (g[i + 1]?.[0] ?? Math.min(w[1] + 0.35, limit, to)) - from;
      if (end - start < 0.02) return;
      const text = g.map((x, k) => (k === i ? `{\\c&H7AD2FF&}${plain(x[2])}{\\c&HFFFFFF&}` : plain(x[2]))).join(' ');
      lines.push(`Dialogue: 0,${stamp(start)},${stamp(end)},Cap,,0,0,0,,${text}`);
    });
  });
  return `${lines.join('\n')}\n`;
}
