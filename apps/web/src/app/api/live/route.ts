import { db } from '@/server/db.ts';
import { isOwner } from '@/server/owner.ts';
import { currentChannelId, loadJobs } from '@/server/workspace.ts';

/** A small answer the desk polls: what is running, and a stamp that changes when anything else does. */
export async function GET() {
  if (!(await isOwner())) return Response.json({}, { status: 401 });
  const id = await currentChannelId();
  if (!id) return Response.json({ jobs: [], stamp: 'none' });
  const [s] = await db()<{ stamp: string }[]>`select concat_ws(':', (select max(updated_at) from items where channel_id = ${id}), (select count(*) from items where channel_id = ${id} and status <> 'rejected'),
    (select max(finished_at) from jobs where channel_id = ${id}), (select string_agg(id::text, ',') from companions where last_seen > now() - interval '60 seconds')) as stamp`;
  return Response.json({ jobs: await loadJobs(id), stamp: s!.stamp });
}
