/** A small trend beside a number. Decorative: the number and its change carry the meaning. */
export function Sparkline({ values }: { values: number[] }) {
  if (values.length < 4) return null;
  // Weekly buckets read as a trend, single days read as noise.
  const size = Math.max(1, Math.floor(values.length / 14));
  const pts = Array.from({ length: Math.floor(values.length / size) }, (_, i) => values.slice(i * size, (i + 1) * size).reduce((a, b) => a + b, 0));
  const [low, high] = [Math.min(...pts), Math.max(...pts)];
  const y = (v: number) => 26 - ((v - low) / (high - low || 1)) * 22;
  const x = (i: number) => (i / (pts.length - 1)) * 84;
  return <svg className="spark" viewBox="0 0 90 30" width="90" height="30" aria-hidden="true"><path d={pts.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')} /><circle cx={84} cy={y(pts.at(-1)!)} r="3.5" /></svg>;
}
