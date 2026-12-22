'use client';
import { clock, count, percent } from '@nightcrew/core';
import Link from 'next/link';
import { useState } from 'react';
import * as actions from '@/server/actions.ts';
import type { Item } from '@/server/types.ts';
import { AskLine, Empty, valuesOf } from './common.tsx';
import { useDesk } from './context.tsx';
import { ItemDialog } from './item-dialog.tsx';

export function Board() {
  const { ws, base, run } = useDesk();
  const [open, setOpen] = useState<number | null>(null);
  const [rejecting, setRejecting] = useState<Item | null>(null);
  const [uploaded, setUploaded] = useState<Item | null>(null);
  if (!ws.channel) return <Welcome />;
  const by = (s: Item['status']) => ws.items.filter((i) => i.status === s);
  const [needs, making, ready, done] = [by('needs_you'), by('making'), by('ready'), by('done')];
  const planned = ready.filter((i) => i.plannedFor).sort((a, b) => a.plannedFor!.localeCompare(b.plannedFor!));
  const unplanned = ready.filter((i) => !i.plannedFor);
  const r = ws.report;
  const opened = ws.items.find((i) => i.id === open);
  return (
    <>
      <section className="report">
        {r ? (
          <>
            <h1>{r.headline}</h1>
            <dl>
              <div><dt>What changed</dt><dd>{r.fell}</dd></div>
              <div><dt>Where viewers leave</dt><dd>{r.leave}</dd></div>
              <div className="key"><dt>Fix next</dt><dd>{r.fix}</dd></div>
              {r.topics.slice(0, 2).map((t) => <div key={t.topic}><dt>Rising</dt><dd>{t.topic}: {t.why}</dd></div>)}
            </dl>
          </>
        ) : (
          <><h1>No report yet</h1><p className="dim">Run tonight’s shift. The crew reads your channel and your niche, then leaves a report and three ideas here.</p></>
        )}
      </section>
      <div className="columns">
        <section>
          <h2>Needs you <span>{needs.length || ''}</span></h2>
          {needs.map((i) => <Decision key={i.id} item={i} onReject={() => setRejecting(i)} />)}
          {!needs.length && <Empty>Nothing is waiting for you.</Empty>}
          <OwnIdea />
        </section>
        <section>
          <h2>Making <span>{making.length || ''}</span></h2>
          {making.map((i) => <article className="card" key={i.id}><h3>{i.title}</h3><p className="dim">{i.kind === 'clip' ? 'Rendering on your PC' : 'Script, package and checks'}</p></article>)}
          {!making.length && <Empty>Ideas you approve are written here.</Empty>}
        </section>
        <section>
          <h2>Ready <span>{ready.length || ''}</span></h2>
          {[...planned, ...unplanned].map((i) => {
            const failed = i.pack?.checks.filter((c) => !c.ok).length ?? 0;
            return (
              <article className="card" key={i.id}>
                <h3>{i.title}</h3>
                <p className="dim">{i.kind === 'clip' ? `Short, ${clock(i.clip!.to - i.clip!.from)}` : `${i.kind === 'short' ? 'Short' : 'Long video'}, ${i.pack?.minutes} min. ${failed ? `Marshal flagged ${failed}` : 'All checks passed'}`}</p>
                {i.plannedFor && <p className="planned">Planned for {new Date(i.plannedFor).toLocaleString('en', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</p>}
                {i.error && <p className="bad">{i.error}</p>}
                <div className="row"><button className="primary" onClick={() => setOpen(i.id)}>Open</button><button onClick={() => setUploaded(i)}>Mark uploaded</button></div>
              </article>
            );
          })}
          {!ready.length && <Empty>Finished scripts and Shorts land here with everything you need to upload.</Empty>}
          {done.length > 0 && <><h2>Uploaded</h2><ul className="plain">{done.slice(0, 8).map((i) => <li key={i.id}><strong>{i.title}</strong><span className="dim">{i.result ? `${count(i.result.views)} views, ${percent(i.result.avgPercent)} watched on average` : i.videoId ? 'Results arrive with the next shift' : 'No link given, so no results'}</span></li>)}</ul></>}
        </section>
      </div>
      {opened && <ItemDialog item={opened} onClose={() => setOpen(null)} onReject={() => { setOpen(null); setRejecting(opened); }} />}
      {rejecting && <AskLine title={`Why not “${rejecting.title}”?`} hint="One line is enough. The crew remembers it for every idea after this. You can also leave it empty." button="Reject" onClose={() => setRejecting(null)} onDone={(v) => void run(() => actions.reject(rejecting.id, v))} />}
      {uploaded && <AskLine title="Mark as uploaded" hint="Paste the YouTube link so the crew can follow how it does. You can also leave it empty." placeholder="https://youtu.be/…" button="Mark uploaded" onClose={() => setUploaded(null)} onDone={(v) => void run(() => actions.markUploaded(uploaded.id, v))} />}
      {ws.demo && <p className="dim small">Want to see where the numbers come from? <Link href={`${base}/channel`}>Open the channel page</Link></p>}
    </>
  );
}

export function Decision({ item: i, onReject }: { item: Item; onReject: () => void }) {
  const { ws, run, busy } = useDesk();
  const approve = () => run(() => actions.approve(i.id));
  if (i.clip) {
    return (
      <article className="card">
        <h3>{i.title}</h3>
        {!ws.demo && <video controls preload="metadata" playsInline src={`/api/preview/${i.id}`} />}
        <p className="dim">{i.clip.file}, {clock(i.clip.from)} to {clock(i.clip.to)}. {i.clip.why}</p>
        <div className="row"><button className="primary" disabled={busy} onClick={approve}>Keep it</button><button onClick={onReject}>Reject</button></div>
      </article>
    );
  }
  const d = i.idea;
  return (
    <article className="card">
      <h3>{i.title}</h3>
      <p>{d.story}</p>
      {d.hook && <blockquote>{d.hook}</blockquote>}
      <p className="dim">{i.kind === 'short' ? 'Short' : `Long video, about ${d.minutes} min`}. {d.why}</p>
      {d.evidence?.map((e) => <p className="evidence" key={e.id}><b>{e.ratio}x</b> “{e.title}” on {e.rival}</p>)}
      {i.error && <p className="bad">{i.error}</p>}
      <div className="row"><button className="primary" disabled={busy} onClick={approve}>Approve</button><button onClick={onReject}>Reject</button></div>
    </article>
  );
}

function OwnIdea() {
  const { run, busy } = useDesk();
  return (
    <form className="card" onSubmit={async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const v = valuesOf(form);
      const r = await run(() => actions.ownIdea({ text: v.text!, kind: v.kind as 'long' | 'short', minutes: Number(v.minutes) }));
      if (r.ok) form.reset();
    }}>
      <h3>Bring your own idea</h3>
      <textarea name="text" aria-label="Your idea" placeholder="A school where one roll number is never absent" required minLength={10} maxLength={3000} />
      <div className="row">
        <select name="kind" aria-label="Format" defaultValue="long"><option value="long">Long video</option><option value="short">Short</option></select>
        <label className="inline">Minutes <input name="minutes" type="number" min="0.5" max="15" step="0.5" defaultValue="5" /></label>
        <button disabled={busy}>Write it</button>
      </div>
    </form>
  );
}

function Welcome() {
  const { base } = useDesk();
  return (
    <section className="report"><h1>Connect your channel to start the first shift</h1><p className="dim">It takes about ten minutes, once. The crew gets read-only access and cannot change anything on YouTube.</p><Link className="button primary" href={`${base}/settings`}>Open Settings</Link></section>
  );
}
