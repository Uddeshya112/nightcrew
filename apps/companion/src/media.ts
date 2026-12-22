import { existsSync } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { basename, extname, join, parse } from 'node:path';
import { PREVIEW_MAX_BYTES, parseSrt, type Segment, type TaskPayload } from '@nightcrew/core';
import { python, run, which } from './tools.ts';

const VIDEO = new Set(['.mp4', '.mov', '.mkv', '.webm', '.m4v']);
export interface Folders {
  home: string;
  footage: string;
  shorts: string;
  videos: string;
  cache: string;
}

export async function prepare(home: string): Promise<Folders> {
  const f = {
    home,
    footage: join(home, 'footage'),
    shorts: join(home, 'shorts'),
    videos: join(home, 'videos'),
    cache: join(home, 'cache'),
  };
  for (const d of [f.footage, f.shorts, f.videos, f.cache]) await mkdir(d, { recursive: true });
  return f;
}

export async function listFootage(f: Folders) {
  const out: { name: string; mb: number; srt: boolean }[] = [];
  for (const e of await readdir(f.footage, { withFileTypes: true })) {
    if (!e.isFile() || !VIDEO.has(extname(e.name).toLowerCase())) continue;
    out.push({
      name: e.name,
      mb: Math.round((await stat(join(f.footage, e.name))).size / 1e6),
      srt: existsSync(join(f.footage, `${parse(e.name).name}.srt`)),
    });
  }
  return out.slice(0, 200);
}

/** The desk names a file; only one that really sits in the footage folder is ever opened. */
async function source(f: Folders, name: string): Promise<string> {
  if (basename(name) !== name || !(await listFootage(f)).some((x) => x.name === name))
    throw new Error(`“${name}” is not in the footage folder.`);
  return join(f.footage, name);
}
async function need(tool: 'ffmpeg' | 'ffprobe'): Promise<string> {
  const p = await which(tool);
  if (!p) throw new Error('ffmpeg is not installed on this PC. Run setup.bat in the companion folder.');
  return p;
}
async function ok(tool: string, args: string[], cwd?: string): Promise<string> {
  const r = await run(tool, args, { cwd });
  if (r.code) throw new Error(`ffmpeg stopped: ${r.stderr.trim().split('\n').slice(-3).join(' ').slice(0, 500)}`);
  return r.stdout;
}

export async function transcribe(
  f: Folders,
  { file, language }: TaskPayload<'transcribe'>,
  say: (s: string) => void,
): Promise<Segment[]> {
  const video = await source(f, file);
  const srt = join(f.footage, `${parse(file).name}.srt`);
  if (existsSync(srt)) return parseSrt(await readFile(srt, 'utf8'));
  const s = await stat(video);
  const cache = join(
    f.cache,
    `${parse(file)
      .name.replace(/[^A-Za-z0-9]+/g, '_')
      .slice(0, 40)}_${s.size}_${Math.round(s.mtimeMs)}_${language}.json`,
  );
  if (existsSync(cache)) return JSON.parse(await readFile(cache, 'utf8')) as Segment[];
  const py = await python();
  if (!py)
    throw new Error(
      'Speech to text is not installed. Run setup.bat in the companion folder, or put a .srt file with the same name next to the video.',
    );
  // Its own process each time: a missing graphics library can end a process outright.
  let why = '';
  for (const [device, compute, model] of [
    ['cuda', 'int8_float16', 'large-v3-turbo'],
    ['cuda', 'int8', 'small'],
    ['cpu', 'int8', 'small'],
  ] as const) {
    say(
      `Listening on the ${device === 'cuda' ? 'graphics card' : 'processor'} (the first time downloads the speech model)`,
    );
    const r = await run(
      py[0]!,
      [...py.slice(1), join(f.home, 'hear.py'), video, cache, language, device, compute, model],
      { timeoutMs: 85 * 60_000 },
    );
    if (!r.code && existsSync(cache)) return JSON.parse(await readFile(cache, 'utf8')) as Segment[];
    why = r.stderr.trim().split('\n').at(-1) ?? '';
  }
  throw new Error(`Speech to text did not work: ${why.slice(0, 300)}`);
}

const OPEN_IN_CLAUDE = `@echo off
rem Opens Claude Code in this folder. It asks before it changes anything, as always.
cd /d "%~dp0"
claude "Read '8 Prompt for Claude.md' in this folder, then the other files next to it, and begin with step 1."
pause
`;
/** Writes one video's files into its own folder. Names from the desk are never trusted as paths. */
export async function saveFolder(f: Folders, { name, files }: TaskPayload<'folder'>): Promise<string> {
  const safe = (s: string) => {
    if (s !== basename(s) || /[\\/:*?"<>|]/.test(s) || /^\.+$/.test(s) || /[. ]$/.test(s))
      throw new Error(`“${s}” is not a usable file name.`);
    return s;
  };
  const folder = join(f.videos, safe(name));
  await mkdir(folder, { recursive: true });
  for (const x of files) await writeFile(join(folder, safe(x.name)), x.text, 'utf8');
  await writeFile(join(folder, 'Open in Claude Code.bat'), OPEN_IN_CLAUDE.replace(/\n/g, '\r\n'), 'utf8');
  return folder;
}

let encoder: string[] | undefined;
/** The graphics card's video encoder when it works, otherwise the processor. */
async function encoderArgs(ffmpeg: string): Promise<string[]> {
  if (!encoder) {
    const nv = ['-c:v', 'h264_nvenc', '-preset', 'p5', '-cq', '20', '-b:v', '0'];
    const t = await run(
      ffmpeg,
      ['-v', 'error', '-f', 'lavfi', '-i', 'color=s=320x576:d=0.2', ...nv, '-f', 'null', '-'],
      { timeoutMs: 30_000 },
    ).catch(() => null);
    encoder = t?.code === 0 ? nv : ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19'];
  }
  return encoder;
}

export async function render(
  f: Folders,
  t: TaskPayload<'render'>,
): Promise<{ path: string; seconds: number; preview: Buffer }> {
  const [ffmpeg, ffprobe] = [await need('ffmpeg'), await need('ffprobe')];
  const video = await source(f, t.file);
  const info = JSON.parse(
    await ok(ffprobe, ['-v', 'error', '-show_entries', 'stream=codec_type,width,height', '-of', 'json', video]),
  ) as { streams: { codec_type: string; width?: number; height?: number }[] };
  const picture = info.streams.find((s) => s.codec_type === 'video');
  if (!picture?.width || !picture.height) throw new Error('This file has no picture.');
  const sound = info.streams.some((s) => s.codec_type === 'audio');
  const seconds = t.to - t.from;

  const work = await mkdtemp(join(f.cache, 'render-'));
  try {
    // Relative names inside the work folder: drive letters and colons break ffmpeg's filter syntax.
    await mkdir(join(work, 'fonts'));
    await copyFile(join(f.home, 'Mukta-ExtraBold.ttf'), join(work, 'fonts', 'Mukta-ExtraBold.ttf'));
    await writeFile(join(work, 'captions.ass'), t.captions, 'utf8');
    const fill = '[0:v]scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920[x]';
    const scene =
      "[0:v]split[a][b];[a]scale=270:480:force_original_aspect_ratio=increase,crop=270:480,gblur=sigma=12,eq=brightness=-0.12,scale=1080:1920[bg];[b]scale=-2:900:flags=lanczos,crop='min(iw,1080)':900[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2-60[x]";
    const filter = `${t.frame === 'crop' || picture.height >= picture.width * 1.5 ? fill : scene};[x]ass=captions.ass:fontsdir=fonts,setsar=1,format=yuv420p[v]`;
    const audio = sound
      ? [
          '-map',
          '0:a:0',
          '-af',
          `loudnorm=I=-14:TP=-1.5:LRA=11,afade=t=out:st=${Math.max(0, seconds - 0.25).toFixed(2)}:d=0.25`,
          '-ar',
          '48000',
          '-c:a',
          'aac',
          '-b:a',
          '192k',
        ]
      : [];
    const path = join(f.shorts, `short-${t.itemId}.mp4`);
    await ok(
      ffmpeg,
      [
        '-y',
        '-v',
        'error',
        '-ss',
        t.from.toFixed(2),
        '-t',
        seconds.toFixed(2),
        '-i',
        video,
        '-filter_complex',
        filter,
        '-map',
        '[v]',
        ...audio,
        ...(await encoderArgs(ffmpeg)),
        '-movflags',
        '+faststart',
        path,
      ],
      work,
    );

    // Bitrate is chosen so a full minute stays under the upload limit.
    const kbps = Math.min(700, Math.floor((PREVIEW_MAX_BYTES * 8 * 0.85) / seconds / 1000) - 64);
    await ok(
      ffmpeg,
      [
        '-y',
        '-v',
        'error',
        '-i',
        path,
        '-vf',
        'scale=360:640',
        '-r',
        '24',
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-b:v',
        `${kbps}k`,
        '-maxrate',
        `${kbps}k`,
        '-bufsize',
        `${kbps * 2}k`,
        '-c:a',
        'aac',
        '-b:a',
        '64k',
        '-movflags',
        '+faststart',
        'preview.mp4',
      ],
      work,
    );
    return { path, seconds, preview: await readFile(join(work, 'preview.mp4')) };
  } finally {
    await rm(work, { recursive: true, force: true }).catch(() => {});
  }
}
