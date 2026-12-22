'use client';
import { type RunwaySlot, runway, STAGES, STEP_IDS, type Stage, type StepsDone, stageOf } from '@nightcrew/core';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { Icon } from '../kit/icon.tsx';
import { useDesk } from './context.tsx';

const DAY = 86_400_000;
const BEFORE = 3;
const DAYS = 14;

interface Clip {
  key: string;
  day: string;
  at: string;
  row: 'long' | 'short';
  title: string;
  stage: Stage;
  href: string | null;
  steps: StepsDone | null;
}

/** The channel as an editing timeline: what went out, what is ready, and where the gaps are. */
export function Timeline() {
  const { ws, now, when, setAdding, itemPath } = useDesk();
  const scroller = useRef<HTMLDivElement>(null);
  const zone = ws.setup.timeZone;
  const cadence = ws.channel?.profile.cadence;
  useEffect(() => {
    // On a phone, start with today in view and not three days ago.
    const el = scroller.current;
    const head = el?.querySelector<HTMLElement>('.playhead');
    if (el && head) el.scrollLeft = Math.max(0, head.offsetLeft - el.clientWidth * 0.28);
  }, []);
  if (!cadence) return null;

  const dayOf = (at: number) => new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(at);
  const days = Array.from({ length: DAYS }, (_, i) => dayOf(now + (i - BEFORE) * DAY));
  const clips: Clip[] = [];
  const own = new Set(ws.items.map((i) => i.videoId).filter(Boolean));
  for (const v of ws.videos) {
    if (own.has(v.id) || v.privacy !== 'public') continue;
    clips.push({
      key: v.id,
      day: dayOf(Date.parse(v.publishedAt)),
      at: v.publishedAt,
      row: v.short ? 'short' : 'long',
      title: v.title,
      stage: 'live',
      href: null,
      steps: null,
    });
  }
  for (const i of ws.items) {
    const at = i.status === 'done' ? ws.videos.find((v) => v.id === i.videoId)?.publishedAt : i.plannedFor;
    if (!at || i.status === 'needs_you') continue;
    clips.push({
      key: `i${i.id}`,
      day: dayOf(Date.parse(at)),
      at,
      row: i.kind === 'long' ? 'long' : 'short',
      title: i.title,
      stage: stageOf(i),
      href: itemPath(i),
      steps: i.status === 'ready' ? i.steps : null,
    });
  }
  const slots = runway(ws.items, cadence, zone, DAYS - BEFORE, now).slots;
  const rows = (['long', 'short'] as const).filter(
    (r) => cadence[r].days.length || clips.some((c) => c.row === r && days.includes(c.day)),
  );
  const clockNow = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .format(now)
    .split(':')
    .map(Number);
  const through = (BEFORE + (clockNow[0]! * 60 + clockNow[1]!) / 1440) / DAYS;

  return (
    <div className="timeline">
      <div className="timeline-heads" aria-hidden="true">
        <span />
        {rows.map((r) => (
          <span key={r}>{r === 'long' ? 'Long' : 'Shorts'}</span>
        ))}
      </div>
      <div className="timeline-scroll" ref={scroller}>
        <div className="timeline-grid" style={{ '--days': DAYS } as React.CSSProperties}>
          {days.map((d, i) => (
            <time key={d} dateTime={d} data-today={i === BEFORE}>
              {i === BEFORE ? 'Today' : when(`${d}T12:00:00Z`, 'day')}
            </time>
          ))}
          {rows.map((r) =>
            days.map((d) => (
              <div className="timeline-cell" key={`${r}${d}`}>
                {clips
                  .filter((c) => c.row === r && c.day === d)
                  .sort((a, b) => a.at.localeCompare(b.at))
                  .map((c) => (
                    <TimelineClip key={c.key} clip={c} label={`${c.title}, ${STAGES[c.stage].name}, ${when(c.at)}`} />
                  ))}
                {slots
                  .filter((s) => s.kind === r && s.day === d && s.state === 'empty')
                  .map((s) => (
                    <EmptySlot
                      key={s.at}
                      slot={s}
                      label={`Empty slot, ${when(s.at)}. Add a video`}
                      onAdd={() => setAdding({ at: s.at })}
                    />
                  ))}
              </div>
            )),
          )}
          <i className="playhead" style={{ left: `${through * 100}%` }} aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}

function TimelineClip({ clip: c, label }: { clip: Clip; label: string }) {
  const inner = (
    <>
      <span className="clip-bar">
        <span>{c.title}</span>
      </span>
      {c.steps && (
        <span className="track" aria-hidden="true">
          {STEP_IDS.map((s) => (
            <i key={s} data-done={Boolean(c.steps?.[s])} />
          ))}
        </span>
      )}
    </>
  );
  return c.href ? (
    <Link className="clip mini" data-stage={c.stage} href={c.href} aria-label={label} title={label}>
      {inner}
    </Link>
  ) : (
    <span className="clip mini" data-stage={c.stage} title={label}>
      {inner}
    </span>
  );
}
function EmptySlot({ slot, label, onAdd }: { slot: RunwaySlot; label: string; onAdd: () => void }) {
  const { when } = useDesk();
  return (
    <button type="button" className="slot" aria-label={label} title={label} onClick={onAdd}>
      <Icon name="plus" size={16} />
      <span className="figure">{when(slot.at, 'time')}</span>
    </button>
  );
}
