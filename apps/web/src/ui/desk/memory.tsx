'use client';
import * as actions from '@/server/actions.ts';
import { APPROVALS_NEEDED } from '@/server/types.ts';
import { BrainMap, type Cluster } from '../brain-map.tsx';
import { useMemo } from 'react';
import { Empty } from './common.tsx';
import { useDesk } from './context.tsx';

const SOURCE = { you: 'You wrote this', change: 'From a change you asked for', rejection: 'From an idea you rejected' };

export function Memory() {
  const { ws, run, busy } = useDesk();
  const clusters = useMemo<Cluster[]>(() => [
    { id: 'you', label: 'You taught', tone: 'accent', nodes: ws.lessons.filter((l) => l.source !== 'rejection').map((l) => ({ id: String(l.id), text: l.text })) },
    { id: 'no', label: 'You rejected', tone: 'accent', nodes: ws.lessons.filter((l) => l.source === 'rejection').map((l) => ({ id: String(l.id), text: l.text })) },
    { id: 'finds', label: 'Studied videos', tone: 'plain', nodes: ws.finds.map((f) => ({ id: f.id, text: `${f.title}, ${f.ratio}x its channel’s usual` })) },
    { id: 'items', label: 'Ideas', tone: 'good', nodes: ws.items.map((i) => ({ id: String(i.id), text: i.title })) },
    { id: 'videos', label: 'Your videos', tone: 'plain', nodes: ws.videos.map((v) => ({ id: v.id, text: v.title })) },
  ], [ws.lessons, ws.finds, ws.items, ws.videos]);
  if (!ws.channel) return <Empty>Connect a channel in Settings first.</Empty>;
  const on = ws.channel.profile.autopilot;
  const n = Math.min(ws.approvals, APPROVALS_NEEDED);
  return (
    <>
      <div><h1>What the crew knows about you</h1><p className="dim">Every rejection and change request is kept here and read before the next idea or script.</p></div>
      <BrainMap clusters={clusters} centre="Crew" label="Map of everything the crew knows about this channel" />
      <div className="split">
        <section className="panel">
          <form className="row nowrap" onSubmit={async (e) => { e.preventDefault(); const form = e.currentTarget; const v = String(new FormData(form).get('l')); if ((await run(() => actions.teach(v))).ok) form.reset(); }}><input name="l" required minLength={3} maxLength={400} aria-label="Teach the crew something" placeholder="Fewer jump scares, more silence" /><button disabled={busy}>Teach</button></form>
          <ul className="plain">{ws.lessons.map((l) => <li key={l.id} className="row between nowrap"><span>{l.text}<small className="dim">{SOURCE[l.source]}</small></span><button className="quiet" onClick={() => run(() => actions.forget(l.id))}>Forget</button></li>)}</ul>
          {!ws.lessons.length && <Empty>Nothing learned yet. Reject an idea and say why, or teach it something above.</Empty>}
        </section>
        <section className="panel">
          <h2>Autopilot</h2>
          <p>When it is on, the best idea of each shift is written up without waiting for you. Uploading is always yours.</p>
          <div className="meter" role="img" aria-label={`${n} of ${APPROVALS_NEEDED} approvals in a row`}>{Array.from({ length: APPROVALS_NEEDED }, (_, i) => <i key={i} data-on={i < n} />)}</div>
          <p className="dim">{on ? 'On' : n >= APPROVALS_NEEDED ? 'Ready to switch on' : `Opens after ${APPROVALS_NEEDED} approvals in a row. You are at ${n}.`}</p>
          <div><button className={on ? '' : 'primary'} disabled={!on && n < APPROVALS_NEEDED} onClick={() => run(() => actions.setAutopilot(!on))}>{on ? 'Turn off' : 'Turn on'}</button></div>
        </section>
      </div>
    </>
  );
}
