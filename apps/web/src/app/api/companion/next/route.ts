import { CompanionInfo } from '@nightcrew/core';
import { checkIn, companionFrom, nextTask } from '@/server/companion.ts';

/** Long poll: answers at once when there is work, otherwise after 20 seconds. */
export async function POST(request: Request) {
  const id = await companionFrom(request);
  if (!id) return Response.json({ error: 'unpaired' }, { status: 401 });
  const info = CompanionInfo.safeParse(await request.json().catch(() => null));
  await checkIn(id, info.success ? info.data : undefined);
  for (const stop = Date.now() + 20_000; Date.now() < stop && !request.signal.aborted; ) {
    const task = await nextTask(id);
    if (task) return Response.json({ task });
    await new Promise((r) => setTimeout(r, 1000));
  }
  return Response.json({ task: null });
}
