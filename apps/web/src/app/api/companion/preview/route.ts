import { PREVIEW_MAX_BYTES } from '@nightcrew/core';
import { checkIn, companionFrom } from '@/server/companion.ts';
import { db } from '@/server/db.ts';

export async function PUT(request: Request) {
  const companion = await companionFrom(request);
  if (!companion) return Response.json({ error: 'unpaired' }, { status: 401 });
  const item = Number(new URL(request.url).searchParams.get('item'));
  if (Number(request.headers.get('content-length') ?? 0) > PREVIEW_MAX_BYTES)
    return Response.json({ error: 'too large' }, { status: 413 });
  const bytes = Buffer.from(await request.arrayBuffer());
  const isMp4 = bytes.subarray(4, 8).toString('latin1') === 'ftyp';
  if (!Number.isInteger(item) || !isMp4 || bytes.length > PREVIEW_MAX_BYTES)
    return Response.json({ error: 'not a preview' }, { status: 400 });
  await checkIn(companion);
  // Only for a clip this companion is rendering right now.
  const saved =
    await db()`insert into previews (item_id, bytes) select (t.payload->>'itemId')::int, ${bytes} from companion_tasks t
    where t.kind = 'render' and t.status = 'running' and t.companion_id = ${companion} and (t.payload->>'itemId')::int = ${item} limit 1
    on conflict (item_id) do update set bytes = excluded.bytes, at = now() returning item_id`;
  return Response.json({ ok: saved.length === 1 }, { status: saved.length ? 200 : 404 });
}
