'use client';
import { ago } from '@nightcrew/core';
import { useEffect, useRef, useState } from 'react';
import * as actions from '@/server/actions.ts';
import type { Setup } from '@/server/types.ts';
import { AskLine, CopyButton, Field, valuesOf } from './common.tsx';
import { useDesk } from './context.tsx';

export const PRESETS = {
  'Hindi horror': { niche: 'Hindi horror animation, original suspense stories', keywords: 'horror story hindi, bhoot ki kahani, horror animation hindi, डरावनी कहानी', rules: '- One continuous story, never Part 1 / Part 2\n- Heavy suspense and one big twist\n- Fully original, never copied from a channel or film\n- Must make sense to viewers outside India', style: '2D illustrated horror animation, dark cinematic lighting', language: 'Hindi' },
  'Hindu mythology': { niche: 'Hindi mythology animation', keywords: 'पौराणिक कथा, mythology animation hindi, devi mahatmya, mahabharat story', rules: '- Follow the scriptures, and say so where versions differ\n- Show gods and goddesses with respect\n- Original script and visuals', style: '2D illustrated mythology animation, rich colours', language: 'Hindi' },
} as const;

export function Settings({ problem, connected }: { problem?: string; connected?: boolean }) {
  const { ws, say } = useDesk();
  const told = useRef(false);
  useEffect(() => {
    if (told.current) return;
    told.current = true;
    if (problem) say(problem);
    else if (connected) say('Channel connected. The crew is reading it now.');
    if (problem || connected) history.replaceState(null, '', location.pathname);
  }, [problem, connected, say]);
  return (
    <>
      <h1>Settings</h1>
      <div className="settings">
        <div className="stack"><Pc /><Gemini s={ws.setup} /><YouTube s={ws.setup} /></div>
        <div className="stack">{ws.channel && <Profile key={ws.channel.id} />}<Shift s={ws.setup} /></div>
      </div>
    </>
  );
}

const Status = ({ ok, children }: { ok: boolean; children: React.ReactNode }) => <span className="status" data-ok={ok}>{children}</span>;

function Keys({ children, extra }: { children: React.ReactNode; extra?: React.ReactNode }) {
  const { run, busy } = useDesk();
  return <form className="stack" onSubmit={async (e) => { e.preventDefault(); const form = e.currentTarget; if ((await run(() => actions.saveKeys(valuesOf(form)))).ok) form.reset(); }}>{children}<div className="row"><button disabled={busy}>Save</button>{extra}</div></form>;
}
const KeyInput = ({ name, saved }: { name: string; saved: boolean }) => <input name={name} type="password" autoComplete="off" placeholder={saved ? 'Saved. Enter a new one to replace it.' : ''} />;

function Pc() {
  const { ws, run } = useDesk();
  const [code, setCode] = useState('');
  return (
    <section className="panel" id="pc">
      <div className="row between"><h2>Your PC</h2><Status ok={ws.companions.some((c) => c.online)}>{ws.companions.some((c) => c.online) ? 'Online' : 'Offline'}</Status></div>
      <p>The companion runs Claude Code with your own plan and renders Shorts on your own graphics card.</p>
      <ul className="plain">{ws.companions.map((c) => (
        <li key={c.id} className="row between nowrap"><span><strong>{c.name}</strong><small className="dim">{c.info ? [`Claude Code ${c.info.claude ? 'ready' : 'missing'}`, `ffmpeg ${c.info.ffmpeg ? 'ready' : 'missing'}`, `speech to text ${c.info.whisper ? 'ready' : 'missing'}`, c.info.gpu].filter(Boolean).join(', ') : ''}{!c.online && c.lastSeen && ` Last seen ${ago(c.lastSeen)}`}</small></span><button className="quiet" onClick={() => run(() => actions.unpair(c.id))}>Unpair</button></li>
      ))}</ul>
      <ol className="steps">
        <li>Install <a href="https://nodejs.org" target="_blank" rel="noreferrer">Node.js 22</a> or newer and <a href="https://code.claude.com/docs" target="_blank" rel="noreferrer">Claude Code</a>, and sign in to Claude Code once.</li>
        <li><a href="/companion.zip" download>Download the companion</a> and extract it anywhere.</li>
        <li>Double click <strong>start.bat</strong> and enter this address and a pairing code: <code>{ws.setup.publicUrl}</code></li>
      </ol>
      {code ? <p className="code">{code}<CopyButton text={code} /><small className="dim">Works once, for 15 minutes</small></p> : <div><button onClick={async () => { const r = await run(actions.pairingCode); if (r.code) setCode(r.code); }}>Get a pairing code</button></div>}
    </section>
  );
}

function Gemini({ s }: { s: Setup }) {
  const { run } = useDesk();
  return (
    <section className="panel">
      <div className="row between"><h2>Gemini</h2><Status ok={s.secrets.gemini_key}>{s.secrets.gemini_key ? 'Key saved' : 'Not set'}</Status></div>
      <p>Gemini watches videos, which Claude Code cannot. It also writes when your PC is off.</p>
      <Keys extra={s.secrets.gemini_key && <button type="button" onClick={() => run(actions.testGemini)}>Test it</button>}>
        <Field label="Gemini API key" hint={<>Free from <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">Google AI Studio</a></>}><KeyInput name="gemini_key" saved={s.secrets.gemini_key} /></Field>
      </Keys>
    </section>
  );
}

function YouTube({ s }: { s: Setup }) {
  const { ws, run } = useDesk();
  const ready = s.secrets.google_client_id && s.secrets.google_client_secret;
  const [removing, setRemoving] = useState<{ id: string; title: string } | null>(null);
  return (
    <section className="panel">
      <div className="row between"><h2>YouTube</h2><Status ok={ws.channels.length > 0}>{ws.channels.length ? `${ws.channels.length} connected` : 'Not connected'}</Status></div>
      <p>Read-only access. Nightcrew cannot upload, edit or delete anything.</p>
      <ul className="plain">{ws.channels.map((c) => <li key={c.id} className="row between nowrap"><strong>{c.title}</strong><button className="quiet" onClick={() => setRemoving(c)}>Disconnect</button></li>)}</ul>
      <details open={!ready}><summary>How to get a client ID from Google</summary><ol className="steps">
        <li>Create a project in <a href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noreferrer">Google Cloud</a>.</li>
        <li>Enable the <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noreferrer">YouTube Data API v3</a> and the <a href="https://console.cloud.google.com/apis/library/youtubeanalytics.googleapis.com" target="_blank" rel="noreferrer">YouTube Analytics API</a>.</li>
        <li>In the <a href="https://console.cloud.google.com/auth/overview" target="_blank" rel="noreferrer">Google Auth Platform</a>, name the app and choose External.</li>
        <li>On the Audience page, publish the app so it says “In production”. In “Testing” you would have to reconnect every 7 days. If the button is not available, add your own Gmail address as a test user.</li>
        <li>Under Clients, create one of type Web application with this redirect address: <code>{s.redirectUri}</code> <CopyButton text={s.redirectUri} /></li>
      </ol></details>
      <Keys extra={ready && <button type="button" className="primary" onClick={async () => { const r = await run(actions.connectChannel); if (r.url) location.href = r.url; }}>{ws.channels.length ? 'Connect another channel' : 'Connect channel'}</button>}>
        <Field label="Client ID"><KeyInput name="google_client_id" saved={s.secrets.google_client_id} /></Field>
        <Field label="Client secret"><KeyInput name="google_client_secret" saved={s.secrets.google_client_secret} /></Field>
        <Field label="API key" hint="Optional, only for reading comments"><KeyInput name="google_api_key" saved={s.secrets.google_api_key} /></Field>
      </Keys>
      <p className="dim">Google will warn that the app is unverified, because it is your own. Choose Advanced, then continue.</p>
      {removing && <AskLine title={`Disconnect ${removing.title}?`} hint="This deletes everything Nightcrew stored for it, scripts included. YouTube itself is not touched. Type the channel name to confirm." button="Disconnect" required onClose={() => setRemoving(null)} onDone={(v) => { if (v === removing.title) void run(() => actions.removeChannel(removing.id)); }} />}
    </section>
  );
}

function Profile() {
  const { ws, run, busy } = useDesk();
  const p = ws.channel!.profile;
  const form = useRef<HTMLFormElement>(null);
  return (
    <section className="panel">
      <h2>{ws.channel!.title}</h2>
      <div className="row"><span className="dim">Fill in from</span>{Object.entries(PRESETS).map(([name, preset]) => <button key={name} type="button" onClick={() => { for (const [k, v] of Object.entries(preset)) (form.current!.elements.namedItem(k) as HTMLInputElement).value = v; }}>{name}</button>)}</div>
      <form ref={form} className="stack" onSubmit={(e) => { e.preventDefault(); const v = valuesOf(e.currentTarget); void run(() => actions.saveProfile(v as unknown as Parameters<typeof actions.saveProfile>[0])); }}>
        <Field label="Niche"><input name="niche" defaultValue={p.niche} maxLength={200} /></Field>
        <Field label="Search words" hint="Up to four, separated by commas"><input name="keywords" defaultValue={p.keywords} maxLength={300} /></Field>
        <Field label="Fixed rules" hint="Every idea and script follows these"><textarea name="rules" defaultValue={p.rules} maxLength={3000} /></Field>
        <Field label="Visual style"><input name="style" defaultValue={p.style} maxLength={300} /></Field>
        <Field label="Voice"><input name="voice" defaultValue={p.voice} maxLength={300} placeholder="My own voiceover, slow and close" /></Field>
        <div className="pair">
          <Field label="Scripts in"><select name="language" defaultValue={p.language}><option>Hindi</option><option>Hinglish</option><option>English</option></select></Field>
          <Field label="Search in country"><input name="region" defaultValue={p.region} maxLength={2} pattern="[A-Z]{2}" /></Field>
          <Field label="Daily ideas"><select name="mix" defaultValue={p.mix}><option value="both">Two long, one Short</option><option value="long">Long videos only</option><option value="short">Shorts only</option></select></Field>
          <Field label="Videos to watch daily"><input name="watch" type="number" min="0" max="10" defaultValue={p.watch} /></Field>
        </div>
        <div><button className="primary" disabled={busy}>Save</button></div>
      </form>
    </section>
  );
}

function Shift({ s }: { s: Setup }) {
  const { ws, run, busy } = useDesk();
  return (
    <section className="panel">
      <h2>Daily shift</h2>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); const v = valuesOf(e.currentTarget); void run(() => actions.saveShift({ dailyOn: v.dailyOn === 'on', dailyHour: Number(v.dailyHour), timeZone: v.timeZone!, brain: v.brain as 'auto' | 'gemini' })); }}>
        <label className="tick"><input type="checkbox" name="dailyOn" defaultChecked={s.dailyOn} />Run every day, even when I am not here</label>
        <div className="pair">
          <Field label="Start after"><select name="dailyHour" defaultValue={s.dailyHour}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}</select></Field>
          <Field label="Time zone"><input name="timeZone" defaultValue={s.timeZone} /></Field>
        </div>
        <Field label="Who writes"><select name="brain" defaultValue={s.brain}><option value="auto">Claude Code when my PC is on, otherwise Gemini</option><option value="gemini">Gemini, to save my Claude limit</option></select></Field>
        <div className="row"><button className="primary" disabled={busy}>Save</button></div>
      </form>
      {!ws.demo && <form action={async () => { await actions.signOut(); location.href = '/'; }}><button className="quiet">Sign out on this device</button></form>}
    </section>
  );
}
