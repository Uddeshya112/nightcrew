'use client';
import { closest, type Known, Lexicon } from '@nightcrew/core';
import { useMemo, useState } from 'react';
import { BrainMap, type MapSource } from '../desk/brain-map.tsx';

/** The sample channel's memory, drawn from the same data and by the same code as on the desk. */
export function SampleBrain({ ws, now, first }: { ws: MapSource; now: number; first: string }) {
  const [selected, setSelected] = useState<string | null>(first);
  return <BrainMap ws={ws} now={now} selected={selected} onSelect={setSelected} />;
}

/** Checks an idea against every story already told, right here in the browser. */
export function TryRepeat({ known, first }: { known: Known[]; first: string }) {
  const [text, setText] = useState(first);
  const ranked = useMemo(() => {
    const words = new Lexicon(known.map((k) => k.text));
    return known
      .map((k) => ({ label: k.label, alike: Math.round(100 * words.alike(text, k.text)) }))
      .sort((a, b) => b.alike - a.alike)
      .slice(0, 3);
  }, [text, known]);
  const repeat = closest(text, known)?.tooClose;
  return (
    <div className="stack">
      <label className="field">
        <span>An idea of yours</span>
        <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} maxLength={300} />
      </label>
      <ul className="alike" aria-live="polite">
        {text.trim() &&
          ranked.map((r) => (
            <li key={r.label}>
              <span>{r.label}</span>
              <b className="figure">{r.alike}%</b>
              <i style={{ '--share': r.alike / 100 } as React.CSSProperties} />
            </li>
          ))}
      </ul>
      <p className={repeat ? 'bad' : 'quiet'}>
        {!text.trim()
          ? 'Type an idea to compare it.'
          : repeat
            ? 'Too close. The crew would send this one back.'
            : 'New enough to pitch.'}
      </p>
    </div>
  );
}
