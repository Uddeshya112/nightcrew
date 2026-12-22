import { startShifts } from '@/server/crew/index.ts';
import { same } from '@/server/crypto.ts';
import { env } from '@/server/env.ts';

/** Called every hour by the database's own scheduler (db/schedule.sql). */
export async function POST(request: Request) {
  if (!same(request.headers.get('authorization') ?? '', `Bearer ${env().CRON_SECRET}`)) return Response.json({}, { status: 401 });
  return Response.json({ started: await startShifts() });
}
