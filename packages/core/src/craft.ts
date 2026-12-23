/**
 * What good horror has, for channels that tell it. It names qualities and never an order of events: a fixed
 * order makes every video the same video, which viewers leave and YouTube does not pay for.
 */
const HORROR = /horror|ghost|bhoot|हॉरर|भूत|डरावन/i;
export const isHorror = (about: string) => HORROR.test(about);

export const HORROR_IDEAS = `HORROR IDEAS
- Each idea grows from its own observation about people, places or things. Think widely and give only what would surprise you.
- The lead wants something and has something to lose, and the horror is bound up with that.
- A familiar kind of place (a cinema, a gym, a new flat, a night train) works well when what happens there is new. Put it in a city or area the viewer knows, with an invented building and invented people, never an accusation about a real one.
- Give the haunting something a viewer repeats to a friend: a line it says, a rule, a mark it leaves. It has a past that explains it.
- Avoid the worn choices: the young man who does not believe, the old warning nobody heeds, and endings where the lead was dead all along, they see their own death or corpse, they are stuck in a time loop, it was a dream or madness, or a ghost simply appears behind them.`;

export const HORROR_SCRIPT = `WRITE A FILM, NOT A SUMMARY
There is no set order of events. Find the shape this story needs, and do not tell it the way the last ones were told.
It must still: grip in the first seconds with something concrete; make the viewer care about someone by name; let the danger show itself early and then keep getting worse and closer, each time in a new way; make people act against it and fail; explain where it comes from; and leave the viewer with something that is still there.
How it sounds: a storyteller speaking plain everyday Hindi or Hinglish as people talk, when that is the language, one clear event after another in short sentences. People speak their own lines. Show what is seen, heard, smelt and felt, never say that it was scary, and no poetry or clever phrasing.`;

export const HORROR_SHORT = `THIS IS A SHORT
- Tell it from inside, as it happens to the speaker or to one person, in 100 to 130 words.
- The first sentence puts one strange concrete thing in front of the viewer. No background.
- The viewer can track that one thing getting closer or bigger with every few lines.
- The last line turns the meaning of something said earlier, and is a sentence a person would repeat.`;

export const HORROR_DIRECTION = `DIRECT EVERY SCENE
- One moment to a scene, so the picture changes often.
- Visual: shot size and angle, camera movement, light and shadow, and what stays hidden. Give this story its own colour plan.
- Sound: the background bed, each effect with the word it lands on, music changes, and the silences.`;
