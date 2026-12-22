import { db } from '@/server/db.ts';
import { isOwner } from '@/server/owner.ts';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isOwner())) return new Response(null, { status: 401 });
  const id = Number((await params).id);
  const [row] = Number.isInteger(id)
    ? await db()<{ bytes: Buffer }[]>`select bytes from previews where item_id = ${id}`
    : [];
  if (!row) return new Response(null, { status: 404 });
  const total = row.bytes.length;
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '');
  let [from, to] = [0, total - 1];
  if (range && (range[1] || range[2])) {
    from = range[1] ? Number(range[1]) : Math.max(0, total - Number(range[2]));
    to = range[1] && range[2] ? Math.min(Number(range[2]), total - 1) : total - 1;
    if (from > to) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${total}` } });
  }
  return new Response(new Uint8Array(row.bytes.subarray(from, to + 1)), {
    status: range ? 206 : 200,
    headers: {
      'Content-Type': 'video/mp4',
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, max-age=3600',
      ...(range && { 'Content-Range': `bytes ${from}-${to}/${total}` }),
    },
  });
}
