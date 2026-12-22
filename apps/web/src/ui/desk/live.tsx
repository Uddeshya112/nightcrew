'use client';
import { CREW, JOBS } from '@nightcrew/core';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import * as actions from '@/server/actions.ts';
import type { JobView, Workspace } from '@/server/types.ts';
import { useDesk } from './context.tsx';

/** Follows running jobs, and reloads the page's data when something finished. */
export function useLive(ws: Workspace): JobView[] {
  const router = useRouter();
  const [jobs, setJobs] = useState<JobView[]>(() => latest(ws));
  const shown = useRef(ws.stamp);
  useEffect(() => {
    setJobs(latest(ws));
    shown.current = ws.stamp;
  }, [ws]);
  const active = jobs.some((j) => j.status === 'running' || (j.status === 'waiting' && !j.runAfter));
  useEffect(() => {
    if (ws.demo) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (!document.hidden) {
        try {
          const r = await fetch('/api/live', { cache: 'no-store' });
          if (r.ok && !stop) {
            const live = (await r.json()) as { jobs: JobView[]; stamp: string };
            setJobs(live.jobs);
            if (shown.current !== live.stamp) router.refresh();
          }
        } catch {
          /* offline for a moment, try again next time */
        }
      }
      if (!stop) timer = setTimeout(tick, active ? 2000 : 8000);
    };
    timer = setTimeout(tick, active ? 1000 : 4000);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [ws.demo, active, router]);
  return jobs;
}
/** Runs come newest first. The live line wants what is active, and the last one to finish. */
function latest(ws: Workspace): JobView[] {
  const active = ws.runs.filter((r) => r.status === 'running' || r.status === 'waiting');
  const newest = ws.runs[0];
  return [...active, ...(newest && !active.includes(newest) ? [newest] : [])].sort((a, b) => a.id - b.id);
}

/** One line about what the crew is doing now. Nothing is shown while there is nothing to say. */
export function LiveLine({ jobs }: { jobs: JobView[] }) {
  const { run, when } = useDesk();
  const [hidden, setHidden] = useState(0);
  const running = jobs.find((j) => j.status === 'running');
  const queued = jobs.filter((j) => j.status === 'waiting' && !j.runAfter).length;
  const held = jobs.find((j) => j.status === 'waiting' && j.runAfter);
  const last = jobs.at(-1);
  if (running) {
    return (
      <div className="live" role="status" data-busy="true">
        <strong>{CREW[running.crew].name}</strong>
        <span className="grow">{running.step}</span>
        {queued > 0 && <span className="quiet">{queued} more waiting</span>}
      </div>
    );
  }
  if (queued) {
    return (
      <div className="live" role="status" data-busy="true">
        Starting the next job
      </div>
    );
  }
  if (last?.status === 'failed' && last.id !== hidden) {
    return (
      <div className="live" role="status" data-tone="trouble">
        <span className="grow">
          <strong>{JOBS[last.kind] ?? last.kind} stopped.</strong> {last.error}
        </span>
        <button type="button" className="small" onClick={() => run(() => actions.retryJob(last.id))}>
          Try again
        </button>
        <button type="button" className="plain small" onClick={() => setHidden(last.id)}>
          Dismiss
        </button>
      </div>
    );
  }
  if (held?.runAfter) {
    return (
      <div className="live" role="status">
        <span className="grow">
          {held.error} {JOBS[held.kind] ?? held.kind} goes on by itself at {when(held.runAfter, 'time')}.
        </span>
      </div>
    );
  }
  return null;
}
