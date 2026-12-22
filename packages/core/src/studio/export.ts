import { type Brief, type StudioResult } from './compile.ts';

const pad = (n: number, w = 2) => String(n).padStart(w, '0');
const srtTime = (t: number) => { const ms = Math.round(t * 1000); return `${pad(Math.floor(ms / 3_600_000))}:${pad(Math.floor(ms / 60_000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`; };

export interface Caption { from: number; to: number; text: string; beat: number }
/** Captions of up to five words, sharing each beat's time by word length. */
export function captionsOf(r: StudioResult): Caption[] {
  const out: Caption[] = [];
  let at = 0;
  r.beats.forEach((b, beat) => {
    const tokens = (b.voice || b.name).split(/\s+/).filter(Boolean);
    const groups: string[] = [];
    let line: string[] = [];
    for (const w of tokens) {
      line.push(w);
      if (line.length === 5 || line.join(' ').length > 24 || /[.!?।,]$/.test(w)) { groups.push(line.join(' ')); line = []; }
    }
    if (line.length) groups.push(line.join(' '));
    const total = groups.reduce((n, g) => n + g.length, 0) || 1;
    let t = at;
    for (const g of groups) { const to = t + (g.length / total) * b.seconds; out.push({ from: t, to, text: g, beat }); t = to; }
    at += b.seconds;
  });
  return out;
}
export const toSrt = (c: Caption[]) => c.map((x, i) => `${i + 1}\n${srtTime(x.from)} --> ${srtTime(x.to)}\n${x.text}\n`).join('\n');

const MIX = '[1:a]aresample=48000[v];[2:a]aresample=48000,volume=-18dB[m];[v][m]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1:LRA=11[a]';
export function masterCommands(): { keep: string; burn: string } {
  const inputs = 'ffmpeg -i picture.mp4 -i voice.wav -i music.wav';
  const audio = '-c:a aac -b:a 320k -ar 48000 -movflags +faststart';
  return {
    keep: `${inputs} -filter_complex "${MIX}" -map 0:v -map "[a]" -c:v copy ${audio} final.mp4`,
    burn: `${inputs} -filter_complex "[0:v]subtitles=captions.srt[p];${MIX}" -map "[p]" -map "[a]" -c:v libx264 -crf 17 -preset slow -pix_fmt yuv420p ${audio} final-captions.mp4`,
  };
}

export function postDetails(r: StudioResult): string {
  return [
    ...(r.variants.length ? r.variants : [{ title: r.title, text: '', idea: '', prompt: '' }]).map((v, i) => `TITLE ${i + 1}\n${v.title}${v.text ? `\nThumbnail text: ${v.text}` : ''}${v.idea ? `\nTests: ${v.idea}` : ''}`),
    `DESCRIPTION\n${r.description || '(not written yet)'}`, `TAGS\n${r.tags.join(', ') || '(not written yet)'}`, `PINNED COMMENT\n${r.pinned || '(not written yet)'}`,
    `BEFORE YOU PUBLISH\n${r.findings.filter((f) => !f.ok).map((f) => `- ${f.name}: ${f.note}`).join('\n') || '- Nothing flagged. Watch it once more on a phone.'}`,
  ].join('\n\n') + '\n';
}

/** Everything a renderer needs to build the approved version at full size. */
export function productionJson(b: Brief, r: StudioResult): string {
  let at = 0;
  return JSON.stringify({
    title: r.title, language: b.language, width: b.format === 'short' ? 1080 : 1920, height: b.format === 'short' ? 1920 : 1080, fps: 30,
    seconds: r.beats.reduce((n, x) => n + x.seconds, 0), audio: { loudness: -14, truePeak: -1 },
    beats: r.beats.map((x, i) => { const start = Math.round(at * 100) / 100; at += x.seconds; return { id: `b${pad(i + 1)}`, start, ...x }; }),
  }, null, 2);
}

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = TABLE[(c ^ x) & 255]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
/** A plain uncompressed zip, enough for a handful of text files. */
export function zipText(files: Record<string, string>): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const index: Uint8Array[] = [];
  let offset = 0;
  const head = (size: number, fields: [number, number, 2 | 4][]) => { const v = new DataView(new ArrayBuffer(size)); for (const [at, n, w] of fields) w === 2 ? v.setUint16(at, n, true) : v.setUint32(at, n, true); return new Uint8Array(v.buffer); };
  for (const [name, text] of Object.entries(files)) {
    const n = enc.encode(name), d = enc.encode(text), sum = crc(d);
    // 0x0800 marks file names as UTF-8. 0x5a21 is 1 January 2025: the date is fixed so equal input gives equal bytes.
    const local = head(30, [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [12, 0x5a21, 2], [14, sum, 4], [18, d.length, 4], [22, d.length, 4], [26, n.length, 2]]);
    index.push(head(46, [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [14, 0x5a21, 2], [16, sum, 4], [20, d.length, 4], [24, d.length, 4], [28, n.length, 2], [42, offset, 4]]), n);
    parts.push(local, n, d);
    offset += local.length + n.length + d.length;
  }
  const size = index.reduce((t, x) => t + x.length, 0), count = Object.keys(files).length;
  const all = [...parts, ...index, head(22, [[0, 0x06054b50, 4], [8, count, 2], [10, count, 2], [12, size, 4], [16, offset, 4]])];
  const out = new Uint8Array(all.reduce((t, x) => t + x.length, 0));
  let at = 0;
  for (const x of all) { out.set(x, at); at += x.length; }
  return out;
}
