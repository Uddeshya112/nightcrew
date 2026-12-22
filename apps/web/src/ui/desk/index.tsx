import type { Workspace } from '@/server/types.ts';
import { Board } from './board.tsx';
import { Channel } from './channel.tsx';
import { Inbox } from './inbox.tsx';
import { Memory } from './memory.tsx';
import { Research } from './research.tsx';
import { Settings } from './settings.tsx';
import { DeskShell, type Page } from './shell.tsx';
import { Shorts } from './shorts.tsx';

export function Desk({ ws, page, query = {} }: { ws: Workspace; page: Page; query?: Record<string, string | string[] | undefined> }) {
  return (
    <DeskShell ws={ws} page={page}>
      {page === 'board' && <Board />}
      {page === 'channel' && <Channel />}
      {page === 'research' && <Research />}
      {page === 'shorts' && <Shorts />}
      {page === 'inbox' && <Inbox />}
      {page === 'memory' && <Memory />}
      {page === 'settings' && <Settings problem={typeof query.problem === 'string' ? query.problem : undefined} connected={Boolean(query.connected)} />}
    </DeskShell>
  );
}
