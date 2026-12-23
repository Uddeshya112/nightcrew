'use client';
import {
  captionsOfShots,
  clock,
  count,
  descriptionWithChapters,
  dueAt,
  imagePrompt,
  oneFile,
  productionFiles,
  type Shot,
  STAGES,
  STEP_IDS,
  STEPS,
  type StepId,
  safeName,
  shotsOf,
  slotKind,
  stageOf,
  toSrt,
  upcomingSlots,
} from '@nightcrew/core';
import { zipText } from '@nightcrew/core/studio';
import Link from 'next/link';
import { useMemo, useOptimistic, useState } from 'react';
import * as actions from '@/server/actions.ts';
import type { Item } from '@/server/types.ts';
import { Icon } from '../kit/icon.tsx';
import { AskLine, CheckList, CopyButton } from '../kit/parts.tsx';
import { useDesk } from './context.tsx';
import { Decision } from './decision.tsx';
import { FeedPreview } from './feed-preview.tsx';
import { Result } from './videos.tsx';

const TABS = {
  script: 'Script',
  voice: 'Voice',
  visuals: 'Visuals',
  edit: 'Edit',
  thumbnail: 'Thumbnail',
  upload: 'Upload',
} as const;
type Tab = keyof typeof TABS;

export function VideoPage({ id }: { id: number }) {
  const { ws, base } = useDesk();
  const item = ws.items.find((i) => i.id === id);
  return (
    <>
      <Link href={`${base}/videos`} className="back quiet">
        <Icon name="back" size={16} /> Videos
      </Link>
      {!item && <p className="empty">This video is not on your desk any more.</p>}
      {item?.status === 'needs_you' && (
        <div className="narrow">
          <Decision item={item} />
        </div>
      )}
      {item && item.status !== 'needs_you' && <Production item={item} />}
    </>
  );
}

function download(name: string, data: BlobPart, type: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

function Production({ item: i }: { item: Item }) {
  const { ws } = useDesk();
  const stage = stageOf(i);
  const [tab, setTab] = useState<Tab>(() =>
    stage === 'publish'
      ? 'upload'
      : ((STEP_IDS.find((s) => !i.steps[s] && Object.keys(i.steps).length > 0) as Tab | undefined) ?? 'script'),
  );
  const shots = useMemo(() => (i.pack ? shotsOf(i.pack.scenes, i.voiceSeconds) : []), [i.pack, i.voiceSeconds]);
  const length = i.clip ? i.clip.to - i.clip.from : (shots.at(-1)?.end ?? 0);
  return (
    <article className="production" data-stage={stage}>
      <header>
        <p className="stage-name">
          <span>{STAGES[stage].name}</span>
        </p>
        <h1>{i.title}</h1>
        <p className="quiet">
          {i.kind === 'long' ? 'Long video' : 'Short'}
          {length > 0 && `, ${clock(length)}${i.pack && !i.voiceSeconds ? ' estimated' : ''}`}
          {i.forecast && `, forecast ${i.forecast.low}x to ${i.forecast.high}x your usual`}
        </p>
        {stage === 'live' && i.result && (
          <p>
            <Result item={i} />
          </p>
        )}
      </header>
      {stage === 'write' && (
        <p className="notice">
          {i.error ?? 'Penn is writing the script, then Marshal checks it. This takes a few minutes.'}
        </p>
      )}
      {i.error && stage !== 'write' && (
        <p className="notice" data-tone="trouble">
          {i.error}
        </p>
      )}
      {i.pack && (
        <div className="production-main">
          <div className="tabs" role="tablist" aria-label="Part of the video">
            {(Object.keys(TABS) as Tab[]).map((t) => (
              <button type="button" key={t} role="tab" aria-selected={t === tab} onClick={() => setTab(t)}>
                {TABS[t]}
                {(i.steps as Record<string, string>)[t] && <Icon name="check" size={15} label="done" />}
              </button>
            ))}
          </div>
          <div className="stack" role="tabpanel">
            {tab === 'script' && <ScriptTab item={i} shots={shots} />}
            {tab === 'voice' && <VoiceTab item={i} />}
            {tab === 'visuals' && <VisualsTab item={i} shots={shots} />}
            {tab === 'edit' && <EditTab item={i} shots={shots} />}
            {tab === 'thumbnail' && <ThumbnailTab item={i} />}
            {tab === 'upload' && <UploadTab item={i} shots={shots} />}
            {tab in STEPS && <StepDone item={i} step={tab as StepId} />}
          </div>
        </div>
      )}
      {i.clip && <ClipParts item={i} />}
      <aside className="production-side">
        {i.pack && i.status !== 'done' && <Steps item={i} />}
        {i.status !== 'done' && <SlotPicker item={i} />}
        {i.pack && <Files item={i} />}
        {i.used.length > 0 && <Remembered item={i} />}
        {i.status === 'ready' && <Finish item={i} />}
      </aside>
      {ws.demo && i.pack && (
        <p className="quiet small">The story, its checks and the timing come from the sample channel.</p>
      )}
    </article>
  );
}

// ---- the parts of one video

function ScriptTab({ item: i, shots }: { item: Item; shots: Shot[] }) {
  const { run, busy, when, now } = useDesk();
  const p = i.pack!;
  return (
    <>
      <div className="row between">
        <p className="verdict">{p.verdict}</p>
        <CopyButton text={p.scenes.map((s) => s.voice).join('\n\n')} label="Copy the script" />
      </div>
      <CheckList checks={p.checks} />
      <ol className="scenes">
        {shots.map((s) => (
          <li key={s.n}>
            <time className="figure quiet">{clock(s.start)}</time>
            <div>
              <h3>{s.label}</h3>
              <p>{s.voice}</p>
            </div>
          </li>
        ))}
      </ol>
      {i.status === 'ready' && (
        <form
          className="surface"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const note = String(new FormData(form).get('note'));
            if ((await run(() => actions.requestChange(i.id, note))).ok) form.reset();
          }}
        >
          <label className="field">
            <span>What should change?</span>
            <textarea
              name="note"
              required
              minLength={3}
              maxLength={2000}
              placeholder="Shorten scene 3 and hide the twist better"
            />
          </label>
          <div className="row">
            <button type="submit" className="primary" disabled={busy}>
              Rewrite it
            </button>
            <span className="quiet small">This version is kept, and the crew remembers what you asked for.</span>
          </div>
        </form>
      )}
      {i.versions.length > 0 && (
        <section className="stack close">
          <h3>Earlier versions</h3>
          <ul className="lines">
            {i.versions.map((v) => (
              <li key={v.id} className="row between nowrap">
                <span>
                  {v.note || 'First version'}
                  <small className="quiet">
                    {Number.isNaN(Date.parse(v.at))
                      ? ''
                      : when(new Date(Math.min(Date.parse(v.at), now)).toISOString())}
                  </small>
                </span>
                {i.status === 'ready' && (
                  <button
                    type="button"
                    className="small"
                    disabled={busy}
                    onClick={() => run(() => actions.restoreVersion(i.id, v.id))}
                  >
                    Bring back
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/** Ticks a step off where the work was done, so nobody has to go looking for the list. */
function StepDone({ item: i, step }: { item: Item; step: StepId }) {
  const { run, busy } = useDesk();
  if (i.status !== 'ready') return null;
  const done = Boolean(i.steps[step]);
  return (
    <div>
      <button
        type="button"
        className={done ? '' : 'primary'}
        disabled={busy}
        onClick={() => run(() => actions.setStep(i.id, step, !done))}
      >
        <Icon name={done ? 'back' : 'check'} size={17} />{' '}
        {done ? `${STEPS[step].name} is not done yet` : `${STEPS[step].name} is done`}
      </button>
    </div>
  );
}

function VoiceTab({ item: i }: { item: Item }) {
  const { run, busy } = useDesk();
  const p = i.pack!;
  const words = p.scenes.reduce((n, s) => n + s.voice.split(/\s+/).filter(Boolean).length, 0);
  return (
    <>
      <div className="row between">
        <p className="quiet figure">
          {count(words)} words, about {p.minutes} minutes when spoken calmly
        </p>
        <CopyButton text={p.scenes.map((s) => s.voice).join('\n\n')} label="Copy the voiceover" />
      </div>
      <div className="reading">
        {p.scenes.map((s, n) => (
          <p key={n}>{s.voice}</p>
        ))}
      </div>
      {i.status === 'ready' && (
        <form
          className="surface"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => actions.setVoiceLength(i.id, String(new FormData(e.currentTarget).get('length'))));
          }}
        >
          <label className="field">
            <span>How long is the finished recording?</span>
            <small>Shots, captions and chapters then fit your real voice instead of an estimate.</small>
            <input
              name="length"
              className="short-input"
              inputMode="numeric"
              placeholder="5:42"
              defaultValue={i.voiceSeconds ? clock(i.voiceSeconds) : ''}
            />
          </label>
          <div>
            <button type="submit" disabled={busy}>
              Fit the timing
            </button>
          </div>
        </form>
      )}
    </>
  );
}

function VisualsTab({ item: i, shots }: { item: Item; shots: Shot[] }) {
  const { ws } = useDesk();
  const p = i.pack!;
  const kind = i.kind === 'short' ? 'short' : 'long';
  const promptOf = (s: Shot) => imagePrompt(s, p, ws.channel!.profile, kind);
  return (
    <>
      {p.characters.length > 0 && (
        <section className="stack close">
          <h3>Characters, the same in every shot</h3>
          <dl className="facts">
            {p.characters.map((c) => (
              <div key={c.name}>
                <dt>{c.name}</dt>
                <dd>{c.look}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      <div className="row between">
        <h3>{shots.length} shots</h3>
        <CopyButton
          text={shots.map((s) => `Shot ${s.n}: ${promptOf(s)}`).join('\n\n')}
          label="Copy all image prompts"
        />
      </div>
      <ol className="scenes">
        {shots.map((s) => (
          <li key={s.n}>
            <time className="figure quiet">
              {clock(s.start)}
              <br />
              {Math.round(s.end - s.start)} s
            </time>
            <div>
              <div className="row between nowrap">
                <h3>{s.label}</h3>
                <CopyButton text={promptOf(s)} label="Copy prompt" />
              </div>
              <p>{s.visual || 'Open'}</p>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

function EditTab({ item: i, shots }: { item: Item; shots: Shot[] }) {
  const captions = captionsOfShots(shots);
  const name = safeName(i.title);
  return (
    <>
      <div className="row between">
        <p className="quiet figure">
          {captions.length} caption lines over {clock(shots.at(-1)?.end ?? 0)}
        </p>
        <button type="button" className="small" onClick={() => download(`${name}.srt`, toSrt(captions), 'text/plain')}>
          Download captions
        </button>
      </div>
      <table>
        <caption className="sr">Cue sheet</caption>
        <thead>
          <tr>
            <th scope="col">Time</th>
            <th scope="col">Scene</th>
            <th scope="col">Sound</th>
          </tr>
        </thead>
        <tbody>
          {shots.map((s) => (
            <tr key={s.n}>
              <td className="figure">
                {clock(s.start)} to {clock(s.end)}
              </td>
              <td>{s.label}</td>
              <td className={s.sound ? '' : 'quiet'}>{s.sound || 'None'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function ThumbnailTab({ item: i }: { item: Item }) {
  const p = i.pack!;
  return (
    <>
      <ul className="lines">
        {p.thumbnails.map((t, n) => (
          <li key={n} className="row between nowrap">
            <div>
              <strong>{t.text || 'No words'}</strong>
              <p className="quiet">{t.idea}</p>
            </div>
            <CopyButton text={t.prompt} label="Copy prompt" />
          </li>
        ))}
      </ul>
      <FeedPreview titles={p.titles} />
    </>
  );
}

function UploadTab({ item: i, shots }: { item: Item; shots: Shot[] }) {
  const { run, busy } = useDesk();
  const p = i.pack!;
  const description = descriptionWithChapters(p, shots, i.kind === 'short' ? 'short' : 'long');
  return (
    <>
      <section className="stack close">
        <h3>Title</h3>
        <ul className="lines">
          {p.titles.map((t) => (
            <li key={t} className="row between nowrap">
              <span>
                {t}
                <small className={t.length > 70 ? 'bad' : 'quiet'}>{t.length} characters</small>
              </span>
              <span className="row tight nowrap">
                {i.status === 'ready' && t !== i.title && (
                  <button
                    type="button"
                    className="small plain"
                    disabled={busy}
                    onClick={() => run(() => actions.chooseTitle(i.id, t))}
                  >
                    Use this one
                  </button>
                )}
                <CopyButton text={t} />
              </span>
            </li>
          ))}
        </ul>
      </section>
      <Copyable label="Description" text={description} />
      <Copyable label="Tags" text={p.tags.join(', ')} />
      <Copyable label="Pinned comment" text={p.pinned} />
    </>
  );
}

function Copyable({ label, text }: { label: string; text: string }) {
  return (
    <section className="stack close">
      <div className="row between">
        <h3>{label}</h3>
        {text && <CopyButton text={text} />}
      </div>
      <p className="prose inset">{text || 'None'}</p>
    </section>
  );
}

function ClipParts({ item: i }: { item: Item }) {
  const { ws } = useDesk();
  const c = i.clip!;
  return (
    <div className="production-main stack">
      {!ws.demo && (
        // biome-ignore lint/a11y/useMediaCaption: the captions are burned into the picture
        <video controls playsInline src={`/api/preview/${i.id}`} />
      )}
      {c.path && (
        <p>
          The full quality file is on your PC: <code>{c.path}</code>
        </p>
      )}
      <Copyable label="Title" text={i.title} />
      <Copyable label="Description" text={c.description} />
      <Copyable label="Tags" text={c.tags.join(', ')} />
    </div>
  );
}

// ---- the side: what is left to do

function Steps({ item: i }: { item: Item }) {
  const { run, now, when } = useDesk();
  // The tick shows at once and is taken back if the server did not accept it.
  const [ticked, tick] = useOptimistic(i.steps, (steps, [step, on]: [StepId, boolean]) => ({
    ...steps,
    [step]: on ? new Date(now).toISOString() : undefined,
  }));
  return (
    <section className="stack close">
      <h2>To do</h2>
      <ul className="steps-list">
        {STEP_IDS.map((s: StepId) => {
          const done = Boolean(ticked[s]);
          const due = i.plannedFor ? dueAt(s, i.plannedFor) : null;
          return (
            <li key={s}>
              <label className="tick">
                <input
                  type="checkbox"
                  checked={done}
                  onChange={(e) => {
                    const on = e.target.checked;
                    void run(() => {
                      tick([s, on]);
                      return actions.setStep(i.id, s, on);
                    });
                  }}
                />
                <span>
                  {STEPS[s].name}
                  <small className={`figure ${!done && due && Date.parse(due) < now ? 'bad' : 'quiet'}`}>
                    {done ? 'Done' : due ? `by ${when(due, 'day')}` : STEPS[s].todo}
                  </small>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function SlotPicker({ item: i }: { item: Item }) {
  const { ws, now, run, busy, when } = useDesk();
  const taken = new Set(
    ws.items.filter((x) => x.id !== i.id && x.plannedFor && x.status !== 'done').map((x) => Date.parse(x.plannedFor!)),
  );
  const free = upcomingSlots(ws.channel!.profile.cadence, ws.setup.timeZone, 30, now).filter(
    (s) => s.kind === slotKind(i.kind) && !taken.has(Date.parse(s.at)),
  );
  const current = i.plannedFor ? new Date(i.plannedFor).toISOString() : '';
  const own = current && !free.some((s) => s.at === current);
  return (
    <label className="field">
      <span>Goes out</span>
      <select value={current} disabled={busy} onChange={(e) => void run(() => actions.plan(i.id, e.target.value))}>
        <option value="">No date yet</option>
        {own && <option value={current}>{when(current)}</option>}
        {free.map((s) => (
          <option key={s.at} value={s.at}>
            {when(s.at)}
          </option>
        ))}
      </select>
    </label>
  );
}

function Files({ item: i }: { item: Item }) {
  const { ws, run, busy } = useDesk();
  const pc = ws.companions.find((c) => c.online);
  const input = () => ({
    channel: { title: ws.channel!.title, ...ws.channel!.profile },
    kind: i.kind === 'short' ? ('short' as const) : ('long' as const),
    title: i.title,
    pack: i.pack!,
    voiceSeconds: i.voiceSeconds,
  });
  const single = () => download(`${safeName(i.title)}.md`, oneFile(input()), 'text/markdown;charset=utf-8');
  const zip = () => download(`${safeName(i.title)}.zip`, zipText(productionFiles(input())), 'application/zip');
  return (
    <section className="stack close">
      <h2>Take it with you</h2>
      <button type="button" className="primary" onClick={single}>
        <Icon name="file" size={17} /> Download one file
      </button>
      <CopyButton text={i.pack!.prompt} label="Copy the prompt for Claude" />
      <button type="button" onClick={zip}>
        <Icon name="file" size={17} /> Download all files
      </button>
      {pc && (
        <button type="button" disabled={busy} onClick={() => run(() => actions.sendToPc(i.id))}>
          <Icon name="pc" size={17} /> Save on {pc.name}
        </button>
      )}
      <p className="quiet small">
        The one file holds voiceover, scenes, sound, thumbnail and upload text. Give it to an AI video tool or an
        editor.
      </p>
    </section>
  );
}

function Remembered({ item: i }: { item: Item }) {
  const { ws, base } = useDesk();
  const used = ws.memories.filter((m) => i.used.includes(m.id));
  if (!used.length) return null;
  return (
    <section className="stack close">
      <h2>Written with this in mind</h2>
      <ul className="lines small">
        {used.map((m) => (
          <li key={m.id}>
            <Link href={`${base}/brain#m${m.id}`}>{m.text}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Finish({ item: i }: { item: Item }) {
  const { run } = useDesk();
  const [open, setOpen] = useState<'uploaded' | 'reject' | null>(null);
  return (
    <div className="stack close">
      <button type="button" className={stageOf(i) === 'publish' ? 'primary' : ''} onClick={() => setOpen('uploaded')}>
        I uploaded it
      </button>
      <button type="button" className="plain" onClick={() => setOpen('reject')}>
        Drop this video
      </button>
      {open === 'uploaded' && (
        <AskLine
          title="Which video is it?"
          hint="Paste the YouTube link so the crew can follow how it does and learn from it. You can also leave it empty."
          placeholder="https://youtu.be/…"
          button="Mark as uploaded"
          onClose={() => setOpen(null)}
          onDone={(v) => void run(() => actions.markUploaded(i.id, v))}
        />
      )}
      {open === 'reject' && (
        <AskLine
          title={`Drop “${i.title}”?`}
          hint="Say why, and the crew will not bring you the same kind of thing again. You can also leave it empty."
          button="Drop it"
          onClose={() => setOpen(null)}
          onDone={(v) => void run(() => actions.reject(i.id, v))}
        />
      )}
    </div>
  );
}
