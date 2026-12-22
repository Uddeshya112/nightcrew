'use client';
import { clock } from '@nightcrew/core';
import Link from 'next/link';
import { useState } from 'react';
import * as actions from '@/server/actions.ts';
import type { Item } from '@/server/types.ts';
import { AskLine } from '../kit/parts.tsx';
import { useDesk } from './context.tsx';

const range = (f: { low: number; high: number }) => `${f.low}x to ${f.high}x`;

/** One idea or finished Short, with the evidence for it and a yes or no. */
export function Decision({ item: i }: { item: Item }) {
  const { ws, run, busy } = useDesk();
  const [rejecting, setRejecting] = useState(false);
  const d = i.idea;
  const used = ws.memories.filter((m) => i.used.includes(m.id));
  return (
    <article className="clip decision" data-stage="decide">
      <h3 className="clip-bar">
        <span>{i.title}</span>
        <small className="figure">
          {i.clip ? clock(i.clip.to - i.clip.from) : i.kind === 'short' ? 'Short' : `${d.minutes || 5} min`}
        </small>
      </h3>
      <div className="clip-body">
        {i.clip ? (
          <>
            {!ws.demo && (
              // biome-ignore lint/a11y/useMediaCaption: the captions are burned into the picture
              <video controls preload="metadata" playsInline src={`/api/preview/${i.id}`} />
            )}
            <p>{i.clip.why}</p>
            <p className="quiet small">
              From {i.clip.file}, {clock(i.clip.from)} to {clock(i.clip.to)}
            </p>
          </>
        ) : (
          <>
            <p>{d.story}</p>
            {d.hook && (
              <p>
                <span className="quiet">Opens with</span> {d.hook}
              </p>
            )}
            <dl className="why small">
              {d.why && (
                <div>
                  <dt>Why now</dt>
                  <dd>{d.why}</dd>
                </div>
              )}
              {i.forecast && (
                <div>
                  <dt>Forecast</dt>
                  <dd className="figure">{range(i.forecast)} your usual views</dd>
                </div>
              )}
              {d.evidence?.map((e) => (
                <div key={e.id}>
                  <dt className="figure">{e.ratio}x</dt>
                  <dd>
                    “{e.title}” on {e.rival}
                  </dd>
                </div>
              ))}
              {used.length > 0 && (
                <div>
                  <dt>Remembered</dt>
                  <dd>
                    {used.map((m) => (
                      <span className="source" key={m.id}>
                        {m.text}
                      </span>
                    ))}
                  </dd>
                </div>
              )}
              {i.closest && i.closest.alike >= 12 && (
                <div>
                  <dt>Closest to</dt>
                  <dd className={i.closest.tooClose ? 'bad' : ''}>
                    “{i.closest.label}”, {i.closest.alike}% alike
                    {i.closest.tooClose && '. That is too close, change the twist first'}
                  </dd>
                </div>
              )}
            </dl>
          </>
        )}
        {i.error && <p className="bad small">{i.error}</p>}
        <div className="row">
          <button type="button" className="primary" disabled={busy} onClick={() => run(() => actions.approve(i.id))}>
            {i.clip ? 'Keep it' : 'Approve'}
          </button>
          <button type="button" className="plain" onClick={() => setRejecting(true)}>
            Turn down
          </button>
        </div>
      </div>
      {rejecting && (
        <AskLine
          title={`Why not “${i.title}”?`}
          hint="One line is enough. The crew remembers it for every idea after this. You can also leave it empty."
          button="Turn down"
          onClose={() => setRejecting(false)}
          onDone={(v) => void run(() => actions.reject(i.id, v))}
        />
      )}
    </article>
  );
}

export function DecisionList({ limit }: { limit?: number }) {
  const { ws, base } = useDesk();
  const open = ws.items
    .filter((i) => i.status === 'needs_you')
    .sort((a, b) => (b.idea.score ?? 0) - (a.idea.score ?? 0));
  if (!open.length) return null;
  return (
    <div className="stack">
      {open.slice(0, limit).map((i) => (
        <Decision key={i.id} item={i} />
      ))}
      {limit && open.length > limit && <Link href={`${base}/videos`}>See {open.length - limit} more</Link>}
    </div>
  );
}
