import { clock } from './format.ts';
import type { ChannelVoice, VideoPack } from './pack.ts';
import { captionsFrom, chaptersOf, type Shot, shotsOf, toSrt } from './timing.ts';

export interface FileInput {
  channel: ChannelVoice;
  kind: 'long' | 'short';
  title: string;
  pack: VideoPack;
  /** Length of the real voiceover, once there is one. */
  voiceSeconds?: number | null;
}

/** A name that is safe in a folder on Windows, macOS and Linux, in any script. */
export function safeName(title: string): string {
  const name = title
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N}_ -]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60)
    .trim();
  return name || 'video';
}

const cell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
const csv = (rows: (string | number)[][]) => `\uFEFF${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;

export const captionsOfShots = (shots: Shot[]) =>
  captionsFrom(shots.map((s) => ({ text: s.voice, seconds: s.end - s.start })));

/** The image prompt for one shot, with everyone who appears in it described the same way each time. */
export function imagePrompt(
  shot: Shot,
  pack: Pick<VideoPack, 'characters'>,
  channel: Pick<ChannelVoice, 'style'>,
  kind: 'long' | 'short',
): string {
  const scene = `${shot.visual} ${shot.voice}`.toLowerCase();
  const inShot = pack.characters.filter((c) =>
    c.name.split(/[\s,]+/).some((w) => w.length > 2 && scene.includes(w.toLowerCase())),
  );
  return [
    shot.visual || shot.voice,
    ...(inShot.length ? inShot : pack.characters.slice(0, 1)).map((c) => `${c.name}: ${c.look}.`),
    `Style: ${channel.style || 'illustrated 2D animation with cinematic lighting'}.`,
    `${kind === 'short' ? '9:16 vertical' : '16:9 wide'}, no text in the image.`,
  ].join(' ');
}

export function descriptionWithChapters(
  pack: Pick<VideoPack, 'description'>,
  shots: Shot[],
  kind: 'long' | 'short',
): string {
  const chapters = kind === 'long' ? chaptersOf(shots) : [];
  return chapters.length
    ? `${pack.description.trim()}\n\n${chapters.map((c) => `${clock(c.at)} ${c.title}`).join('\n')}`
    : pack.description;
}

/** Everything needed to make and publish one video, as plain files any tool can open. */
export function productionFiles({ channel, kind, title, pack, voiceSeconds }: FileInput): Record<string, string> {
  const shots = shotsOf(pack.scenes, voiceSeconds);
  const length = shots.at(-1)?.end ?? 0;
  return {
    '1 Script.md': `# ${title}\n\n${shots.map((s) => `## ${s.n}. ${s.label} (${clock(s.start)} to ${clock(s.end)})\n\n${s.voice}\n\n- On screen: ${s.visual || 'open'}\n- Sound: ${s.sound || 'none'}`).join('\n\n')}\n${pack.characters.length ? `\n## Characters\n\n${pack.characters.map((c) => `- **${c.name}**: ${c.look}`).join('\n')}\n` : ''}`,
    '2 Voiceover.txt': `${pack.scenes.map((s) => s.voice.trim()).join('\n\n')}\n`,
    '3 Shot list.csv': csv([
      ['Shot', 'Name', 'Start', 'End', 'Seconds', 'On screen', 'Sound', 'Voice'],
      ...shots.map((s) => [
        s.n,
        s.label,
        clock(s.start),
        clock(s.end),
        Math.round((s.end - s.start) * 10) / 10,
        s.visual,
        s.sound,
        s.voice,
      ]),
    ]),
    '4 Image prompts.txt': `${shots.map((s) => `Shot ${s.n}: ${s.label}\n${imagePrompt(s, pack, channel, kind)}`).join('\n\n')}\n`,
    '5 Captions.srt': toSrt(captionsOfShots(shots)),
    '6 Thumbnails.txt': `${pack.thumbnails.map((t, i) => `Option ${i + 1}: ${t.text || 'no text'}\n${t.idea}\nPrompt: ${t.prompt}`).join('\n\n') || 'None written yet'}\n`,
    '7 Upload.txt': `TITLE\n${pack.titles.join('\n')}\n\nDESCRIPTION\n${descriptionWithChapters(pack, shots, kind)}\n\nTAGS\n${pack.tags.join(', ')}\n\nPINNED COMMENT\n${pack.pinned}\n\nBEFORE YOU PUBLISH\n${
      pack.checks
        .filter((c) => !c.ok)
        .map((c) => `- ${c.name}: ${c.note}`)
        .join('\n') || '- Nothing was flagged. Watch it once on a phone.'
    }\n`,
    '8 Prompt for Claude.md': pack.prompt,
    'video.json': `${JSON.stringify({ title, kind, language: channel.language, seconds: length, width: kind === 'short' ? 1080 : 1920, height: kind === 'short' ? 1920 : 1080, fps: 30, shots }, null, 2)}\n`,
  };
}
