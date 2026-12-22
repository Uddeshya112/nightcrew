import { readReply, SYSTEM, UnreadableReply } from '@nightcrew/core';
import type { z } from 'zod';
import { onlineWith, onPc } from './companion.ts';
import { LimitReached, messageOf } from './errors.ts';
import { gemini } from './gemini.ts';
import { preferences, savedSecrets } from './settings.ts';

export type Brain = 'claude' | 'gemini';
export interface Step { (text: string): Promise<void>; beat: () => Promise<void> }

/** Which brains can answer now, best first: Claude Code on the paired PC, then Gemini. */
export async function brains(): Promise<Brain[]> {
  const [pref, keys, claude] = await Promise.all([preferences(), savedSecrets(), onlineWith('claude')]);
  const line: Brain[] = [];
  if (claude && pref.brain === 'auto') line.push('claude');
  if (keys.gemini_key) line.push('gemini');
  if (claude && pref.brain !== 'auto') line.push('claude');
  return line;
}

/** Asks the first brain that works, and moves on to the next when one is out of allowance or offline. */
export async function think<T extends z.ZodType>(prompt: string, schema: T, step: Step): Promise<{ value: z.output<T>; brain: Brain }> {
  const line = await brains();
  if (!line.length) throw new LimitReached('No AI is connected. Start the PC companion or add a Gemini key in Settings.');
  let last: unknown;
  for (const brain of line) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const reply = brain === 'claude' ? (await onPc('think', { system: SYSTEM, prompt }, 15, step.beat)).text : await gemini(prompt);
        return { value: readReply(schema, reply), brain };
      } catch (e) {
        last = e;
        if (!(e instanceof UnreadableReply)) break;
      }
    }
    if (line.at(-1) !== brain) await step(`${brain === 'claude' ? 'Claude' : 'Gemini'} could not do it (${messageOf(last)}) Trying the other one`);
  }
  throw last;
}
