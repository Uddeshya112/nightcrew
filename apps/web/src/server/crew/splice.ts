import { buildCaptions, ClipPicks, clipPrompt, planClips } from '@nightcrew/core';
import { companions, onPc } from '../companion.ts';
import { db, json } from '../db.ts';
import { UserError } from '../errors.ts';
import type { Step } from '../queue.ts';
import { think } from '../think.ts';
import type { ItemClip } from '../types.ts';
import { about, loadChannel } from './context.ts';

const SPEECH_CODES: Record<string, string> = { Hindi: 'hi', Hinglish: 'hi', English: 'en' };

/** Cuts Shorts from a long video on the owner's PC: transcribe there, choose here, render there. */
export async function cutShorts(
  channelId: string,
  file: string,
  count: number,
  frame: 'blur' | 'crop',
  step: Step,
): Promise<void> {
  const pc = (await companions()).find((c) => c.online && c.info?.footage.some((f) => f.name === file));
  if (!pc)
    throw new UserError('Your PC is offline or the video has moved. Start the companion and check the footage folder.');
  if (!pc.info?.ffmpeg)
    throw new UserError('The companion could not find ffmpeg on your PC. Run setup.bat in the companion folder.');
  const c = await loadChannel(channelId);

  await step('Listening to the video on your PC');
  const { segments } = await onPc(
    'transcribe',
    { file, language: SPEECH_CODES[c.profile.language] ?? 'en' },
    90,
    step.beat,
  );
  if (!segments.length) throw new UserError('No speech was found in this video.');
  await step('Choosing the strongest moments');
  const { value } = await think(
    clipPrompt((await about(c, `Shorts cut from ${file}`)).text, segments, count),
    ClipPicks,
    step,
  );
  const plans = planClips(value.clips, segments, count);
  if (!plans.length) throw new UserError('No moment in this video works as a Short on its own.');

  for (const [i, plan] of plans.entries()) {
    await step(`Rendering Short ${i + 1} of ${plans.length} on your PC`);
    const clip: ItemClip = { ...plan, file, frame };
    const [row] = await db()<
      { id: number }[]
    >`insert into items (channel_id, kind, status, title, clip) values (${channelId}, 'clip', 'making', ${plan.title}, ${json(clip)}) returning id`;
    try {
      const { path } = await onPc(
        'render',
        {
          itemId: row!.id,
          file,
          from: plan.from,
          to: plan.to,
          frame,
          captions: buildCaptions(segments, plan.from, plan.to, plan.hook),
        },
        30,
        step.beat,
      );
      await db()`update items set status = 'needs_you', clip = ${json({ ...clip, path })}, updated_at = now() where id = ${row!.id}`;
    } catch (e) {
      await db()`delete from items where id = ${row!.id}`;
      throw e;
    }
  }
}
