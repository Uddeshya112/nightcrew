'use client';
import { CREW, CREW_IDS } from '@nightcrew/core';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import * as actions from '@/server/actions.ts';
import type { JobView, Workspace } from '@/server/types.ts';
import { CrewMember, Logo } from '../crew-art.tsx';
import { ThemeToggle } from '../theme-toggle.tsx';
import { Dialog } from './common.tsx';
import { DeskProvider, useDesk } from './context.tsx';

export const PAGES = {
  board: 'Board', channel: 'Channel', research: 'Research', shorts: 'Shorts', inbox: 'Inbox', memory: 'Memory', settings: 'Settings',
} as const;
export type Page = keyof typeof PAGES;

const ICONS: Record<Page, string> = {
  board: 'M3 4h4v12H3zM8.5 4h4v8h-4zM14 4h4v5h-4z', channel: 'M3 15l5-6 3.5 3.5L18 5M3 18h15', research: 'M9 4a5 5 0 1 0 0 10A5 5 0 0 0 9 4zM13 13l4.5 4.5',
  shorts: 'M6 3h9v15H6zM9 8l4 2.5L9 13z', inbox: 'M3 5h15v10h-9l-4 3v-3H3z', memory: 'M10.5 3a6 6 0 0 0-3 11.200V17h6v-2.800A6 6 0 0 0 10.500 3zM8 19h5', settings: 'M4 6h13M4 11h13M4 16h13M7 4v4M13 9v4M9 14v4',
};

export function DeskShell({ ws, page, children }: { ws: Workspace; page: Page; children: React.ReactNode }) {
  return <DeskProvider ws={ws}><Frame page={page}>{children}</Frame></DeskProvider>;
}

function Frame({ page, children }: { page: Page; children: React.ReactNode }) {
  const { ws, base, run } = useDesk();
  const jobs = useLive(ws);
  const running = jobs.find((j) => j.status === 'running');
  const waiting = jobs.filter((j) => j.status === 'waiting').length;
  const last = jobs.at(-1);
  const [hidden, setHidden] = useState(0);
  const needs = ws.items.filter((i) => i.status === 'needs_you').length;
  return (
    <div className="desk">
      <aside>
        <Link href="/" aria-label="Nightcrew home"><Logo /></Link>
        <nav aria-label="Desk">
          {(Object.keys(PAGES) as Page[]).map((p) => (
            <Link key={p} href={p === 'board' ? base : `${base}/${p}`} aria-current={p === page ? 'page' : undefined}>
              <svg viewBox="0 0 21 21" width="19" height="19" aria-hidden="true"><path d={ICONS[p]} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" /></svg>
              {PAGES[p]}{p === 'board' && needs > 0 && <b>{needs}</b>}
            </Link>
          ))}
        </nav>
        <div className="aside-foot">
          <a className="pc" href="/studio"><span>Studio<small>53 agents, runs in your browser</small></span></a>
          {ws.channels.length > 1 && (
            <select aria-label="Channel" value={ws.channel?.id} onChange={(e) => { const id = e.target.value; void run(() => actions.switchChannel(id)); }}>
              {ws.channels.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          )}
          <PcStatus />
        </div>
      </aside>
      <div className="stage">
        <div className="shift">
          <ul className="windows" aria-label="Crew">
            {CREW_IDS.map((id) => (
              <li key={id} data-crew={id} data-lit={running?.crew === id} title={`${CREW[id].name}: ${CREW[id].job}`}><CrewMember id={id} /><span>{CREW[id].name}</span></li>
            ))}
          </ul>
          <p className="now" role="status">
            {running ? <><strong>{CREW[running.crew].name}</strong> {running.step}{waiting > 0 && <span className="dim"> ({waiting} more waiting)</span>}</>
              : last?.status === 'failed' && last.id !== hidden ? <><span className="bad">{CREW[last.crew].name} stopped: {last.error}</span> <button className="quiet" onClick={() => setHidden(last.id)}>Dismiss</button></>
              : waiting ? 'Starting the next job' : 'The crew is off shift. Everything is up to date.'}
          </p>
          <div className="row"><ThemeToggle /><button className="primary" onClick={() => run(() => actions.runCrew('daily'))}>Run tonight’s shift</button></div>
        </div>
        {ws.demo && <p className="notice">You are looking at sample data. The channel and numbers are invented; the analysis runs on the real code. <Link href="/">About Nightcrew</Link></p>}
        <main>{children}</main>
        {ws.channel && <AskBar />}
      </div>
    </div>
  );
}

/** Follows running jobs, and reloads the page's data when something finished. */
function useLive(ws: Workspace): JobView[] {
  const router = useRouter();
  const [jobs, setJobs] = useState(ws.jobs);
  const shown = useRef(ws.stamp);
  useEffect(() => { setJobs(ws.jobs); shown.current = ws.stamp; }, [ws.jobs, ws.stamp]);
  const active = jobs.some((j) => j.status === 'running' || j.status === 'waiting');
  useEffect(() => {
    if (ws.demo) return;
    let stop = false;
    const tick = async () => {
      if (!document.hidden) {
        try {
          const r = await fetch('/api/live', { cache: 'no-store' });
          if (r.ok && !stop) {
            const live = (await r.json()) as { jobs: JobView[]; stamp: string };
            setJobs(live.jobs);
            if (shown.current !== live.stamp) router.refresh();
          }
        } catch { /* offline for a moment, try again next time */ }
      }
      if (!stop) timer = setTimeout(tick, active ? 2000 : 8000);
    };
    let timer = setTimeout(tick, active ? 1000 : 4000);
    return () => { stop = true; clearTimeout(timer); };
  }, [ws.demo, active, router]);
  return jobs;
}

function PcStatus() {
  const { ws, base } = useDesk();
  const pc = ws.companions.find((c) => c.online) ?? ws.companions[0];
  return (
    <Link href={`${base}/settings#pc`} className="pc" data-online={pc?.online ?? false}>
      <i aria-hidden="true" /><span>{pc ? pc.name : 'No PC paired'}<small>{!pc ? 'Pair it in Settings' : !pc.online ? 'Offline' : pc.info?.claude ? 'Online, Claude Code ready' : 'Online, no Claude Code'}</small></span>
    </Link>
  );
}

function AskBar() {
  const { ws, run, busy, say } = useDesk();
  const [answer, setAnswer] = useState<{ q: string; a: string } | null>(null);
  const [asking, setAsking] = useState(false);
  return (
    <>
      <form
        className="askbar"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const q = String(new FormData(form).get('q')).trim();
          if (!q) return;
          if (ws.demo) return say('Questions are answered in your own copy, from your own numbers.');
          setAsking(true);
          const r = await run(() => actions.ask(q));
          setAsking(false);
          if (r.answer) { setAnswer({ q, a: r.answer }); form.reset(); }
        }}
      >
        <input name="q" aria-label="Ask the crew" placeholder="Ask the crew: what was the biggest mistake in my last three videos?" maxLength={1000} />
        <button disabled={asking || busy}>{asking ? 'Thinking' : 'Ask'}</button>
      </form>
      {answer && <Dialog title={answer.q} onClose={() => setAnswer(null)}><p className="prose">{answer.a}</p></Dialog>}
    </>
  );
}
