import { startShifts } from '@/server/crew/index.ts';
import { same } from '@/server/crypto.ts';
import { env } from '@/server/env.ts';

/** Rung by the database's own scheduler whenever a job is waiting or a shift is due (db/schedule.sql). */
export async function POST(request: Request) {
  if (!same(request.headers.get('authorization') ?? '', `Bearer ${env().CRON_SECRET}`))
    return Response.json({}, { status: 401 });
  return Response.json({ started: await startShifts() });
}
