/**
 * How a horror story is built and filmed. A model left to itself narrates a summary and ends on the first
 * twist it thinks of, so the method is spelled out for channels that tell these stories.
 */
const HORROR = /horror|ghost|bhoot|हॉरर|भूत|डरावन/i;
export const isHorror = (about: string) => HORROR.test(about);

export const HORROR_IDEAS = `HOW TO FIND A HORROR IDEA
- Start from something the viewer touches every day (a ritual, a job, an object, a family habit) and one clear rule about it that will be broken.
- One lead character who wants something badly and hides or regrets something. The horror attacks exactly that.
- The threat follows its own logic. The viewer learns its rule, then sees the lead trapped by it.
- The twist changes the meaning of earlier moments, which were shown openly.
- Never use these worn endings: the lead was dead all along, it was a dream or madness, the lead finds their own body, the ghost simply appears behind them, an evil spirit with no reason.
- Think of ten premises first. Drop every one you have heard before or that works without its lead character, and give only the strongest.`;

export const HORROR_SCRIPT = `WRITE IT LIKE A HORROR FILM, NOT A SUMMARY
Long video, in this order:
1. Cold open (first 10 seconds): the single most frightening concrete moment, in the middle of action, unexplained.
2. Ordinary life: who the lead is and what they want, shown through one thing they do. Keep it short.
3. The rule, told by someone who is afraid of it.
4. First wrong detail, small enough to explain away.
5. Three escalations, each worse, closer and more personal than the last.
6. Midpoint turn: what the lead believed is false.
7. No way out, then a choice that costs something.
8. The twist, proved by a detail the viewer already saw.
9. A last line or image that stays in the head.
A Short: a shocking first 2 seconds, one rule, one turn, and an end that sends the viewer back to the start.
How it sounds: spoken Hindi or Hinglish as people talk, when that is the language. Let characters speak in their own lines inside the narration. Show what is seen and heard, never say that it was scary. One sharp detail of touch, smell or sound per scene. Go quiet just before each big scare.`;

export const HORROR_DIRECTION = `DIRECT EVERY SCENE
- One scene is one shot idea of 2 to 4 sentences, so the picture changes often.
- Visual: shot size and angle, camera movement, the light source, its colour and where the shadows fall, and what is kept hidden at the edge of the frame. Keep a colour plan: warm for safety, cold or one sick colour for the threat.
- Sound: the background bed, each effect with the word it lands on, music changes, and the silences.
- Never show the threat fully before the climax; show its effect, shadow or sound first.`;
