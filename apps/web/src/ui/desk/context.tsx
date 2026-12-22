'use client';
import { createContext, useCallback, useContext, useMemo, useRef, useState, useTransition } from 'react';
import type { Outcome } from '@/server/actions.ts';
import type { Item, Workspace } from '@/server/types.ts';

interface Desk {
  ws: Workspace;
  base: '/desk' | '/demo';
  /** The server's time when the page was made, so both sides render the same words. */
  now: number;
  /** Runs a server action, shows what it says, and returns the outcome. The demo only explains. */
  run: (action: () => Promise<Outcome>) => Promise<Outcome>;
  say: (message: string) => void;
  busy: boolean;
  asking: boolean;
  setAsking: (open: boolean) => void;
  adding: { at?: string } | null;
  setAdding: (slot: { at?: string } | null) => void;
  itemPath: (item: Pick<Item, 'id'>) => string;
  /** A moment in the owner's time zone: “Fri 26 Dec, 7:00 AM”. */
  when: (iso: string, style?: 'full' | 'day' | 'time') => string;
}
const Context = createContext<Desk | null>(null);
export function useDesk(): Desk {
  const desk = useContext(Context);
  if (!desk) throw new Error('useDesk needs a DeskProvider above it');
  return desk;
}

export function DeskProvider({ ws, children }: { ws: Workspace; children: React.ReactNode }) {
  const [message, setMessage] = useState('');
  const [busy, start] = useTransition();
  const [asking, setAsking] = useState(false);
  const [adding, setAdding] = useState<{ at?: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const say = useCallback((m: string) => {
    setMessage(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(''), 6000);
  }, []);
  const run = useCallback(
    (action: () => Promise<Outcome>) => {
      if (ws.demo) {
        say('This is the demo, so nothing changes. In your own copy this button works.');
        return Promise.resolve<Outcome>({ ok: false });
      }
      return new Promise<Outcome>((resolve) => {
        start(async () => {
          const r = await action().catch(
            (): Outcome => ({ ok: false, message: 'The server did not answer. Try again.' }),
          );
          if (r.message) say(r.message);
          resolve(r);
        });
      });
    },
    [ws.demo, say],
  );
  const zone = ws.setup.timeZone;
  const when = useMemo(() => {
    const format = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: zone, ...o });
    const day = format({ weekday: 'short', day: 'numeric', month: 'short' });
    const time = format({ hour: 'numeric', minute: '2-digit', hour12: true });
    return (iso: string, style: 'full' | 'day' | 'time' = 'full') => {
      const d = new Date(iso);
      const [a, b] = [day.format(d).replace(',', ''), time.format(d).toUpperCase()];
      return style === 'day' ? a : style === 'time' ? b : `${a}, ${b}`;
    };
  }, [zone]);
  const base = ws.demo ? '/demo' : '/desk';
  const value: Desk = {
    ws,
    base,
    now: Date.parse(ws.now),
    run,
    say,
    busy,
    asking,
    setAsking,
    adding,
    setAdding,
    itemPath: (i) => `${base}/videos/${i.id}`,
    when,
  };
  return (
    <Context.Provider value={value}>
      {children}
      <div className="toast" role="status" data-open={Boolean(message)}>
        {message}
      </div>
    </Context.Provider>
  );
}
