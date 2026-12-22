'use client';
import { useEffect, useRef, useState } from 'react';

export interface Cluster { id: string; label: string; tone: 'accent' | 'good' | 'plain'; nodes: { id: string; text: string }[] }
interface Dot { x: number; y: number; cx: number; cy: number; a: number; r: number; tone: Cluster['tone']; text: string }

/** Everything the crew knows, one point for each thing it was told. The same facts are listed as text on the page. */
export function BrainMap({ clusters, centre, label }: { clusters: Cluster[]; centre: string; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const near = useRef<{ x: number; y: number } | null>(null);
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);
  useEffect(() => {
    const c = canvas.current!, g = c.getContext('2d')!;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w = 0, h = 0, frame = 0, on = true, dots: Dot[] = [], hubs: { x: number; y: number; r: number; label: string; tone: Cluster['tone']; n: number }[] = [], shown = '';
    const born = performance.now();
    let ink = { text: '#000', dim: '#777', accent: '#c2410c', good: '#15803d', back: '#fff' };
    const colours = () => { const s = getComputedStyle(c); const v = (n: string) => s.getPropertyValue(n).trim(); ink = { text: v('--text'), dim: v('--dim'), accent: v('--spot') || v('--lamp'), good: v('--good'), back: v('--panel') }; };
    const layout = () => {
      const box = c.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
      w = box.width; h = box.height; c.width = w * dpr; c.height = h * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
      dots = []; hubs = [];
      const full = clusters.filter((k) => k.nodes.length), unit = Math.min(w, h * 1.7);
      full.forEach((k, i) => {
        const turn = ((i + 0.5) / full.length) * Math.PI * 2 - Math.PI / 2, r = Math.min(unit * 0.125, unit * 0.05 + Math.sqrt(k.nodes.length) * unit * 0.0095);
        // The label sits under each cluster, so it needs more room at the bottom than at the top.
        const x = w / 2 + Math.cos(turn) * w * 0.37, y = Math.max(r + 14, Math.min(h - r - 30, h / 2 + Math.sin(turn) * h * 0.38));
        hubs.push({ x, y, r, label: k.label, tone: k.tone, n: k.nodes.length });
        k.nodes.slice(0, 160).forEach((n, j, all) => {
          const q = all.length < 7 ? 0.8 : Math.sqrt((j + 2) / (all.length + 1)), a = j * 2.39996 + i;
          dots.push({ x: x + Math.cos(a) * r * q, y: y + Math.sin(a) * r * q, cx: x, cy: y, a, r: k.tone === 'plain' ? 1.6 : 3.2, tone: k.tone, text: n.text });
        });
      });
    };
    const tint = (t: Cluster['tone']) => (t === 'accent' ? ink.accent : t === 'good' ? ink.good : ink.text);
    const draw = (now: number) => {
      const t = still ? 9 : (now - born) / 1000, grow = still ? 1 : 1 - (1 - Math.min(1, t / 1.4)) ** 3;
      g.clearRect(0, 0, w, h);
      const place = (d: Dot) => { const k = grow * (still ? 1 : 1 + 0.035 * Math.sin(t * 0.8 + d.a)), s = still ? 0 : t * 0.025, dx = d.x - d.cx, dy = d.y - d.cy; return [d.cx + (dx * Math.cos(s) - dy * Math.sin(s)) * k, d.cy + (dx * Math.sin(s) + dy * Math.cos(s)) * k] as const; };
      g.lineWidth = 1;
      hubs.forEach((k, i) => {
        g.strokeStyle = ink.dim; g.globalAlpha = 0.35; g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(k.x, k.y); g.stroke();
        if (!still) { const p = (t * 0.28 + i * 0.37) % 1; g.globalAlpha = Math.sin(p * Math.PI); g.fillStyle = ink.accent; g.beginPath(); g.arc(w / 2 + (k.x - w / 2) * p, h / 2 + (k.y - h / 2) * p, 2.2, 0, 7); g.fill(); }
      });
      let best: { d: number; dot: Dot; x: number; y: number } | null = null;
      for (const d of dots) {
        const [x, y] = place(d);
        g.strokeStyle = tint(d.tone); g.globalAlpha = 0.17; g.beginPath(); g.moveTo(d.cx, d.cy); g.lineTo(x, y); g.stroke();
        g.fillStyle = tint(d.tone); g.globalAlpha = 0.9; g.beginPath(); g.arc(x, y, d.r, 0, 7); g.fill();
        if (near.current) { const dist = Math.hypot(near.current.x - x, near.current.y - y); if (dist < 18 && (!best || dist < best.d)) best = { d: dist, dot: d, x, y }; }
      }
      g.globalAlpha = 1; g.textAlign = 'center'; g.font = `600 ${w < 560 ? 11 : 13}px ${getComputedStyle(c).fontFamily}`;
      for (const k of hubs) { g.fillStyle = tint(k.tone); g.beginPath(); g.arc(k.x, k.y, 4, 0, 7); g.fill(); g.lineWidth = 4; g.strokeStyle = ink.back; const ly = k.y + k.r + 17; g.strokeText(k.label, k.x, ly); g.fillStyle = ink.text; g.fillText(k.label, k.x, ly); }
      g.fillStyle = ink.back; g.strokeStyle = ink.accent; g.lineWidth = 1.5; g.beginPath(); g.arc(w / 2, h / 2, 27, 0, 7); g.fill(); g.stroke(); g.fillStyle = ink.text; g.fillText(centre, w / 2, h / 2 + 4);
      if (best) { g.strokeStyle = ink.accent; g.beginPath(); g.arc(best.x, best.y, 7, 0, 7); g.stroke(); }
      const id = best ? best.dot.text : '';
      if (id !== shown) { shown = id; setTip(best ? { x: Math.max(130, Math.min(w - 130, best.x)), y: best.y, text: best.dot.text } : null); }
    };
    const loop = (now: number) => { draw(now); if (on && !still) frame = requestAnimationFrame(loop); };
    const repaint = () => { colours(); if (still) draw(performance.now()); };
    colours(); layout(); frame = requestAnimationFrame(loop);
    const sizes = new ResizeObserver(() => { layout(); if (still) draw(performance.now()); }); sizes.observe(c);
    const theme = new MutationObserver(repaint); theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const seen = new IntersectionObserver(([e]) => { const next = Boolean(e?.isIntersecting); if (next && !on) { on = true; frame = requestAnimationFrame(loop); } on = next; }); seen.observe(c);
    const move = (e: PointerEvent) => { const b = c.getBoundingClientRect(); near.current = { x: e.clientX - b.left, y: e.clientY - b.top }; if (still) draw(performance.now()); };
    const leave = () => { near.current = null; if (still) draw(performance.now()); };
    c.addEventListener('pointermove', move); c.addEventListener('pointerdown', move); c.addEventListener('pointerleave', leave);
    return () => { on = false; cancelAnimationFrame(frame); sizes.disconnect(); theme.disconnect(); seen.disconnect(); c.removeEventListener('pointermove', move); c.removeEventListener('pointerdown', move); c.removeEventListener('pointerleave', leave); };
  }, [clusters, centre]);
  return <div className="brain-map"><canvas ref={canvas} role="img" aria-label={label} />{tip && <p style={{ left: tip.x, top: tip.y }}>{tip.text}</p>}</div>;
}
