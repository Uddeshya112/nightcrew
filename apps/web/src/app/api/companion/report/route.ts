import { TaskReport } from '@nightcrew/core';
import { checkIn, companionFrom, finishTask } from '@/server/companion.ts';

/** The result of a task, or an empty body as a sign of life during long work. */
export async function POST(request: Request) {
  const id = await companionFrom(request);
  if (!id) return Response.json({ error: 'unpaired' }, { status: 401 });
  await checkIn(id);
  const r = TaskReport.safeParse(await request.json().catch(() => null));
  if (r.success) await finishTask(id, r.data.taskId, r.data.ok, r.data.result, r.data.error);
  return Response.json({ ok: true });
}
