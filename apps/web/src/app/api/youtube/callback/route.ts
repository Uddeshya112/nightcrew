import { cookies } from 'next/headers';
import { env } from '@/server/env.ts';
import { messageOf, UserError } from '@/server/errors.ts';
import { isOwner } from '@/server/owner.ts';
import { enqueue } from '@/server/queue.ts';
import { savePreferences } from '@/server/settings.ts';
import { finishConnect } from '@/server/youtube.ts';

export async function GET(request: Request) {
  const back = (query = '') => Response.redirect(`${env().PUBLIC_URL}/desk/settings${query}`, 302);
  if (!(await isOwner())) return Response.redirect(`${env().PUBLIC_URL}/open`, 302);
  const q = new URL(request.url).searchParams;
  const jar = await cookies();
  const pending = jar.get('nightcrew_connect')?.value;
  jar.delete({ name: 'nightcrew_connect', path: '/api/youtube' });
  try {
    if (q.get('error')) throw new UserError('Google did not give permission, so nothing was connected.');
    const id = await finishConnect(q.get('code') ?? '', q.get('state') ?? '', pending);
    await savePreferences({ current: id });
    await enqueue('sync', 'ledger', id);
    return back('?connected=1');
  } catch (e) {
    if (!(e instanceof UserError)) console.error('connect', e);
    return back(`?problem=${encodeURIComponent(messageOf(e))}`);
  }
}
