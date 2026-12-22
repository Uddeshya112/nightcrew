import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AGENTS,
  applyReview,
  auditFixes,
  auditNumbers,
  type Brief,
  captionsOf,
  compilePack,
  DEPTS,
  type DeptId,
  PACK_IDS,
  PRESETS,
  planWithoutAi,
  RULE_PACKS,
  readResult,
  runtime,
  toSrt,
  zipText,
} from '../src/studio/index.ts';

const brief: Brief = {
  pack: 'horror',
  format: 'short',
  language: 'Hinglish',
  seconds: 45,
  topic: 'The lift that skips a floor',
  url: '',
  research: false,
};
const line = 'यह लिफ्ट कभी तेरहवीं मंज़िल पर नहीं रुकती। '.repeat(4).trim();
const reply = (extra = {}) =>
  `Here you go:\n\`\`\`json\n${JSON.stringify({ title: 'Lift', beats: [1, 2, 3].map((n) => ({ name: `B${n}`, seconds: 99, voice: line, visual: 'v', sound: 's' })), variants: [{ title: 'The Lift Skips One Floor', text: 'WHY THIRTEEN', idea: 'i', prompt: 'p' }], findings: [{ name: 'Hook', ok: false, note: 'slow' }], ...extra })}\n\`\`\``;

describe('agent registry', () => {
  it('has the 53 agents in their departments', () => {
    const count = (d: DeptId) => AGENTS.filter((a) => a.dept === d).length;
    expect((Object.keys(DEPTS) as DeptId[]).map(count)).toEqual([15, 10, 8, 8, 2, 10]);
    expect(new Set(AGENTS.map((a) => a.id)).size).toBe(53);
    expect(AGENTS.every((a) => a.rules.length >= 3)).toBe(true);
  });
  it('has presets of the promised sizes, made of real agents', () => {
    expect(PRESETS.map((p) => new Set(p.agents).size)).toEqual([15, 18, 12, 10, 10, 8, 53]);
    const ids = new Set(AGENTS.map((a) => a.id));
    expect(PRESETS.flatMap((p) => p.agents).every((x) => ids.has(x))).toBe(true);
  });
});

describe('studio', () => {
  it('shares out the exact running time for every kind of video', () => {
    for (const pack of PACK_IDS) {
      expect(RULE_PACKS[pack].moves.reduce((n, m) => n + m.share, 0)).toBe(100);
      for (const [format, seconds] of [
        ['short', 30],
        ['short', 58],
        ['long', 480],
        ['long', 1200],
      ] as const) {
        const { beats } = planWithoutAi({ ...brief, pack, format, seconds });
        expect(runtime(beats)).toBe(seconds);
        expect(Math.min(...beats.map((b) => b.seconds))).toBeGreaterThan(1);
      }
    }
  });
  it('puts taught rules, edited agent rules and past projects into the pack', () => {
    const agents = [{ ...AGENTS[0]!, rules: ['My own edited rule'] }];
    const text = compilePack(brief, { agents, brain: ['No jump scares'], past: ['The night bus'] });
    for (const part of [
      'No jump scares',
      'My own edited rule',
      'The night bus',
      'The lift that skips a floor',
      '"beats"',
    ])
      expect(text).toContain(part);
    expect(text).not.toContain(AGENTS[1]!.name);
  });
  it('reads a pasted reply and times it from the words, not from the model’s guess', () => {
    const r = readResult(brief, reply());
    expect(r.beats[0]!.seconds).toBeLessThan(20);
    expect(r.findings.find((f) => f.name === 'Short length')?.ok).toBe(true);
    expect(r.findings.at(-1)).toEqual({ name: 'Hook', ok: false, note: 'slow' });
    expect(() => readResult(brief, 'Sorry, I cannot do that.')).toThrow(/Try again/);
    expect(() => readResult(brief, reply({ beats: [] }))).toThrow(/missing/);
  });
  it('catches a thumbnail that repeats the title, in Hindi too', () => {
    const r = readResult(brief, reply({ variants: [{ title: 'लिफ्ट का राज़', text: 'लिफ्ट', idea: '', prompt: '' }] }));
    expect(r.findings.find((f) => f.name.startsWith('Thumbnail'))).toMatchObject({
      ok: false,
      note: 'Repeated words: लिफ्ट',
    });
  });
  it('applies only the rewrites the reviewer gave', () => {
    const { result, rewritten } = applyReview(
      brief,
      readResult(brief, reply()),
      '{"findings":[],"rewrites":[{"n":1,"voice":"छोटी लाइन।"},{"n":9,"voice":"x"}]}',
    );
    expect(rewritten).toBe(1);
    expect(result.beats.map((b) => b.voice === line)).toEqual([true, false, true]);
  });
  it('keeps captions in order, without gaps, to the end of the video', () => {
    const r = readResult(brief, reply());
    const c = captionsOf(r);
    for (const [i, x] of c.slice(1).entries()) expect(x.from).toBeCloseTo(c[i]!.to);
    expect(c.at(-1)!.to).toBeCloseTo(runtime(r.beats));
    expect(toSrt(c)).toMatch(/^1\n00:00:00,000 --> 00:00:0\d,\d{3}\n/);
  });
  it('orders analytics fixes by how bad they are and leaves good numbers alone', () => {
    const f = auditNumbers({ kind: 'long', ctr: 8, keep30: 40, watched: 45 });
    expect(f.map((x) => x.state)).toEqual(['good', 'weak', 'fair', 'weak']);
    expect(auditFixes(f).split('\n')[0]).toContain('30 seconds');
    expect(auditFixes(f)).not.toContain('Click rate');
  });
  it('writes a zip that other programs can open', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'zip-')), 'a.zip');
    writeFileSync(file, zipText({ 'post_details.txt': 'लिफ्ट', 'b.json': '{}' }));
    const out = execFileSync(
      'python3',
      [
        '-c',
        'import sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);print(z.testzip(),z.namelist(),z.read("post_details.txt").decode())',
        file,
      ],
      { env: { ...process.env, PYTHONIOENCODING: 'utf-8' } },
    ).toString();
    expect(out.trim()).toBe("None ['post_details.txt', 'b.json'] लिफ्ट");
  });
});
