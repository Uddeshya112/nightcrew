'use client';
import { createContext, useCallback, useContext, useRef, useState, useTransition } from 'react';
import type { Outcome } from '@/server/actions.ts';
import type { Workspace } from '@/server/types.ts';

interface Desk {
  ws: Workspace;
  base: '/desk' | '/demo';
  /** Runs a server action, shows what it says, and returns the outcome. The demo only explains. */
  run: (action: () => Promise<Outcome>) => Promise<Outcome>;
  say: (message: string) => void;
  busy: boolean;
}
const Context = createContext<Desk | null>(null);
export const useDesk = () => useContext(Context)!;

export function DeskProvider({ ws, children }: { ws: Workspace; children: React.ReactNode }) {
  const [message, setMessage] = useState('');
  const [busy, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const say = useCallback((m: string) => {
    setMessage(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(''), 6000);
  }, []);
  const run = useCallback((action: () => Promise<Outcome>) => {
    if (ws.demo) {
      say('This is the demo, so nothing changes. In your own copy this button works.');
      return Promise.resolve<Outcome>({ ok: false });
    }
    return new Promise<Outcome>((resolve) => {
      start(async () => {
        const r = await action().catch((): Outcome => ({ ok: false, message: 'The server did not answer. Try again.' }));
        if (r.message) say(r.message);
        resolve(r);
      });
    });
  }, [ws.demo, say]);
  return (
    <Context.Provider value={{ ws, base: ws.demo ? '/demo' : '/desk', run, say, busy }}>
      {children}
      <div className="toast" role="status" data-open={Boolean(message)}>{message}</div>
    </Context.Provider>
  );
}
