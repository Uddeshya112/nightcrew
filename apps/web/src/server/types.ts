import type {
  Answer,
  Cadence,
  Check,
  ClipPlan,
  Closest,
  CompanionInfo,
  CrewId,
  CurvePoint,
  DayRow,
  Drop,
  Forecast,
  Idea,
  Memory,
  MemoryChange,
  Outcome,
  Report,
  StepsDone,
  StudyNotes,
  TimeSlot,
  TrackRecord,
  VideoPack,
  WindowTotals,
} from '@nightcrew/core';
import type { Access } from './youtube.ts';

/** Everything the desk shows. The live app fills it from the database, the public demo from a file. */
export interface Workspace {
  demo: boolean;
  /** The server's clock, so “3 hours ago” reads the same on the server and in the browser. */
  now: string;
  /** Compared with /api/live to notice that the page is out of date. */
  stamp: string;
  channels: { id: string; title: string; thumb: string | null }[];
  channel: Channel | null;
  report: (Omit<Report, 'ideas'> & { day: string; brain: string }) | null;
  items: Item[];
  videos: Video[];
  finds: Find[];
  rivals: { id: string; title: string; subs: number }[];
  memories: Memory[];
  changes: ChangeView[];
  /** Things that happened and still wait for the nightly review. */
  waitingEvents: number;
  record: TrackRecord;
  comments: {
    id: string;
    videoId: string;
    video: string;
    author: string;
    text: string;
    likes: number;
    reply: string | null;
    at: string;
  }[];
  messages: MessageView[];
  runs: RunView[];
  usage: { model: string; calls: number; spent: boolean }[];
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
  /** When videos go out. */
  cadence: Cadence;
  /** Studio agents whose rules the crew follows. */
  skills: string[];
}
export interface ChannelStats {
  source: Access;
  subs: number | null;
  views: number | null;
  videos: number | null;
  days: DayRow[];
  windows: { now: WindowTotals; before: WindowTotals } | null;
  traffic: { source: string; views: number }[];
  missing: string[];
  bestTimes?: TimeSlot[];
}
export interface Channel {
  id: string;
  title: string;
  thumb: string | null;
  profile: Profile;
  stats: ChannelStats;
  syncedAt: string | null;
}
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
export interface Reason {
  at: number;
  scene: string;
  why: string;
  fix: string;
}
export interface Video {
  id: string;
  title: string;
  publishedAt: string;
  duration: number;
  short: boolean | null;
  privacy: string;
  stats: VideoStats;
  /** Views against this channel's usual. */
  ratio: number | null;
  /** Views gained per day, once there are two readings. */
  pace: number | null;
  retention: CurvePoint[] | null;
  drops: Drop[];
  reasons: Reason[];
  at30: number | null;
}
export interface Find {
  id: string;
  rivalId: string;
  rival: string;
  title: string;
  views: number;
  usual: number;
  ratio: number;
  pace: number | null;
  publishedAt: string;
  duration: number;
  short: boolean | null;
  notes: StudyNotes | null;
}
export interface Evidence {
  id: string;
  title: string;
  rival: string;
  ratio: number;
}
export type ItemIdea = Partial<Omit<Idea, 'from' | 'kind' | 'forecast' | 'used'>> & {
  evidence?: Evidence[];
  own?: boolean;
  brain?: string;
};
export interface ItemClip extends ClipPlan {
  file: string;
  frame: 'blur' | 'crop';
  path?: string;
}
export interface Item {
  id: number;
  kind: 'long' | 'short' | 'clip';
  status: 'needs_you' | 'making' | 'ready' | 'done';
  title: string;
  idea: ItemIdea;
  pack: (VideoPack & { brain: string }) | null;
  clip: ItemClip | null;
  steps: StepsDone;
  voiceSeconds: number | null;
  plannedFor: string | null;
  videoId: string | null;
  error: string | null;
  forecast: Forecast | null;
  outcome: Outcome | null;
  /** Numbers of the memories that shaped it. */
  used: number[];
  closest: Closest | null;
  versions: { id: number; note: string; at: string }[];
  result: { views: number; avgPercent: number | null; ratio: number | null } | null;
  updatedAt: string;
}
export interface JobView {
  id: number;
  kind: string;
  crew: CrewId;
  status: 'waiting' | 'running' | 'done' | 'failed';
  step: string | null;
  error: string | null;
  /** When a waiting job goes on, if it is waiting for something. */
  runAfter: string | null;
}
export interface RunView extends JobView {
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  log: { at: string; crew: CrewId; text: string; level: 'step' | 'skip' | 'wait' | 'fail' }[];
}
export interface ChangeView {
  id: number;
  action: MemoryChange['action'];
  memoryId: number | null;
  text: string;
  why: string;
  undone: boolean;
  at: string;
}
export interface MessageView {
  id: number;
  role: 'you' | 'crew';
  text: string;
  sources: string[];
  offer: Answer['offer'];
  at: string;
}
export type { Check };
