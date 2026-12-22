export type Format = 'short' | 'long' | 'doc';
export type Language = 'Hinglish' | 'Hindi' | 'English';
export const FORMATS: Record<Format, string> = { short: '9:16 Shorts', long: '16:9 Long', doc: 'Document or code' };
export const LANGUAGES: Language[] = ['Hinglish', 'Hindi', 'English'];

/** One move of the story: its share of the running time and what it has to do. */
export interface Move {
  share: number;
  name: string;
  job: string;
  visual: string;
  sound: string;
}
export interface RulePack {
  name: string;
  preset: string;
  motif: Motif;
  rules: string[];
  moves: Move[];
}
export type Motif = 'night' | 'dawn' | 'cutaway' | 'board' | 'blocks' | 'window' | 'page';
const m = (share: number, name: string, job: string, visual: string, sound: string): Move => ({
  share,
  name,
  job,
  visual,
  sound,
});

export const RULE_PACKS = {
  horror: {
    name: 'Horror Animated',
    preset: 'horror',
    motif: 'night',
    rules: [
      'Fear comes from an ordinary place with one wrong detail. Set the ordinary first.',
      'Give the threat one rule and never break it.',
      'Hold back the threat. A shape, a sound or a missing thing is stronger than a face.',
      'No gore and no jump scare without a build-up.',
      'Characters act sensibly. The danger beats good decisions, not bad ones.',
    ],
    moves: [
      m(
        5,
        'The wrong detail',
        'Show the one thing that should not be there.',
        'Wide, still frame. One light. The wrong detail is already in shot.',
        'Room tone only',
      ),
      m(
        20,
        'The ordinary place',
        'Who is here, why tonight, and what they want.',
        'Slow push in. Small everyday actions.',
        'Quiet ambience, a clock or a fan',
      ),
      m(
        20,
        'It happens again',
        'The detail returns, closer. The rule becomes visible.',
        'Same framing as the opening with one change.',
        'Ambience thins out',
      ),
      m(
        25,
        'The sensible escape',
        'They do the right thing and it does not work.',
        'Handheld, tighter lens, less light.',
        'Low pulse under the voice',
      ),
      m(
        20,
        'The truth',
        'What was really happening since the first shot.',
        'Return to the first frame, now understood.',
        'Half a second of silence, then one sound',
      ),
      m(
        10,
        'The last look',
        'One final picture that reopens the question.',
        'Hold two seconds longer than is comfortable.',
        'The first sound of the film again',
      ),
    ],
  },
  mythology: {
    name: 'Mythology',
    preset: 'core',
    motif: 'dawn',
    rules: [
      'Name the text or tradition each story comes from, and say when versions differ.',
      'Show respect to every figure. No mockery and no modern slang from deities.',
      'Give the human stake first and the divine scale second.',
      'Keep names, weapons, mounts and colours true to the source.',
      'Separate what the text says from what you interpret.',
    ],
    moves: [
      m(
        5,
        'The impossible moment',
        'Open on the most striking image of the story.',
        'Low angle against a vast sky.',
        'One deep drum',
      ),
      m(
        18,
        'The balance',
        'How the world stood before, and who upset it.',
        'Wide tableau with layered depth.',
        'Tanpura drone',
      ),
      m(
        22,
        'The boon or the vow',
        'The promise that makes the conflict unavoidable.',
        'Two figures, one light source.',
        'Bells, sparse',
      ),
      m(25, 'The struggle', 'Each answer creates a larger problem.', 'Lateral moves, changing scale.', 'Drums build'),
      m(
        20,
        'The turn',
        'The one quality that decides it.',
        'Everything stops except one figure.',
        'Silence, then conch',
      ),
      m(
        10,
        'What remains',
        'What the story asks of the viewer today.',
        'A small human detail in the same place.',
        'Drone fades',
      ),
    ],
  },
  cutaway: {
    name: '3D Cutaway / Cartoon',
    preset: 'cutaway',
    motif: 'cutaway',
    rules: [
      'Show the whole object before cutting it open.',
      'One mechanism per scene, and everything else dimmed.',
      'Give one colour to one kind of flow and keep it.',
      'Check every number, scale and direction of movement.',
      'End on the whole object working, now understood.',
    ],
    moves: [
      m(
        6,
        'The surprising fact',
        'What this thing does that nobody expects.',
        'Hero shot of the whole object.',
        'One mechanical hit',
      ),
      m(16, 'The outside', 'What we see every day and take for granted.', 'Slow orbit.', 'Light machine hum'),
      m(
        24,
        'The cut',
        'Open it and name the main parts.',
        'Clipping plane sweeps through.',
        'Slice, then clicks per part',
      ),
      m(
        26,
        'The mechanism',
        'Follow one thing all the way through.',
        'Camera travels with the flow.',
        'Rhythm follows the machine',
      ),
      m(
        18,
        'The clever part',
        'The detail that makes it work.',
        'Macro lens, everything else dark.',
        'Music drops out',
      ),
      m(10, 'Closed again', 'The whole object running.', 'Pull back to the first frame.', 'Full rhythm, clean stop'),
    ],
  },
  mystery: {
    name: 'Mystery / Doc',
    preset: 'core',
    motif: 'board',
    rules: [
      'Say what is known, what is claimed and what is unknown, in those words.',
      'Every date, name and figure needs a source.',
      'Do not accuse a real person of anything a court has not decided.',
      'Real victims are people. No jokes, no reconstructed gore.',
      'Give the strongest ordinary explanation a fair hearing.',
    ],
    moves: [
      m(
        6,
        'The contradiction',
        'Two facts that cannot both be true.',
        'Two documents side by side.',
        'Paper, then silence',
      ),
      m(18, 'The last normal day', 'Place, people and time, precisely.', 'Map and archive textures.', 'Low piano'),
      m(24, 'The evidence', 'Three findings, each changing the picture.', 'One object per finding.', 'A tick on each'),
      m(
        22,
        'The easy answer',
        'The usual explanation, and where it fails.',
        'Red line drawn, then erased.',
        'Tension holds',
      ),
      m(20, 'The best answer', 'What fits the most evidence.', 'The board from above.', 'Music resolves halfway'),
      m(10, 'What is still open', 'The question nobody has answered.', 'One empty space on the board.', 'Room tone'),
    ],
  },
  reels: {
    name: 'Instagram Reels',
    preset: 'reels',
    motif: 'blocks',
    rules: [
      'One idea per reel.',
      'The first frame must work with the sound off.',
      'Give the payoff before asking for anything.',
      'Write captions as short lines, two at most on screen.',
      'Make it worth saving or sending to one specific person.',
    ],
    moves: [
      m(
        6,
        'The stop',
        'A claim or picture that breaks the scroll.',
        'Large text, subject already moving.',
        'Hit on frame one',
      ),
      m(
        16,
        'Why you care',
        'Name the viewer’s situation exactly.',
        'Direct to camera or one bold graphic.',
        'Beat starts',
      ),
      m(26, 'The useful part', 'The method in steps the viewer can repeat.', 'One step per cut.', 'Cut on the beat'),
      m(24, 'The proof', 'Show the result.', 'Before and after in the same framing.', 'Beat lifts'),
      m(18, 'The catch', 'What goes wrong and how to avoid it.', 'Quick close shot.', 'Beat thins'),
      m(10, 'The loop', 'A last line that leads into the first.', 'Match the first frame.', 'Cut without a tail'),
    ],
  },
  promo: {
    name: 'Product Promo / Web Motion',
    preset: 'web',
    motif: 'window',
    rules: [
      'Show the real product doing the real thing.',
      'No invented numbers, customers or reviews.',
      'One benefit per scene, in the customer’s words.',
      'Motion must explain a change of state.',
      'End with one action.',
    ],
    moves: [
      m(
        8,
        'The problem',
        'The moment the customer gives up today.',
        'Cluttered screen, one frustrated action.',
        'Dull clicks',
      ),
      m(16, 'The change', 'The same moment with the product.', 'The clutter folds into one window.', 'Clean whoosh'),
      m(26, 'How it works', 'Three actions, no more.', 'Cursor leads the eye.', 'A sound per action'),
      m(24, 'The result', 'What the customer has at the end.', 'Zoom out to the finished thing.', 'Music opens up'),
      m(16, 'Why trust it', 'Something true and checkable.', 'Still frame, one line.', 'Music holds'),
      m(10, 'The action', 'One link, one verb.', 'Product name and address.', 'Final note'),
    ],
  },
  strategy: {
    name: 'Strategy / Study / Custom',
    preset: 'ops',
    motif: 'page',
    rules: [
      'Answer first, reasons after.',
      'Mark every assumption as an assumption.',
      'Give steps with an owner, a date and a way to know they are done.',
      'Leave out anything the reader would skip.',
      'Ask for missing facts instead of inventing them.',
    ],
    moves: [
      m(10, 'The answer', 'The conclusion in one or two sentences.', 'One line on a clean page.', 'None'),
      m(20, 'The situation', 'What is true now and what limits the choice.', 'Three facts.', 'None'),
      m(25, 'The options', 'Two or three real choices and their cost.', 'A simple comparison.', 'None'),
      m(25, 'The plan', 'Steps with dates.', 'A timeline.', 'None'),
      m(12, 'The risks', 'What could go wrong and the early sign of it.', 'Two rows.', 'None'),
      m(8, 'The next action', 'What to do in the next hour.', 'One checkbox.', 'None'),
    ],
  },
} as const satisfies Record<string, RulePack>;
export type PackId = keyof typeof RULE_PACKS;
export const PACK_IDS = Object.keys(RULE_PACKS) as PackId[];
export const rulePack = (id: PackId): RulePack => RULE_PACKS[id];
