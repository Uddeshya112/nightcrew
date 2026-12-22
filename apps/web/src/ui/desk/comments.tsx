'use client';
import { ago, count } from '@nightcrew/core';
import Link from 'next/link';
import * as actions from '@/server/actions.ts';
import { CopyButton, Empty } from '../kit/parts.tsx';
import { useDesk } from './context.tsx';

export function Comments() {
  const { ws, now, base, run, busy, say } = useDesk();
  const key = ws.setup.secrets.google_api_key;
  return (
    <div className="stack far">
      <div className="row between">
        <div>
          <h1>Comments</h1>
          <p className="quiet">Echo drafts the reply. You post it, so it is always really you.</p>
        </div>
        {key && (
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={() => run(() => actions.runCrew('replies'))}
          >
            Read new comments
          </button>
        )}
      </div>
      {!key && (
        <p className="notice">
          <span>YouTube shares comments only with a free Google API key.</span>
          <Link className="button small" href={`${base}/settings#youtube`}>
            Add a key
          </Link>
        </p>
      )}
      <ul className="lines comments">
        {ws.comments.map((c) => (
          <li key={c.id}>
            <p>{c.text}</p>
            <small className="quiet">
              {c.author} on “{c.video}”, {ago(c.at, now)}, {count(c.likes)} {c.likes === 1 ? 'like' : 'likes'}
            </small>
            {c.reply ? (
              <p className="inset">{c.reply}</p>
            ) : (
              <p className="quiet small">{c.reply === '' ? 'Best left unanswered' : 'No draft yet'}</p>
            )}
            <div className="row tight">
              {c.reply && <CopyButton text={c.reply} label="Copy reply" className="small primary" onFail={say} />}
              {!ws.demo && (
                <a
                  className="button small"
                  href={`https://www.youtube.com/watch?v=${c.videoId}&lc=${c.id}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open on YouTube
                </a>
              )}
              <button type="button" className="small plain" onClick={() => run(() => actions.commentDone(c.id))}>
                Done
              </button>
            </div>
          </li>
        ))}
      </ul>
      {!ws.comments.length && key && <Empty>No comments are waiting.</Empty>}
    </div>
  );
}
