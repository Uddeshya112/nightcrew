'use client';
import { useEffect, useRef, useState } from 'react';
import { useDesk } from './context.tsx';

export function Dialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
  }, []);
  return (
    <dialog ref={ref} className={wide ? 'wide' : ''} aria-label={title} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()}>
      <div className="dialog-body">
        <header><h2>{title}</h2><button className="quiet" onClick={() => ref.current?.close()}>Close</button></header>
        {children}
      </div>
    </dialog>
  );
}

export function CopyButton({ text, label = 'Copy', primary }: { text: string; label?: string; primary?: boolean }) {
  const { say } = useDesk();
  const [done, setDone] = useState(false);
  return (
    <button
      type="button" className={primary ? 'primary' : ''}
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

export function Field({ label, hint, children }: { label: string; hint?: React.ReactNode; children: React.ReactNode }) {
  return <label className="field"><span>{label}</span>{hint && <small>{hint}</small>}{children}</label>;
}
export const Empty = ({ children }: { children: React.ReactNode }) => <p className="empty">{children}</p>;

/** Asks for one line of text before doing something. */
export function AskLine({ title, hint, button, placeholder, required, onDone, onClose }: { title: string; hint: string; button: string; placeholder?: string; required?: boolean; onDone: (v: string) => void; onClose: () => void }) {
  return (
    <Dialog title={title} onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); onDone(String(new FormData(e.currentTarget).get('v')).trim()); onClose(); }}>
        <p className="dim">{hint}</p>
        <textarea name="v" aria-label={title} placeholder={placeholder} required={required} autoFocus />
        <div><button className="primary">{button}</button></div>
      </form>
    </Dialog>
  );
}
/** Form values as plain strings. */
export const valuesOf = (form: HTMLFormElement) => Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, String(v)])) as Record<string, string>;
