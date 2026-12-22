'use client';
import { type CurvePoint, clock, type Drop } from '@nightcrew/core';
import { LineChart } from './charts.tsx';

export function RetentionChart({
  retention,
  duration,
  drops,
  height,
}: {
  retention: CurvePoint[];
  duration: number;
  drops: Drop[];
  height?: number;
}) {
  // Shorts can pass 100% when people watch them again.
  const max = Math.max(100, Math.ceil(Math.max(...retention.map((p) => p[1])) * 5) * 20);
  return (
    <LineChart
      height={height}
      label="Percent of viewers still watching"
      max={max}
      points={retention.map(([r, w]) => [r * duration, w * 100])}
      ticks={[retention[0]![0] * duration, ...[0.25, 0.5, 0.75, 1].map((k) => k * duration)]}
      x={clock}
      y={(n) => `${Math.round(n)}%`}
      bands={drops.map((d) => ({ from: d.from, to: d.to, label: `−${Math.round(d.lost)}%` }))}
    />
  );
}
