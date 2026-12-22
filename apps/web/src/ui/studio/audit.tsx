'use client';
import { extractJson } from '@nightcrew/core';
import {
  AGENT,
  type AuditFinding,
  type AuditInput,
  auditFixes,
  auditNumbers,
  auditPrompt,
} from '@nightcrew/core/studio';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ask } from '@/studio/gemini.ts';
import { useStudio } from './context.tsx';
import { Dropzone } from './parts.tsx';

const WORD = { weak: 'Weak', fair: 'Fair', good: 'Good' };
export function AnalyticsAudit() {
  const { key, agents, setAudit, setShots, say } = useStudio();
  const router = useRouter();
  const [kind, setKind] = useState<'short' | 'long'>('short');
  const [pics, setPics] = useState<string[]>([]);
  const [found, setFound] = useState<AuditFinding[] | null>(null);
  const [state, setState] = useState('');
  const [error, setError] = useState('');

  const read = (data: FormData): AuditInput => {
    const n = (k: string) => {
      const v = String(data.get(k) ?? '').trim();
      return v ? Number(v) : undefined;
    };
    return {
      kind,
      ctr: n('ctr'),
      keep30: n('keep30'),
      swiped: n('swiped'),
      watched: n('watched'),
      note: String(data.get('note') ?? '').trim(),
    };
  };
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const input = read(new FormData(e.currentTarget));
    const mine = auditNumbers(input);
    setError('');
    if (!key || !pics.length) {
      setFound(mine.length ? mine : null);
      if (!mine.length)
        setError(
          pics.length
            ? 'Reading screenshots needs an API key. Add one at the top, or type the numbers in.'
            : 'Type at least one number, or add a screenshot.',
        );
      return;
    }
    setState('Reading the screenshots');
    try {
      const rules = agents.find((a) => a.id === 'analytics')?.rules ?? AGENT.analytics!.rules;
      const reply = extractJson((await ask(key, auditPrompt(input, rules), { images: pics })).text) as {
        findings?: Partial<AuditFinding>[];
      };
      const seen = (Array.isArray(reply.findings) ? reply.findings : []).flatMap((f): AuditFinding[] =>
        f?.metric && f.reading
          ? [
              {
                metric: String(f.metric),
                reading: String(f.reading),
                fix: String(f.fix ?? ''),
                state: f.state === 'weak' || f.state === 'good' ? f.state : 'fair',
              },
            ]
          : [],
      );
      if (!seen.length) throw new Error('No numbers could be read in those screenshots. Try a sharper one.');
      setFound([...seen, ...mine.filter((m) => !seen.some((s) => s.metric.toLowerCase() === m.metric.toLowerCase()))]);
    } catch (x) {
      setFound(mine.length ? mine : null);
      setError(x instanceof Error ? x.message : 'The screenshots could not be read.');
    }
    setState('');
  };
  const fixes = found ? auditFixes(found) : '';
  const number = (name: string, label: string) => (
    <label className="field">
      <span>{label}</span>
      <span className="unit">
        <input name={name} type="number" min={0} max={name === 'watched' ? 300 : 100} step="0.1" inputMode="decimal" />
        <i>%</i>
      </span>
    </label>
  );
  return (
    <div className="bench">
      <form className="brief" onSubmit={submit}>
        <h2>One video’s numbers</h2>
        <fieldset className="choice">
          <legend>Kind</legend>
          {(['short', 'long'] as const).map((k) => (
            <label key={k}>
              <input
                type="radio"
                name="kind"
                checked={kind === k}
                onChange={() => {
                  setKind(k);
                  setFound(null);
                }}
              />
              <span>{k === 'short' ? 'Short or Reel' : 'Long video'}</span>
            </label>
          ))}
        </fieldset>
        {kind === 'long' ? (
          <>
            {number('ctr', 'Impressions click-through rate')}
            {number('keep30', 'Still watching at 30 seconds')}
          </>
        ) : (
          number('swiped', 'Swiped away')
        )}
        {number('watched', 'Average percentage viewed')}
        <Dropzone
          shots={pics}
          onChange={setPics}
          hint={key ? 'Gemini reads the numbers and curves from them.' : 'Needs an API key to be read.'}
        />
        <label className="field">
          <span>
            Anything to know <em>optional</em>
          </span>
          <input name="note" maxLength={300} placeholder="Posted at midnight, new format" />
        </label>
        <button type="submit" className="primary" disabled={Boolean(state)}>
          {state || 'Find what to fix'}
        </button>
      </form>
      <div className="stack">
        {error && (
          <p className="warn" role="alert">
            {error}
          </p>
        )}
        {found ? (
          <section className="output">
            <header>
              <h1>{fixes ? 'Fix these first' : 'Nothing weak in these numbers'}</h1>
            </header>
            <ul className="findings">
              {[...found]
                .sort((a, b) => 'weak fair good'.indexOf(a.state) - 'weak fair good'.indexOf(b.state))
                .map((f, i) => (
                  <li key={i}>
                    <span className="mark" data-state={f.state}>
                      {WORD[f.state]}
                    </span>
                    <div className="stack tight">
                      <strong>{f.metric}</strong>
                      <p>{f.reading}</p>
                      {f.fix && <p className="quiet">{f.fix}</p>}
                    </div>
                  </li>
                ))}
            </ul>
            {fixes && (
              <div>
                <button
                  type="button"
                  className="primary"
                  onClick={() => {
                    setAudit(fixes);
                    setShots(pics);
                    say('Added to the brief. The next script has to fix these.');
                    router.push('/studio');
                  }}
                >
                  Send fix to Studio
                </button>
              </div>
            )}
            <p className="quiet">
              Weak, fair and good are rules of thumb. Your own last ten videos are the better comparison.
            </p>
          </section>
        ) : (
          !error && (
            <section className="blank">
              <h1>Where are viewers leaving?</h1>
              <p>
                Take the numbers from YouTube Studio or Instagram Insights. You get what is weak, why, and one change
                for each. Send it to the Studio and the next script has to fix it.
              </p>
            </section>
          )
        )}
      </div>
    </div>
  );
}
