'use client';
import { ago, clock, count, isShort } from '@nightcrew/core';
import { useState } from 'react';
import * as actions from '@/server/actions.ts';
import { Empty } from './common.tsx';
import { useDesk } from './context.tsx';

const NOTES = { hook: 'Opening', structure: 'Structure', style: 'Style', why: 'Why it worked', demand: 'What viewers want', avoid: 'Do not copy' } as const;
const hour = (h: number) => new Date(2000, 0, 1, h).toLocaleTimeString('en', { hour: 'numeric' });

export function Research() {
  const { ws, run, busy } = useDesk();
  const [kind, setKind] = useState<'all' | 'long' | 'short'>('all');
  if (!ws.channel) return <Empty>Connect a channel in Settings first.</Empty>;
  const finds = ws.finds.filter((f) => kind === 'all' || isShort(f) === (kind === 'short'));
  const times = ws.channel.stats.bestTimes ?? [];
  return (
    <>
      <div className="row between"><div><h1>Beating their usual</h1><p className="dim">8x means eight times the views that channel normally gets, so a small channel can lead.</p></div>
        <div className="row"><select aria-label="Format" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}><option value="all">All videos</option><option value="long">Long videos</option><option value="short">Shorts</option></select><button className="primary" onClick={() => run(() => actions.runCrew('research'))}>Search again</button></div></div>
      <div className="split">
        <section className="panel"><ul className="finds">
          {finds.map((f) => (
            <li key={f.id}><b>{f.ratio}x</b><div>
              {ws.demo ? <strong>{f.title}</strong> : <a href={`https://www.youtube.com/watch?v=${f.id}`} target="_blank" rel="noreferrer">{f.title}</a>}
              <small className="dim">{f.rival}, {count(f.views)} views against a usual {count(f.usual)}, {clock(f.duration)}, {ago(f.publishedAt)}</small>
              {f.notes && <details><summary>What made it work</summary><dl>{(Object.keys(NOTES) as (keyof typeof NOTES)[]).map((k) => f.notes![k] && <div key={k}><dt>{NOTES[k]}</dt><dd>{f.notes![k]}</dd></div>)}</dl></details>}
            </div></li>
          ))}</ul>
          {!finds.length && <Empty>Nothing here yet. Add search words in Settings or channels to watch, then search again.</Empty>}
        </section>
        <div className="stack">
          <section className="panel">
            <h2>Channels to watch</h2>
            <form className="row nowrap" onSubmit={async (e) => { e.preventDefault(); const form = e.currentTarget; const v = String(new FormData(form).get('c')); if ((await run(() => actions.watchChannel(v))).ok) form.reset(); }}><input name="c" required aria-label="Channel handle or link" placeholder="@handle or link" /><button disabled={busy}>Add</button></form>
            <ul className="plain">{ws.rivals.map((r) => <li key={r.id} className="row between nowrap"><span>{r.title} <span className="dim">{count(r.subs)}</span></span><button className="quiet" aria-label={`Stop watching ${r.title}`} onClick={() => run(() => actions.unwatchChannel(r.id))}>Remove</button></li>)}</ul>
            {!ws.rivals.length && <Empty>Add five to ten channels whose viewers would like yours.</Empty>}
          </section>
          <section className="panel">
            <h2>Upload times that did well</h2>
            <ul className="plain">{times.map((t) => <li key={t.hour} className="row between"><span>{hour(t.hour)} to {hour((t.hour + 3) % 24)}</span><span className="dim">{t.ratio}x, {t.count} videos</span></li>)}</ul>
            <p className="dim">{times.length ? 'A hint, not a rule. Title and thumbnail matter more.' : 'Shown once enough videos have been compared.'}</p>
          </section>
        </div>
      </div>
    </>
  );
}
