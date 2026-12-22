import { DEFAULT_CADENCE } from '@nightcrew/core';
import type { ChannelStats, Profile } from './types.ts';

/** The Studio agents that suit a story channel. The owner can switch any of the 53 on or off. */
export const DEFAULT_SKILLS = ['dialogue', 'originality', 'policy', 'thumbnail'];
export const EMPTY_PROFILE: Profile = {
  niche: '',
  keywords: '',
  rules: '',
  style: '',
  voice: '',
  language: 'Hindi',
  region: 'IN',
  mix: 'both',
  watch: 3,
  autopilot: false,
  cadence: DEFAULT_CADENCE,
  skills: DEFAULT_SKILLS,
};
export const EMPTY_STATS: ChannelStats = {
  source: 'public',
  subs: null,
  views: null,
  videos: null,
  days: [],
  windows: null,
  traffic: [],
  missing: [],
};
/** Autopilot opens after this many approvals in a row. */
export const APPROVALS_NEEDED = 10;
