'use client';
import { clock } from '@nightcrew/core';
import { captionsOf, rulePack, runtime } from '@nightcrew/core/studio';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Project } from '@/studio/store.ts';
import { Ambience } from './ambience.ts';
import { drawFrame } from './scenery.ts';

/** A moving storyboard at 360p: real timing, captions and camera moves over stand-in scenery. */
export function Preview({ project: { brief, result } }: { project: Project }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const meter = useRef<HTMLMeterElement>(null);
  const time = useRef(0);
  const sound = useRef<Ambience | null>(null);
  const spoken = useRef(-1);
  const [playing, setPlaying] = useState(false);
  const [now, setNow] = useState(0);
  const [safe, setSafe] = useState(true);
  const [voice, setVoice] = useState(false);
  const [still, redraw] = useState(0);
  const total = runtime(result.beats);
  const captions = useMemo(() => captionsOf(result), [result]);
  const motif = rulePack(brief.pack).motif;
  const tall = brief.format === 'short';
  const [w, h] = tall ? [360, 640] : [640, 360];

  // biome-ignore lint/correctness/useExhaustiveDependencies: “still” draws one frame after a jump while paused
  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    let shown = -1;
    const draw = (t: number) => {
      const c = captions.find((x) => t >= x.from && t < x.to) ?? captions.at(-1);
      let start = 0,
        beat = 0;
      while (beat < result.beats.length - 1 && t >= start + result.beats[beat]!.seconds)
        start += result.beats[beat++]!.seconds;
      const g = canvas.current?.getContext('2d');
      if (g)
        drawFrame(g, {
          w,
          h,
          t,
          beat,
          progress: Math.min(1, (t - start) / Math.max(0.1, result.beats[beat]!.seconds)),
          motif,
          caption: c?.text ?? '',
          share: c ? (t - c.from) / (c.to - c.from) : 0,
          safe,
          tall,
        });
      if (playing && voice && result.written && spoken.current !== beat) {
        spoken.current = beat;
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(result.beats[beat]!.voice);
        u.lang = brief.language === 'English' ? 'en-IN' : 'hi-IN';
        speechSynthesis.speak(u);
      }
      if (Math.floor(t * 4) !== shown) {
        shown = Math.floor(t * 4);
        setNow(t);
      }
      if (meter.current) meter.current.value = playing ? (sound.current?.level() ?? 0) : 0;
    };
    const tick = (at: number) => {
      const step = Math.min(0.1, (at - last) / 1000);
      last = at;
      time.current += step;
      if (time.current >= total) {
        time.current = 0;
        draw(0);
        setPlaying(false);
        return;
      }
      draw(time.current);
      frame = requestAnimationFrame(tick);
    };
    if (playing) frame = requestAnimationFrame(tick);
    else draw(time.current);
    return () => cancelAnimationFrame(frame);
  }, [playing, safe, voice, captions, result, brief.language, motif, tall, total, w, h, still]);
  useEffect(() => {
    if (!playing) {
      sound.current?.stop();
      if ('speechSynthesis' in window) speechSynthesis.cancel();
      spoken.current = -1;
    }
  }, [playing]);
  useEffect(
    () => () => {
      sound.current?.close();
      if ('speechSynthesis' in window) speechSynthesis.cancel();
    },
    [],
  );

  const seek = (t: number) => {
    time.current = t;
    spoken.current = -1;
    setNow(t);
    if (!playing) redraw((n) => n + 1);
  };
  const toggle = () => {
    if (!playing) {
      sound.current ??= new Ambience(motif);
      void sound.current.start();
    }
    setPlaying(!playing);
  };
  return (
    <div className="player" data-tall={tall}>
      <canvas ref={canvas} width={w} height={h} role="img" aria-label={`Moving storyboard at ${clock(now)}`} />
      <div className="stack">
        <div className="row">
          <button type="button" onClick={toggle}>
            {playing ? 'Pause' : 'Play'}
          </button>
          <span className="figure">
            {clock(now)} / {clock(total)}
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={total}
          step={0.1}
          value={now}
          onChange={(e) => seek(Number(e.target.value))}
          aria-label="Position"
        />
        <label className="meterline">
          <span>Ambience level</span>
          <meter ref={meter} min={0} max={1} high={0.85} />
        </label>
        <label className="tick">
          <input type="checkbox" checked={safe} onChange={(e) => setSafe(e.target.checked)} /> Show YouTube’s button
          area
        </label>
        <label className="tick">
          <input
            type="checkbox"
            checked={voice}
            disabled={!result.written}
            onChange={(e) => setVoice(e.target.checked)}
          />{' '}
          Read aloud with this device’s voice
        </label>
        <p className="quiet">
          Judge the pace, captions and order here. The scenery is a stand-in, not the finished art.
        </p>
      </div>
    </div>
  );
}
