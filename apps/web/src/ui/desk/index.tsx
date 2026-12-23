import type { Workspace } from '@/server/types.ts';
import type { Place } from '../pages.ts';
import { Autopilot } from './autopilot.tsx';
import { Brain } from './brain.tsx';
import { Channel } from './channel.tsx';
import { Comments } from './comments.tsx';
import { Research } from './research.tsx';
import { Runs } from './runs.tsx';
import { Settings } from './settings.tsx';
import { DeskShell } from './shell.tsx';
import { Shorts } from './shorts.tsx';
import { Today } from './today.tsx';
import { VideoPage } from './video.tsx';
import { Videos } from './videos.tsx';

export function Desk({
  ws,
  place,
  query = {},
}: {
  ws: Workspace;
  place: Place;
  query?: Record<string, string | string[] | undefined>;
}) {
  const { page, item } = place;
  return (
    <DeskShell ws={ws} page={page}>
      {page === 'today' && <Today />}
      {page === 'videos' && (item ? <VideoPage key={item} id={item} /> : <Videos />)}
      {page === 'autopilot' && <Autopilot />}
      {page === 'brain' && <Brain />}
      {page === 'channel' && <Channel />}
      {page === 'research' && <Research />}
      {page === 'comments' && <Comments />}
      {page === 'shorts' && <Shorts />}
      {page === 'runs' && <Runs advanced={Boolean(query.advanced)} />}
      {page === 'settings' && (
        <Settings
          problem={typeof query.problem === 'string' ? query.problem : undefined}
          connected={Boolean(query.connected)}
          advanced={Boolean(query.advanced)}
        />
      )}
    </DeskShell>
  );
}
