'use client';
import { type MapLink, type MapNode, placeMap, type Stage, stageOf, strengthNow } from '@nightcrew/core';
import { useEffect, useMemo, useState } from 'react';
import type { Workspace } from '@/server/types.ts';
import { useWidth } from '../kit/charts.tsx';

/** The parts of the desk the map is drawn from. */
export type MapSource = Pick<Workspace, 'memories' | 'items' | 'videos' | 'finds'>;

export interface BrainGraph {
  nodes: MapNode[];
  links: MapLink[];
}
/** Memories, and everything they came from or went into. Nothing is drawn that is not a real connection. */
export function brainGraph(ws: MapSource, now: number): BrainGraph {
  const nodes = new Map<string, MapNode>();
  const wires = new Map<string, MapLink>();
  const link = (from: string, to: string) => wires.set(`${from} ${to}`, { from, to });
  for (const m of ws.memories.slice(0, 90))
    nodes.set(`m${m.id}`, { id: `m${m.id}`, type: m.kind, label: m.text, size: strengthNow(m, now) });
  const add = (id: string, type: MapNode['type'], label: string | undefined) => {
    if (!label) return false;
    if (!nodes.has(id)) nodes.set(id, { id, type, label, size: 0.5 });
    return true;
  };
  const item = (id: string) => add(`i${id}`, 'item', ws.items.find((i) => String(i.id) === id)?.title);
  const video = (id: string) => add(`v${id}`, 'video', ws.videos.find((v) => v.id === id)?.title);
  const find = (id: string) => add(`f${id}`, 'find', ws.finds.find((f) => f.id === id)?.title);
  for (const m of ws.memories.slice(0, 90)) {
    for (const e of m.evidence) {
      if (e.type === 'item' && item(e.id)) link(`m${m.id}`, `i${e.id}`);
      else if ((e.type === 'video' || e.type === 'comment') && video(e.id)) link(`m${m.id}`, `v${e.id}`);
      else if (e.type === 'find' && find(e.id)) link(`m${m.id}`, `f${e.id}`);
    }
  }
  for (const i of ws.items.slice(0, 40)) {
    const from = [
      ...i.used.filter((u) => nodes.has(`m${u}`)).map((u) => `m${u}`),
      ...(i.idea.evidence ?? []).filter((e) => find(e.id)).map((e) => `f${e.id}`),
    ];
    if (from.length && item(String(i.id))) for (const f of from) link(f, `i${i.id}`);
    if (i.videoId && nodes.has(`i${i.id}`) && video(i.videoId)) link(`i${i.id}`, `v${i.videoId}`);
  }
  return { nodes: [...nodes.values()], links: [...wires.values()] };
}

const PAD = 30;

/** What each shape on the map stands for. */
const KEY: [MapNode['type'], string][] = [
  ['rule', 'Your rules'],
  ['taste', 'Your taste'],
  ['insight', 'What works'],
  ['audience', 'Your viewers'],
  ['item', 'Your videos, in the colour of their stage'],
  ['find', 'Videos from your niche'],
];

/** Memories are larger when they hold more firmly. Pointing at one shows what it came from and what it went into. */
export function BrainMap({
  ws,
  now,
  selected,
  onSelect,
}: {
  ws: MapSource;
  now: number;
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const graph = useMemo(() => brainGraph(ws, now), [ws, now]);
  const [ref, W] = useWidth(1000);
  const H = W < 640 ? 400 : 440;
  // Browsers and servers disagree about the last digits of a cosine, so the map is only placed in the browser.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const placed = useMemo(() => (mounted ? placeMap(graph.nodes, graph.links) : []), [graph, mounted]);
  const [over, setOver] = useState<string | null>(null);
  const focus = over ?? selected;
  const near = useMemo(() => {
    if (!focus) return null;
    const set = new Set([focus]);
    for (const l of graph.links) {
      if (l.from === focus) set.add(l.to);
      if (l.to === focus) set.add(l.from);
    }
    return set;
  }, [focus, graph]);
  const at = new Map(placed.map((p) => [p.id, { x: PAD + p.x * (W - 2 * PAD), y: PAD + p.y * (H - 2 * PAD) }]));
  const shown = placed.find((p) => p.id === focus);
  const spot = shown && at.get(shown.id)!;
  const around = near && spot ? [...near].flatMap((id) => (id === focus ? [] : (at.get(id)?.y ?? []))) : [];
  // The note goes on the side with fewer connections, so it does not cover what it explains.
  const below = spot
    ? spot.y < H * 0.3 || (spot.y < H * 0.72 && around.filter((y) => y < spot.y).length > around.length / 2)
    : false;
  const stage = (id: string) => {
    const i = ws.items.find((x) => `i${x.id}` === id);
    return i ? stageOf(i) : 'live';
  };
  if (graph.nodes.length < 2) return null;
  return (
    <figure className="brain-map" aria-label="Map of the memory. Every memory is also in the list below.">
      <div ref={ref}>
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true">
          {graph.links.map((l) => {
            const [a, b] = [at.get(l.from), at.get(l.to)];
            if (!a || !b) return null;
            return (
              <line
                key={`${l.from} ${l.to}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                data-near={
                  near ? near.has(l.from) && near.has(l.to) && (l.from === focus || l.to === focus) : undefined
                }
              />
            );
          })}
          {placed.map((p) => {
            const { x, y } = at.get(p.id)!;
            const memory = p.id.startsWith('m') && p.type !== 'item';
            const r = 5 + p.size * 8;
            return (
              // biome-ignore lint/a11y/noStaticElementInteractions: the picture is hidden from screen readers, and the list below does the same
              <g
                key={p.id}
                data-kind={p.type}
                data-near={near ? near.has(p.id) : undefined}
                data-selected={p.id === selected}
                onPointerEnter={() => setOver(p.id)}
                onPointerLeave={() => setOver(null)}
                onClick={() => memory && onSelect(p.id)}
              >
                <circle cx={x} cy={y} r="18" className="hit" />
                <Shape x={x} y={y} r={r} type={p.type} stage={p.type === 'item' ? stage(p.id) : 'live'} />
              </g>
            );
          })}
        </svg>
      </div>
      <ul className="map-key small quiet">
        {KEY.map(([type, name]) => (
          <li key={type}>
            <svg viewBox="0 0 28 18" width="28" height="18" aria-hidden="true">
              <g data-kind={type}>
                <Shape x={14} y={9} r={6} type={type} stage="make" />
              </g>
            </svg>
            {name}
          </li>
        ))}
      </ul>
      {shown && spot && (
        <figcaption
          style={{ left: `${Math.min(80, Math.max(20, (spot.x / W) * 100))}%`, top: spot.y }}
          data-below={below}
        >
          {shown.label.length > 120 ? `${shown.label.slice(0, 118)}…` : shown.label}
        </figcaption>
      )}
    </figure>
  );
}

function Shape({ x, y, r, type, stage }: { x: number; y: number; r: number; type: MapNode['type']; stage: Stage }) {
  if (type === 'rule') return <rect x={x - 8} y={y - 8} width="16" height="16" rx="2" />;
  if (type === 'taste' || type === 'insight' || type === 'audience') return <circle cx={x} cy={y} r={r} />;
  return <rect x={x - 13} y={y - 5} width="26" height="10" rx="2" data-stage={stage} className="map-clip" />;
}
