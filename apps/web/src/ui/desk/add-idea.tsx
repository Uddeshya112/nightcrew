'use client';
import { useState } from 'react';
import * as actions from '@/server/actions.ts';
import { Dialog, Field, valuesOf } from '../kit/parts.tsx';
import { useDesk } from './context.tsx';

/** Brings the owner's own idea. It skips the yes or no, because it already is one. */
export function AddIdea({ at, onClose }: { at?: string; onClose: () => void }) {
  const { run, busy, when } = useDesk();
  const [kind, setKind] = useState<'long' | 'short'>('long');
  return (
    <Dialog title={at ? `A video for ${when(at)}` : 'Add your own idea'} onClose={onClose}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const v = valuesOf(e.currentTarget);
          const r = await run(() => actions.ownIdea({ text: v.text!, kind, minutes: Number(v.minutes), at }));
          if (r.ok) onClose();
        }}
      >
        <Field label="What happens in it?" hint="A line is enough. The first line becomes its working title.">
          <textarea
            name="text"
            placeholder="A school where one roll number is never absent"
            required
            minLength={10}
            maxLength={3000}
          />
        </Field>
        <div className="pair">
          <Field label="Format">
            <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
              <option value="long">Long video</option>
              <option value="short">Short</option>
            </select>
          </Field>
          {kind === 'long' && (
            <Field label="Minutes">
              <input name="minutes" type="number" min="1" max="15" step="0.5" defaultValue="6" />
            </Field>
          )}
          {kind === 'short' && <input type="hidden" name="minutes" value="0.8" />}
        </div>
        <div>
          <button type="submit" className="primary" disabled={busy}>
            Write it
          </button>
        </div>
      </form>
    </Dialog>
  );
}
