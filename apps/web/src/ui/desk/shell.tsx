'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import * as actions from '@/server/actions.ts';
import type { Workspace } from '@/server/types.ts';
import { Icon, type IconName } from '../kit/icon.tsx';
import { Logo } from '../kit/logo.tsx';
import { Dialog } from '../kit/parts.tsx';
import { ThemeToggle } from '../kit/theme-toggle.tsx';
import type { Page } from '../pages.ts';
import { AddIdea } from './add-idea.tsx';
import { AskPanel } from './ask.tsx';
import { DeskProvider, useDesk } from './context.tsx';
import { LiveLine, useLive } from './live.tsx';

const NAMES: Record<Page, string> = {
  today: 'Today',
  videos: 'Videos',
  autopilot: 'Autopilot',
  brain: 'Brain',
  channel: 'Channel',
  research: 'Research',
  comments: 'Comments',
  shorts: 'Shorts',
  runs: 'Runs',
  settings: 'Settings',
};
/** The four places that matter on a phone. The rest is one tap further. */
const FIRST: Page[] = ['today', 'videos', 'autopilot', 'channel'];
const REST: Page[] = ['brain', 'research', 'comments', 'shorts', 'settings'];

export function DeskShell({ ws, page, children }: { ws: Workspace; page: Page; children: React.ReactNode }) {
  return (
    <DeskProvider ws={ws}>
      <Frame page={page}>{children}</Frame>
    </DeskProvider>
  );
}

function Frame({ page, children }: { page: Page; children: React.ReactNode }) {
  const { ws, base, run, asking, setAsking, adding, setAdding } = useDesk();
  const jobs = useLive(ws);
  const [more, setMore] = useState(false);
  const working = jobs.some((j) => j.status === 'running' || (j.status === 'waiting' && !j.runAfter));
  const deciding = ws.items.filter((i) => i.status === 'needs_you').length;
  useEffect(() => {
    const open = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setAsking(true);
      }
    };
    addEventListener('keydown', open);
    return () => removeEventListener('keydown', open);
  }, [setAsking]);

  const link = (p: Page, onClick?: () => void) => (
    <Link
      key={p}
      href={p === 'today' ? base : `${base}/${p}`}
      aria-current={p === page ? 'page' : undefined}
      onClick={onClick}
    >
      <Icon name={p as IconName} />
      <span>{NAMES[p]}</span>
      {p === 'today' && deciding > 0 && <b className="figure">{deciding}</b>}
    </Link>
  );
  return (
    <div className="desk">
      <aside>
        <Link href="/" aria-label="Nightcrew home">
          <Logo />
        </Link>
        <nav aria-label="Desk">
          {FIRST.map((p) => link(p))}
          <hr />
          {REST.map((p) => link(p))}
        </nav>
        <div className="aside-foot">
          <a className="plain button" href="/studio">
            Open the Studio
          </a>
          <Channels />
          <PcStatus />
        </div>
      </aside>

      <div className="stage">
        <header className="top">
          <Link href="/" className="top-mark" aria-label="Nightcrew home">
            <Logo mark />
          </Link>
          <strong className="top-channel grow">{ws.channel?.title ?? 'Your desk'}</strong>
          <ThemeToggle />
          <button type="button" onClick={() => setAsking(true)} aria-keyshortcuts="Control+K Meta+K">
            <Icon name="ask" size={19} /> Ask
          </button>
          {ws.channel && (
            <button
              type="button"
              className="run"
              disabled={working}
              onClick={() => run(() => actions.runCrew('daily'))}
            >
              {working ? 'Working' : 'Run the shift now'}
            </button>
          )}
        </header>
        <LiveLine jobs={jobs} />
        {ws.demo && (
          <p className="notice small">
            <span>Sample channel. The numbers are invented, the analysis and the memory run on the real code.</span>
            <Link href="/">About Nightcrew</Link>
          </p>
        )}
        <main>{children}</main>
      </div>

      <nav className="tabbar" aria-label="Desk">
        {FIRST.map((p) => link(p))}
        <button type="button" aria-expanded={more} data-current={REST.includes(page)} onClick={() => setMore(true)}>
          <Icon name="more" />
          <span>More</span>
        </button>
      </nav>
      {more && (
        <Dialog title="More" onClose={() => setMore(false)} className="sheet">
          <nav className="more" aria-label="More pages">
            {REST.map((p) => link(p, () => setMore(false)))}
            <a href="/studio">
              <Icon name="file" />
              <span>Studio</span>
            </a>
          </nav>
          <Channels />
          <PcStatus />
        </Dialog>
      )}
      {asking && <AskPanel onClose={() => setAsking(false)} />}
      {adding && <AddIdea at={adding.at} onClose={() => setAdding(null)} />}
    </div>
  );
}

function Channels() {
  const { ws, run } = useDesk();
  if (ws.channels.length < 2) return null;
  return (
    <select
      aria-label="Channel"
      value={ws.channel?.id}
      onChange={(e) => void run(() => actions.switchChannel(e.target.value))}
    >
      {ws.channels.map((c) => (
        <option key={c.id} value={c.id}>
          {c.title}
        </option>
      ))}
    </select>
  );
}

function PcStatus() {
  const { ws, base } = useDesk();
  const pc = ws.companions.find((c) => c.online) ?? ws.companions[0];
  if (!pc) return null;
  return (
    <Link href={`${base}/settings?advanced=1#pc`} className="lamp small quiet" data-on={pc.online}>
      {pc.name},{' '}
      {!pc.online ? 'offline' : pc.info?.claude ? 'Claude Code ready' : pc.info?.local ? 'local model ready' : 'online'}
    </Link>
  );
}
