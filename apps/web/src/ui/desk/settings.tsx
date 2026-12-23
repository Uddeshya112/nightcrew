'use client';
import { ago, type Cadence } from '@nightcrew/core';
import { AGENTS, DEPTS, type DeptId } from '@nightcrew/core/studio';
import { useEffect, useRef, useState } from 'react';
import * as actions from '@/server/actions.ts';
import { AskLine, CopyButton, Field, valuesOf } from '../kit/parts.tsx';
import { useDesk } from './context.tsx';
import { PRESETS } from './presets.ts';

const SECTIONS = {
  channel: 'Channel',
  schedule: 'Schedule',
  crew: 'Daily work',
  gemini: 'Gemini',
  youtube: 'YouTube',
  pc: 'Your PC',
} as const;
type Section = keyof typeof SECTIONS;

/** `advanced` is for whoever hosts the desk: /desk/settings?advanced=1. Everyone else never sees a key. */
export function Settings({
  problem,
  connected,
  advanced = false,
}: {
  problem?: string;
  connected?: boolean;
  advanced?: boolean;
}) {
  const { ws, say, run } = useDesk();
  const told = useRef(false);
  useEffect(() => {
    if (told.current) return;
    told.current = true;
    if (problem) say(problem);
    else if (connected) say('YouTube connected. The crew is reading your private numbers now.');
    if (problem || connected) history.replaceState(null, '', location.pathname + (advanced ? '?advanced=1' : ''));
  }, [problem, connected, advanced, say]);
  const shown = (Object.keys(SECTIONS) as Section[]).filter(
    (s) => (ws.channel || !['channel', 'schedule'].includes(s)) && (advanced || !['gemini', 'pc'].includes(s)),
  );
  return (
    <div className="settings">
      <div className="settings-nav">
        <h1>Settings</h1>
        <nav aria-label="Settings">
          {shown.map((s) => (
            <a key={s} href={`#${s}`}>
              {SECTIONS[s]}
            </a>
          ))}
        </nav>
      </div>
      <div className="settings-list">
        {ws.channel && <ProfileSection key={ws.channel.id} advanced={advanced} />}
        {ws.channel && <ScheduleSection key={`s${ws.channel.id}`} />}
        <CrewSection advanced={advanced} />
        {advanced && <GeminiSection />}
        <YouTubeSection advanced={advanced} />
        {advanced && <PcSection />}
        {!ws.demo && (
          <section>
            <button
              type="button"
              className="plain"
              onClick={() => void actions.signOut().then(() => location.assign('/'))}
            >
              Sign out on this device
            </button>
            {ws.channels.length > 0 && (
              <button type="button" className="plain" onClick={() => void run(() => actions.runCrew('sync'))}>
                Read the channel again
              </button>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

const State = ({ ok, children }: { ok: boolean; children: React.ReactNode }) => (
  <span className="lamp small quiet" data-on={ok}>
    {children}
  </span>
);

function Keys({ children, extra }: { children: React.ReactNode; extra?: React.ReactNode }) {
  const { run, busy } = useDesk();
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        if ((await run(() => actions.saveKeys(valuesOf(form)))).ok) form.reset();
      }}
    >
      {children}
      <div className="row">
        <button type="submit" disabled={busy}>
          Save
        </button>
        {extra}
      </div>
    </form>
  );
}
const KeyInput = ({ name, saved }: { name: string; saved: boolean }) => (
  <input
    name={name}
    type="password"
    autoComplete="off"
    placeholder={saved ? 'Saved. Enter a new one to replace it.' : ''}
  />
);

function ProfileSection({ advanced }: { advanced: boolean }) {
  const { ws, run, busy } = useDesk();
  const p = ws.channel!.profile;
  const form = useRef<HTMLFormElement>(null);
  return (
    <section id="channel">
      <h2>{ws.channel!.title}</h2>
      <div className="row">
        <span className="quiet">Fill in from</span>
        {Object.entries(PRESETS).map(([id, preset]) => (
          <button
            key={id}
            type="button"
            className="small"
            onClick={() => {
              for (const [k, v] of Object.entries(preset.profile))
                (form.current!.elements.namedItem(k) as HTMLInputElement).value = v;
            }}
          >
            {preset.name}
          </button>
        ))}
      </div>
      <form
        ref={form}
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          const v = valuesOf(e.currentTarget);
          void run(() => actions.saveProfile(v as unknown as Parameters<typeof actions.saveProfile>[0]));
        }}
      >
        <Field label="Niche">
          <input name="niche" defaultValue={p.niche} maxLength={200} />
        </Field>
        <Field
          label="Rules for every script"
          hint="The crew follows these without exception. What it learns from you goes into the brain."
        >
          <textarea name="rules" defaultValue={p.rules} maxLength={3000} />
        </Field>
        <details open={advanced}>
          <summary>More options</summary>
          <div className="stack">
            <Field label="Visual style">
              <input name="style" defaultValue={p.style} maxLength={300} />
            </Field>
            <Field label="Voice">
              <input
                name="voice"
                defaultValue={p.voice}
                maxLength={300}
                placeholder="My own voiceover, slow and close"
              />
            </Field>
            <div className="pair">
              <Field label="Scripts in">
                <select name="language" defaultValue={p.language}>
                  <option>Hindi</option>
                  <option>Hinglish</option>
                  <option>English</option>
                </select>
              </Field>
              <Field label="Ideas each night">
                <select name="mix" defaultValue={p.mix}>
                  <option value="both">Two long, one Short</option>
                  <option value="long">Long videos only</option>
                  <option value="short">Shorts only</option>
                </select>
              </Field>
            </div>
            <Field label="Search words" hint="Up to four, separated by commas.">
              <input name="keywords" defaultValue={p.keywords} maxLength={300} />
            </Field>
            <div className="pair">
              <Field label="Search in country">
                <input name="region" defaultValue={p.region} maxLength={2} pattern="[A-Z]{2}" />
              </Field>
              <Field label="Videos to study each night">
                <input name="watch" type="number" min="0" max="10" defaultValue={p.watch} />
              </Field>
            </div>
          </div>
        </details>
        <div>
          <button type="submit" className="primary" disabled={busy}>
            Save
          </button>
        </div>
      </form>
    </section>
  );
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function ScheduleSection() {
  const { ws, run, busy } = useDesk();
  const [cadence, setCadence] = useState<Cadence>(ws.channel!.profile.cadence);
  const row = (kind: keyof Cadence, label: string) => (
    <fieldset className="stack close">
      <legend>{label}</legend>
      <div className="row">
        <div className="days">
          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
            <label key={d}>
              <input
                type="checkbox"
                className="sr"
                checked={cadence[kind].days.includes(d)}
                onChange={(e) =>
                  setCadence((c) => ({
                    ...c,
                    [kind]: {
                      ...c[kind],
                      days: e.target.checked ? [...c[kind].days, d].sort() : c[kind].days.filter((x) => x !== d),
                    },
                  }))
                }
              />
              <span>{DAY_NAMES[d]}</span>
            </label>
          ))}
        </div>
        <input
          type="time"
          className="fit"
          aria-label={`${label}, time`}
          required
          value={cadence[kind].time}
          onChange={(e) => setCadence((c) => ({ ...c, [kind]: { ...c[kind], time: e.target.value } }))}
        />
      </div>
    </fieldset>
  );
  return (
    <section id="schedule">
      <h2>When videos go out</h2>
      <p className="quiet">
        An approved idea takes the next free slot. The timeline counts how many slots you have finished videos for.
        Uploading stays yours.
      </p>
      {row('long', 'Long videos')}
      {row('short', 'Shorts')}
      <div>
        <button
          type="button"
          className="primary"
          disabled={busy}
          onClick={() => run(() => actions.saveCadence(cadence))}
        >
          Save the schedule
        </button>
      </div>
    </section>
  );
}

function CrewSection({ advanced }: { advanced: boolean }) {
  const { ws, run, busy } = useDesk();
  const s = ws.setup;
  return (
    <section id="crew">
      <h2>Daily work</h2>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          const v = valuesOf(e.currentTarget);
          void run(() =>
            actions.saveShift({
              dailyOn: v.dailyOn === 'on',
              dailyHour: Number(v.dailyHour),
              timeZone: v.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
              brain: (v.brain ?? s.brain) as 'auto' | 'gemini',
            }),
          );
        }}
      >
        <label className="tick">
          <input type="checkbox" name="dailyOn" defaultChecked={s.dailyOn} />
          Run every day, even when I am not here
        </label>
        <div className="pair">
          <Field label="Start after">
            <select name="dailyHour" defaultValue={s.dailyHour}>
              {Array.from({ length: 24 }, (_, h) => (
                <option key={h} value={h}>
                  {String(h).padStart(2, '0')}:00
                </option>
              ))}
            </select>
          </Field>
          {advanced && (
            <Field label="Time zone">
              <input name="timeZone" defaultValue={s.timeZone} />
            </Field>
          )}
        </div>
        {advanced && (
          <Field label="Who writes">
            <select name="brain" defaultValue={s.brain}>
              <option value="auto">Claude Code when my PC is on, otherwise Gemini</option>
              <option value="gemini">Gemini, to save my Claude limit</option>
            </select>
          </Field>
        )}
        <div>
          <button type="submit" className="primary" disabled={busy}>
            Save
          </button>
        </div>
      </form>
      {advanced && ws.channel && <Skills key={ws.channel.id} />}
    </section>
  );
}

/** The Studio's agents that make sense while planning, writing and checking. The others are about making the picture. */
function Skills() {
  const { ws, run, busy } = useDesk();
  const [on, setOn] = useState(() => new Set(ws.channel!.profile.skills));
  const useful = AGENTS.filter((a) => a.stage !== 'make');
  const groups = (Object.keys(DEPTS) as DeptId[])
    .map((d) => [DEPTS[d], useful.filter((a) => a.dept === d)] as const)
    .filter(([, list]) => list.length);
  return (
    <details>
      <summary>
        Craft rules from {on.size} Studio agents{' '}
        <span className="quiet small">Read before every idea, script and check</span>
      </summary>
      <div className="stack skills">
        {groups.map(([name, list]) => (
          <fieldset key={name} className="stack close">
            <legend>{name}</legend>
            {list.map((a) => (
              <label key={a.id} className="tick">
                <input
                  type="checkbox"
                  checked={on.has(a.id)}
                  onChange={(e) =>
                    setOn((s) => {
                      const next = new Set(s);
                      if (e.target.checked) next.add(a.id);
                      else next.delete(a.id);
                      return next;
                    })
                  }
                />
                <span>
                  {a.name}
                  <small className="quiet">{a.about}</small>
                </span>
              </label>
            ))}
          </fieldset>
        ))}
        <div>
          <button type="button" disabled={busy} onClick={() => run(() => actions.saveSkills([...on]))}>
            Save
          </button>
        </div>
      </div>
    </details>
  );
}

function GeminiSection() {
  const { ws, run, busy } = useDesk();
  const saved = ws.setup.secrets.gemini_key;
  return (
    <section id="gemini">
      <div className="row between">
        <h2>Gemini</h2>
        <State ok={saved}>{saved ? 'Key saved' : 'Not set'}</State>
      </div>
      <p>
        Watches videos, compares meanings for the memory, and writes when your PC is off. The free allowance is enough
        for one channel.{' '}
        <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
          Get a free key from Google AI Studio
        </a>
        , then paste it here.
      </p>
      <Keys
        extra={
          saved && (
            <button type="button" className="plain" disabled={busy} onClick={() => run(actions.testGemini)}>
              Test it
            </button>
          )
        }
      >
        <Field label="Gemini API key" hint="Stored encrypted. It never leaves the server again.">
          <KeyInput name="gemini_key" saved={saved} />
        </Field>
      </Keys>
    </section>
  );
}

function YouTubeSection({ advanced }: { advanced: boolean }) {
  const { ws, run, say, busy } = useDesk();
  const s = ws.setup;
  const ready = s.secrets.google_client_id && s.secrets.google_client_secret;
  const [removing, setRemoving] = useState<{ id: string; title: string } | null>(null);
  const level = ws.channel?.stats.source ?? 'public';
  return (
    <section id="youtube">
      <div className="row between">
        <h2>YouTube</h2>
        <State ok={ws.channels.length > 0}>
          {!ws.channels.length
            ? 'No channel yet'
            : { owner: 'Private numbers connected', key: 'Public numbers, with a key', public: 'Public numbers' }[
                level
              ]}
        </State>
      </div>
      <p>Always read-only. Nightcrew cannot upload, edit or delete anything.</p>
      <ul className="lines">
        {ws.channels.map((c) => (
          <li key={c.id} className="row between nowrap">
            <strong>{c.title}</strong>
            <button type="button" className="plain small" onClick={() => setRemoving(c)}>
              Remove
            </button>
          </li>
        ))}
      </ul>
      <form
        className="row nowrap"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          if (
            (await run(() => actions.startChannel({ handle: String(new FormData(form).get('handle')), kind: 'other' })))
              .ok
          )
            form.reset();
        }}
      >
        <input
          name="handle"
          required
          minLength={2}
          aria-label="Another channel's handle"
          placeholder="Add another channel: @handle"
          autoCapitalize="none"
          autoComplete="off"
        />
        <button type="submit" disabled={busy}>
          Add
        </button>
      </form>

      {!advanced && ready && (
        <div>
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={async () => {
              const r = await run(actions.connectChannel);
              if (r.url) location.href = r.url;
            }}
          >
            Connect YouTube
          </button>
        </div>
      )}
      {!advanced && !ready && (
        <p className="quiet small">
          Sign-in for private numbers is not set up on this desk yet. <a href="?advanced=1#youtube">Owner setup</a>
        </p>
      )}
      {advanced && (
        <>
          <h3>Google API key</h3>
          <p className="quiet">Optional. Lets the crew search all of YouTube, read comments and see video lengths.</p>
          <Keys>
            <Field label="API key">
              <KeyInput name="google_api_key" saved={s.secrets.google_api_key} />
            </Field>
          </Keys>

          <h3>Your private numbers</h3>
          <p className="quiet">
            Where viewers leave, click rate and watch time. YouTube shows these only to you, so they need a sign-in
            through your own Google app.
          </p>
          <details open={!ready}>
            <summary>How to set it up, about ten minutes</summary>
            <ol className="how">
              <li>
                Create a project in{' '}
                <a href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noreferrer">
                  Google Cloud
                </a>
                .
              </li>
              <li>
                Enable the{' '}
                <a
                  href="https://console.cloud.google.com/apis/library/youtube.googleapis.com"
                  target="_blank"
                  rel="noreferrer"
                >
                  YouTube Data API v3
                </a>{' '}
                and the{' '}
                <a
                  href="https://console.cloud.google.com/apis/library/youtubeanalytics.googleapis.com"
                  target="_blank"
                  rel="noreferrer"
                >
                  YouTube Analytics API
                </a>
                .
              </li>
              <li>
                In the{' '}
                <a href="https://console.cloud.google.com/auth/overview" target="_blank" rel="noreferrer">
                  Google Auth Platform
                </a>
                , name the app and choose External.
              </li>
              <li>
                On the Audience page, publish the app so it says “In production”. In “Testing” you would have to
                reconnect every 7 days. If the button is not available, add your own Gmail address as a test user.
              </li>
              <li>
                Under Clients, create one of type Web application with this redirect address:{' '}
                <code>{s.redirectUri}</code> <CopyButton text={s.redirectUri} onFail={say} />
              </li>
            </ol>
          </details>
          <Keys
            extra={
              ready && (
                <button
                  type="button"
                  className="primary"
                  disabled={busy}
                  onClick={async () => {
                    const r = await run(actions.connectChannel);
                    if (r.url) location.href = r.url;
                  }}
                >
                  Connect YouTube
                </button>
              )
            }
          >
            <Field label="Client ID">
              <KeyInput name="google_client_id" saved={s.secrets.google_client_id} />
            </Field>
            <Field label="Client secret">
              <KeyInput name="google_client_secret" saved={s.secrets.google_client_secret} />
            </Field>
          </Keys>
          {ready && (
            <p className="quiet small">
              Google will warn that the app is unverified, because it is your own. Choose Advanced, then continue.
            </p>
          )}
        </>
      )}
      {removing && (
        <AskLine
          title={`Remove ${removing.title}?`}
          hint="This deletes everything Nightcrew stored for it, scripts and memory included. YouTube itself is not touched. Type the channel name to confirm."
          button="Remove"
          required
          onClose={() => setRemoving(null)}
          onDone={(v) => {
            if (v === removing.title) void run(() => actions.removeChannel(removing.id));
            else say('The name did not match, so nothing was removed.');
          }}
        />
      )}
    </section>
  );
}

function PcSection() {
  const { ws, now, run, busy, say } = useDesk();
  const [code, setCode] = useState('');
  const online = ws.companions.some((c) => c.online);
  return (
    <section id="pc">
      <div className="row between">
        <h2>Your PC</h2>
        <State ok={online}>{online ? 'Online' : ws.companions.length ? 'Offline' : 'Not paired'}</State>
      </div>
      <p>
        The companion lets the crew write with Claude Code on your own plan, saves each video’s files in a folder, and
        cuts Shorts on your graphics card.
      </p>
      <ul className="lines">
        {ws.companions.map((c) => (
          <li key={c.id} className="row between nowrap">
            <span>
              <strong>{c.name}</strong>
              <small className="quiet">
                {c.info
                  ? [
                      `Claude Code ${c.info.claude ? 'ready' : 'missing'}`,
                      `local model ${c.info.local ?? 'none'}`,
                      `ffmpeg ${c.info.ffmpeg ? 'ready' : 'missing'}`,
                      `speech to text ${c.info.whisper ? 'ready' : 'missing'}`,
                      c.info.gpu,
                    ]
                      .filter(Boolean)
                      .join(', ')
                  : ''}
                {!c.online && c.lastSeen && ` Last seen ${ago(c.lastSeen, now)}`}
              </small>
            </span>
            <button type="button" className="plain small" onClick={() => run(() => actions.unpair(c.id))}>
              Unpair
            </button>
          </li>
        ))}
      </ul>
      <ol className="how">
        <li>
          Install{' '}
          <a href="https://nodejs.org" target="_blank" rel="noreferrer">
            Node.js 22
          </a>{' '}
          or newer and{' '}
          <a href="https://code.claude.com/docs" target="_blank" rel="noreferrer">
            Claude Code
          </a>
          , and sign in to Claude Code once.
        </li>
        <li>
          <a href="/companion.zip" download>
            Download the companion
          </a>{' '}
          and extract it anywhere.
        </li>
        <li>
          Double click <strong>start.bat</strong> and enter this address and a pairing code:{' '}
          <code>{ws.setup.publicUrl}</code>
        </li>
      </ol>
      {code ? (
        <p className="code">
          <strong className="figure">{code}</strong>
          <CopyButton text={code} onFail={say} />
          <small className="quiet">Works once, for 15 minutes</small>
        </p>
      ) : (
        <div>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              const r = await run(actions.pairingCode);
              if (r.code) setCode(r.code);
            }}
          >
            Get a pairing code
          </button>
        </div>
      )}
    </section>
  );
}
