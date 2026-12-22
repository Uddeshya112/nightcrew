/** The six members of the crew. Every job belongs to exactly one of them. */
export const CREW = {
  ledger: { name: 'Ledger', animal: 'raccoon', job: 'Reads your analytics', detail: 'Pulls views, watch time and the exact second people leave each video.' },
  scout: { name: 'Scout', animal: 'owl', job: 'Researches your niche', detail: 'Finds videos beating their own channel’s usual views, then watches how they did it.' },
  penn: { name: 'Penn', animal: 'raven', job: 'Writes the video', detail: 'Turns an approved idea into a script, scenes, titles, thumbnails, description and tags.' },
  marshal: { name: 'Marshal', animal: 'hound', job: 'Checks the work', detail: 'Tests the hook, pace, originality and YouTube rules before you spend days making it.' },
  splice: { name: 'Splice', animal: 'mantis', job: 'Cuts the Shorts', detail: 'Picks the strongest moments of your long video and burns in captions on your own PC.' },
  echo: { name: 'Echo', animal: 'bat', job: 'Drafts replies', detail: 'Reads new comments and drafts an answer to each one, for you to post.' },
} as const;

export type CrewId = keyof typeof CREW;
export const CREW_IDS = Object.keys(CREW) as CrewId[];
