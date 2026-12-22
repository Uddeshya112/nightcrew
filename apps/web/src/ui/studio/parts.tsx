'use client';
import { useState } from 'react';
import { readImage } from '@/studio/store.ts';
import { useStudio } from './context.tsx';

export function Copy({ text, label, primary }: { text: string; label: string; primary?: boolean }) {
  const { say } = useStudio();
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={primary ? 'primary' : ''}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1800);
        } catch {
          say('Your browser blocked copying. Select the text and copy it yourself.');
        }
      }}
    >
      {done ? 'Copied' : label}
    </button>
  );
}

const MOST = 4;
export function Dropzone({
  shots,
  onChange,
  hint,
}: {
  shots: string[];
  onChange: (s: string[]) => void;
  hint: string;
}) {
  const { say } = useStudio();
  const [over, setOver] = useState(false);
  const add = async (files: Iterable<File> | null) => {
    if (!files) return;
    const next = [...shots];
    for (const f of files) {
      if (next.length >= MOST) {
        say(`${MOST} screenshots at most.`);
        break;
      }
      try {
        next.push(await readImage(f));
      } catch (e) {
        say(e instanceof Error ? e.message : 'That picture could not be read.');
      }
    }
    onChange(next);
  };
  return (
    <div className="stack tight">
      <label
        className="drop"
        data-over={over}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void add(e.dataTransfer.files);
        }}
      >
        <input
          type="file"
          accept="image/*"
          multiple
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = '';
            void add(files);
          }}
        />
        <strong>Add screenshots</strong>
        <small>{hint}</small>
      </label>
      {shots.length > 0 && (
        <ul className="shots">
          {shots.map((s, i) => (
            <li key={i}>
              <img src={s} alt={`Screenshot ${i + 1}`} />
              <button
                type="button"
                onClick={() => onChange(shots.filter((_, k) => k !== i))}
                aria-label={`Remove screenshot ${i + 1}`}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
export const Mark = ({ ok }: { ok: boolean }) => (
  <span className="mark" data-ok={ok}>
    {ok ? 'Pass' : 'Fix'}
  </span>
);
