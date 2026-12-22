'use client';
import * as actions from '@/server/actions.ts';
import type { ChangeView } from '@/server/types.ts';
import { useDesk } from './context.tsx';

const DID: Record<ChangeView['action'], string> = {
  add: 'Learned',
  merge: 'Joined into one',
  strengthen: 'More sure',
  weaken: 'Less sure',
  retire: 'Let go',
};

/** What the nightly review changed in the memory, each with a way back. */
export function ChangeList({ changes }: { changes: ChangeView[] }) {
  const { run, busy } = useDesk();
  return (
    <ul className="lines changes">
      {changes.map((c) => (
        <li key={c.id} data-undone={c.undone}>
          <span className="quiet">{DID[c.action]}</span>
          <div>
            <p>{c.text}</p>
            {c.why && <small className="quiet">{c.why}</small>}
          </div>
          {c.undone ? (
            <span className="quiet small">Undone</span>
          ) : (
            <button
              type="button"
              className="plain small"
              disabled={busy}
              onClick={() => run(() => actions.undoMemoryChange(c.id))}
            >
              Undo
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
