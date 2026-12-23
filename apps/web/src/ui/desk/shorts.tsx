'use client';
import Link from 'next/link';
import * as actions from '@/server/actions.ts';
import { Empty, valuesOf } from '../kit/parts.tsx';
import { useDesk } from './context.tsx';
import { Decision } from './decision.tsx';

export function Shorts() {
  const { ws, base, run, busy } = useDesk();
  const pc = ws.companions.find((c) => c.online);
  const footage = pc?.info?.footage ?? [];
  const waiting = ws.items.filter((i) => i.clip && i.status === 'needs_you');
  return (
    <div className="stack far">
      <div>
        <h1>Shorts from your long videos</h1>
        <p className="quiet">
          Splice picks the moments that grip a stranger, crops them to 9:16 and burns in captions. It happens on your
          PC, so your footage never leaves it.
        </p>
      </div>
      {!pc && (
        <p className="notice">
          <span>Your PC is not connected right now.</span>
          <Link className="button small" href={`${base}/settings?advanced=1#pc`}>
            Connect it
          </Link>
        </p>
      )}
      {pc && !pc.info?.ffmpeg && (
        <p className="notice">
          The companion could not find ffmpeg on {pc.name}. Run setup.bat in the companion folder.
        </p>
      )}
      {waiting.length > 0 && (
        <section className="stack">
          <h2>Waiting for your yes</h2>
          <div className="clips">
            {waiting.map((i) => (
              <Decision key={i.id} item={i} />
            ))}
          </div>
        </section>
      )}
      {pc && (
        <section className="stack">
          <h2>In the footage folder</h2>
          <ul className="lines">
            {footage.map((f) => (
              <li key={f.name}>
                <form
                  className="row between"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const v = valuesOf(e.currentTarget);
                    void run(() =>
                      actions.cutShorts({ file: f.name, count: Number(v.count), frame: v.frame as 'blur' | 'crop' }),
                    );
                  }}
                >
                  <span>
                    {f.name}
                    <small className="quiet figure">
                      {f.mb} MB{f.srt ? ', captions file found' : ''}
                    </small>
                  </span>
                  <span className="row">
                    <select name="count" aria-label="How many" className="fit" defaultValue="3">
                      {[1, 3, 5, 8].map((n) => (
                        <option key={n} value={n}>
                          {n} {n === 1 ? 'Short' : 'Shorts'}
                        </option>
                      ))}
                    </select>
                    <select name="frame" aria-label="Framing" className="fit">
                      <option value="blur">Show the whole scene</option>
                      <option value="crop">Fill the screen</option>
                    </select>
                    <button type="submit" className="primary" disabled={busy}>
                      Cut
                    </button>
                  </span>
                </form>
              </li>
            ))}
          </ul>
          {!footage.length && <Empty>Put a long video in the companion’s “footage” folder and it appears here.</Empty>}
        </section>
      )}
    </div>
  );
}
