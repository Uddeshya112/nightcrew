'use client';
import {
  ago,
  holdOf,
  Lexicon,
  MEMORY_KIND_IDS,
  MEMORY_KINDS,
  type Memory,
  type MemoryKind,
  strengthNow,
} from '@nightcrew/core';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import * as actions from '@/server/actions.ts';
import { APPROVALS_NEEDED } from '@/server/profile.ts';
import { Icon } from '../kit/icon.tsx';
import { Empty } from '../kit/parts.tsx';
import { BrainMap } from './brain-map.tsx';
import { ChangeList } from './changes.tsx';
import { useDesk } from './context.tsx';

const HOLD = { strong: 'Holds firmly', steady: 'Holds', fading: 'Fading' };

export function Brain() {
  const { ws, now, run, busy } = useDesk();
  const [selected, setSelected] = useState<string | null>(null);
  const [kind, setKind] = useState<MemoryKind | 'all'>('all');
  const [query, setQuery] = useState('');
  useEffect(() => {
    // A script links to the memory that shaped it.
    const fromAddress = () => /^#m\d+$/.test(location.hash) && setSelected(location.hash.slice(1));
    fromAddress();
    addEventListener('hashchange', fromAddress);
    return () => removeEventListener('hashchange', fromAddress);
  }, []);
  useEffect(() => {
    if (selected) document.getElementById(selected)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [selected]);
  const words = useMemo(() => new Lexicon(ws.memories.map((m) => m.text)), [ws.memories]);
  const list = useMemo(() => {
    const q = query.trim();
    const of = ws.memories.filter((m) => kind === 'all' || m.kind === kind);
    // What you can still change comes first. Stories are a record, so they come last.
    const order = (m: Memory) => (m.pinned ? 0 : m.kind === 'story' ? 2 : 1);
    if (!q) return of.sort((a, b) => order(a) - order(b) || strengthNow(b, now) - strengthNow(a, now));
    return of
      .map((m) => ({ m, s: m.text.toLowerCase().includes(q.toLowerCase()) ? 1 : words.alike(q, m.text) }))
      .filter((x) => x.s > 0.08)
      .sort((a, b) => b.s - a.s)
      .map((x) => x.m);
  }, [ws.memories, kind, query, now, words]);
  if (!ws.channel)
    return <Empty>Add your channel first. The crew starts remembering from the first decision you make.</Empty>;
  const count = (k: MemoryKind) => ws.memories.filter((m) => m.kind === k).length;

  return (
    <div className="stack far">
      <section className="stack">
        <div className="row between">
          <div>
            <h1>What the crew knows</h1>
            <p className="quiet">
              {ws.memories.length} {ws.memories.length === 1 ? 'memory' : 'memories'}.{' '}
              {ws.waitingEvents
                ? `${ws.waitingEvents} new ${ws.waitingEvents === 1 ? 'thing' : 'things'} to think over tonight.`
                : 'Nothing new to think over.'}
            </p>
          </div>
          <button
            type="button"
            disabled={busy || !ws.waitingEvents}
            onClick={() => run(() => actions.runCrew('review'))}
          >
            Think it over now
          </button>
        </div>
        <BrainMap ws={ws} now={now} selected={selected} onSelect={setSelected} />
      </section>

      <div className="brain">
        <section className="stack">
          <form
            className="row nowrap"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              if ((await run(() => actions.teach(String(new FormData(form).get('rule'))))).ok) form.reset();
            }}
          >
            <input
              name="rule"
              required
              minLength={3}
              maxLength={400}
              aria-label="A rule for the crew"
              placeholder="Teach a rule: fewer jump scares, more silence"
            />
            <button type="submit" disabled={busy}>
              Add rule
            </button>
          </form>
          <div className="tabs" role="tablist" aria-label="Kind of memory">
            <button type="button" role="tab" aria-selected={kind === 'all'} onClick={() => setKind('all')}>
              All
            </button>
            {MEMORY_KIND_IDS.map((k) => (
              <button type="button" role="tab" key={k} aria-selected={kind === k} onClick={() => setKind(k)}>
                {MEMORY_KINDS[k].name} <span className="figure">{count(k)}</span>
              </button>
            ))}
          </div>
          <input
            type="search"
            aria-label="Search the memory"
            placeholder="Search what it knows"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {kind !== 'all' && <p className="quiet small">{MEMORY_KINDS[kind].about}</p>}
          <ul className="memories">
            {list.map((m) => (
              <MemoryRow
                key={m.id}
                memory={m}
                open={selected === `m${m.id}`}
                onToggle={() => setSelected(selected === `m${m.id}` ? null : `m${m.id}`)}
              />
            ))}
          </ul>
          {!list.length && (
            <Empty>
              {query
                ? 'Nothing it knows matches that.'
                : 'Nothing here yet. Turn down an idea and say why, or add a rule above.'}
            </Empty>
          )}
        </section>
        <div className="stack far">
          <section className="stack">
            <h2>What changed lately</h2>
            {ws.changes.length ? (
              <ChangeList changes={ws.changes.slice(0, 8)} />
            ) : (
              <Empty>
                After each shift the crew thinks over what happened: your decisions, your results and your comments.
                What it learns shows up here, and you can undo any of it.
              </Empty>
            )}
          </section>
          <TrackRecordPanel />
          <Autopilot />
        </div>
      </div>
    </div>
  );
}

function MemoryRow({ memory: m, open, onToggle }: { memory: Memory; open: boolean; onToggle: () => void }) {
  const { ws, now, run, busy, base } = useDesk();
  const [editing, setEditing] = useState(false);
  const strength = strengthNow(m, now);
  const hold = m.kind === 'rule' ? 'Always followed' : m.kind === 'story' ? 'Never repeated' : HOLD[holdOf(m, now)];
  const usedIn = ws.items.filter((i) => i.used.includes(m.id));
  return (
    <li id={`m${m.id}`} data-open={open} data-hold={holdOf(m, now)}>
      <button type="button" className="memory" aria-expanded={open} onClick={onToggle}>
        <span
          className="strength"
          role="img"
          aria-label={hold}
          style={{ '--s': m.kind === 'story' ? 1 : strength.toFixed(2) } as React.CSSProperties}
        />
        <span className="grow">{m.text}</span>
        {m.pinned && m.kind !== 'rule' && <Icon name="pin" size={16} label="Pinned" />}
      </button>
      {open && (
        <div className="memory-more">
          {editing ? (
            <form
              className="stack close"
              onSubmit={async (e) => {
                e.preventDefault();
                if ((await run(() => actions.editMemory(m.id, String(new FormData(e.currentTarget).get('text'))))).ok)
                  setEditing(false);
              }}
            >
              <textarea
                name="text"
                defaultValue={m.text}
                required
                minLength={3}
                maxLength={1000}
                aria-label="The memory"
              />
              <div className="row">
                <button type="submit" className="primary small" disabled={busy}>
                  Save
                </button>
                <button type="button" className="plain small" onClick={() => setEditing(false)}>
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <>
              <dl className="why small">
                <div>
                  <dt>{MEMORY_KINDS[m.kind].one}</dt>
                  <dd>
                    {hold}
                    {m.kind !== 'rule' && m.kind !== 'story' && `, last confirmed ${ago(m.confirmedAt, now)}`}
                  </dd>
                </div>
                {m.evidence.filter((e) => e.note).length > 0 && (
                  <div>
                    <dt>Because</dt>
                    <dd>
                      {m.evidence
                        .filter((e) => e.note)
                        .slice(-4)
                        .map((e, i) => (
                          <span className="source" key={`${e.id}${i}`}>
                            {e.type === 'item' && ws.items.some((x) => String(x.id) === e.id) ? (
                              <Link href={`${base}/videos/${e.id}`}>{e.note}</Link>
                            ) : (
                              e.note
                            )}
                          </span>
                        ))}
                    </dd>
                  </div>
                )}
                <div>
                  <dt>Used</dt>
                  <dd>
                    {usedIn.length
                      ? usedIn.slice(0, 4).map((i) => (
                          <span className="source" key={i.id}>
                            <Link href={`${base}/videos/${i.id}`}>{i.title}</Link>
                          </span>
                        ))
                      : m.uses
                        ? `${m.uses} times`
                        : 'Not yet'}
                  </dd>
                </div>
              </dl>
              <div className="row tight">
                {m.kind !== 'story' && (
                  <button type="button" className="small" onClick={() => setEditing(true)}>
                    Edit
                  </button>
                )}
                {m.kind !== 'rule' && m.kind !== 'story' && (
                  <button
                    type="button"
                    className="small"
                    disabled={busy}
                    onClick={() => run(() => actions.pinMemory(m.id, !m.pinned))}
                  >
                    {m.pinned ? 'Unpin' : 'Pin'}
                  </button>
                )}
                <button
                  type="button"
                  className="small plain"
                  disabled={busy}
                  onClick={() => run(() => actions.forgetMemory(m.id))}
                >
                  Forget
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </li>
  );
}

/** Every forecast next to what happened. A crew that is often wrong should be seen to be wrong. */
function TrackRecordPanel() {
  const { ws, itemPath } = useDesk();
  const checked = ws.items.filter((i) => i.forecast && i.outcome).slice(0, 8);
  const top = Math.max(3, ...checked.map((i) => Math.max(i.forecast!.high, i.outcome!.ratio))) * 1.05;
  const x = (v: number) => `${Math.min(100, (v / top) * 100)}%`;
  return (
    <section className="stack">
      <h2>How good its forecasts are</h2>
      {checked.length ? (
        <>
          <p>
            {ws.record.inside} of {ws.record.checked} landed inside the range.{' '}
            <span className="quiet">
              {
                {
                  high: 'It has been too hopeful, and knows it.',
                  low: 'It has been too careful, and knows it.',
                  even: '',
                }[ws.record.lean]
              }
            </span>
          </p>
          <ul className="record">
            {checked.map((i) => (
              <li key={i.id}>
                <Link href={itemPath(i)}>{i.title}</Link>
                <span className="figure quiet">{i.outcome!.ratio}x</span>
                <span
                  className="record-bar"
                  role="img"
                  aria-label={`Forecast ${i.forecast!.low}x to ${i.forecast!.high}x, was ${i.outcome!.ratio}x`}
                >
                  <i style={{ left: x(i.forecast!.low), right: `calc(100% - ${x(i.forecast!.high)})` }} />
                  <b data-inside={i.outcome!.inside} style={{ left: x(i.outcome!.ratio) }} />
                  <s style={{ left: x(1) }} />
                </span>
              </li>
            ))}
          </ul>
          <p className="quiet small">Bar: the forecast. Dot: what happened after a week. Line: your usual views.</p>
        </>
      ) : (
        <Empty>Each idea comes with a forecast. A week after you upload it, the result appears here next to it.</Empty>
      )}
    </section>
  );
}

function Autopilot() {
  const { ws, run, busy } = useDesk();
  const on = ws.channel!.profile.autopilot;
  const n = Math.min(ws.approvals, APPROVALS_NEEDED);
  return (
    <section className="stack">
      <h2>Autopilot</h2>
      <p>
        When it is on, the best idea of each night is written up without waiting for you.{' '}
        <span className="quiet">Uploading stays yours.</span>
      </p>
      <div className="track" role="img" aria-label={`${n} of ${APPROVALS_NEEDED} approvals in a row`}>
        {Array.from({ length: APPROVALS_NEEDED }, (_, i) => (
          <i key={i} data-done={i < n} />
        ))}
      </div>
      <div className="row between">
        <span className="quiet small">
          {on
            ? 'On'
            : n >= APPROVALS_NEEDED
              ? 'Ready to switch on'
              : `Opens after ${APPROVALS_NEEDED} approvals in a row. You are at ${n}.`}
        </span>
        <button
          type="button"
          disabled={busy || (!on && n < APPROVALS_NEEDED)}
          onClick={() => run(() => actions.setAutopilot(!on))}
        >
          {on ? 'Turn off' : 'Turn on'}
        </button>
      </div>
    </section>
  );
}
