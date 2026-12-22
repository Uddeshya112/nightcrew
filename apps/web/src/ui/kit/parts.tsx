'use client';
import { useEffect, useRef, useState } from 'react';
import { Icon } from './icon.tsx';

export function Dialog({
  title,
  onClose,
  children,
  className = '',
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape already closes a dialog, this is for the area around it
    <dialog
      ref={ref}
      className={className}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
    >
      <div className="dialog-body">
        <header>
          <h2>{title}</h2>
          <button type="button" className="plain icon" aria-label="Close" onClick={() => ref.current?.close()}>
            <Icon name="close" />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export function CopyButton({
  text,
  label = 'Copy',
  className = 'small',
  onFail,
}: {
  text: string;
  label?: string;
  className?: string;
  onFail?: (why: string) => void;
}) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1800);
        } catch {
          onFail?.('Your browser blocked copying. Select the text and copy it yourself.');
        }
      }}
    >
      {done ? 'Copied' : label}
    </button>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the control is passed in as a child
    <label className="field">
      <span>{label}</span>
      {hint && <small>{hint}</small>}
      {children}
    </label>
  );
}
export const Empty = ({ children }: { children: React.ReactNode }) => <p className="empty">{children}</p>;

/** Asks for a line or two before doing something. */
export function AskLine(p: {
  title: string;
  hint: string;
  button: string;
  placeholder?: string;
  required?: boolean;
  onDone: (v: string) => void;
  onClose: () => void;
}) {
  return (
    <Dialog title={p.title} onClose={p.onClose}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          p.onDone(String(new FormData(e.currentTarget).get('v')).trim());
          p.onClose();
        }}
      >
        <p className="quiet">{p.hint}</p>
        <textarea name="v" aria-label={p.title} placeholder={p.placeholder} required={p.required} autoFocus />
        <div>
          <button type="submit" className="primary">
            {p.button}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
/** Form values as plain strings. */
export const valuesOf = (form: HTMLFormElement) =>
  Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, String(v)])) as Record<string, string>;

export function CheckList({ checks }: { checks: { name: string; ok: boolean; note: string }[] }) {
  return (
    <ul className="checks">
      {checks.map((c) => (
        <li key={c.name}>
          <span className={c.ok ? 'good' : 'bad'}>
            <Icon name={c.ok ? 'check' : 'warn'} size={18} label={c.ok ? 'Passed' : 'Flagged'} />
          </span>
          <strong>{c.name}</strong>
          <span className="quiet">{c.note}</span>
        </li>
      ))}
    </ul>
  );
}
