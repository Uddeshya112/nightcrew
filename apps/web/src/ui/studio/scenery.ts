import type { Motif } from '@nightcrew/core/studio';

interface Shot {
  w: number;
  h: number;
  t: number;
  beat: number;
  progress: number;
  motif: Motif;
  caption: string;
  share: number;
  safe: boolean;
  tall: boolean;
}
type G = CanvasRenderingContext2D;
const rand = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const ease = (x: number) => x * x * (3 - 2 * x);
function fill(g: G, w: number, h: number, a: string, b: string) {
  const s = g.createLinearGradient(0, 0, 0, h);
  s.addColorStop(0, a);
  s.addColorStop(1, b);
  g.fillStyle = s;
  g.fillRect(-w, -h, w * 3, h * 3);
}
function glow(g: G, x: number, y: number, r: number, c: string) {
  const s = g.createRadialGradient(x, y, 0, x, y, r);
  s.addColorStop(0, c);
  s.addColorStop(1, 'transparent');
  g.fillStyle = s;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

const SCENES: Record<Motif, (g: G, s: Shot) => void> = {
  night(g, { w, h, t, beat, progress }) {
    fill(g, w, h, '#0a1020', '#27324a');
    glow(g, w * 0.74, h * 0.2, w * 0.45, '#b9c8ea44');
    g.fillStyle = '#dde4f4';
    g.beginPath();
    g.arc(w * 0.74, h * 0.2, w * 0.06, 0, 7);
    g.fill();
    for (let layer = 0; layer < 3; layer++) {
      g.fillStyle = ['#1b2539', '#121a2a', '#080c15'][layer]!;
      const base = h * (0.62 + layer * 0.1),
        shift = Math.sin(t * 0.1) * 6 * (layer + 1) - progress * 14 * layer;
      for (let i = -1; i < 9; i++) {
        const x = i * w * 0.15 + rand(i + layer * 20) * 40 + shift,
          r = h * (0.22 + 0.2 * rand(i * 3 + layer));
        g.beginPath();
        g.moveTo(x - r * 0.24, base + 30);
        g.lineTo(x, base - r);
        g.lineTo(x + r * 0.24, base + 30);
        g.fill();
      }
      g.fillRect(-w, base + 20, w * 3, h);
    }
    const x = w * 0.3,
      y = h * (w < h ? 0.47 : 0.56),
      k = w * 0.0022 + 0.3;
    g.fillStyle = '#05080e';
    g.fillRect(-w, y + 74 * k, w * 3, h);
    g.beginPath();
    g.moveTo(x - 60 * k, y);
    g.lineTo(x, y - 62 * k);
    g.lineTo(x + 60 * k, y);
    g.lineTo(x + 50 * k, y + 78 * k);
    g.lineTo(x - 50 * k, y + 78 * k);
    g.fill();
    const lit = Math.sin(t * 13) + Math.sin(t * 5.1) > -1.4 ? 1 : 0.35;
    g.globalAlpha = lit;
    glow(g, x, y + 18 * k, 90 * k, '#ffb85a55');
    g.fillStyle = '#ffc56b';
    g.fillRect(x - 13 * k, y + 4 * k, 26 * k, 30 * k);
    g.globalAlpha = 1;
    if (beat > 1) {
      g.fillStyle = '#05080e';
      const p = Math.min(1, beat / 5),
        r = 5 + 5 * p;
      g.beginPath();
      g.arc(x, y + 17 * k, r * k, 0, 7);
      g.fill();
      g.fillRect(x - r * k, y + 22 * k, r * 2 * k, 12 * k);
    }
    for (let i = 0; i < 5; i++)
      glow(
        g,
        ((i * w * 0.31 + t * 9) % (w * 1.4)) - w * 0.2,
        h * (0.76 + 0.05 * Math.sin(i * 2)),
        w * 0.32,
        '#9fb0cc20',
      );
  },
  dawn(g, { w, h, t, progress }) {
    fill(g, w, h, '#5b2336', '#f0a24a');
    const x = w / 2,
      y = h * (0.56 - progress * 0.06);
    g.save();
    g.translate(x, y);
    g.rotate(t * 0.03);
    g.fillStyle = '#ffe2a01c';
    for (let i = 0; i < 18; i++) {
      g.rotate(Math.PI / 9);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(-w * 0.07, -h);
      g.lineTo(w * 0.07, -h);
      g.fill();
    }
    g.restore();
    glow(g, x, y, w * 0.6, '#ffdf9a88');
    g.fillStyle = '#fff0c4';
    g.beginPath();
    g.arc(x, y, w * 0.11, 0, 7);
    g.fill();
    g.fillStyle = '#3a1428';
    for (let i = 0; i < 9; i++) {
      const tw = w * (0.5 - i * 0.05);
      g.fillRect(x - tw / 2, h * (0.84 - i * 0.045), tw, h * 0.05);
    }
    g.beginPath();
    g.arc(x, h * 0.47, w * 0.035, 0, 7);
    g.fill();
    g.fillRect(-w, h * 0.86, w * 3, h);
    for (let i = 0; i < 7; i++) {
      const lx = w * (0.08 + i * 0.14);
      glow(g, lx, h * 0.89, 26, '#ffcf6fbb');
      g.fillStyle = '#ffe9b0';
      g.beginPath();
      g.ellipse(lx, h * 0.888 + Math.sin(t * 6 + i) * 0.8, 2.5, 6, 0, 0, 7);
      g.fill();
    }
  },
  cutaway(g, { w, h, t, beat, progress }) {
    fill(g, w, h, '#e9e4d6', '#cfc7b3');
    const k = Math.min(w, h) / 360,
      open = beat === 0 ? 0 : Math.min(1, beat === 2 ? ease(progress) : beat < 2 ? 0 : 1);
    g.save();
    g.translate(w / 2, h * 0.46);
    g.scale(k, k);
    g.fillStyle = '#2f4858';
    g.beginPath();
    g.roundRect(-130, -95, 260, 190, 22);
    g.fill();
    g.save();
    g.beginPath();
    g.rect(-130, -95, 260 * open, 190);
    g.clip();
    g.fillStyle = '#f7f3e8';
    g.beginPath();
    g.roundRect(-118, -83, 236, 166, 14);
    g.fill();
    for (const [x, y, r, c, d] of [
      [-52, 4, 46, '#d1603d', 1],
      [31, -22, 34, '#3d8b8b', -1.35],
      [57, 42, 24, '#e0a030', 1.9],
    ] as const) {
      g.save();
      g.translate(x, y);
      g.rotate(t * d * 0.8);
      g.fillStyle = c;
      for (let i = 0; i < 10; i++) {
        g.rotate(Math.PI / 5);
        g.fillRect(-5, -r - 7, 10, 12);
      }
      g.beginPath();
      g.arc(0, 0, r, 0, 7);
      g.fill();
      g.fillStyle = '#f7f3e8';
      g.beginPath();
      g.arc(0, 0, r * 0.3, 0, 7);
      g.fill();
      g.restore();
    }
    g.restore();
    if (open > 0 && open < 1) {
      g.fillStyle = '#d1603d';
      g.fillRect(-131 + 260 * open, -108, 3, 216);
    }
    g.restore();
  },
  board(g, { w, h, t, beat }) {
    fill(g, w, h, '#6d543c', '#4a3726');
    const at = (i: number) =>
        [
          w * (0.2 + 0.3 * (i % 3)) + rand(i) * 20 - 10,
          h * (0.18 + 0.23 * Math.floor(i / 3)) + rand(i + 9) * 16,
        ] as const,
      n = Math.min(9, 2 + beat);
    for (let i = 0; i < n; i++) {
      const [x, y] = at(i);
      g.save();
      g.translate(x, y);
      g.rotate((rand(i * 7) - 0.5) * 0.24);
      g.fillStyle = '#0003';
      g.fillRect(-w * 0.09 + 4, -h * 0.07 + 5, w * 0.18, h * 0.14);
      g.fillStyle = i % 2 ? '#efe6d2' : '#d8cfba';
      g.fillRect(-w * 0.09, -h * 0.07, w * 0.18, h * 0.14);
      g.fillStyle = '#7b705d';
      if (i % 2)
        for (let l = 0; l < 4; l++)
          g.fillRect(-w * 0.07, -h * 0.045 + l * h * 0.024, w * (0.07 + 0.06 * rand(i + l)), 2);
      else {
        g.fillRect(-w * 0.075, -h * 0.055, w * 0.15, h * 0.08);
        g.fillStyle = '#a99c84';
        g.beginPath();
        g.arc(0, -h * 0.02, h * 0.02, 0, 7);
        g.fill();
      }
      g.restore();
    }
    g.strokeStyle = '#c23b2e';
    g.lineWidth = 2;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const [x, y] = at((i * 4) % n);
      if (i) g.lineTo(x, y - h * 0.05);
      else g.moveTo(x, y - h * 0.05);
    }
    g.stroke();
    glow(g, w * (0.5 + 0.22 * Math.sin(t * 0.4)), h * 0.4, w * 0.7, '#ffe3aa38');
  },
  blocks(g, { w, h, t, beat, progress }) {
    const c = [
      ['#f3efe6', '#e4572e', '#17202a'],
      ['#17202a', '#f2c14e', '#e4572e'],
      ['#2e6f66', '#f3efe6', '#f2c14e'],
    ][beat % 3]!;
    g.fillStyle = c[0]!;
    g.fillRect(-w, -h, w * 3, h * 3);
    const p = ease(Math.min(1, progress * 5));
    g.fillStyle = c[1]!;
    g.fillRect(-w * 0.2, h * 0.16, w * 1.4 * p, h * 0.24);
    g.fillStyle = c[2]!;
    g.beginPath();
    g.arc(w * (1.2 - 0.62 * p), h * 0.5, Math.min(w, h) * (0.2 + 0.015 * Math.sin(t * 8)), 0, 7);
    g.fill();
    for (let i = 0; i < 5; i++) {
      const b = h * (0.05 + 0.09 * Math.abs(Math.sin(t * 5 + i * 1.3)));
      g.fillRect(w * (0.12 + i * 0.075), h * 0.62 - b, w * 0.05, b);
    }
  },
  window(g, { w, h, t, beat, progress }) {
    fill(g, w, h, '#dfe5e6', '#b9c6c9');
    const ww = w * 0.84,
      hh = Math.min(h * 0.5, ww * 0.7),
      x = (w - ww) / 2,
      y = h * 0.14;
    g.fillStyle = '#0002';
    g.beginPath();
    g.roundRect(x + 5, y + 9, ww, hh, 12);
    g.fill();
    g.fillStyle = '#fff';
    g.beginPath();
    g.roundRect(x, y, ww, hh, 12);
    g.fill();
    g.fillStyle = '#eceff0';
    g.fillRect(x, y + 24, ww, 1);
    g.fillStyle = '#c5cdd0';
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.arc(x + 15 + i * 12, y + 12, 3.5, 0, 7);
      g.fill();
    }
    const n = Math.min(4, beat + 1);
    for (let i = 0; i < 4; i++) {
      const by = y + 38 + (i * (hh - 52)) / 4;
      g.fillStyle = i < n ? '#e6f0ee' : '#f3f5f5';
      g.beginPath();
      g.roundRect(x + 14, by, ww - 28, (hh - 52) / 4 - 8, 6);
      g.fill();
      if (i < n) {
        g.fillStyle = '#2b7a6b';
        g.beginPath();
        g.roundRect(
          x + 14,
          by,
          (ww - 28) * (i === n - 1 ? ease(progress) : 0.35 + rand(i) * 0.5),
          (hh - 52) / 4 - 8,
          6,
        );
        g.fill();
      }
    }
    const cx = x + ww * (0.3 + 0.4 * ease(progress)),
      cy = y + 46 + ((n - 1) * (hh - 52)) / 4 + Math.sin(t * 2) * 3;
    g.fillStyle = '#14201e';
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx, cy + 19);
    g.lineTo(cx + 5, cy + 14);
    g.lineTo(cx + 13, cy + 14);
    g.fill();
  },
  page(g, { w, h, progress }) {
    fill(g, w, h, '#f7f6f2', '#e9e6dc');
    g.fillStyle = '#c9c4b6';
    for (let i = 0; i < 8; i++)
      g.fillRect(w * 0.14, h * (0.16 + i * 0.05), w * 0.72 * (i < progress * 8 ? 0.6 + 0.4 * rand(i) : 0), 3);
  },
};

export function drawFrame(g: G, s: Shot) {
  const { w, h } = s;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.save();
  // Each beat gets its own framing and one slow move, so a cut is visible.
  const close = 1.06 + (s.beat % 3) * 0.09,
    p = ease(Math.min(1, s.progress)),
    dir = s.beat % 2 ? -1 : 1;
  const z = s.motif === 'window' || s.motif === 'blocks' ? 1 : close + p * 0.07;
  g.translate(w / 2 + (z > 1 ? dir * (p - 0.5) * w * 0.035 : 0), h / 2);
  g.scale(z, z);
  g.translate(-w / 2, -h / 2);
  SCENES[s.motif](g, s);
  g.restore();

  const size = s.tall ? 27 : 24,
    words = s.caption.split(' ');
  g.font = `700 ${size}px "Inter Variable", Mukta, sans-serif`;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  const max = w * (s.tall ? 0.7 : 0.8),
    space = g.measureText(' ').width,
    lines: { word: string; width: number; i: number }[][] = [[]];
  let used = 0;
  words.forEach((word, i) => {
    const width = g.measureText(word).width;
    if (used && used + space + width > max) {
      lines.push([]);
      used = 0;
    }
    lines.at(-1)!.push({ word, width, i });
    used += width + (used ? space : 0);
  });
  const lit = Math.min(words.length - 1, Math.floor(s.share * words.length)),
    centre = s.tall ? w * 0.46 : w / 2;
  let y = h * (s.tall ? 0.68 : 0.86) - ((lines.length - 1) * size * 1.25) / 2;
  for (const line of lines) {
    let x = centre - (line.reduce((n, a) => n + a.width, 0) + space * (line.length - 1)) / 2;
    for (const a of line) {
      g.lineWidth = 6;
      g.strokeStyle = '#000c';
      g.strokeText(a.word, x, y);
      g.fillStyle = a.i === lit ? '#ffd27a' : '#fff';
      g.fillText(a.word, x, y);
      x += a.width + space;
    }
    y += size * 1.25;
  }
  if (s.safe && s.tall) {
    g.fillStyle = '#c2410c3d';
    g.fillRect(0, 0, w, h * 0.12);
    g.fillRect(0, h * 0.75, w, h * 0.25);
    g.fillRect(w * 0.85, h * 0.12, w * 0.15, h * 0.63);
    g.fillStyle = '#fff';
    g.font = '500 12px "JetBrains Mono Variable", monospace';
    g.fillText('Covered by YouTube', 14, h * 0.945);
  } else if (s.safe) {
    g.strokeStyle = '#ffffff80';
    g.lineWidth = 1;
    g.setLineDash([5, 5]);
    g.strokeRect(w * 0.05, h * 0.05, w * 0.9, h * 0.9);
    g.setLineDash([]);
  }
}
