'use client';
import {
  AGENTS,
  type Agent,
  applyReview,
  type Brief,
  type ChannelFacts,
  compilePack,
  DEFAULT_SECONDS,
  type Context as PackContext,
  PRESETS,
  planWithoutAi,
  readResult,
  researchPrompt,
  reviewPrompt,
  type Stage,
  type StudioResult,
} from '@nightcrew/core/studio';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ask, readKey, saveKey } from '@/studio/gemini.ts';
import { type BrainRule, loadAll, type Project, type Saved, store } from '@/studio/store.ts';

export type StepState = 'waiting' | 'now' | 'done' | 'failed' | 'skipped';
export interface Step {
  id: string;
  name: string;
  state: StepState;
  note: string;
}
export const EMPTY_BRIEF: Brief = {
  pack: 'horror',
  format: 'short',
  language: 'Hinglish',
  seconds: DEFAULT_SECONDS.short,
  topic: '',
  url: '',
  research: false,
};
interface Revision {
  project: Project;
  note: string;
}

function useStudioState() {
  const [ready, setReady] = useState(false);
  const [blocked, setBlocked] = useState('');
  const [saved, setSaved] = useState<Saved>({ projects: [], brain: [], rules: {}, enabled: null });
  const [key, setKeyState] = useState('');
  const [brief, setBrief] = useState(EMPTY_BRIEF);
  const [shots, setShots] = useState<string[]>([]);
  const [audit, setAudit] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const stop = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => setSaved(await loadAll()), []);
  useEffect(() => {
    setKeyState(readKey());
    // A topic can come along from the homepage.
    const topic = new URLSearchParams(location.search).get('topic')?.trim().slice(0, 1500);
    if (topic) {
      setBrief((b) => ({ ...b, topic }));
      history.replaceState(null, '', location.pathname);
    }
    reload()
      .catch(() =>
        setBlocked(
          'This browser is not letting the Studio save. Work continues, but it will be gone when you close the tab. Private windows often do this.',
        ),
      )
      .finally(() => setReady(true));
  }, [reload]);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(''), 5000);
    return () => clearTimeout(t);
  }, [message]);

  const enabled = useMemo(() => new Set(saved.enabled ?? PRESETS[0]!.agents), [saved.enabled]);
  const agents = useMemo<Agent[]>(
    () => AGENTS.map((a) => (saved.rules[a.id] ? { ...a, rules: saved.rules[a.id]! } : a)),
    [saved.rules],
  );
  const project = saved.projects.find((p) => p.id === openId) ?? null;

  /** Shows a change at once and keeps it if the browser allows. */
  const keep = async (change: (s: Saved) => Saved, write: () => Promise<unknown>) => {
    setSaved(change);
    try {
      await write();
    } catch {
      setMessage('This browser did not save the change.');
    }
  };
  const setEnabled = (ids: string[]) =>
    keep(
      (s) => ({ ...s, enabled: ids }),
      async () => (await store()).put('settings', ids, 'enabled'),
    );
  const setRules = (id: string, rules: string[] | null) =>
    keep(
      (s) => {
        const next = { ...s.rules };
        if (rules) next[id] = rules;
        else delete next[id];
        return { ...s, rules: next };
      },
      async () => (rules ? (await store()).put('rules', { id, rules }) : (await store()).delete('rules', id)),
    );
  const teach = async (text: string, source: BrainRule['source'] = 'you') => {
    const rule: BrainRule = { id: crypto.randomUUID(), text: text.trim(), source, at: Date.now() };
    await keep(
      (s) => ({ ...s, brain: [rule, ...s.brain] }),
      async () => (await store()).put('brain', rule),
    );
    return rule;
  };
  const forget = (id: string) =>
    keep(
      (s) => ({ ...s, brain: s.brain.filter((b) => b.id !== id) }),
      async () => (await store()).delete('brain', id),
    );
  const putProject = (p: Project) =>
    keep(
      (s) => ({ ...s, projects: [p, ...s.projects.filter((x) => x.id !== p.id)] }),
      async () => (await store()).put('projects', p),
    );
  const removeProject = async (id: string) => {
    if (openId === id) setOpenId(null);
    await keep(
      (s) => ({ ...s, projects: s.projects.filter((p) => p.id !== id) }),
      async () => (await store()).delete('projects', id),
    );
  };
  const setKey = (k: string) => {
    saveKey(k);
    setKeyState(k);
  };

  async function run(revision?: Revision, taught?: string) {
    if (stop.current) return;
    const job = new AbortController();
    stop.current = job;
    const { signal } = job;
    setBusy(true);
    setError('');
    const b = revision?.project.brief ?? brief;
    const images = revision?.project.screenshots ?? shots;
    const active = agents.filter((a) => enabled.has(a.id));
    let list: Step[] = [
      ...(b.url && !revision ? [{ id: 'link', name: 'Reading the link', state: 'waiting' as const, note: '' }] : []),
      ...active.map((a) => ({ id: a.id, name: a.name, state: 'waiting' as const, note: '' })),
      { id: 'save', name: 'Saving on this device', state: 'waiting', note: '' },
    ];
    const mark = (ids: string[], state: StepState, note?: string) => {
      list = list.map((s) => (ids.includes(s.id) ? { ...s, state, note: note ?? s.note } : s));
      setSteps(list);
    };
    const of = (...stages: Stage[]) => active.filter((a) => stages.includes(a.stage)).map((a) => a.id);
    setSteps(list);

    const c: PackContext = {
      agents: active,
      brain: [...(taught ? [taught] : []), ...saved.brain.map((x) => x.text)],
      screenshots: images.length,
      audit: revision ? revision.project.audit : audit,
      past: saved.projects
        .filter((p) => p.status === 'approved' && p.id !== revision?.project.id)
        .slice(0, 20)
        .map((p) => p.result.title),
      revision: revision?.project.result.written ? { draft: revision.project.result, note: revision.note } : undefined,
    };
    let result: StudioResult = planWithoutAi(b);
    const problems: string[] = [];
    try {
      if (b.url && !revision) {
        mark(['link'], 'now');
        if (/youtube\.com|^@/i.test(b.url)) {
          try {
            const r = await fetch(`/api/channel?link=${encodeURIComponent(b.url)}`, { signal });
            const facts = (await r.json()) as ChannelFacts & { error?: string };
            if (!r.ok) throw new Error(facts.error);
            c.channel = facts;
            mark(['link'], 'done', `${facts.title}, ${facts.videos.length} recent uploads`);
          } catch (e) {
            if (signal.aborted) throw e;
            mark(['link'], 'failed', e instanceof Error && e.message ? e.message : 'Could not be read');
          }
        } else mark(['link'], 'skipped', 'Passed on as it is');
      }
      if (!key) {
        for (const a of active) {
          mark([a.id], 'now');
          await new Promise((r) => setTimeout(r, 14));
          signal.throwIfAborted();
          mark([a.id], 'done', `${a.rules.length} rules added to the pack`);
        }
      } else {
        const lookUp = (b.research || !b.topic.trim()) && !revision;
        if (lookUp) {
          mark(of('research'), 'now', 'Searching the web');
          try {
            const r = await ask(key, researchPrompt(b, c), { search: true, signal });
            c.research = `${r.text}${r.sources.length ? `\n\nSources: ${r.sources.join(', ')}` : ''}`;
            mark(
              of('research'),
              'done',
              r.sources.length ? `${r.sources.length} sources read` : 'Answered without web sources',
            );
          } catch (e) {
            if (signal.aborted) throw e;
            problems.push('Web research did not work, so the script was written without it.');
            mark(of('research'), 'failed', e instanceof Error ? e.message : '');
          }
        } else
          mark(
            of('research'),
            'skipped',
            revision ? 'Not needed for a revision' : 'Research is off. Rules still apply',
          );
        mark(of('write', 'make'), 'now', 'Writing');
        result = readResult(
          b,
          (await ask(key, compilePack(b, c, ['research', 'write', 'make']), { images, signal })).text,
        );
        mark(of('write', 'make'), 'done', 'Applied to this draft');
        if (of('check').length) {
          mark(of('check'), 'now', 'Reading the draft cold');
          try {
            const v = applyReview(b, result, (await ask(key, reviewPrompt(b, result, c), { signal })).text);
            result = v.result;
            mark(
              of('check'),
              'done',
              v.rewritten
                ? `${v.rewritten} weak ${v.rewritten === 1 ? 'line' : 'lines'} rewritten`
                : 'No line needed rewriting',
            );
          } catch (e) {
            if (signal.aborted) throw e;
            problems.push('The second check did not finish. The draft is unchecked.');
            mark(of('check'), 'failed', e instanceof Error ? e.message : '');
          }
        }
      }
    } catch (e) {
      const why = signal.aborted
        ? 'Stopped. The pack is ready to use in any chat app.'
        : e instanceof Error
          ? e.message
          : 'Something went wrong.';
      problems.unshift(why);
      mark(
        list.filter((s) => s.state === 'now').map((s) => s.id),
        'failed',
        signal.aborted ? 'Stopped' : why,
      );
      mark(
        list.filter((s) => s.state === 'waiting' && s.id !== 'save').map((s) => s.id),
        'skipped',
        '',
      );
      // A failed rewrite must not throw away the script that was already there.
      if (revision?.project.result.written) result = revision.project.result;
    }
    const now = Date.now();
    const next: Project = {
      id: revision?.project.id ?? crypto.randomUUID(),
      createdAt: revision?.project.createdAt ?? now,
      updatedAt: now,
      brief: b,
      agents: active.map((a) => a.id),
      pack: compilePack(b, c),
      result,
      screenshots: images,
      audit: c.audit,
      status: 'draft',
    };
    await putProject(next);
    mark(['save'], 'done', '0 KB sent to our cloud');
    setOpenId(next.id);
    if (!revision) setAudit('');
    setError(problems.join(' '));
    stop.current = null;
    setBusy(false);
  }

  const open = (p: Project) => {
    setOpenId(p.id);
    setBrief(p.brief);
    setShots(p.screenshots);
    setAudit(p.audit ?? '');
    setSteps([]);
    setError('');
  };
  const fresh = () => {
    setOpenId(null);
    setBrief(EMPTY_BRIEF);
    setShots([]);
    setAudit('');
    setSteps([]);
    setError('');
  };
  return {
    ready,
    blocked,
    saved,
    reload,
    key,
    setKey,
    brief,
    setBrief,
    shots,
    setShots,
    audit,
    setAudit,
    project,
    open,
    fresh,
    steps,
    error,
    message,
    say: setMessage,
    busy,
    run,
    cancel: () => stop.current?.abort(),
    agents,
    enabled,
    setEnabled,
    setRules,
    teach,
    forget,
    putProject,
    removeProject,
  };
}

const Context = createContext<ReturnType<typeof useStudioState> | null>(null);
export const useStudio = () => useContext(Context)!;
export function StudioProvider({ children }: { children: React.ReactNode }) {
  const value = useStudioState();
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
