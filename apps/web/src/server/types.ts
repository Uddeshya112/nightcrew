import type { Check, ClipPlan, CompanionInfo, CrewId, CurvePoint, DayRow, Drop, Idea, Report, StudyNotes, TimeSlot, VideoPack, WindowTotals } from '@nightcrew/core';

/** Everything the desk shows. The live app fills it from the database, the public demo from a file. */
export interface Workspace {
  demo: boolean;
  /** Compared with /api/live to notice that the page is out of date. */
  stamp: string;
  channels: { id: string; title: string; thumb: string | null }[];
  channel: Channel | null;
  report: (Omit<Report, 'ideas'> & { day: string; brain: string }) | null;
  items: Item[];
  videos: Video[];
  finds: Find[];
  rivals: { id: string; title: string; subs: number }[];
  lessons: { id: number; text: string; source: 'you' | 'change' | 'rejection' }[];
  comments: { id: string; videoId: string; video: string; author: string; text: string; likes: number; reply: string | null; at: string }[];
  jobs: JobView[];
  approvals: number;
  companions: { id: number; name: string; online: boolean; lastSeen: string | null; info: CompanionInfo | null }[];
  setup: Setup;
}
export interface Setup {
  secrets: Record<'google_client_id' | 'google_client_secret' | 'google_api_key' | 'gemini_key', boolean>;
  redirectUri: string;
  publicUrl: string;
  brain: 'auto' | 'gemini';
  dailyOn: boolean;
  dailyHour: number;
  timeZone: string;
}
export interface Profile {
  niche: string;
  keywords: string;
  rules: string;
  style: string;
  voice: string;
  language: string;
  region: string;
  mix: 'both' | 'long' | 'short';
  watch: number;
  autopilot: boolean;
}
export interface ChannelStats {
  subs: number;
  views: number;
  videos: number;
  days: DayRow[];
  windows: { now: WindowTotals; before: WindowTotals } | null;
  traffic: { source: string; views: number }[];
  missing: string[];
  bestTimes?: TimeSlot[];
}
export interface Channel { id: string; title: string; profile: Profile; stats: ChannelStats; syncedAt: string | null }
export interface VideoStats {
  views: number;
  likes: number;
  comments: number;
  avgPercent: number | null;
  avgSeconds: number | null;
  ctr: number | null;
  impressions: number | null;
  subs: number | null;
}
export interface Reason { at: number; scene: string; why: string; fix: string }
export interface Video { id: string; title: string; publishedAt: string; duration: number; privacy: string; stats: VideoStats; retention: CurvePoint[] | null; drops: Drop[]; reasons: Reason[]; at30: number | null }
export interface Find { id: string; rivalId: string; rival: string; title: string; views: number; usual: number; ratio: number; publishedAt: string; duration: number; notes: StudyNotes | null }
export interface Evidence { id: string; title: string; rival: string; ratio: number }
export type ItemIdea = Partial<Omit<Idea, 'from' | 'kind'>> & { evidence?: Evidence[]; own?: boolean; brain?: string };
export interface ItemClip extends ClipPlan { file: string; frame: 'blur' | 'crop'; path?: string }
export interface Item {
  id: number;
  kind: 'long' | 'short' | 'clip';
  status: 'needs_you' | 'making' | 'ready' | 'done';
  title: string;
  idea: ItemIdea;
  pack: (VideoPack & { brain: string }) | null;
  clip: ItemClip | null;
  plannedFor: string | null;
  videoId: string | null;
  error: string | null;
  result: { views: number; avgPercent: number | null } | null;
  updatedAt: string;
}
export interface JobView { id: number; kind: string; crew: CrewId; status: 'waiting' | 'running' | 'done' | 'failed'; step: string | null; error: string | null }
export type { Check };

export const EMPTY_PROFILE: Profile = { niche: '', keywords: '', rules: '', style: '', voice: '', language: 'Hindi', region: 'IN', mix: 'both', watch: 3, autopilot: false };
export const EMPTY_STATS: ChannelStats = { subs: 0, views: 0, videos: 0, days: [], windows: null, traffic: [], missing: [] };
/** Autopilot opens after this many approvals in a row. */
export const APPROVALS_NEEDED = 10;
