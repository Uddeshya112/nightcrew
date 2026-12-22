'use client';
import {
  clock,
  count,
  isLate,
  nextStep,
  percent,
  STAGE_IDS,
  STAGES,
  STEP_IDS,
  STEPS,
  type Stage,
  stageOf,
} from '@nightcrew/core';
import Link from 'next/link';
import { useState } from 'react';
import type { Item } from '@/server/types.ts';
import { Icon } from '../kit/icon.tsx';
import { Sparkline } from '../kit/sparkline.tsx';
import { useDesk } from './context.tsx';
import { Decision } from './decision.tsx';

/** Every video by stage, from idea to published. */
export function Videos() {
  const { ws, setAdding } = useDesk();
  const by = Object.fromEntries(STAGE_IDS.map((s) => [s, ws.items.filter((i) => stageOf(i) === s)])) as Record<
    Stage,
    Item[]
  >;
  for (const s of ['write', 'make', 'publish'] as const)
    by[s].sort((a, b) => (a.plannedFor ?? '9').localeCompare(b.plannedFor ?? '9'));
  // On a phone one stage is shown at a time. Start with the first that has something in it.
  const [shown, setShown] = useState<Stage>(() => STAGE_IDS.find((s) => by[s].length) ?? 'decide');
  return (
    <>
      <div className="row between">
        <h1>Videos</h1>
        <button type="button" onClick={() => setAdding({})}>
          <Icon name="plus" size={17} /> Add your own idea
        </button>
      </div>
      <div className="tabs stage-tabs" role="tablist" aria-label="Stage">
        {STAGE_IDS.map((s) => (
          <button type="button" role="tab" key={s} aria-selected={s === shown} onClick={() => setShown(s)}>
            {STAGES[s].name} <span className="figure">{by[s].length}</span>
          </button>
        ))}
      </div>
      <div className="board">
        {STAGE_IDS.map((s) => (
          <section key={s} data-stage={s} data-shown={s === shown}>
            <header>
              <h2>{STAGES[s].name}</h2>
              <span className="figure quiet">{by[s].length || ''}</span>
            </header>
            {by[s]
              .slice(0, s === 'live' ? 12 : 60)
              .map((i) => (s === 'decide' ? <Decision key={i.id} item={i} /> : <Card key={i.id} item={i} stage={s} />))}
            {!by[s].length && <p className="quiet small">{STAGES[s].about}</p>}
          </section>
        ))}
      </div>
    </>
  );
}

function Card({ item: i, stage }: { item: Item; stage: Stage }) {
  const { ws, now, when, itemPath } = useDesk();
  const step = nextStep(i);
  const flags = i.pack?.checks.filter((c) => !c.ok).length ?? 0;
  const curve = stage === 'live' ? ws.videos.find((v) => v.id === i.videoId)?.retention : null;
  return (
    <Link className="clip" data-stage={stage} href={itemPath(i)}>
      <h3 className="clip-bar">
        <span>{i.title}</span>
      </h3>
      <div className="clip-body small">
        {stage === 'make' && i.kind !== 'clip' && (
          <span
            className="track"
            role="img"
            aria-label={`${STEP_IDS.filter((s) => i.steps[s]).length} of ${STEP_IDS.length} steps done`}
          >
            {STEP_IDS.map((s) => (
              <i key={s} data-done={Boolean(i.steps[s])} />
            ))}
          </span>
        )}
        <span>
          {stage === 'write' && (i.error ?? 'Script, titles and checks are being written')}
          {stage === 'make' && step && STEPS[step].todo}
          {stage === 'publish' && (i.clip ? `Short, ${clock(i.clip.to - i.clip.from)}` : 'Everything is finished')}
          {stage === 'live' &&
            (i.result ? (
              <Result item={i} />
            ) : i.videoId ? (
              'First numbers come with the next shift'
            ) : (
              'No link given, so no numbers'
            ))}
        </span>
        {curve && <Sparkline values={curve.map((p) => p[1])} width={150} height={22} />}
        <span className="row between quiet figure">
          <span className={isLate(i, now) ? 'bad' : ''}>
            {i.plannedFor && stage !== 'live'
              ? `${when(i.plannedFor)}${isLate(i, now) ? ', behind' : ''}`
              : i.kind === 'long'
                ? 'Long video'
                : 'Short'}
          </span>
          {flags > 0 && stage !== 'live' && <span>{flags} flagged</span>}
        </span>
      </div>
    </Link>
  );
}

export function Result({ item: i }: { item: Item }) {
  const r = i.result;
  if (!r) return null;
  return (
    <>
      {count(r.views)} views{r.ratio != null && `, ${r.ratio}x your usual`}
      {r.avgPercent != null && `, ${percent(r.avgPercent)} watched`}
      {i.outcome?.inside != null &&
        (i.outcome.inside ? '. Landed as forecast' : `. Forecast was ${i.forecast?.low}x to ${i.forecast?.high}x`)}
    </>
  );
}
