/**
 * What good horror has, for channels that tell it. It names qualities and never an order of events: a fixed
 * order makes every video the same video, which viewers leave and YouTube does not pay for.
 */
const HORROR = /horror|ghost|bhoot|हॉरर|भूत|डरावन/i;
export const isHorror = (about: string) => HORROR.test(about);

export const HORROR_IDEAS = `HORROR IDEAS
- Each idea grows from its own observation about people, places or things. Think widely and give only what would surprise you.
- The lead wants something and has something to lose, and the horror is bound up with that.
- Avoid the worn choices: the lonely village, the young man who does not believe, the haunted mansion, the old warning nobody heeds, and endings where the lead was dead all along, they see their own death or corpse, they are stuck in a time loop, it was a dream or madness, or a ghost simply appears behind them.`;

export const HORROR_SCRIPT = `WRITE A FILM, NOT A SUMMARY
There is no set order of events. Find the shape this story needs, and do not tell it the way the last ones were told.
It must still: grip in the first seconds with something concrete; make the viewer care about someone; keep getting worse and closer; change what the viewer believes; and pay off with something that was shown earlier.
How it sounds: spoken Hindi or Hinglish as people talk, when that is the language. People speak their own lines. Show what is seen and heard, never say that it was scary.`;

export const HORROR_DIRECTION = `DIRECT EVERY SCENE
- Short scenes, so the picture changes often.
- Visual: shot size and angle, camera movement, light and shadow, and what stays hidden. Give this story its own colour plan.
- Sound: the background bed, each effect with the word it lands on, music changes, and the silences.`;
