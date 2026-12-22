'use client';
import { AGENT, AGENTS, type Agent, DEPTS, type DeptId, PRESETS } from '@nightcrew/core/studio';
import { useState } from 'react';
import { Dialog } from '../kit/parts.tsx';
import { useStudio } from './context.tsx';

export function AgentRegistry() {
  const { agents, enabled, setEnabled, saved } = useStudio();
  const [dept, setDept] = useState<DeptId | 'all'>('all');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Agent | null>(null);
  const find = q.trim().toLowerCase();
  const list = agents.filter(
    (a) =>
      (dept === 'all' || a.dept === dept) &&
      (!find || `${a.name} ${a.about} ${a.rules.join(' ')}`.toLowerCase().includes(find)),
  );
  const toggle = (id: string) => {
    const next = new Set(enabled);
    if (!next.delete(id)) next.add(id);
    void setEnabled(AGENTS.filter((a) => next.has(a.id)).map((a) => a.id));
  };
  const same = (ids: string[]) => ids.length === enabled.size && ids.every((x) => enabled.has(x));
  return (
    <div className="stack wide">
      <div className="title">
        <h1>All 53 agents</h1>
        <p className="quiet">
          Each agent is a set of rules. The ones that are on shape every script, plan and check. Edit any of them to
          work your way.
        </p>
      </div>
      <div className="presets" role="group" aria-label="Presets">
        {PRESETS.map((p) => (
          <button type="button" key={p.id} aria-pressed={same(p.agents)} onClick={() => void setEnabled(p.agents)}>
            {p.name} <b className="figure">{p.agents.length}</b>
          </button>
        ))}
      </div>
      <div className="filter">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search names and rules"
          aria-label="Search agents"
        />
        <div className="out-tabs" role="group" aria-label="Departments">
          {(['all', ...Object.keys(DEPTS)] as (DeptId | 'all')[]).map((d) => (
            <button type="button" key={d} aria-pressed={d === dept} onClick={() => setDept(d)}>
              {d === 'all' ? 'All' : DEPTS[d]}
            </button>
          ))}
        </div>
        <span className="figure" role="status">
          {enabled.size} on
        </span>
      </div>
      {list.length ? (
        <ul className="registry">
          {list.map((a) => (
            <li key={a.id} data-on={enabled.has(a.id)}>
              <label className="switch">
                <input
                  type="checkbox"
                  role="switch"
                  aria-checked={enabled.has(a.id)}
                  checked={enabled.has(a.id)}
                  onChange={() => toggle(a.id)}
                />
                <span>
                  <strong>{a.name}</strong>
                  <small>{a.about}</small>
                </span>
              </label>
              <button type="button" className="plain small" onClick={() => setOpen(a)}>
                {saved.rules[a.id] ? 'Edited rules' : 'Rules'}
                <span className="figure">{a.rules.length}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">No agent matches “{q}”.</p>
      )}
      {open && <Rules agent={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Rules({ agent, onClose }: { agent: Agent; onClose: () => void }) {
  const { setRules, saved, say } = useStudio();
  const [text, setText] = useState(agent.rules.join('\n'));
  const rules = text
    .split('\n')
    .map((r) => r.replace(/^\s*[-*]\s*/, '').trim())
    .filter(Boolean);
  return (
    <Dialog title={agent.name} onClose={onClose}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          await setRules(agent.id, rules.join('\n') === AGENT[agent.id]!.rules.join('\n') ? null : rules);
          say('Rules saved on this device.');
          onClose();
        }}
      >
        <p>{agent.about}</p>
        <label className="field">
          <span>Rules, one per line</span>
          <textarea
            className="rules"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={12}
            maxLength={6000}
            required
          />
        </label>
        <div className="row">
          <button type="submit" className="primary" disabled={!rules.length}>
            Save rules
          </button>
          {saved.rules[agent.id] && (
            <button
              type="button"
              onClick={async () => {
                await setRules(agent.id, null);
                say('Original rules are back.');
                onClose();
              }}
            >
              Restore original
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}
