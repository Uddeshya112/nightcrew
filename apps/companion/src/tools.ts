import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { delimiter, join } from 'node:path';

export const WINDOWS = process.platform === 'win32';

export interface Ran {
  code: number;
  stdout: string;
  stderr: string;
}
export function run(
  command: string,
  args: string[],
  options: { input?: string; cwd?: string; timeoutMs?: number } = {},
): Promise<Ran> {
  return new Promise((resolve, reject) => {
    // .cmd files only start through a shell on Windows. Arguments we pass are fixed words, never outside text.
    const shell = WINDOWS && /\.(cmd|bat)$/i.test(command);
    const child = spawn(shell ? `"${command}"` : command, shell ? args.map((a) => (a === '' ? '""' : a)) : args, {
      cwd: options.cwd,
      shell,
      windowsHide: true,
    });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (d: string) => (stdout += d));
    child.stderr.setEncoding('utf8').on('data', (d: string) => (stderr = (stderr + d).slice(-20_000)));
    const timer = setTimeout(() => child.kill(), options.timeoutMs ?? 3_600_000);
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? 1, stdout, stderr });
    });
    child.stdin.on('error', () => {}); // the program may exit before reading everything
    child.stdin.end(options.input ?? '');
  });
}

/** Finds a program on PATH, and where winget puts ffmpeg when this window opened before it was installed. */
export async function which(name: string): Promise<string | null> {
  const endings = WINDOWS ? ['.exe', '.cmd', '.bat'] : [''];
  for (const dir of (process.env.PATH ?? '').split(delimiter)) {
    for (const end of endings) {
      const p = join(dir, name + end);
      if (dir && existsSync(p)) return p;
    }
  }
  if (!WINDOWS) return null;
  const winget = join(process.env.LOCALAPPDATA ?? '', 'Microsoft', 'WinGet');
  if (existsSync(join(winget, 'Links', `${name}.exe`))) return join(winget, 'Links', `${name}.exe`);
  const packages = join(winget, 'Packages');
  if (existsSync(packages)) {
    for (const p of (await readdir(packages)).filter((d) => d.startsWith('Gyan.FFmpeg'))) {
      for (const v of await readdir(join(packages, p))) {
        const exe = join(packages, p, v, 'bin', `${name}.exe`);
        if (existsSync(exe)) return exe;
      }
    }
  }
  return null;
}

export async function python(): Promise<string[] | null> {
  for (const [cmd, ...args] of WINDOWS ? [['py', '-3'], ['python']] : [['python3'], ['python']]) {
    const path = await which(cmd!);
    if (
      path &&
      (await run(path, [...args, '-c', 'import sys; sys.exit(sys.version_info < (3, 9))']).catch(() => null))?.code ===
        0
    )
      return [path, ...args];
  }
  return null;
}
