import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run, which } from './tools.ts';

interface Result {
  type?: string;
  is_error?: boolean;
  result?: string;
}

/**
 * Asks Claude Code one question. It gets no tools, no MCP servers and none of the user's own
 * settings, and starts in an empty folder, so all it can do is answer.
 */
export async function askClaude(system: string, prompt: string): Promise<string> {
  const claude = await which('claude');
  if (!claude) throw new Error('Claude Code is not installed on this PC.');
  const cwd = await mkdtemp(join(tmpdir(), 'nightcrew-'));
  try {
    const args = [
      '-p',
      '--output-format',
      'json',
      '--tools',
      '',
      '--strict-mcp-config',
      '--setting-sources',
      'project',
      '--no-session-persistence',
    ];
    const r = await run(claude, args, { input: `${system}\n\n${prompt}`, cwd, timeoutMs: 14 * 60_000 });
    if (r.stderr.includes('unknown option')) throw new Error('Claude Code on this PC is too old. Run “claude update”.');
    let reply: Result | undefined;
    try {
      const parsed = JSON.parse(r.stdout) as Result | Result[];
      reply = Array.isArray(parsed) ? parsed.findLast((x) => x.type === 'result') : parsed;
    } catch {
      /* explained below */
    }
    if (!reply) throw new Error(`Claude Code did not answer. ${(r.stderr || r.stdout).trim().slice(-300)}`);
    const text = reply.result ?? '';
    if (reply.is_error) {
      if (/limit/i.test(text)) throw new Error(`Your Claude limit is used up for now. ${text.slice(0, 200)}`);
      if (/auth|log ?in|sign/i.test(text))
        throw new Error('Claude Code is not signed in on this PC. Open a terminal, run “claude” and sign in.');
      throw new Error(`Claude Code: ${text.slice(0, 300)}`);
    }
    return text;
  } finally {
    await rm(cwd, { recursive: true, force: true }).catch(() => {});
  }
}
