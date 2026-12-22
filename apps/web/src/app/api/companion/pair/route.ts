import { PairRequest } from '@nightcrew/core';
import { pair } from '@/server/companion.ts';
import { mayTry } from '@/server/owner.ts';

export async function POST(request: Request) {
  const address = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';
  if (!mayTry(`pair:${address}`)) return Response.json({ error: 'Too many tries. Wait a minute.' }, { status: 429 });
  const body = PairRequest.safeParse(await request.json().catch(() => null));
  const token = body.success ? await pair(body.data.code, body.data.name) : null;
  return token
    ? Response.json({ token })
    : Response.json({ error: 'That code is wrong or has expired. Get a new one in Settings.' }, { status: 400 });
}
