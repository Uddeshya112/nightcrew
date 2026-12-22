'use client';
import { useId, useState } from 'react';

export interface Band { from: number; to: number; label: string }
interface LineProps {
  points: [number, number][];
  max: number;
  ticks: number[];
  x: (v: number) => string;
  y: (v: number) => string;
  label: string;
  bands?: Band[];
  height?: number;
}
const W = 760;
const M = { left: 54, right: 14, top: 14, bottom: 28 };

/** One series on one axis: line, soft fill, optional marked ranges, and a readout that follows the pointer or arrow keys. */
export function LineChart({ points, max, ticks, x, y, label, bands = [], height = 230 }: LineProps) {
  const [at, setAt] = useState<number | null>(null);
  const id = useId();
  if (points.length < 2) return null;
  const x0 = points[0]![0];
  const x1 = points.at(-1)![0];
  const px = (v: number) => M.left + ((v - x0) / (x1 - x0 || 1)) * (W - M.left - M.right);
  const py = (v: number) => M.top + (1 - Math.min(v, max) / max) * (height - M.top - M.bottom);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${px(p[0]).toFixed(1)} ${py(p[1]).toFixed(1)}`).join('');
  const spot = at == null ? null : points[at]!;
  const nearest = (clientX: number, box: DOMRect) => {
    const v = ((clientX - box.left) / box.width) * W;
    return points.reduce((best, p, i) => (Math.abs(px(p[0]) - v) < Math.abs(px(points[best]![0]) - v) ? i : best), 0);
  };
  return (
    <div className="chart">
      <svg
        viewBox={`0 0 ${W} ${height}`} role="img" aria-labelledby={id} tabIndex={0}
        onPointerMove={(e) => setAt(nearest(e.clientX, e.currentTarget.getBoundingClientRect()))}
        onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          e.preventDefault();
          setAt((i) => Math.min(points.length - 1, Math.max(0, (i ?? 0) + (e.key === 'ArrowRight' ? 1 : -1))));
        }}
      >
        <title id={id}>{label}</title>
        {[0, 0.5, 1].map((k) => (
          <g key={k}><line x1={M.left} x2={W - M.right} y1={py(max * k)} y2={py(max * k)} className="grid" /><text x={M.left - 10} y={py(max * k) + 4} textAnchor="end">{y(max * k)}</text></g>
        ))}
        {bands.map((b, i) => {
          const left = px(Math.max(b.from, x0));
          const width = Math.max(5, px(b.to) - left);
          const flip = left > W - 130;
          return <g key={b.from}><rect x={left} y={M.top} width={width} height={height - M.top - M.bottom} className="band" /><text x={flip ? left - 6 : left + width + 6} y={M.top + 13 + (i % 2) * 17} textAnchor={flip ? 'end' : 'start'} className="strong">{b.label}</text></g>;
        })}
        <path d={`${path}L${px(x1)} ${py(0)}L${px(x0)} ${py(0)}Z`} className="area" />
        <path d={path} className="line" />
        {ticks.map((t, i) => <text key={t} x={px(t)} y={height - 7} textAnchor={i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle'}>{x(t)}</text>)}
        {spot && <g><line x1={px(spot[0])} x2={px(spot[0])} y1={M.top} y2={height - M.bottom} className="cursor" /><circle cx={px(spot[0])} cy={py(spot[1])} r="5" className="dot" /></g>}
      </svg>
      {spot && <div className="readout" style={{ left: `${Math.min(90, Math.max(10, (px(spot[0]) / W) * 100))}%`, top: `${(py(spot[1]) / height) * 100}%` }}>{x(spot[0])}: {y(spot[1])}</div>}
    </div>
  );
}

/** A round axis maximum just above the data. */
export function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 4, 5, 10].map((k) => k * p).find((k) => k >= v)!;
}
