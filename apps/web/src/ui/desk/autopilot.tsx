'use client';
import { ago, CREW, isLate, STAGES, stageOf } from '@nightcrew/core';
import Link from 'next/link';
import * as actions from '@/server/actions.ts';
import { Empty } from '../kit/parts.tsx';
import { useDesk } from './context.tsx';

/** One screen for "is it working on its own?": the switch, what it reads, what needs you, what it did. */
export function Autopilot() {
  const { ws, base, now, run, busy, itemPath, when } = useDesk();
  if (!ws.channel) return <Empty>Add your channel first.</Empty>;
  const on = ws.channel.profile.autopilot;
  const reading: [string, number, string][] = [
    ['Your videos', ws.videos.length, 'channel'],
    ['Channels watched', ws.rivals.length, 'research'],
    ['Videos studied', ws.finds.length, 'research'],
    ['Comments', ws.comments.length, 'comments'],
    ['Things remembered', ws.memories.length, 'brain'],
  ];
  const attention = [
    ...ws.items
      .filter((i) => i.status === 'needs_you')
      .map((i) => ({ key: `d${i.id}`, href: itemPath(i), title: i.title, why: 'Waiting for your yes or no' })),
    ...ws.items
      .filter((i) => i.status !== 'needs_you' && isLate(i, now))
      .map((i) => ({ key: `l${i.id}`, href: itemPath(i), title: i.title, why: 'Behind its upload date' })),
    ...ws.items
      .filter((i) => i.status === 'ready' && i.pack?.checks.some((c) => !c.ok))
      .map((i) => ({ key: `c${i.id}`, href: itemPath(i), title: i.title, why: 'The quality check flagged it' })),
  ];
  const queue = ws.items
    .filter((i) => i.plannedFor && (i.status === 'making' || i.status === 'ready'))
    .sort((a, b) => a.plannedFor!.localeCompare(b.plannedFor!))
    .slice(0, 8);
  const activity = ws.runs
    .flatMap((r) => r.log.map((l, n) => ({ ...l, key: `${r.id}-${n}` })))
    .filter((l) => l.level === 'step')
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 8);

  return (
    <div className="stack far">
      <div className="row between">
        <div>
          <h1>Autopilot is {on ? 'on' : 'off'}</h1>
          <p className="quiet">
            {on
              ? 'Each day the best idea is written up without waiting for you. Uploading stays yours.'
              : 'Turn it on and the best idea of each day is written up on its own.'}
          </p>
        </div>
        <button type="button" className="primary" disabled={busy} onClick={() => run(() => actions.setAutopilot(!on))}>
          {on ? 'Turn off' : 'Turn on'}
        </button>
      </div>

      <section className="stack close">
        <h2>What it is reading</h2>
        <dl className="numbers">
          {reading.map(([label, n, page]) => (
            <div key={label}>
              <dt className="quiet">
                <Link href={`${base}/${page}`}>{label}</Link>
              </dt>
              <dd>
                <strong className="figure">{n}</strong>
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="stack close">
        <h2>Needs you</h2>
        {attention.length ? (
          <ul className="lines">
            {attention.slice(0, 8).map((a) => (
              <li key={a.key} className="row between">
                <Link href={a.href}>{a.title}</Link>
                <span className="small quiet">{a.why}</span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>Nothing. The crew has what it needs.</Empty>
        )}
      </section>

      <section className="stack close">
        <h2>Going out next</h2>
        {queue.length ? (
          <ul className="lines">
            {queue.map((i) => (
              <li key={i.id} className="row between">
                <Link href={itemPath(i)}>{i.title}</Link>
                <span className="small quiet figure">
                  {when(i.plannedFor!, 'day')}, {STAGES[stageOf(i)].name}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>No video has an upload date yet.</Empty>
        )}
      </section>

      <section className="stack close">
        <h2>Done lately</h2>
        {activity.length ? (
          <ul className="lines">
            {activity.map((l) => (
              <li key={l.key} className="row between">
                <span>
                  <strong>{CREW[l.crew]?.name}</strong> {l.text}
                </span>
                <time className="small quiet" dateTime={l.at}>
                  {ago(l.at, now)}
                </time>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>Nothing yet.</Empty>
        )}
      </section>
    </div>
  );
}
