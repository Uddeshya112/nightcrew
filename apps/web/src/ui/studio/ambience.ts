import type { Motif } from '@nightcrew/core/studio';

const TONES: Record<Motif, [number, number]> = {
  night: [55, 58.3],
  dawn: [110, 165],
  cutaway: [82.4, 123.5],
  board: [65.4, 77.8],
  blocks: [98, 147],
  window: [130.8, 196],
  page: [110, 146.8],
};
/** A quiet drone made in the browser, so the preview has sound without any licensed file. */
export class Ambience {
  private ctx = new AudioContext();
  private out = this.ctx.createGain();
  private ear = this.ctx.createAnalyser();
  private data = new Float32Array(1024);
  constructor(motif: Motif) {
    this.out.gain.value = 0;
    this.ear.fftSize = 1024;
    this.out.connect(this.ear).connect(this.ctx.destination);
    for (const f of TONES[motif]) {
      const osc = this.ctx.createOscillator(),
        g = this.ctx.createGain(),
        lfo = this.ctx.createOscillator(),
        depth = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = f;
      g.gain.value = 0.16;
      lfo.frequency.value = 0.09 + f / 1500;
      depth.gain.value = 0.09;
      lfo.connect(depth).connect(g.gain);
      osc.connect(g).connect(this.out);
      osc.start();
      lfo.start();
    }
  }
  async start() {
    await this.ctx.resume();
    this.out.gain.linearRampToValueAtTime(0.55, this.ctx.currentTime + 0.6);
  }
  stop() {
    void this.ctx.suspend();
  }
  close() {
    void this.ctx.close();
  }
  /** 0 to 1 over the range from -48 dB to 0 dB. */
  level() {
    this.ear.getFloatTimeDomainData(this.data);
    const rms = Math.sqrt(this.data.reduce((n, x) => n + x * x, 0) / this.data.length);
    return Math.max(0, Math.min(1, 1 + (20 * Math.log10(rms + 1e-6)) / 48));
  }
}
