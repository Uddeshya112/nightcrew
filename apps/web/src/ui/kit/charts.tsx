'use client';
import { useEffect, useId, useRef, useState } from 'react';

export interface Band {
  from: number;
  to: number;
  label: string;
}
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
const M = { left: 46, right: 12, top: 14, bottom: 28 };

/** The real width of an element, so text in a drawing keeps its size on a phone. */
export function useWidth(first: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(first);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const watch = new ResizeObserver(([e]) => setWidth(Math.max(240, Math.round(e!.contentRect.width))));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [ref, width] as const;
}

/** One series on one axis, with a readout that follows the pointer or the arrow keys like a playhead. */
export function LineChart({ points, max, ticks, x, y, label, bands = [], height = 230 }: LineProps) {
  const [at, setAt] = useState<number | null>(null);
  const [ref, W] = useWidth(760);
  const id = useId();
  if (points.length < 2) return null;
  const x0 = points[0]![0];
  const x1 = points.at(-1)![0];
  const px = (v: number) => M.left + ((v - x0) / (x1 - x0 || 1)) * (W - M.left - M.right);
  const py = (v: number) => M.top + (1 - Math.min(v, max) / max) * (height - M.top - M.bottom);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${px(p[0]).toFixed(1)} ${py(p[1]).toFixed(1)}`).join('');
  const spot = at == null ? null : points[at]!;
  const nearest = (clientX: number, box: DOMRect) => {
    const v = clientX - box.left;
    return points.reduce((best, p, i) => (Math.abs(px(p[0]) - v) < Math.abs(px(points[best]![0]) - v) ? i : best), 0);
  };
  const shown = W < 460 ? ticks.filter((_, i) => i % 2 === 0) : ticks;
  return (
    <div className="chart" ref={ref}>
      <svg
        viewBox={`0 0 ${W} ${height}`}
        role="img"
        aria-labelledby={id}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the arrow keys move the readout
        tabIndex={0}
        onPointerMove={(e) => setAt(nearest(e.clientX, e.currentTarget.getBoundingClientRect()))}
        onPointerLeave={() => setAt(null)}
        onBlur={() => setAt(null)}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          e.preventDefault();
          setAt((i) => Math.min(points.length - 1, Math.max(0, (i ?? 0) + (e.key === 'ArrowRight' ? 1 : -1))));
        }}
      >
        <title id={id}>{label}</title>
        {[0, 0.5, 1].map((k) => (
          <g key={k}>
            <line x1={M.left} x2={W - M.right} y1={py(max * k)} y2={py(max * k)} className="grid" />
            <text x={M.left - 8} y={py(max * k) + 4} textAnchor="end">
              {y(max * k)}
            </text>
          </g>
        ))}
        {bands.map((b, i) => {
          const left = px(Math.max(b.from, x0));
          const width = Math.max(4, px(b.to) - left);
          const flip = left > W - 110;
          return (
            <g key={b.from}>
              <rect x={left} y={M.top} width={width} height={height - M.top - M.bottom} className="band" />
              <text
                x={flip ? left - 5 : left + width + 5}
                y={M.top + 13 + (i % 2) * 17}
                textAnchor={flip ? 'end' : 'start'}
                className="strong"
              >
                {b.label}
              </text>
            </g>
          );
        })}
        <path d={`${path}L${px(x1)} ${py(0)}L${px(x0)} ${py(0)}Z`} className="area" />
        <path d={path} className="line" />
        {shown.map((t, i) => (
          <text
            key={t}
            x={px(t)}
            y={height - 7}
            textAnchor={i === 0 ? 'start' : i === shown.length - 1 ? 'end' : 'middle'}
          >
            {x(t)}
          </text>
        ))}
        {spot && (
          <g>
            <line x1={px(spot[0])} x2={px(spot[0])} y1={M.top} y2={height - M.bottom} className="cursor" />
            <circle cx={px(spot[0])} cy={py(spot[1])} r="4.5" className="dot" />
          </g>
        )}
      </svg>
      {spot && (
        <div
          className="readout figure"
          style={{
            left: `${Math.min(88, Math.max(12, (px(spot[0]) / W) * 100))}%`,
            top: `${(py(spot[1]) / height) * 100}%`,
          }}
        >
          {x(spot[0])}: {y(spot[1])}
        </div>
      )}
    </div>
  );
}

/** A round axis maximum just above the data. */
export function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 4, 5, 10].map((k) => k * p).find((k) => k >= v)!;
}
