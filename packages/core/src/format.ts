/** 75 -> "1:15", 3700 -> "1:01:40" */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

const compactFormat = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
/** In full under 10,000, compact above. */
export function count(n: number | null | undefined): string {
  if (n == null) return 'n/a';
  return Math.abs(n) < 10_000 ? Math.round(n).toLocaleString('en') : compactFormat.format(n);
}

export function percent(n: number | null | undefined): string {
  if (n == null) return 'n/a';
  return `${Math.abs(n) < 10 ? Number(n.toFixed(1)) : Math.round(n)}%`;
}

export function ageInDays(iso: string, now = Date.now()): number {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? 0 : (now - t) / 86_400_000;
}

export function ago(iso: string | Date, now = Date.now()): string {
  const minutes = Math.max(0, (now - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${Math.floor(minutes)} min ago`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)} h ago`;
  const days = Math.floor(minutes / 1440);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}
