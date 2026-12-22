import { messageOf } from '@/server/errors.ts';
import { publicChannel } from '@/server/youtube-public.ts';

/** Public facts about a public channel. Browsers cannot read YouTube's feed themselves. Nothing is stored. */
export async function GET(req: Request) {
  try {
    return Response.json(await publicChannel(new URL(req.url).searchParams.get('link') ?? ''));
  } catch (e) {
    return Response.json({ error: messageOf(e) }, { status: 400 });
  }
}
