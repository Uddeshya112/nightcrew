import type { z } from 'zod';
import type { Closest } from './memory.ts';
import { CHECKS, type Package, type Scene, type Script, type Verdict } from './schemas.ts';
import { WORDS_PER_MINUTE } from './timing.ts';

export interface Check {
  name: string;
  ok: boolean;
  note: string;
}
export interface VideoPack {
  scenes: Scene[];
  characters: Script['characters'];
  twist: string;
  titles: string[];
  description: string;
  tags: string[];
  thumbnails: Package['thumbnails'];
  pinned: string;
  checks: Check[];
  verdict: string;
  minutes: number;
  prompt: string;
  /** What identifies the story, for comparing later ones with it. */
  story: string;
  closest: Closest | null;
}

export const spokenMinutes = (scenes: Scene[]) =>
  Math.round((scenes.reduce((n, s) => n + s.voice.split(/\s+/).filter(Boolean).length, 0) / WORDS_PER_MINUTE) * 10) /
  10;

export function scriptText(scenes: Scene[]): string {
  return scenes
    .map(
      (s, i) =>
        `[Scene ${i + 1}${s.label ? `: ${s.label}` : ''}]\n${s.voice}\n(Visual: ${s.visual || 'open'} | Sound: ${s.sound || 'none'}${s.delivery ? ` | Delivery: ${s.delivery}` : ''})`,
    )
    .join('\n\n');
}

/** YouTube allows 500 characters of tags, counting the quotes it adds around tags with spaces. */
export function fitTags(tags: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  let used = 0;
  for (const raw of tags) {
    const tag = raw.replace(/[<>,"]/g, '').trim();
    const cost = tag.length + (tag.includes(' ') ? 2 : 0) + 1;
    if (!tag || seen.has(tag.toLowerCase()) || used + cost > 500) continue;
    seen.add(tag.toLowerCase());
    out.push(tag);
    used += cost;
  }
  return out;
}

/** Checks that need no opinion, so they are never left to a model. */
export function measuredChecks(
  titles: string[],
  scenes: Scene[],
  targetMinutes: number,
  near: Closest | null = null,
): Check[] {
  const long = titles.filter((t) => t.length > 70).length;
  const got = spokenMinutes(scenes);
  return [
    {
      name: 'Titles fit on a phone',
      ok: !long,
      note: long ? `${long} of ${titles.length} are over 70 characters and will be cut off` : 'All under 70 characters',
    },
    {
      name: 'Script length',
      ok: got >= targetMinutes * 0.65 && got <= targetMinutes * 1.5,
      note: `About ${got} min spoken, aimed for ${targetMinutes}`,
    },
    ...(near
      ? [
          {
            name: 'Unlike anything before',
            ok: !near.tooClose,
            note: `Closest is “${near.label}”, ${near.alike}% alike`,
          },
        ]
      : []),
  ];
}

export interface ChannelVoice {
  title: string;
  niche: string;
  language: string;
  rules: string;
  style: string;
  voice: string;
}

/** The single prompt that hands the finished plan to Claude to produce the video. */
export function productionPrompt(
  channel: ChannelVoice,
  kind: 'short' | 'long',
  script: Script,
  minutes: number,
): string {
  const characters = script.characters.map((c) => `- ${c.name}: ${c.look}`).join('\n') || '- No recurring characters';
  return `Make this video for my YouTube channel "${channel.title}".

FORMAT
- ${kind === 'short' ? 'YouTube Short, 9:16, 1080x1920, under 60 seconds' : 'Long video, 16:9, 1920x1080'}, about ${minutes} minutes, 30 fps
- Look: ${channel.style || 'illustrated 2D animation with cinematic lighting'}
- Voice: ${channel.voice || 'I will give you my own voiceover file; time everything to it'}
- Captions in ${channel.language}, large and readable on a phone

MY RULES
${channel.rules || '- Story and visuals must be original'}

CHARACTERS (identical in every scene)
${characters}

SCENES
${scriptText(script.scenes)}

HOW TO WORK
1. First show me stills of the characters and three key scenes, and wait for my approval.
2. Then build the video scene by scene.
3. Before you finish, look at one frame from every scene and check that characters match, captions are readable and picture follows voice.
`;
}

export function buildPack(input: {
  channel: ChannelVoice;
  kind: 'short' | 'long';
  targetMinutes: number;
  script: Script;
  pack: Package;
  verdict: z.output<typeof Verdict>;
  closest?: Closest | null;
  /** Lines carried over from earlier scripts; left out when there is no earlier script. */
  recycled?: string[];
}): VideoPack {
  const { script, pack, verdict, closest = null } = input;
  const minutes = spokenMinutes(script.scenes);
  return {
    scenes: script.scenes,
    characters: script.characters,
    twist: script.twist,
    titles: pack.titles.map((t) => t.slice(0, 100)),
    description: pack.description.slice(0, 4900),
    tags: fitTags(pack.tags),
    thumbnails: pack.thumbnails,
    pinned: pack.pinned,
    checks: [
      ...measuredChecks(pack.titles, script.scenes, input.targetMinutes, closest),
      ...(input.recycled
        ? [
            {
              name: 'No reused lines',
              ok: !input.recycled.length,
              note: input.recycled.length
                ? `Also in an earlier script: “${input.recycled.join('”, “')}”`
                : 'Every line is new',
            },
          ]
        : []),
      ...verdict.checks.map((c) => ({ name: CHECKS[c.name], ok: c.ok, note: c.note })),
    ],
    verdict: verdict.verdict,
    minutes,
    prompt: productionPrompt(input.channel, input.kind, script, minutes),
    story: verdict.story,
    closest,
  };
}
