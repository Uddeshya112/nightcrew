'use client';
import { useState } from 'react';
import * as actions from '@/server/actions.ts';
import type { Item } from '@/server/types.ts';
import { Decision } from './board.tsx';
import { AskLine, Empty, valuesOf } from './common.tsx';
import { useDesk } from './context.tsx';
import Link from 'next/link';

export function Shorts() {
  const { ws, base, run, busy } = useDesk();
  const [rejecting, setRejecting] = useState<Item | null>(null);
  const pc = ws.companions.find((c) => c.online);
  const footage = pc?.info?.footage ?? [];
  const waiting = ws.items.filter((i) => i.clip && i.status === 'needs_you');
  return (
    <>
      <div><h1>Cut Shorts from your long videos</h1><p className="dim">Splice picks moments that grip a stranger, crops them to 9:16 and burns in captions. The work happens on your PC, so your footage never leaves it. Only a small preview is sent here.</p></div>
      {!pc && <p className="notice">Your PC is not online. <Link href={`${base}/settings#pc`}>Pair or start the companion</Link></p>}
      {pc && !pc.info?.ffmpeg && <p className="notice">The companion could not find ffmpeg on {pc.name}. Run “setup” in the companion folder.</p>}
      <section className="panel"><h2>Footage folder</h2>
        <ul className="plain footage">{footage.map((f) => (
          <li key={f.name}><form className="row between" onSubmit={(e) => { e.preventDefault(); const v = valuesOf(e.currentTarget); void run(() => actions.cutShorts({ file: f.name, count: Number(v.count), frame: v.frame as 'blur' | 'crop' })); }}>
            <span><strong>{f.name}</strong><small className="dim">{f.mb} MB{f.srt ? ', captions file found' : ''}</small></span>
            <span className="row"><select name="count" aria-label="How many" defaultValue="3">{[1, 3, 5, 8].map((n) => <option key={n} value={n}>{n} {n === 1 ? 'Short' : 'Shorts'}</option>)}</select><select name="frame" aria-label="Framing"><option value="blur">Show the whole scene</option><option value="crop">Fill the screen</option></select><button className="primary" disabled={busy}>Cut</button></span>
          </form></li>
        ))}</ul>
        {pc && !footage.length && <Empty>Put a long video in the companion’s “footage” folder and it appears here.</Empty>}
      </section>
      {waiting.length > 0 && <><h2>Waiting for your yes</h2><div className="clips">{waiting.map((i) => <Decision key={i.id} item={i} onReject={() => setRejecting(i)} />)}</div></>}
      {rejecting && <AskLine title={`Why not “${rejecting.title}”?`} hint="One line is enough. You can also leave it empty." button="Reject" onClose={() => setRejecting(null)} onDone={(v) => void run(() => actions.reject(rejecting.id, v))} />}
    </>
  );
}
