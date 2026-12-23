'use client';
import { ago, CREW, clock, count, JOBS } from '@nightcrew/core';
import * as actions from '@/server/actions.ts';
import type { RunView } from '@/server/types.ts';
import { Empty } from '../kit/parts.tsx';
import { useDesk } from './context.tsx';

const STATE = { waiting: 'Waiting', running: 'Running', done: 'Done', failed: 'Stopped' };

/** Everything the crew did, step by step, including what it had to leave out and why. */
export function Runs({ advanced = false }: { advanced?: boolean }) {
  const { ws } = useDesk();
  const calls = ws.usage.reduce((n, u) => n + u.calls, 0);
  return (
    <div className="stack far">
      <div>
        <h1>Runs</h1>
        <p className="quiet">What the crew did and when, including what it had to leave out.</p>
      </div>
      {advanced && (
        <section className="stack close">
          <h2>Free Gemini allowance today</h2>
          {ws.usage.length ? (
            <ul className="lines">
              {ws.usage.map((u) => (
                <li key={u.model} className="row between">
                  <span>{u.model}</span>
                  <span className={`figure ${u.spent ? 'bad' : 'quiet'}`}>
                    {count(u.calls)} {u.calls === 1 ? 'request' : 'requests'}
                    {u.spent && ', used up until tomorrow'}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="quiet">Nothing used yet.</p>
          )}
          {calls > 0 && (
            <p className="quiet small">When one model’s free allowance is used up, the crew goes on with the next.</p>
          )}
        </section>
      )}
      <section className="stack close">
        <h2>Lately</h2>
        <div className="runs">
          {ws.runs.map((r, i) => (
            <Run key={r.id} run={r} open={i === 0} />
          ))}
        </div>
        {!ws.runs.length && <Empty>No runs yet.</Empty>}
      </section>
    </div>
  );
}

function Run({ run: r, open }: { run: RunView; open: boolean }) {
  const { now, when, run } = useDesk();
  const seconds = r.startedAt && r.finishedAt ? (Date.parse(r.finishedAt) - Date.parse(r.startedAt)) / 1000 : null;
  const skipped = r.log.filter((l) => l.level === 'skip').length;
  return (
    <details open={open} data-status={r.status}>
      <summary>
        <span
          className="lamp"
          data-on={r.status === 'failed' ? 'trouble' : r.status === 'done' || r.status === 'running'}
        >
          <strong>{JOBS[r.kind] ?? r.kind}</strong>
        </span>
        <span className="quiet small figure">
          {STATE[r.status]}
          {seconds != null && ` in ${seconds < 60 ? `${Math.max(1, Math.round(seconds))} s` : `${clock(seconds)} min`}`}
          {skipped > 0 && `, ${skipped} left out`}
        </span>
        <time className="quiet small" dateTime={r.createdAt}>
          {ago(r.createdAt, now)}
        </time>
      </summary>
      <ol>
        {r.log.map((l, i) => (
          <li key={i} data-level={l.level}>
            <time className="figure quiet">{when(l.at, 'time')}</time>
            <span className="quiet">{CREW[l.crew]?.name}</span>
            <span>{l.text}</span>
          </li>
        ))}
        {!r.log.length && <li className="quiet">{r.error ?? 'Has not started yet'}</li>}
      </ol>
      {r.status === 'failed' && (
        <button type="button" className="small" onClick={() => run(() => actions.retryJob(r.id))}>
          Try again
        </button>
      )}
    </details>
  );
}
