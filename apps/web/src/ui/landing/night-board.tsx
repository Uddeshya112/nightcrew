'use client';
import { STEP_IDS, type Stage } from '@nightcrew/core';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '../kit/icon.tsx';

const DAY = 86_400_000;
const BEHIND = 3;
const AHEAD = 11;
/** How long one night stays on screen before the next one passes. */
const REST = 3_400;

/** Working titles for the board. Invented, like everything on the sample channel. */
const LONG = [
  'The Choir With One Voice Too Many',
  'The Night Nurse Signs Twice',
  'A Map of Our House',
  'Nobody Sits in Seat 12',
  'The Lighthouse That Faces Inland',
  'The Interpreter',
  'The Town That Sets Its Clocks Back',
  'Last Order at the Drowned Café',
  'He Knocked From the Inside',
  'The Well That Answers First',
  'Room 409 Was Never Built',
  'Two Moons Over Platform 6',
];
const SHORT = [
  'Camera Four',
  'The Customer at Flat Zero',
  'She Knocks at 3:33',
  'Do Not Count the Stairs',
  'One Chair Too Many',
];

/** Where a video stands, by how many nights are left until it goes out. */
function stageAt(nights: number): Stage | null {
  if (nights <= 0) return 'live';
  if (nights <= 2) return 'publish';
  if (nights <= 4) return 'make';
  if (nights === 5) return 'write';
  return nights === 6 ? 'decide' : null;
}
const stepsDone = (nights: number) => (nights <= 2 ? 4 : nights === 3 ? 3 : 1);
const pick = (list: string[], n: number) => list[((n % list.length) + list.length) % list.length]!;

/**
 * The publishing calendar as an editing timeline, built up night by night. Blocks grow as a video gets
 * closer to finished and sink back once it is out. The blade is now.
 */
export function NightBoard({ start }: { start: string }) {
  const [night, setNight] = useState(0);
  const [playing, setPlaying] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const day = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const label = (index: number) => day.format(Date.parse(start) + index * DAY).replace(',', '');

  useEffect(() => {
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) setPlaying(true);
  }, []);
  useEffect(() => {
    if (!playing || !frame.current) return;
    let seen = true;
    const watcher = new IntersectionObserver(([e]) => {
      seen = Boolean(e?.isIntersecting);
    });
    watcher.observe(frame.current);
    const clock = setInterval(() => seen && !document.hidden && setNight((n) => n + 1), REST);
    return () => {
      watcher.disconnect();
      clearInterval(clock);
    };
  }, [playing]);

  const days = Array.from({ length: BEHIND + AHEAD + 1 }, (_, i) => night - BEHIND + i);
  return (
    <figure className="board3d" ref={frame}>
      <div
        className="board3d-view"
        role="img"
        aria-label="A publishing calendar drawn as an editing timeline. Every night each video moves one stage closer to finished, from an idea to decide on, through writing and making, to published."
        onPointerMove={(e) => {
          if (e.pointerType !== 'mouse') return;
          const box = e.currentTarget.getBoundingClientRect();
          e.currentTarget.style.setProperty('--lean', String(((e.clientX - box.left) / box.width - 0.5) * 2));
        }}
        onPointerLeave={(e) => e.currentTarget.style.setProperty('--lean', '0')}
      >
        <div className="deck">
          <div className="belt" style={{ '--night': night } as React.CSSProperties}>
            {days.map((d) => (
              <div className="deck-day" key={d} style={{ '--day': d } as React.CSSProperties} data-today={d === night}>
                <span>{label(d)}</span>
                <Block row="long" nights={d - night} title={pick(LONG, d)} />
                {((d % 3) + 3) % 3 === 1 && (
                  <Block row="short" nights={d - night} title={pick(SHORT, Math.floor(d / 3))} />
                )}
              </div>
            ))}
          </div>
          <i className="blade" />
          <i className="deck-edge" />
        </div>
      </div>
      <figcaption>
        <span className="figure">
          Covered until <strong>{label(night + 2)}</strong>
        </span>
        <button type="button" className="plain small" onClick={() => setPlaying(!playing)}>
          <Icon name={playing ? 'pause' : 'play'} size={16} /> {playing ? 'Pause' : 'Let the nights pass'}
        </button>
      </figcaption>
    </figure>
  );
}

function Block({ row, nights, title }: { row: 'long' | 'short'; nights: number; title: string }) {
  const stage = stageAt(nights);
  return (
    <div className="block" data-row={row} data-stage={stage ?? 'empty'}>
      <i className="block-front" />
      <i className="block-side" />
      <div className="block-top">
        <b>{stage && title}</b>
        {(stage === 'make' || stage === 'publish') && (
          <span className="track">
            {STEP_IDS.map((s, i) => (
              <i key={s} data-done={i < stepsDone(nights)} />
            ))}
          </span>
        )}
      </div>
    </div>
  );
}
