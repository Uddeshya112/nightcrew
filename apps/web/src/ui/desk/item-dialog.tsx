'use client';
import { useState } from 'react';
import * as actions from '@/server/actions.ts';
import type { Item } from '@/server/types.ts';
import { CopyButton, Dialog } from './common.tsx';
import { useDesk } from './context.tsx';

const TABS = ['Checks', 'Script', 'Titles and thumbnails', 'Description and tags'] as const;

export function ItemDialog({ item: i, onClose, onReject }: { item: Item; onClose: () => void; onReject: () => void }) {
  return <Dialog title={i.title} onClose={onClose} wide>{i.clip ? <Clip item={i} /> : i.pack && <Pack item={i} onClose={onClose} onReject={onReject} />}</Dialog>;
}

function Copyable({ label, text }: { label: string; text: string }) {
  return <div className="copyable"><div className="row between"><h3>{label}</h3><CopyButton text={text} /></div><p className="prose box">{text || 'Empty'}</p></div>;
}

function Clip({ item: i }: { item: Item }) {
  const { ws } = useDesk();
  const c = i.clip!;
  return (
    <div className="stack">
      {!ws.demo && <video controls playsInline src={`/api/preview/${i.id}`} />}
      {c.path && <p className="dim">The full quality file is on your PC: <code>{c.path}</code></p>}
      <Copyable label="Title" text={i.title} /><Copyable label="Description" text={c.description} /><Copyable label="Tags" text={c.tags.join(', ')} />
      <PlanFor item={i} />
    </div>
  );
}

function Pack({ item: i, onClose, onReject }: { item: Item; onClose: () => void; onReject: () => void }) {
  const { run, busy } = useDesk();
  const [tab, setTab] = useState<(typeof TABS)[number]>('Checks');
  const p = i.pack!;
  return (
    <div className="stack">
      <div className="row"><CopyButton primary text={p.prompt} label="Copy the production prompt for Claude" /><CopyButton text={p.scenes.map((s) => s.voice).join('\n\n')} label="Copy voiceover" /><button className="quiet" onClick={onReject}>Reject</button></div>
      <div className="tabs" role="tablist">{TABS.map((t) => <button key={t} role="tab" aria-selected={t === tab} onClick={() => setTab(t)}>{t}</button>)}</div>
      {tab === 'Checks' && (
        <>
          <p className="verdict">{p.verdict}</p>
          <ul className="checks">{p.checks.map((c) => <li key={c.name} data-ok={c.ok}><svg viewBox="0 0 16 16" width="16" height="16" role="img" aria-label={c.ok ? 'Passed' : 'Flagged'}><path d={c.ok ? 'M2.500 8.500l3.500 3.500 7.500-8' : 'M8 2.500v7M8 12.500v1'} fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" /></svg><strong>{c.name}</strong><span className="dim">{c.note}</span></li>)}</ul>
          <form className="row nowrap" onSubmit={async (e) => {
            e.preventDefault();
            const note = String(new FormData(e.currentTarget).get('note'));
            if ((await run(() => actions.requestChange(i.id, note))).ok) onClose();
          }}><input name="note" required minLength={3} aria-label="What should change" placeholder="Ask for a change: shorten scene 3, hide the twist better" /><button disabled={busy}>Rewrite</button></form>
        </>
      )}
      {tab === 'Script' && (
        <>
          <ol className="scenes">{p.scenes.map((s, n) => <li key={n}><p>{s.voice}</p><p className="dim">{s.visual}</p>{s.sound && <p className="dim">Sound: {s.sound}</p>}</li>)}</ol>
          {p.characters.length > 0 && <div><h3>Characters</h3><ul className="plain">{p.characters.map((c) => <li key={c.name}><strong>{c.name}</strong><span className="dim">{c.look}</span></li>)}</ul></div>}
        </>
      )}
      {tab === 'Titles and thumbnails' && (
        <>
          <ul className="plain">{p.titles.map((t) => <li key={t} className="row between nowrap"><strong>{t}</strong><CopyButton text={t} /></li>)}</ul>
          {p.thumbnails.map((t, n) => <div className="box" key={n}><div className="row between"><h3>{t.text || 'No text'}</h3><CopyButton text={t.prompt} label="Copy image prompt" /></div><p>{t.idea}</p></div>)}
        </>
      )}
      {tab === 'Description and tags' && <><Copyable label="Description" text={p.description} /><Copyable label="Tags" text={p.tags.join(', ')} /><Copyable label="Pinned comment" text={p.pinned} /></>}
      <PlanFor item={i} />
    </div>
  );
}

function PlanFor({ item: i }: { item: Item }) {
  const { run } = useDesk();
  const local = i.plannedFor ? new Date(Date.parse(i.plannedFor) - new Date(i.plannedFor).getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : '';
  return (
    <form className="row plan" onSubmit={(e) => { e.preventDefault(); const v = String(new FormData(e.currentTarget).get('at')); void run(() => actions.plan(i.id, v ? new Date(v).toISOString() : '')); }}>
      <label className="inline">Upload on <input type="datetime-local" name="at" defaultValue={local} /></label><button>Save date</button>
    </form>
  );
}
