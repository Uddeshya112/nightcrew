'use client';
import { useLayoutEffect, useRef, useState } from 'react';
import { useSeen } from './use-seen.ts';

/**
 * Light travelling along the real connections between the parts.
 * Structure adapted from Animated Beam by Magic UI (https://21st.dev/@dillionverma/components/animated-beam),
 * redrawn with plain CSS so it needs no animation library.
 */
const NODES = [
  { id: 'youtube', side: 'left', label: 'YouTube', note: 'read-only', icon: 'M3 7q0-3 3-3h12q3 0 3 3v10q0 3-3 3H6q-3 0-3-3zM10 9v6l5-3z' },
  { id: 'gemini', side: 'left', label: 'Gemini', note: 'watches videos', icon: 'M12 3q1 8 9 9-8 1-9 9-1-8-9-9 8-1 9-9z' },
  { id: 'db', side: 'left', label: 'Supabase', note: 'remembers', icon: 'M4 6c0-4 16-4 16 0v12c0 4-16 4-16 0zM4 6c0 4 16 4 16 0M4 12c0 4 16 4 16 0' },
  { id: 'phone', side: 'right', label: 'Your phone', note: 'you approve', icon: 'M7 3h10v18H7zM11 18h2' },
  { id: 'claude', side: 'right', label: 'Claude Code', note: 'on your PC, writes', icon: 'M3 5h18v14H3zM7 10l3 2.5L7 15M12 15h5' },
  { id: 'gpu', side: 'right', label: 'Your graphics card', note: 'cuts Shorts', icon: 'M6 6h12v12H6zM10 10h4v4h-4zM9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3' },
] as const;

export function Beams() {
  const [box, seen] = useSeen<HTMLDivElement>(0.3);
  const hub = useRef<HTMLDivElement>(null);
  const spots = useRef(new Map<string, HTMLElement>());
  const [lines, setLines] = useState<{ w: number; h: number; paths: { id: string; d: string }[] }>({ w: 0, h: 0, paths: [] });

  useLayoutEffect(() => {
    const stage = box.current;
    if (!stage || !hub.current) return;
    const draw = () => {
      const s = stage.getBoundingClientRect();
      const at = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return { x: r.left - s.left + r.width / 2, y: r.top - s.top + r.height / 2 }; };
      const c = at(hub.current!);
      setLines({
        w: s.width, h: s.height,
        paths: NODES.map((n) => {
          const p = at(spots.current.get(n.id)!);
          const mid = (p.x + c.x) / 2;
          return { id: n.id, d: `M${p.x} ${p.y}C${mid} ${p.y} ${mid} ${c.y} ${c.x} ${c.y}` };
        }),
      });
    };
    const watcher = new ResizeObserver(draw);
    watcher.observe(stage);
    return () => watcher.disconnect();
  }, [box]);

  const column = (side: 'left' | 'right') => (
    <ul>{NODES.filter((n) => n.side === side).map((n) => (
      <li key={n.id}>
        <i ref={(el) => { if (el) spots.current.set(n.id, el); }}><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d={n.icon} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" /></svg></i>
        <span><strong>{n.label}</strong><small>{n.note}</small></span>
      </li>
    ))}</ul>
  );
  return (
    <div className="beams" ref={box} data-seen={seen}>
      <svg width={lines.w} height={lines.h} viewBox={`0 0 ${lines.w} ${lines.h}`} aria-hidden="true">
        {lines.paths.map((p, i) => <g key={p.id}><path d={p.d} className="wire" /><path d={p.d} pathLength={100} className="pulse" style={{ animationDelay: `${i * 0.55}s` }} /></g>)}
      </svg>
      {column('left')}
      <div className="hub" ref={hub}><svg viewBox="0 0 28 28" width="58" height="58" aria-hidden="true"><rect width="28" height="28" rx="6" fill="var(--block)" /><rect x="5" y="5" width="8" height="8" rx="1.5" fill="var(--pane)" /><rect x="15" y="5" width="8" height="8" rx="1.5" fill="var(--lamp)" /><rect x="5" y="15" width="8" height="8" rx="1.5" fill="var(--pane)" /><rect x="15" y="15" width="8" height="8" rx="1.5" fill="var(--pane)" /></svg><strong>Your desk</strong><small>on Render</small></div>
      {column('right')}
    </div>
  );
}
