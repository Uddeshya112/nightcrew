'use client';
import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';

/** Real screens of the demo, one at a time. The pattern follows product tours such as GitBook's. */
const STOPS = [
  { id: 'board', label: 'Board', href: '/demo', text: 'The morning report on top. Below it, what needs your yes, what is being made and what is ready to upload.' },
  { id: 'channel', label: 'Channel', href: '/demo/channel', text: 'Your numbers against the 28 days before, and the sharpest drop in every video.' },
  { id: 'research', label: 'Research', href: '/demo/research', text: 'Videos beating their own channel’s usual, with notes on what made them work.' },
  { id: 'memory', label: 'Memory', href: '/demo/memory', text: 'Everything you taught the crew, and autopilot once it has earned your trust.' },
] as const;

export function Tour() {
  const [at, setAt] = useState(0);
  const stop = STOPS[at]!;
  const move = (by: number) => { const next = (at + by + STOPS.length) % STOPS.length; setAt(next); document.getElementById(`tab-${STOPS[next]!.id}`)?.focus(); };
  return (
    <div className="tour">
      <div className="tour-tabs" role="tablist" aria-label="Screens" onKeyDown={(e) => { if (e.key === 'ArrowRight') move(1); if (e.key === 'ArrowLeft') move(-1); }}>
        {STOPS.map((s, i) => <button key={s.id} id={`tab-${s.id}`} role="tab" aria-selected={i === at} aria-controls="tour-screen" tabIndex={i === at ? 0 : -1} onClick={() => setAt(i)}>{s.label}</button>)}
      </div>
      <div className="tour-frame" id="tour-screen" role="tabpanel" aria-labelledby={`tab-${stop.id}`}>
        {STOPS.map((s, i) => <Image key={s.id} src={`/tour/${s.id}.webp`} width={1360} height={850} unoptimized alt={i === at ? `The ${s.label} page with sample data` : ''} aria-hidden={i !== at} data-on={i === at} loading={i === 0 ? 'eager' : 'lazy'} />)}
      </div>
      <p>{stop.text} <Link href={stop.href}>Open it in the demo</Link></p>
    </div>
  );
}
