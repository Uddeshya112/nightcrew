'use client';
import { ago, clock, count, percent } from '@nightcrew/core';
import { useState } from 'react';
import * as actions from '@/server/actions.ts';
import type { Video } from '@/server/types.ts';
import { LineChart, niceMax } from '../charts.tsx';
import { RetentionChart } from '../retention-chart.tsx';
import { Sparkline } from '../sparkline.tsx';
import { Dialog, Empty } from './common.tsx';
import { useDesk } from './context.tsx';

const SOURCES: Record<string, string> = { SHORTS: 'Shorts feed', YT_SEARCH: 'YouTube search', RELATED_VIDEO: 'Suggested videos', SUBSCRIBER: 'Home and subscriptions', EXT_URL: 'Other websites', YT_CHANNEL: 'Channel page', NOTIFICATION: 'Notifications', PLAYLIST: 'Playlists', NO_LINK_OTHER: 'Direct', YT_OTHER_PAGE: 'Other YouTube pages', END_SCREEN: 'End screens', HASHTAGS: 'Hashtags' };

export function Channel() {
  const { ws, run } = useDesk();
  const [open, setOpen] = useState<string | null>(null);
  if (!ws.channel) return <Empty>Connect a channel in Settings to see its numbers.</Empty>;
  const { stats, syncedAt, title } = ws.channel;
  const w = stats.windows;
  const tile = (label: string, key: 'views' | 'minutes' | 'subs', show: (n: number) => string) => {
    const [n, b] = [w?.now[key] ?? 0, w?.before[key] ?? 0];
    const change = b ? Math.round(((n - b) / Math.abs(b)) * 100) : null;
    const trend = stats.days.map((d) => (key === 'subs' ? d.subsGained - d.subsLost : d[key]));
    return <div className="tile"><span>{label}</span><div className="row between nowrap"><strong>{w ? show(n) : 'n/a'}</strong><Sparkline values={trend} /></div><small className={change == null ? 'dim' : change < 0 ? 'bad' : 'good'}>{change == null ? 'No earlier data' : `${change < 0 ? 'Down' : 'Up'} ${Math.abs(change)}% on the 28 days before`}</small></div>;
  };
  const total = stats.traffic.reduce((t, s) => t + s.views, 0);
  const top = Math.max(1, ...stats.traffic.map((s) => s.views));
  const day = (i: number) => new Date(stats.days[Math.round(i)]!.day).toLocaleDateString('en', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const video = ws.videos.find((v) => v.id === open);
  return (
    <>
      <div className="row between"><h1>{title}</h1><div className="row"><span className="dim">{syncedAt ? `Read ${ago(syncedAt)}` : 'Not read yet'}</span><button onClick={() => run(() => actions.runCrew('sync'))}>Read again</button></div></div>
      <div className="tiles">
        {tile('Views, 28 days', 'views', count)}{tile('Watch time', 'minutes', (n) => `${count(n / 60)} h`)}{tile('New subscribers', 'subs', count)}
        <div className="tile"><span>Subscribers</span><strong>{count(stats.subs)}</strong><small className="dim">{count(stats.videos)} videos</small></div>
      </div>
      <div className="split">
        <section className="panel">
          <h2>Views per day</h2><p className="dim">YouTube’s numbers run two to three days behind</p>
          {stats.days.length > 1 ? <LineChart label="Views per day" points={stats.days.map((d, i) => [i, d.views])} max={niceMax(Math.max(...stats.days.map((d) => d.views)))} ticks={[0, 0.25, 0.5, 0.75, 1].map((k) => Math.round(k * (stats.days.length - 1)))} x={day} y={count} /> : <Empty>No daily numbers yet.</Empty>}
        </section>
        <section className="panel">
          <h2>Where viewers come from</h2>
          <ul className="bars">{stats.traffic.slice(0, 6).map((s) => <li key={s.source}><span>{SOURCES[s.source] ?? s.source}</span><b>{percent((s.views / total) * 100)}</b><i style={{ width: `${(s.views / top) * 100}%` }} /></li>)}</ul>
          {!stats.traffic.length && <Empty>No traffic data yet.</Empty>}
        </section>
      </div>
      <section className="panel">
        <h2>Videos</h2><p className="dim">Open one to see the second viewers leave</p>
        <div className="scroll"><table>
          <thead><tr><th>Title</th><th className="n">Views</th><th className="n">Watched on average</th><th className="n">Still there at 0:30</th><th className="n">Click rate</th><th>Sharpest drop</th></tr></thead>
          <tbody>{ws.videos.map((v) => {
            const worst = [...v.drops].sort((a, b) => b.lost - a.lost)[0];
            return <tr key={v.id}><td><button className="link" onClick={() => setOpen(v.id)}>{v.title}</button><small className="dim">{clock(v.duration)}, {ago(v.publishedAt)}{v.privacy !== 'public' && `, ${v.privacy}`}</small></td><td className="n">{count(v.stats.views)}</td><td className="n">{percent(v.stats.avgPercent)}</td><td className="n">{percent(v.at30)}</td><td className="n">{percent(v.stats.ctr)}</td><td>{worst ? `${percent(worst.lost)} leave at ${clock(worst.from)}` : <span className="dim">{v.retention ? 'None' : 'Not enough data'}</span>}</td></tr>;
          })}</tbody>
        </table></div>
        {!ws.videos.length && <Empty>No videos read yet. Press “Read again”.</Empty>}
        {stats.missing.length > 0 && <p className="dim">YouTube did not provide everything. {stats.missing.join(' ')}</p>}
      </section>
      {video && <VideoDialog video={video} onClose={() => setOpen(null)} />}
    </>
  );
}

function VideoDialog({ video: v, onClose }: { video: Video; onClose: () => void }) {
  const { run } = useDesk();
  const reason = new Map(v.reasons.map((r) => [r.at, r]));
  return (
    <Dialog title={v.title} onClose={onClose} wide>
      <p className="dim">{count(v.stats.views)} views, {percent(v.stats.avgPercent)} watched on average, {percent(v.stats.ctr)} click rate</p>
      {v.retention ? (
        <><h3>Viewers still watching</h3><RetentionChart height={270} retention={v.retention} duration={v.duration} drops={v.drops} /></>
      ) : <Empty>YouTube has no retention data for this video yet. It usually appears after more views.</Empty>}
      {v.drops.length > 0 && (
        <ul className="drops">{v.drops.map((d) => {
          const r = reason.get(d.from);
          return <li key={d.from}><b>{clock(d.from)}</b><div><p>From {percent(d.before)} to {percent(d.after)} by {clock(d.to)}</p>{r ? <><p>{r.scene}</p><p className="dim">Likely why: {r.why}</p>{r.fix && <p><strong>Next time: {r.fix}</strong></p>}</> : <p className="dim">Not explained yet</p>}</div></li>;
        })}</ul>
      )}
      {v.drops.length > 0 && !v.reasons.length && <div><button className="primary" onClick={async () => { if ((await run(() => actions.explainVideo(v.id))).ok) onClose(); }}>Have Gemini watch these moments</button></div>}
      {v.retention && !v.drops.length && <p className="dim">No moment stands out. Viewers leave at a steady pace.</p>}
    </Dialog>
  );
}
