import { readReply, SYSTEM, UnreadableReply } from '@nightcrew/core';
import type { z } from 'zod';
import { onlineWith, onPc } from './companion.ts';
import { LimitReached, messageOf, UserError } from './errors.ts';
import { gemini } from './gemini.ts';
import type { Step } from './queue.ts';
import { preferences, savedSecrets } from './settings.ts';

export type Brain = 'claude' | 'gemini' | 'local';
const NAMES: Record<Brain, string> = { claude: 'Claude', gemini: 'Gemini', local: 'The local model' };

/** Which brains can answer now, best first: Claude Code on the paired PC, then Gemini, then a local model. */
export async function brains(): Promise<Brain[]> {
  const [pref, keys, claude, local] = await Promise.all([
    preferences(),
    savedSecrets(),
    onlineWith('claude'),
    onlineWith('local'),
  ]);
  const line: Brain[] = [];
  if (claude && pref.brain === 'auto') line.push('claude');
  if (keys.gemini_key) line.push('gemini');
  if (claude && pref.brain !== 'auto') line.push('claude');
  if (local) line.push('local'); // never runs out, so it catches whatever the others cannot
  return line;
}

/** Asks the first brain that works, and moves on to the next when one is out of allowance or offline. */
export async function think<T extends z.ZodType>(
  prompt: string,
  schema: T,
  step: Step,
): Promise<{ value: z.output<T>; brain: Brain }> {
  const line = await brains();
  if (!line.length)
    throw new LimitReached(
      'No AI is connected yet. Add a free Gemini key, or start the companion on a PC with Ollama or Claude Code.',
      'no-brain',
    );
  const errors: unknown[] = [];
  for (const brain of line) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const reply =
          brain === 'gemini'
            ? await gemini(prompt)
            : (await onPc('think', { system: SYSTEM, prompt, with: brain }, 15, step.beat)).text;
        return { value: readReply(schema, reply), brain };
      } catch (e) {
        errors[line.indexOf(brain)] = e;
        if (!(e instanceof UnreadableReply)) break;
      }
    }
    if (line.at(-1) !== brain)
      await step.skip(`${NAMES[brain]} could not do it: ${messageOf(errors.at(-1))} Trying the other one`);
  }
  // Prefer the reason that says when to come back over one that only says what broke.
  throw (
    errors.find((e) => e instanceof LimitReached && e.until) ??
    errors.find((e) => e instanceof UserError && e.code === 'offline') ??
    errors.at(-1)
  );
}
