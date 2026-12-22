import { isOwner } from '@/server/owner.ts';
import { currentChannelId, loadJobs, loadStamp } from '@/server/workspace.ts';

/** A small answer the desk polls: what is running, and a stamp that changes when anything else does. */
export async function GET() {
  if (!(await isOwner())) return Response.json({}, { status: 401 });
  const id = await currentChannelId();
  if (!id) return Response.json({ jobs: [], stamp: 'none' });
  const [jobs, stamp] = await Promise.all([loadJobs(id), loadStamp(id)]);
  return Response.json({ jobs, stamp });
}
