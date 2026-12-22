'use client';
import { ago, count } from '@nightcrew/core';
import Link from 'next/link';
import * as actions from '@/server/actions.ts';
import { CopyButton, Empty } from './common.tsx';
import { useDesk } from './context.tsx';

export function Inbox() {
  const { ws, base, run } = useDesk();
  return (
    <>
      <div className="row between"><div><h1>Comments</h1><p className="dim">Echo drafts the reply. You post it, so it is always really you.</p></div><button className="primary" onClick={() => run(() => actions.runCrew('replies'))}>Read new comments</button></div>
      {!ws.setup.secrets.google_api_key && <p className="notice">Reading comments needs a Google API key. <Link href={`${base}/settings`}>Add it in Settings</Link></p>}
      <div className="stack">{ws.comments.map((c) => (
        <article className="card" key={c.id}>
          <p className="dim">{c.author} on “{c.video}”, {ago(c.at)}, {count(c.likes)} likes</p><p>{c.text}</p>
          {c.reply ? <p className="reply">{c.reply}</p> : <p className="dim">{c.reply === '' ? 'Best left unanswered' : 'No draft yet'}</p>}
          <div className="row">{c.reply && <CopyButton primary text={c.reply} label="Copy reply" />}{!ws.demo && <a className="button" href={`https://www.youtube.com/watch?v=${c.videoId}&lc=${c.id}`} target="_blank" rel="noreferrer">Open on YouTube</a>}<button onClick={() => run(() => actions.commentDone(c.id))}>Done</button></div>
        </article>
      ))}</div>
      {!ws.comments.length && <Empty>No comments waiting.</Empty>}
    </>
  );
}
