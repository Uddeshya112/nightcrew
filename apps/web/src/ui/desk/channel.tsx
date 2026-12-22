'use client';
import { ago, clock, count, percent } from '@nightcrew/core';
import Link from 'next/link';
import { useState } from 'react';
import * as actions from '@/server/actions.ts';
import type { Video } from '@/server/types.ts';
import { LineChart, niceMax } from '../kit/charts.tsx';
import { Dialog, Empty } from '../kit/parts.tsx';
import { RetentionChart } from '../kit/retention-chart.tsx';
import { Sparkline } from '../kit/sparkline.tsx';
import { useDesk } from './context.tsx';

const SOURCES: Record<string, string> = {
  SHORTS: 'Shorts feed',
  YT_SEARCH: 'YouTube search',
  RELATED_VIDEO: 'Suggested videos',
  SUBSCRIBER: 'Home and subscriptions',
  EXT_URL: 'Other websites',
  YT_CHANNEL: 'Channel page',
  NOTIFICATION: 'Notifications',
  PLAYLIST: 'Playlists',
  NO_LINK_OTHER: 'Direct',
  YT_OTHER_PAGE: 'Other YouTube pages',
  END_SCREEN: 'End screens',
  HASHTAGS: 'Hashtags',
};

export function Channel() {
  const { ws, now, base, run, busy } = useDesk();
  const [open, setOpen] = useState<string | null>(null);
  if (!ws.channel) return <Empty>Add your channel to see its numbers.</Empty>;
  const { stats, syncedAt, title } = ws.channel;
  const owner = stats.source === 'owner';
  const total = stats.traffic.reduce((t, s) => t + s.views, 0);
  const top = Math.max(1, ...stats.traffic.map((s) => s.views));
  const day = (i: number) =>
    new Date(stats.days[Math.round(i)]!.day).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });
  const video = ws.videos.find((v) => v.id === open);
  const allViews = stats.views ?? ws.videos.reduce((n, v) => n + v.stats.views, 0);
  return (
    <div className="stack far">
      <div className="row between">
        <h1>{title}</h1>
        <div className="row">
          <span className="quiet small">{syncedAt ? `Read ${ago(syncedAt, now)}` : 'Not read yet'}</span>
          <button type="button" disabled={busy} onClick={() => run(() => actions.runCrew('sync'))}>
            Read again
          </button>
        </div>
      </div>
      {!owner && (
        <p className="notice">
          <span>
            These are the public numbers. Where viewers leave, click rate and watch time need your YouTube sign-in.
          </span>
          <Link className="button small" href={`${base}/settings#youtube`}>
            Connect YouTube
          </Link>
        </p>
      )}
      <dl className="numbers">
        {owner ? (
          <>
            <Change label="Views, 28 days" part="views" show={count} />
            <Change label="Watch time" part="minutes" show={(n) => `${count(n / 60)} h`} />
            <Change label="New subscribers" part="subs" show={count} />
          </>
        ) : (
          <>
            <Figure
              label={stats.views == null ? `Views on the last ${ws.videos.length} videos` : 'Views in total'}
              value={count(allViews)}
            />
            {stats.windows && <Change label="Views, 28 days" part="views" show={count} />}
          </>
        )}
        {stats.subs != null && <Figure label="Subscribers" value={count(stats.subs)} />}
        {stats.videos != null && <Figure label="Videos" value={count(stats.videos)} />}
      </dl>
      {(stats.days.length > 1 || owner) && (
        <div className="split">
          <section className="stack close">
            <h2>Views per day</h2>
            <p className="quiet small">
              {owner
                ? 'YouTube’s own numbers run two to three days behind'
                : 'Counted by the crew since your channel was added'}
            </p>
            {stats.days.length > 1 ? (
              <LineChart
                label="Views per day"
                points={stats.days.map((d, i) => [i, d.views])}
                max={niceMax(Math.max(...stats.days.map((d) => d.views)))}
                ticks={[0, 0.25, 0.5, 0.75, 1]
                  .map((k) => Math.round(k * (stats.days.length - 1)))
                  .filter((v, i, a) => a.indexOf(v) === i)}
                x={day}
                y={count}
              />
            ) : (
              <Empty>No daily numbers yet.</Empty>
            )}
          </section>
          {owner && (
            <section className="stack close">
              <h2>Where viewers come from</h2>
              <ul className="bars">
                {stats.traffic.slice(0, 6).map((s) => (
                  <li key={s.source}>
                    <span>{SOURCES[s.source] ?? s.source}</span>
                    <b className="figure">{percent((s.views / total) * 100)}</b>
                    <i style={{ width: `${(s.views / top) * 100}%` }} />
                  </li>
                ))}
              </ul>
              {!stats.traffic.length && <Empty>No traffic numbers yet.</Empty>}
            </section>
          )}
        </div>
      )}
      <section className="stack close">
        <h2>Videos</h2>
        {ws.videos.length ? <VideoTable onOpen={setOpen} /> : <Empty>No videos read yet. Press “Read again”.</Empty>}
        {stats.missing.length > 0 && (
          <p className="quiet small">YouTube did not provide everything. {stats.missing.join(' ')}</p>
        )}
      </section>
      {video && <VideoDialog video={video} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Figure({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: 'good' | 'bad' }) {
  return (
    <div>
      <dt className="quiet">{label}</dt>
      <dd>
        <strong className="figure">{value}</strong>
        {note && <small className={tone ?? 'quiet'}>{note}</small>}
      </dd>
    </div>
  );
}
function Change({
  label,
  part,
  show,
}: {
  label: string;
  part: 'views' | 'minutes' | 'subs';
  show: (n: number) => string;
}) {
  const { stats } = useDesk().ws.channel!;
  const [n, b] = [stats.windows?.now[part], stats.windows?.before[part] ?? 0];
  if (n == null) return <Figure label={label} value="n/a" />;
  const change = b ? Math.round(((n - b) / Math.abs(b)) * 100) : null;
  return (
    <Figure
      label={label}
      value={show(n)}
      note={
        change == null
          ? 'Nothing earlier to compare'
          : `${change < 0 ? 'Down' : 'Up'} ${Math.abs(change)}% on the 28 days before`
      }
      tone={change == null ? undefined : change < 0 ? 'bad' : 'good'}
    />
  );
}

function VideoTable({ onOpen }: { onOpen: (id: string) => void }) {
  const { ws, now } = useDesk();
  const owner = ws.channel?.stats.source === 'owner';
  const best = Math.max(1, ...ws.videos.map((v) => v.ratio ?? 0));
  return (
    <table className="videos">
      <thead>
        <tr>
          <th scope="col">Title</th>
          <th scope="col" className="n">
            Views
          </th>
          <th scope="col">Against your usual</th>
          {owner ? (
            <>
              <th scope="col" className="n">
                Watched
              </th>
              <th scope="col" className="n">
                At 0:30
              </th>
              <th scope="col" className="n">
                Click rate
              </th>
              <th scope="col">Sharpest fall</th>
            </>
          ) : (
            <th scope="col" className="n">
              Views a day
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {ws.videos.map((v) => {
          const worst = [...v.drops].sort((a, b) => b.lost - a.lost)[0];
          return (
            <tr key={v.id}>
              <th scope="row">
                <button type="button" className="link" onClick={() => onOpen(v.id)}>
                  {v.title}
                </button>
                <small className="quiet figure">
                  {[
                    v.duration ? clock(v.duration) : v.short ? 'Short' : null,
                    ago(v.publishedAt, now),
                    v.privacy !== 'public' ? v.privacy : null,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </small>
              </th>
              <td className="n figure" data-label="Views">
                {count(v.stats.views)}
              </td>
              <td data-label="Against your usual">
                {v.ratio == null ? (
                  <span className="quiet">n/a</span>
                ) : (
                  <span className="against figure">
                    <i style={{ width: `${Math.max(2, (v.ratio / best) * 100)}%` }} data-above={v.ratio >= 1} />
                    {v.ratio}x
                  </span>
                )}
              </td>
              {owner ? (
                <>
                  <td className="n figure" data-label="Watched">
                    {percent(v.stats.avgPercent)}
                  </td>
                  <td className="n figure" data-label="At 0:30">
                    {percent(v.at30)}
                  </td>
                  <td className="n figure" data-label="Click rate">
                    {percent(v.stats.ctr)}
                  </td>
                  <td data-label="Sharpest fall">
                    {worst ? (
                      <span className="row tight nowrap">
                        {v.retention && <Sparkline values={v.retention.map((p) => p[1])} width={56} height={18} />}
                        <span className="figure">
                          {percent(worst.lost)} at {clock(worst.from)}
                        </span>
                      </span>
                    ) : (
                      <span className="quiet">{v.retention ? 'None' : 'Too few views'}</span>
                    )}
                  </td>
                </>
              ) : (
                <td className="n figure" data-label="Views a day">
                  {v.pace == null ? <span className="quiet">tomorrow</span> : count(v.pace)}
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function VideoDialog({ video: v, onClose }: { video: Video; onClose: () => void }) {
  const { ws, base, run } = useDesk();
  const reason = new Map(v.reasons.map((r) => [r.at, r]));
  const owner = ws.channel?.stats.source === 'owner';
  return (
    <Dialog title={v.title} onClose={onClose} className="wide">
      <p className="quiet figure">
        {count(v.stats.views)} views{v.ratio != null && `, ${v.ratio}x your usual`}
        {v.stats.avgPercent != null && `, ${percent(v.stats.avgPercent)} watched on average`}
        {v.stats.ctr != null && `, ${percent(v.stats.ctr)} click rate`}
      </p>
      {v.retention ? (
        <>
          <h3>Viewers still watching</h3>
          <RetentionChart height={250} retention={v.retention} duration={v.duration} drops={v.drops} />
        </>
      ) : owner ? (
        <Empty>YouTube has no retention for this video yet. It usually appears after more views.</Empty>
      ) : (
        <p className="empty">
          Only you can see where viewers leave. <Link href={`${base}/settings#youtube`}>Connect YouTube</Link>
        </p>
      )}
      {v.drops.length > 0 && (
        <ul className="drops">
          {v.drops.map((d) => {
            const r = reason.get(d.from);
            return (
              <li key={d.from}>
                <b className="figure">{clock(d.from)}</b>
                <div>
                  <p>
                    From {percent(d.before)} to {percent(d.after)} by {clock(d.to)}
                  </p>
                  {r ? (
                    <>
                      <p>{r.scene}</p>
                      <p className="quiet">Likely why: {r.why}</p>
                      {r.fix && <p>Next time: {r.fix}</p>}
                    </>
                  ) : (
                    <p className="quiet">Not explained yet</p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {v.drops.length > 0 && !v.reasons.length && (
        <div>
          <button
            type="button"
            className="primary"
            onClick={async () => {
              if ((await run(() => actions.explainVideo(v.id))).ok) onClose();
            }}
          >
            Have Gemini watch these moments
          </button>
        </div>
      )}
      {v.retention && !v.drops.length && <p className="quiet">No moment stands out. Viewers leave at a steady pace.</p>}
    </Dialog>
  );
}
