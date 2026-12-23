'use client';
import { isLate, nextStep, runway, STEPS, stageOf } from '@nightcrew/core';
import Link from 'next/link';
import * as actions from '@/server/actions.ts';
import { ChangeList } from './changes.tsx';
import { useDesk } from './context.tsx';
import { DecisionList } from './decision.tsx';
import { FirstChannel, SetupSteps } from './setup.tsx';
import { Timeline } from './timeline.tsx';

export function Today() {
  const { ws, base } = useDesk();
  if (!ws.channel) return <FirstChannel />;
  const deciding = ws.items.filter((i) => i.status === 'needs_you').length;
  const learned = ws.changes.filter((c) => !c.undone).slice(0, 3);
  return (
    <div className="stack far">
      <section className="stack">
        <Runway />
        <Timeline />
      </section>
      <SetupSteps />
      <div className="today">
        {deciding > 0 && (
          <section className="stack">
            <h2>
              {deciding} {deciding === 1 ? 'idea needs' : 'ideas need'} your yes or no
            </h2>
            <DecisionList limit={3} />
          </section>
        )}
        <div className="stack far">
          <Report />
          <NextUp />
          {learned.length > 0 && (
            <section className="stack">
              <h2>What the crew learned</h2>
              <ChangeList changes={learned} />
              <Link href={`${base}/brain`}>Open the brain</Link>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

/** The one thing a daily channel has to know: how long it can keep going. */
function Runway() {
  const { ws, now, when, base } = useDesk();
  const c = ws.channel!;
  const r = runway(ws.items, c.profile.cadence, ws.setup.timeZone, 30, now);
  const first = r.slots[0];
  const waiting = ws.items.find((i) => i.id === first?.itemId);
  let [title, text]: [string, React.ReactNode] = [
    'No upload days are set',
    <Link key="s" href={`${base}/settings#schedule`}>
      Choose the days and the time
    </Link>,
  ];
  if (r.ready > 0) {
    title = `You are covered until ${when(r.readyUntil!, 'day')}`;
    text = `${r.ready} finished ${r.ready === 1 ? 'video' : 'videos'} in a row. ${r.gap ? `The first gap is ${when(r.gap)}.` : ''}`;
  } else if (first && waiting) {
    const step = nextStep(waiting);
    title = `“${waiting.title}” goes out ${when(first.at)}`;
    text =
      stageOf(waiting) === 'write'
        ? 'The crew is still writing it.'
        : `Next step: ${step ? STEPS[step].todo.toLowerCase() : 'publish it'}.`;
  } else if (first) {
    title = `Nothing is ready for ${when(first.at)}`;
    text = ws.items.some((i) => i.status === 'needs_you')
      ? 'Approve an idea and it takes the next free slot.'
      : 'Add your own idea to an empty slot, or let the crew bring some with the next shift.';
  }
  return (
    <div>
      <h1>{title}</h1>
      <p className="quiet">{text}</p>
    </div>
  );
}

function Report() {
  const { ws, run, when } = useDesk();
  const r = ws.report;
  if (!r)
    return (
      <section className="stack close">
        <h2>No report yet</h2>
        <p className="quiet">
          The crew leaves one after every shift, daily at {String(ws.setup.dailyHour).padStart(2, '0')}:00.{' '}
          <button type="button" className="link" onClick={() => run(() => actions.runCrew('daily'))}>
            Run a shift now
          </button>
        </p>
      </section>
    );
  const facts: [string, string][] = [
    ['What changed', r.fell],
    ['Where viewers leave', r.leave],
    ...r.topics.slice(0, 2).map((t): [string, string] => ['Rising in your niche', `${t.topic}: ${t.why}`]),
  ];
  return (
    <section className="report">
      <h2>{r.headline}</h2>
      {r.fix && (
        <p className="fix">
          <strong>Fix next</strong> {r.fix}
        </p>
      )}
      <dl className="facts">
        {facts
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k + v}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
      </dl>
      <p className="quiet small">
        {when(`${r.day}T12:00:00Z`, 'day')}, written{' '}
        {r.brain === 'numbers'
          ? 'from the numbers alone'
          : r.brain === 'claude'
            ? 'by Claude on your PC'
            : r.brain === 'local'
              ? 'by the model on your PC'
              : 'with Gemini'}
      </p>
    </section>
  );
}

/** The next hand-made step of each video that is being made, soonest first. */
function NextUp() {
  const { ws, now, itemPath, when } = useDesk();
  const making = ws.items
    .filter((i) => stageOf(i) === 'make' && i.kind !== 'clip')
    .sort((a, b) => (a.plannedFor ?? '9').localeCompare(b.plannedFor ?? '9'))
    .slice(0, 4);
  if (!making.length) return null;
  return (
    <section className="stack">
      <h2>Your next steps</h2>
      <ul className="lines">
        {making.map((i) => {
          const step = nextStep(i)!;
          return (
            <li key={i.id} className="row between nowrap">
              <Link href={itemPath(i)}>
                {STEPS[step].name} for “{i.title}”
              </Link>
              <span className={`small figure ${isLate(i, now) ? 'bad' : 'quiet'}`}>
                {!i.plannedFor ? 'No date' : isLate(i, now) ? 'Behind' : when(i.plannedFor, 'day')}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
