/** A small trend beside a number. Decorative: the number and its change carry the meaning. */
export function Sparkline({ values, width = 84, height = 24 }: { values: number[]; width?: number; height?: number }) {
  if (values.length < 4) return null;
  // Weekly buckets read as a trend, single days read as noise.
  const size = Math.max(1, Math.floor(values.length / 24));
  const pts = Array.from({ length: Math.floor(values.length / size) }, (_, i) =>
    values.slice(i * size, (i + 1) * size).reduce((a, b) => a + b, 0),
  );
  const [low, high] = [Math.min(...pts), Math.max(...pts)];
  const y = (v: number) => height - 2 - ((v - low) / (high - low || 1)) * (height - 4);
  const x = (i: number) => (i / (pts.length - 1)) * width;
  return (
    <svg className="spark" viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden="true">
      <path d={pts.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')} />
    </svg>
  );
}
