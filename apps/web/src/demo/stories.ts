import { buildPack, type ChannelVoice, type Closest, type Scene, type VideoPack } from '@nightcrew/core';

/** The scripts of the sample channel. Invented for this demo, and free to read. */
interface Story {
  kind: 'long' | 'short';
  minutes: number;
  scenes: [label: string, voice: string, visual: string, sound: string][];
  characters: [name: string, look: string][];
  twist: string;
  titles: string[];
  description: string;
  tags: string[];
  thumbnails: [text: string, idea: string][];
  pinned: string;
  verdict: string;
  flagged?: string;
  story: string;
}

export const STORIES = {
  flatZero: {
    kind: 'short',
    minutes: 0.9,
    scenes: [
      [
        'No building',
        'The first time I delivered to Flat Zero, I didn’t notice there was no building.',
        'Arun’s scooter light on a locked gate. Behind it, only sky.',
        'Engine ticking as it cools',
      ],
      [
        'The door is open',
        'The app said I had arrived. The customer said, come on up, the door is open. So I looked up. And there was nothing to go up into.',
        'Slow tilt from the gate to an empty lot with a single standing door frame',
        'Phone line hiss, then silence',
      ],
      [
        'The box comes back',
        'I left the food by the gate, the way you do. In the morning the box was back on my own doorstep. Washed. Folded. With a note that said, thank you, see you tomorrow.',
        'Close on a neatly folded paper bag on a doormat at dawn',
        'Birds, one distant bell',
      ],
      [
        'The fifth name',
        'By the fourth night I knew the order by heart. By the fifth, I knew the name on it too. It was mine.',
        'The order screen reflected in Arun’s visor; the name resolves letter by letter',
        'A single notification chime',
      ],
    ],
    characters: [
      ['Arun, the courier', 'late twenties, red jacket with a torn left cuff, white helmet with one long scratch'],
    ],
    twist: 'The orders are his own, sent after the fire.',
    titles: [
      'The Customer at Flat Zero',
      'I Delivered to a Building That Burned Down',
      'He Ordered Every Night. I Never Saw a Door.',
    ],
    description:
      'The app said I had arrived. There was no building.\nA night courier keeps delivering to an address that should not exist.\n\n#horrorstory #animation #scarystories',
    tags: [
      'scary story animated',
      'horror animation',
      'delivery driver horror',
      'night shift stories',
      'animated scary stories',
      'suspense story',
    ],
    thumbnails: [['NO DOOR', 'One lit door frame standing alone in an empty lot, courier tiny in front of it']],
    pinned: 'Would you have gone back on the fifth night?',
    verdict: 'Ready to make. Drop the third title.',
    flagged: 'Title 3 promises every night, the story covers five',
    story:
      'A night courier keeps delivering to an address with no building. It opens at the locked gate. The twist: the orders are his own, sent after the fire.',
  },
  lighthouse: {
    kind: 'long',
    minutes: 6,
    scenes: [
      [
        'The wrong way',
        'The lighthouse at Vesper Point has always faced the sea. On the night I took the job, it was facing the village.',
        'A lighthouse at night. Its beam sweeps rooftops instead of water.',
        'Low wind, the lamp’s slow motor',
      ],
      [
        'Mara takes the keys',
        'The last keeper left in a hurry. He gave me the keys, the logbook and one piece of advice. If it turns, do not turn it back.',
        'Mara in the doorway, keys in her palm. Behind her, a stairwell with no end in sight.',
        'Keys, then a door closing far below',
      ],
      [
        'The logbook',
        'Every page had two columns. Ships seen. And next to it, in the same handwriting, visitors counted. The second number was always larger by one.',
        'Two columns of ink. A finger stops at tonight’s date, already filled in.',
        'Paper, a clock',
      ],
      [
        'It turns',
        'At two in the morning the motor changed its note. I went up. The lamp was pointing at the one house with its lights on. A woman stood in the window and waved, slowly, as if she had done it before.',
        'The beam rests on a single window. A figure waves.',
        'The motor drops half a tone',
      ],
      [
        'Mara turns it back',
        'I did what anyone would do. I put my shoulder to it and turned it back to the sea. And out there, where there should have been nothing, a hundred small lights were already looking at me.',
        'The beam swings over black water and catches row after row of lanterns, all still.',
        'Everything stops, then one bell',
      ],
      [
        'Who it was for',
        'A lighthouse doesn’t warn the ships. It never did. It tells the village which of us they have come for.',
        'From the sea, looking back: the beam rests on the lighthouse itself, and on Mara in the lamp room.',
        'Water, close',
      ],
    ],
    characters: [
      [
        'Mara, the new keeper',
        'early thirties, short dark hair, oversized yellow raincoat with one missing button, grey scarf',
      ],
      ['The woman in the window', 'pale blue nightdress, long white hair, face never clearly lit'],
    ],
    twist: 'The light marks the person who will be taken.',
    titles: [
      'The Lighthouse That Faces Inland',
      'If It Turns, Do Not Turn It Back',
      'She Turned the Light. They Were Already There.',
    ],
    description:
      'The lighthouse at Vesper Point has always faced the sea. Tonight it faces the village.\nA new keeper gets one piece of advice, and ignores it.\n\n#horrorstory #animatedstory #suspense',
    tags: [
      'lighthouse horror story',
      'animated horror',
      'scary story',
      'sea horror',
      'mystery story animated',
      'suspense animation',
    ],
    thumbnails: [
      ['WRONG WAY', 'A lighthouse beam pointing at one small lit house'],
      ['', 'A yellow raincoat in a lamp room, a hundred small lights on the sea behind the glass'],
    ],
    pinned: 'Which column would you have checked first?',
    verdict: 'Strong opening and a fair twist. Scene 3 could lose one sentence.',
    story:
      'A new lighthouse keeper finds the lamp facing the village and is told never to turn it back. It opens on the beam sweeping rooftops. The twist: the light marks who will be taken, and it now rests on her.',
  },
  seat12: {
    kind: 'long',
    minutes: 5,
    scenes: [
      [
        'The ticket rule',
        'There is one rule on the night bus to Harrow. You sell every ticket except number twelve.',
        'A paper roll of tickets under a buzzing tube light. Twelve is folded back.',
        'Engine idling, tube hum',
      ],
      [
        'A full bus',
        'That night we were full. And a boy got on with exact change and a ticket I had not sold him. Seat twelve.',
        'Dev, the conductor, looks at a small hand holding a yellow ticket.',
        'Coins in a tray',
      ],
      [
        'Counting heads',
        'I counted at the first stop. Thirty one. I counted at the second. Thirty one. Nobody had got off. And every time, the person next to seat twelve was someone new.',
        'Same framing three times. The passenger beside the boy changes.',
        'Each stop, the door sounds further away',
      ],
      [
        'The driver’s mirror',
        'The driver never turned round. He only asked me one thing. Is he smiling yet?',
        'Eyes in the rear view mirror. In the glass, seat twelve is empty.',
        'Indicator clicking, slightly slow',
      ],
      [
        'Harrow',
        'At Harrow everyone stood up at once. The boy stayed. He patted the seat beside him, and I saw that it already had my jacket on it.',
        'A conductor’s jacket, neatly folded, on the empty seat.',
        'The engine stops. Nothing replaces it.',
      ],
    ],
    characters: [
      ['Dev, the conductor', 'mid forties, moustache, khaki shirt with a torn pocket, leather ticket pouch'],
      ['The boy in seat twelve', 'about eight, school sweater two sizes too large, wet shoes'],
    ],
    twist: 'Whoever sells a ticket for the seat ends up in it.',
    titles: ['Nobody Sits in Seat 12', 'The Night Bus Sells Every Ticket but One', 'Is He Smiling Yet?'],
    description:
      'Every ticket on the night bus is for sale. Every ticket except one.\nA conductor counts thirty one passengers, again and again.\n\n#horrorstory #nightbus #animation',
    tags: ['night bus horror', 'scary bus story', 'animated scary story', 'horror story animated', 'suspense'],
    thumbnails: [['31', 'A row of bus seats, all facing forward except one']],
    pinned: 'How many passengers did you count?',
    verdict: 'Tight and original. The counting scene is the best thing in it.',
    story:
      'A night bus conductor may never sell ticket twelve, and a boy boards with it. It opens on the folded ticket roll. The twist: whoever deals with the seat ends up in it.',
  },
  nurse: {
    kind: 'long',
    minutes: 5,
    scenes: [
      [
        'Two signatures',
        'In the ward book, every nurse signs once at the start of the night. Priya signed twice. I know, because I am Priya, and the second one is not mine.',
        'A ward book under a desk lamp. The same signature, twice, in different ink.',
        'A monitor, steady',
      ],
      [
        'The second round',
        'At one, the patients thanked me for the water. I had not brought any water. They said I had been so quiet this time.',
        'Five beds. Five full glasses. A curtain settling.',
        'Glass touching wood',
      ],
      [
        'Bed nine',
        'Bed nine asked me to stop standing at the foot of his bed. I was at the desk. I waved. He looked at me, then back at the foot of his bed.',
        'Across the ward, a man looks from the desk to someone we cannot see.',
        'The monitor skips once',
      ],
      [
        'The better nurse',
        'By four the charts were filled in. Neatly. Correctly. She had caught a wrong dose that I had missed. That is when I understood that she was not there for them.',
        'A corrected number in the second handwriting',
        'Pen on paper, close',
      ],
      [
        'Morning shift',
        'At six they told me to go home and rest. They said it to her. I am still at the desk. If you are ever on that ward and somebody signs twice, please say good morning to both of us.',
        'Dawn through blinds. A nurse walks out. Another stays at the desk, fading into the light.',
        'A door, birds',
      ],
    ],
    characters: [
      ['Priya, the night nurse', 'late twenties, blue scrubs, hair in a loose braid, a watch pinned upside down'],
    ],
    twist: 'The narrator is the one who was replaced.',
    titles: [
      'The Night Nurse Signs Twice',
      'They Thanked Me for Water I Never Brought',
      'Somebody Is Doing My Job Better',
    ],
    description:
      'In the ward book, every nurse signs once. Tonight there are two signatures.\n\n#horrorstory #hospital #animatedstory',
    tags: [
      'hospital horror story',
      'night nurse',
      'animated horror story',
      'doppelganger story',
      'scary story animated',
    ],
    thumbnails: [['TWICE', 'A ward book with the same signature in two inks']],
    pinned: 'Which of the two signed first?',
    verdict: 'The quietest one yet, and the best twist this month.',
    story:
      'A night nurse finds a second signature in her own name and patients who were already served. It opens on the ward book. The twist: the narrator is the one who was replaced.',
  },
  map: {
    kind: 'long',
    minutes: 4,
    scenes: [
      [
        'The drawing',
        'My daughter drew a map of our house. She got every room right. Including the one we do not have.',
        'A child’s crayon plan of a house. One room is coloured in black.',
        'Crayon on paper',
      ],
      [
        'Measuring',
        'So I measured. The corridor is nine steps from inside. From outside it is twelve.',
        'Bare feet counting along a corridor. Then boots in the grass.',
        'Footsteps, doubled once',
      ],
      [
        'What she says',
        'I asked her what is in the black room. She said, that is where you go when you are angry.',
        'A small face looking up, perfectly calm',
        'The fridge switches off',
      ],
      [
        'The door',
        'Tonight I got angry about nothing. A glass, a phone. And there was a door at the end of the corridor, and it was open, and I could see that someone had left a chair for me.',
        'A door ajar at the end of a corridor that is now twelve steps long',
        'Silence, then a chair being moved',
      ],
    ],
    characters: [
      ['The father', 'late thirties, tired, green cardigan, always barefoot indoors'],
      ['Isha', 'six, yellow pyjamas with moons, crayon on her fingers'],
    ],
    twist: 'The missing room appears for him.',
    titles: ['A Map of Our House', 'She Drew a Room We Do Not Have', 'Nine Steps Inside, Twelve Outside'],
    description: 'She got every room right. Including the one we do not have.\n\n#horrorstory #animatedstory',
    tags: ['house horror story', 'creepy drawing', 'animated scary story', 'psychological horror'],
    thumbnails: [['ONE EXTRA', 'A crayon house plan with one black room']],
    pinned: 'Have you ever measured yours?',
    verdict: 'Short, clean and unsettling. Nothing to fix.',
    story:
      'A child draws a house plan with a room that does not exist. It opens on the crayon drawing. The twist: the room appears for the father when he is angry.',
  },
} satisfies Record<string, Story>;

const OK: [keyof typeof NOTES][] = [
  ['hook'],
  ['pace'],
  ['twist'],
  ['original'],
  ['template'],
  ['title_true'],
  ['safe'],
];
const NOTES = {
  hook: 'The strange thing is in the first sentence',
  pace: 'Every scene adds a fact',
  twist: 'Planted early, pays off at the end',
  original: 'Shares nothing with the videos the crew studied',
  template: 'A new narrator and a new way of opening',
  title_true: 'All three titles keep their promise',
  safe: 'No gore and no real people',
} as const;

export function packOf(
  id: keyof typeof STORIES,
  channel: ChannelVoice,
  near: Closest | null,
): VideoPack & { brain: string } {
  const s: Story = STORIES[id];
  const scenes: Scene[] = s.scenes.map(([label, voice, visual, sound]) => ({ label, voice, visual, sound }));
  const words = scenes.reduce((n, x) => n + x.voice.split(/\s+/).length, 0);
  return {
    ...buildPack({
      channel,
      kind: s.kind,
      targetMinutes: Math.round((words / 130) * 10) / 10,
      script: {
        title: s.titles[0]!,
        scenes,
        twist: s.twist,
        characters: s.characters.map(([name, look]) => ({ name, look })),
        used: [],
      },
      pack: {
        titles: s.titles,
        description: s.description,
        tags: s.tags,
        pinned: s.pinned,
        thumbnails: s.thumbnails.map(([text, idea]) => ({
          text,
          idea,
          prompt: `${idea}. 2D illustration, low light, long shadows, 16:9, no text in the image`,
        })),
      },
      verdict: {
        verdict: s.verdict,
        story: s.story,
        checks: OK.map(([name]) => ({
          name,
          ok: !(name === 'title_true' && s.flagged),
          note: name === 'title_true' && s.flagged ? s.flagged : NOTES[name],
        })),
      },
      closest: near,
    }),
    brain: 'claude',
  };
}
