'use client';
import { clock } from '@nightcrew/core';
import {
  type Brief,
  captionsOf,
  DEFAULT_SECONDS,
  FORMATS,
  type Format,
  LANGUAGES,
  type Language,
  masterCommands,
  PACK_IDS,
  type PackId,
  PRESETS,
  postDetails,
  productionJson,
  RULE_PACKS,
  readResult,
  runtime,
  toSrt,
  zipText,
} from '@nightcrew/core/studio';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { download, fileName, type Project } from '@/studio/store.ts';
import { Dialog } from '../kit/parts.tsx';
import { useStudio } from './context.tsx';
import { Copy, Dropzone, Mark } from './parts.tsx';
import { Preview } from './preview.tsx';

export function StudioWorkspace() {
  const s = useStudio();
  const side = useRef<HTMLDivElement>(null);
  const showing = s.project?.id;
  // On a phone the result is below the form, so bring it up when there is something to see.
  useEffect(() => {
    if ((s.busy || showing) && innerWidth <= 860) side.current?.scrollIntoView({ block: 'start' });
  }, [s.busy, showing]);
  return (
    <div className="bench">
      <BriefForm />
      <div className="stack" ref={side}>
        {s.error && (
          <p className="warn" role="alert">
            {s.error}
          </p>
        )}
        {s.steps.length > 0 && <Feed />}
        {s.project ? <Output key={s.project.id} project={s.project} /> : s.steps.length === 0 && <Blank />}
      </div>
    </div>
  );
}

function Blank() {
  const { key, enabled, saved } = useStudio();
  return (
    <section className="blank">
      <h1>What are you making next?</h1>
      <p>
        {key
          ? 'Fill in the brief and run the agents. Gemini researches, writes, then checks its own draft against every rule.'
          : 'Fill in the brief. Without a key you get a complete pack to paste into Gemini, Claude or ChatGPT. Paste the reply back and the Studio turns it into a script, preview and files.'}
      </p>
      <p className="quiet">
        {enabled.size} agents are on. <Link href="/studio/agents">Change them</Link>.{' '}
        {saved.projects.length > 0 && <Link href="/studio/brain">Open an earlier project</Link>}
      </p>
    </section>
  );
}

function BriefForm() {
  const {
    brief,
    setBrief,
    shots,
    setShots,
    audit,
    setAudit,
    run,
    cancel,
    busy,
    ready,
    setEnabled,
    enabled,
    project,
    fresh,
  } = useStudio();
  const set = (x: Partial<Brief>) => setBrief({ ...brief, ...x });
  const pick = (pack: PackId) =>
    set({
      pack,
      ...(pack === 'strategy'
        ? { format: 'doc' as const, seconds: 0 }
        : brief.format === 'doc'
          ? { format: 'short' as const, seconds: DEFAULT_SECONDS.short }
          : {}),
    });
  const wanted = PRESETS.find((p) => p.id === RULE_PACKS[brief.pack].preset)!;
  const fits = wanted.agents.length === enabled.size && wanted.agents.every((x) => enabled.has(x));
  return (
    <form
      className="brief"
      onSubmit={(e) => {
        e.preventDefault();
        void run();
      }}
    >
      <div className="row between">
        <h2>Brief</h2>
        {project && (
          <button type="button" className="plain small" onClick={fresh} disabled={busy}>
            New project
          </button>
        )}
      </div>
      <label className="field">
        <span>Category</span>
        <select value={brief.pack} onChange={(e) => pick(e.target.value as PackId)}>
          {PACK_IDS.map((id) => (
            <option key={id} value={id}>
              {RULE_PACKS[id].name}
            </option>
          ))}
        </select>
      </label>
      {!fits && (
        <button type="button" className="suggest" onClick={() => void setEnabled(wanted.agents)}>
          Switch to {wanted.name} ({wanted.agents.length} agents)
        </button>
      )}
      <fieldset className="choice">
        <legend>Format</legend>
        {(Object.keys(FORMATS) as Format[]).map((f) => (
          <label key={f}>
            <input
              type="radio"
              name="format"
              checked={brief.format === f}
              onChange={() => set({ format: f, seconds: DEFAULT_SECONDS[f] })}
            />
            <span>{FORMATS[f]}</span>
          </label>
        ))}
      </fieldset>
      <fieldset className="choice">
        <legend>Language</legend>
        {LANGUAGES.map((l) => (
          <label key={l}>
            <input
              type="radio"
              name="language"
              checked={brief.language === l}
              onChange={() => set({ language: l as Language })}
            />
            <span>{l}</span>
          </label>
        ))}
      </fieldset>
      {brief.format === 'short' && (
        <label className="field">
          <span>
            Length <b className="figure">{brief.seconds} s</b>
          </span>
          <input
            type="range"
            min={30}
            max={58}
            value={brief.seconds}
            onChange={(e) => set({ seconds: Number(e.target.value) })}
          />
        </label>
      )}
      {brief.format === 'long' && (
        <label className="field">
          <span>
            Length <b className="figure">{brief.seconds / 60} min</b>
          </span>
          <input
            type="range"
            min={3}
            max={20}
            value={brief.seconds / 60}
            onChange={(e) => set({ seconds: Number(e.target.value) * 60 })}
          />
        </label>
      )}
      <label className="field">
        <span>Topic</span>
        <textarea
          value={brief.topic}
          onChange={(e) => set({ topic: e.target.value })}
          maxLength={1500}
          placeholder="A lift that skips one floor, until tonight"
          rows={3}
        />
      </label>
      <label className="switch">
        <input
          type="checkbox"
          role="switch"
          aria-checked={brief.research}
          checked={brief.research}
          onChange={(e) => set({ research: e.target.checked })}
        />
        <span>
          <strong>Deep research</strong>
          <small>Search the web for angles and facts first</small>
        </span>
      </label>
      <label className="field">
        <span>
          Channel or repo link <em>optional</em>
        </span>
        <input
          value={brief.url}
          onChange={(e) => set({ url: e.target.value })}
          maxLength={300}
          placeholder="youtube.com/@yourchannel"
          inputMode="url"
          autoCapitalize="none"
        />
      </label>
      <Dropzone shots={shots} onChange={setShots} hint="Retention, click rate or Insights. They stay on this device." />
      {audit && (
        <div className="carry">
          <strong>Fix from your analytics</strong>
          <p>{audit}</p>
          <button type="button" className="plain small" onClick={() => setAudit('')}>
            Remove
          </button>
        </div>
      )}
      {busy ? (
        <button type="button" onClick={cancel}>
          Stop
        </button>
      ) : (
        <button
          type="submit"
          className="primary"
          disabled={!ready || !enabled.size || (!brief.topic.trim() && !brief.research)}
        >
          Run {enabled.size} agents
        </button>
      )}
      {!busy && !brief.topic.trim() && !brief.research && (
        <small className="quiet">Write a topic, or turn on deep research to find one.</small>
      )}
    </form>
  );
}

const STATE = { waiting: 'Waiting', now: 'Working', done: 'Done', failed: 'Failed', skipped: 'Skipped' };
function Feed() {
  const { steps, busy } = useStudio();
  const done = steps.filter((x) => x.state !== 'waiting' && x.state !== 'now').length;
  return (
    <details className="feed" open={busy || undefined}>
      <summary>
        <strong>{busy ? 'Agents at work' : 'What each agent did'}</strong>
        <span className="figure" role="status">
          {done}/{steps.length}
        </span>
        <progress max={steps.length} value={done} aria-label="Agents finished" />
      </summary>
      <ol>
        {steps.map((x) => (
          <li key={x.id} data-state={x.state}>
            <span>{x.name}</span>
            <small>{x.note}</small>
            <b className="figure">{STATE[x.state]}</b>
          </li>
        ))}
      </ol>
    </details>
  );
}

const TABS = { pack: 'Master Pack', script: 'Script & Beats', preview: '360p Preview', policy: 'Policy, Audio & CTR' };
type Tab = keyof typeof TABS;
function Output({ project }: { project: Project }) {
  const [tab, setTab] = useState<Tab>(project.result.written ? 'script' : 'pack');
  const ids = Object.keys(TABS) as Tab[];
  const move = (by: number) => {
    const next = ids[(ids.indexOf(tab) + by + ids.length) % ids.length]!;
    setTab(next);
    document.getElementById(`out-${next}`)?.focus();
  };
  return (
    <section className="output">
      <header>
        <h1>{project.result.title}</h1>
        <p className="figure">
          {RULE_PACKS[project.brief.pack].name} / {FORMATS[project.brief.format]}
          {project.brief.format !== 'doc' && ` / ${clock(runtime(project.result.beats))}`} /{' '}
          {project.status === 'approved' ? 'Approved' : 'Draft'}
        </p>
      </header>
      <div
        className="out-tabs"
        role="tablist"
        aria-label="Output"
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') move(1);
          if (e.key === 'ArrowLeft') move(-1);
        }}
      >
        {ids.map((t) => (
          <button
            type="button"
            key={t}
            id={`out-${t}`}
            role="tab"
            aria-selected={t === tab}
            aria-controls="out"
            tabIndex={t === tab ? 0 : -1}
            onClick={() => setTab(t)}
          >
            {TABS[t]}
          </button>
        ))}
      </div>
      <div id="out" role="tabpanel" aria-labelledby={`out-${tab}`} className="stack">
        {tab === 'pack' && <PackTab project={project} onRead={() => setTab('script')} />}
        {tab === 'script' && <ScriptTab project={project} toPack={() => setTab('pack')} />}
        {tab === 'preview' && <PreviewTab project={project} toPack={() => setTab('pack')} />}
        {tab === 'policy' && <PolicyTab project={project} toPack={() => setTab('pack')} />}
      </div>
    </section>
  );
}

function PackTab({ project, onRead }: { project: Project; onRead: () => void }) {
  const { putProject, say } = useStudio();
  const [bad, setBad] = useState('');
  return (
    <>
      <div className="row">
        <Copy text={project.pack} label="Copy pack" primary />
        <button
          type="button"
          onClick={() => download(`${fileName(project.result.title)}.md`, project.pack, 'text/markdown;charset=utf-8')}
        >
          Download .md
        </button>
        <span className="figure quiet">
          {project.agents.length} agents, {Math.round(project.pack.length / 1000)}k characters
        </span>
      </div>
      <form
        className="paste"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          try {
            const result = readResult(project.brief, String(new FormData(form).get('reply')));
            await putProject({ ...project, result, status: 'draft', updatedAt: Date.now() });
            form.reset();
            setBad('');
            say('Reply read.');
            onRead();
          } catch {
            setBad(
              'No script was found in that text. Copy the whole reply, including the block at the end that starts with { and ends with }.',
            );
          }
        }}
      >
        <label className="field">
          <span>Paste the reply here</span>
          <small>
            Copy the pack into Gemini, Claude or ChatGPT. Bring the whole reply back to fill the other tabs.
          </small>
          <textarea name="reply" rows={3} required />
        </label>
        {bad && (
          <p className="bad" role="alert">
            {bad}
          </p>
        )}
        <div>
          <button type="submit">Read reply</button>
        </div>
      </form>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: it scrolls, so the keyboard has to reach it */}
      <pre className="pack" tabIndex={0}>
        {project.pack}
      </pre>
    </>
  );
}

const Unwritten = ({ toPack }: { toPack: () => void }) => (
  <p className="warn">
    This is the timing plan. The words are not written yet.{' '}
    <button type="button" className="link" onClick={toPack}>
      Copy the pack and paste the reply
    </button>
    , or add an API key and run again.
  </p>
);

function ScriptTab({ project: { result: r, brief }, toPack }: { project: Project; toPack: () => void }) {
  let at = 0;
  const text = r.beats.map((b) => b.voice).join('\n\n');
  return (
    <>
      {r.written ? (
        <div className="row">
          <Copy text={text} label="Copy narration" primary />
          <span className="figure quiet">{text.split(/\s+/).filter(Boolean).length} words</span>
        </div>
      ) : (
        <Unwritten toPack={toPack} />
      )}
      <ol className="beats">
        {r.beats.map((b, i) => {
          const from = at;
          at += b.seconds;
          return (
            <li key={i}>
              <div className="figure">
                {brief.format === 'doc' ? (
                  String(i + 1)
                ) : (
                  <>
                    {clock(from)}
                    <small>{Math.round(b.seconds)} s</small>
                  </>
                )}
              </div>
              <div className="stack tight">
                <h3>{b.name}</h3>
                {b.voice && <p className="voice">{b.voice}</p>}
                <p className="quiet">{b.visual}</p>
                {b.sound && b.sound !== 'None' && (
                  <p className="quiet">
                    <b>Sound</b> {b.sound}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );
}

function PreviewTab({ project, toPack }: { project: Project; toPack: () => void }) {
  const { putProject, teach, run, key, busy, say } = useStudio();
  const [rejecting, setRejecting] = useState(false);
  const { result: r, brief: b } = project;
  const approve = async () => {
    const cmd = masterCommands();
    const script = r.beats
      .map((x) => `## ${x.name}\n\n${x.voice}\n\n- Picture: ${x.visual}\n- Sound: ${x.sound}`)
      .join('\n\n');
    download(
      `${fileName(r.title)}.zip`,
      zipText({
        ...(b.format === 'doc'
          ? { 'document.md': `# ${r.title}\n\n${r.beats.map((x) => `## ${x.name}\n\n${x.voice}`).join('\n\n')}\n` }
          : {
              'production.json': productionJson(b, r),
              'captions.srt': toSrt(captionsOf(r)),
              'script.md': `# ${r.title}\n\n${script}\n`,
              'post_details.txt': postDetails(r),
              'master.txt': `Put picture.mp4, voice.wav and music.wav next to captions.srt, then run one of these.\n\nKeep the picture as it is:\n${cmd.keep}\n\nBurn the captions in:\n${cmd.burn}\n`,
            }),
        'master-pack.md': project.pack,
      }),
      'application/zip',
    );
    await putProject({ ...project, status: 'approved', updatedAt: Date.now() });
    say('Approved and downloaded. Later projects will avoid repeating it.');
  };
  return (
    <>
      {!r.written && <Unwritten toPack={toPack} />}
      {b.format === 'doc' ? (
        <p className="empty">A document has no preview. Read it under Script &amp; Beats.</p>
      ) : (
        <Preview project={project} />
      )}
      <div className="row">
        <button type="button" className="primary" disabled={!r.written || busy} onClick={() => void approve()}>
          {b.format === 'doc' ? 'Approve and export' : 'Approve and export 1080p bundle'}
        </button>
        <button type="button" disabled={busy} onClick={() => setRejecting(true)}>
          Reject and revise
        </button>
      </div>
      {rejecting && (
        <Dialog title="What is wrong with it?" onClose={() => setRejecting(false)}>
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault();
              const note = String(new FormData(e.currentTarget).get('note')).trim();
              setRejecting(false);
              await teach(note, 'rejection');
              await run({ project, note }, note);
            }}
          >
            <textarea
              name="note"
              aria-label="Reason"
              required
              minLength={3}
              maxLength={400}
              rows={3}
              placeholder="The ending explains too much"
              autoFocus
            />
            <p className="quiet">
              Your reason is kept in the Local Brain and applied to every later project.{' '}
              {key ? 'Gemini rewrites the draft now.' : 'You get a new pack with the reason in it.'}
            </p>
            <div>
              <button type="submit" className="primary">
                Save and revise
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}

function PolicyTab({ project: { result: r, brief }, toPack }: { project: Project; toPack: () => void }) {
  const cmd = masterCommands();
  return (
    <>
      {!r.written && <Unwritten toPack={toPack} />}
      <h2>Checks</h2>
      {r.findings.length ? (
        <ul className="findings">
          {[...r.findings]
            .sort((a, b) => Number(a.ok) - Number(b.ok))
            .map((f, i) => (
              <li key={i}>
                <Mark ok={f.ok} />
                <div>
                  <strong>{f.name}</strong>
                  <p className="quiet">{f.note}</p>
                </div>
              </li>
            ))}
        </ul>
      ) : (
        <p className="empty">Nothing to check yet.</p>
      )}
      <p className="quiet">These checks catch common problems. YouTube decides on monetization and policy itself.</p>
      {r.variants.length > 0 && (
        <>
          <h2>Titles and thumbnails to test</h2>
          <div className="variants">
            {r.variants.map((v, i) => (
              <article key={i}>
                <b className="figure">{'ABC'[i]}</b>
                <h3>{v.title}</h3>
                {v.text && <p className="thumb">{v.text}</p>}
                <p className="quiet">{v.idea}</p>
                {v.prompt && <Copy text={v.prompt} label="Copy image prompt" />}
              </article>
            ))}
          </div>
        </>
      )}
      {r.description && (
        <>
          <div className="row between">
            <h2>Description</h2>
            <Copy text={r.description} label="Copy" />
          </div>
          <p className="prose boxed">{r.description}</p>
        </>
      )}
      {r.tags.length > 0 && (
        <>
          <div className="row between">
            <h2>Tags</h2>
            <Copy text={r.tags.join(', ')} label="Copy" />
          </div>
          <p className="boxed">{r.tags.join(', ')}</p>
        </>
      )}
      {brief.format !== 'doc' && (
        <>
          <h2>Sound master</h2>
          <p>-14 LUFS, peaks at -1 dBTP, music 18 dB under the voice. The picture is not rendered again.</p>
          {/* biome-ignore lint/a11y/noNoninteractiveTabindex: it scrolls, so the keyboard has to reach it */}
          <pre className="command" tabIndex={0}>
            {cmd.keep}
          </pre>
          <div>
            <Copy text={cmd.keep} label="Copy command" />
          </div>
        </>
      )}
    </>
  );
}
