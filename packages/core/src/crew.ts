/** The six members of the crew. Every job belongs to exactly one of them. */
export const CREW = {
  ledger: {
    name: 'Ledger',
    job: 'Reads your numbers',
    detail: 'Views, watch time and the exact second people leave each video.',
  },
  scout: {
    name: 'Scout',
    job: 'Researches your niche',
    detail: 'Finds videos beating their own channel’s usual views, then watches how they did it.',
  },
  penn: {
    name: 'Penn',
    job: 'Writes the video',
    detail: 'Script, scenes, titles, thumbnails, description and tags from an approved idea.',
  },
  marshal: {
    name: 'Marshal',
    job: 'Checks the work',
    detail: 'Hook, pace, originality and YouTube’s rules, before you spend days making it.',
  },
  splice: {
    name: 'Splice',
    job: 'Cuts the Shorts',
    detail: 'The strongest moments of your long videos, captioned, on your own PC.',
  },
  echo: { name: 'Echo', job: 'Drafts replies', detail: 'An answer to each new comment, for you to post.' },
} as const;

export type CrewId = keyof typeof CREW;
export const CREW_IDS = Object.keys(CREW) as CrewId[];

/** What each kind of job is called on the desk. */
export const JOBS: Record<string, string> = {
  daily: 'Night shift',
  sync: 'Read the channel',
  research: 'Research the niche',
  explain: 'Watch where viewers leave',
  pack: 'Write a video',
  clips: 'Cut Shorts',
  replies: 'Draft replies',
  review: 'Review the memory',
  suggest: 'Find channels to watch',
};
