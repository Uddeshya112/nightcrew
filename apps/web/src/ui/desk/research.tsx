'use client';
import { ago, clock, count, isShort, median } from '@nightcrew/core';
import { useState } from 'react';
import * as actions from '@/server/actions.ts';
import { Empty } from '../kit/parts.tsx';
import { useDesk } from './context.tsx';

const NOTES = {
  hook: 'Opening',
  structure: 'Structure',
  style: 'Style',
  why: 'Why it worked',
  demand: 'What viewers want',
  avoid: 'Do not copy',
} as const;
const hour = (h: number) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;

export function Research() {
  const { ws, now, run, busy } = useDesk();
  const [kind, setKind] = useState<'all' | 'long' | 'short'>('all');
  const [order, setOrder] = useState<'ratio' | 'pace'>('ratio');
  if (!ws.channel) return <Empty>Add your channel first.</Empty>;
  const finds = ws.finds
    .filter((f) => kind === 'all' || isShort(f) === (kind === 'short'))
    .sort((a, b) => (order === 'pace' ? (b.pace ?? -1) - (a.pace ?? -1) : b.ratio - a.ratio));
  const top = Math.max(1, ...finds.map((f) => f.ratio));
  const usualPace = median(ws.finds.flatMap((f) => f.pace ?? []));
  const times = ws.channel.stats.bestTimes ?? [];
  const brain = ws.setup.secrets.gemini_key || ws.companions.some((c) => c.online && (c.info?.claude || c.info?.local));
  return (
    <div className="stack far">
      <div className="row between">
        <div>
          <h1>What your niche is watching</h1>
          <p className="quiet">
            Each video is measured against its own channel, so a good idea stands out and not a big audience.
          </p>
        </div>
        <button
          type="button"
          className="primary"
          disabled={busy || !ws.rivals.length}
          onClick={() => run(() => actions.runCrew('research'))}
        >
          Search again
        </button>
      </div>
      <div className="split">
        <section className="stack">
          <div className="row">
            <select
              aria-label="Format"
              className="fit"
              value={kind}
              onChange={(e) => setKind(e.target.value as typeof kind)}
            >
              <option value="all">All videos</option>
              <option value="long">Long videos</option>
              <option value="short">Shorts</option>
            </select>
            <select
              aria-label="Order"
              className="fit"
              value={order}
              onChange={(e) => setOrder(e.target.value as typeof order)}
            >
              <option value="ratio">Furthest above usual</option>
              <option value="pace">Climbing fastest now</option>
            </select>
          </div>
          <ul className="lines finds">
            {finds.map((f) => (
              <li key={f.id}>
                <div className="find-size figure">
                  <strong>{f.ratio}x</strong>
                  <i style={{ width: `${(f.ratio / top) * 100}%` }} />
                </div>
                <div>
                  {ws.demo ? (
                    <strong>{f.title}</strong>
                  ) : (
                    <a href={`https://www.youtube.com/watch?v=${f.id}`} target="_blank" rel="noreferrer">
                      {f.title}
                    </a>
                  )}
                  <small className="quiet">
                    {f.rival}. {count(f.views)} views against a usual {count(f.usual)},{' '}
                    {f.duration ? `${clock(f.duration)}, ` : ''}
                    {ago(f.publishedAt, now)}
                    {f.pace != null && `, ${count(f.pace)} a day now`}
                    {f.pace != null && usualPace > 0 && f.pace > usualPace * 2 && <b className="good"> and climbing</b>}
                  </small>
                  {f.notes && (
                    <details>
                      <summary className="small quiet">What made it work</summary>
                      <dl className="why small">
                        {(Object.keys(NOTES) as (keyof typeof NOTES)[]).map(
                          (k) =>
                            f.notes?.[k] && (
                              <div key={k}>
                                <dt>{NOTES[k]}</dt>
                                <dd>{f.notes[k]}</dd>
                              </div>
                            ),
                        )}
                      </dl>
                    </details>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {!finds.length && (
            <Empty>
              {ws.rivals.length
                ? 'Nothing beats its channel’s usual right now. The crew looks again every night.'
                : 'Choose a few channels to watch, and the videos that beat their usual appear here.'}
            </Empty>
          )}
        </section>
        <div className="stack far">
          <section className="stack" id="rivals">
            <h2>Channels to watch</h2>
            <form
              className="row nowrap"
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget;
                if ((await run(() => actions.watchChannel(String(new FormData(form).get('c'))))).ok) form.reset();
              }}
            >
              <input
                name="c"
                required
                aria-label="Channel handle or link"
                placeholder="@handle or link"
                autoCapitalize="none"
                autoComplete="off"
              />
              <button type="submit" disabled={busy}>
                Add
              </button>
            </form>
            <ul className="lines">
              {ws.rivals.map((r) => (
                <li key={r.id} className="row between nowrap">
                  <span>
                    {r.title} {r.subs > 0 && <span className="quiet figure">{count(r.subs)}</span>}
                  </span>
                  <button
                    type="button"
                    className="plain small"
                    aria-label={`Stop watching ${r.title}`}
                    onClick={() => run(() => actions.unwatchChannel(r.id))}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
            {!ws.rivals.length && <Empty>Five to ten channels whose viewers would like yours is a good number.</Empty>}
            {brain && (
              <div>
                <button type="button" disabled={busy} onClick={() => run(() => actions.runCrew('suggest'))}>
                  Find channels for me
                </button>
              </div>
            )}
          </section>
          <section className="stack">
            <h2>Upload times that did well</h2>
            {times.length > 0 && (
              <ul className="lines">
                {times.map((t) => (
                  <li key={t.hour} className="row between figure">
                    <span>
                      {hour(t.hour)} to {hour((t.hour + 3) % 24)}
                    </span>
                    <span className="quiet">
                      {t.ratio}x, {t.count} videos
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="quiet small">
              {times.length
                ? 'A hint, not a rule. Title and thumbnail matter more.'
                : 'Shown once enough videos have been compared.'}
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
