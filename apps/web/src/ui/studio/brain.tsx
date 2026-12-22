'use client';
import { ago } from '@nightcrew/core';
import { DEPTS, type DeptId, FORMATS, RULE_PACKS } from '@nightcrew/core/studio';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { backup, download, restore } from '@/studio/store.ts';
import { BrainMap, type Cluster } from '../brain-map.tsx';
import { useStudio } from './context.tsx';

const size = (n: number) => (n < 1_000_000 ? `${Math.max(n ? 1 : 0, Math.round(n / 1000))} KB` : `${(n / 1_000_000).toFixed(1)} MB`);
export function LocalBrain() {
  const { saved, teach, forget, open, removeProject, reload, say, agents, enabled, busy } = useStudio();
  const router = useRouter();
  const [sure, setSure] = useState<string | null>(null);
  const used = useMemo(() => new Blob([JSON.stringify(saved)]).size, [saved]);
  const clusters = useMemo<Cluster[]>(() => [
    { id: 'rules', label: 'Your rules', tone: 'accent', nodes: saved.brain.map((b) => ({ id: b.id, text: b.text })) },
    { id: 'projects', label: 'Projects', tone: 'good', nodes: saved.projects.map((p) => ({ id: p.id, text: p.result.title })) },
    ...(Object.keys(DEPTS) as DeptId[]).map((d): Cluster => ({ id: d, label: DEPTS[d], tone: 'plain', nodes: agents.filter((a) => a.dept === d && enabled.has(a.id)).flatMap((a) => a.rules.map((r, i) => ({ id: `${a.id}${i}`, text: `${a.name}: ${r}` }))) })),
  ], [saved.brain, saved.projects, agents, enabled]);
  return (
    <div className="stack wide">
      <div className="title row between"><div><h1>Local Brain</h1><p className="mono">{size(used)} local, 0 KB cloud</p></div>
        <div className="row">
          <button onClick={() => download('nightcrew-studio-backup.json', backup(saved), 'application/json')}>Export backup</button>
          <label className="button">Import backup<input className="hide" type="file" accept="application/json,.json" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { const n = await restore(await f.text()); await reload(); say(`${n} items brought in.`); } catch (x) { say(x instanceof Error ? x.message : 'The file could not be read.'); } }} /></label>
        </div>
      </div>
      <BrainMap clusters={clusters} centre="Brain" label="Map of your rules, projects and the rules of every agent that is on" />
      <div className="halves">
        <section className="stack">
          <h2>Permanent rules</h2>
          <form className="row nowrap" onSubmit={async (e) => { e.preventDefault(); const form = e.currentTarget; const text = String(new FormData(form).get('t')); form.reset(); await teach(text); }}><input name="t" required minLength={3} maxLength={400} aria-label="New rule" placeholder="Narrator never says “guys”" /><button className="primary">Add rule</button></form>
          {saved.brain.length ? <ul className="plain">{saved.brain.map((b) => <li key={b.id} className="row between nowrap"><span>{b.text}<small className="dim">{b.source === 'you' ? 'You added this' : 'From a draft you rejected'}, {ago(new Date(b.at))}</small></span><button className="quiet" onClick={() => void forget(b.id)}>Delete</button></li>)}</ul> : <p className="empty">No rules yet. Add one, or reject a draft and say why.</p>}
        </section>
        <section className="stack">
          <h2>Projects</h2>
          {saved.projects.length ? <ul className="plain">{saved.projects.map((p) => <li key={p.id} className="row between nowrap"><span><button className="link" disabled={busy} onClick={() => { open(p); router.push('/studio'); }}>{p.result.title}</button><small className="dim">{RULE_PACKS[p.brief.pack]?.name}, {FORMATS[p.brief.format]}, {p.status === 'approved' ? 'approved' : 'draft'}, {ago(new Date(p.updatedAt))}</small></span>{sure === p.id ? <button className="bad" onClick={() => { setSure(null); void removeProject(p.id); }}>Delete for good</button> : <button className="quiet" onClick={() => setSure(p.id)}>Delete</button>}</li>)}</ul> : <p className="empty">Projects you run are kept here, on this device.</p>}
        </section>
      </div>
      <p className="dim">Everything here lives in this browser only. Clearing site data deletes it, so export a backup now and then.</p>
    </div>
  );
}
