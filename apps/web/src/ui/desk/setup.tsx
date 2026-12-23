'use client';
import Link from 'next/link';
import { useState } from 'react';
import * as actions from '@/server/actions.ts';
import { Icon } from '../kit/icon.tsx';
import { Field, valuesOf } from '../kit/parts.tsx';
import { useDesk } from './context.tsx';
import { PRESETS } from './presets.ts';

/** The first screen of an empty desk: one field, and the crew can start. */
export function FirstChannel() {
  const { run, busy } = useDesk();
  return (
    <section className="first">
      <h1>Which channel should the crew work for?</h1>
      <p className="quiet">
        Its handle is enough. The crew reads what is public on YouTube, so there is nothing to sign in to and nothing it
        could change.
      </p>
      <form
        className="surface"
        onSubmit={(e) => {
          e.preventDefault();
          const v = valuesOf(e.currentTarget);
          void run(() => actions.startChannel({ handle: v.handle!, kind: v.kind as 'horror' }));
        }}
      >
        <Field label="Channel handle or link">
          <input
            name="handle"
            required
            minLength={2}
            placeholder="@yourchannel"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
        </Field>
        <Field label="What is it about?" hint="Fills in a starting point. You can change every word of it later.">
          <select name="kind" defaultValue="horror">
            {Object.entries(PRESETS).map(([id, p]) => (
              <option key={id} value={id}>
                {p.name}
              </option>
            ))}
            <option value="other">Something else</option>
          </select>
        </Field>
        <div>
          <button type="submit" className="primary" disabled={busy}>
            {busy ? 'Looking it up' : 'Start'}
          </button>
        </div>
      </form>
    </section>
  );
}

/** What is still missing, in the order it helps. Gone once everything that matters is there. */
export function SetupSteps() {
  const { ws, base, run } = useDesk();
  const [later, setLater] = useState(false);
  const c = ws.channel;
  if (!c || later) return null;
  const brain = ws.setup.secrets.gemini_key || ws.companions.some((p) => p.info?.claude || p.info?.local);
  const steps = [
    {
      done: ws.rivals.length >= 3,
      title: 'Choose channels to learn from',
      text: 'Three or more whose viewers would like your videos. With a brain, the crew can find them for you.',
      href: `${base}/research`,
      button: 'Choose channels',
    },
    {
      done: Boolean(c.profile.niche && c.profile.rules),
      title: 'Say what the channel is about',
      text: 'Your niche, and the rules every script has to follow.',
      href: `${base}/settings#channel`,
      button: 'Write it down',
    },
    {
      done: c.stats.source === 'owner',
      optional: true,
      title: 'See where viewers leave',
      text: 'Sign in once, read-only, to see retention and click rate.',
      href: `${base}/settings#youtube`,
      button: 'Connect YouTube',
      hidden: !(ws.setup.secrets.google_client_id && ws.setup.secrets.google_client_secret),
    },
  ].filter((s) => !s.hidden);
  const open = steps.filter((s) => !s.done);
  if (brain && (!open.length || (open.every((s) => s.optional) && ws.items.length))) return null;
  const next = open[0]!;
  return (
    <section className="surface setup">
      <div className="row between">
        <h2>
          {steps.length - open.length} of {steps.length} set up
        </h2>
        <button type="button" className="plain small" onClick={() => setLater(true)}>
          Not now
        </button>
      </div>
      {!brain && (
        <p className="quiet small">
          Ideas and scripts are not switched on for this desk yet.{' '}
          <Link href={`${base}/settings?advanced=1#gemini`}>Owner setup</Link>
        </p>
      )}
      <ol className="lines">
        {steps.map((s) => (
          <li key={s.title} data-done={s.done}>
            <span className={s.done ? 'good' : 'quiet'}>
              {s.done ? <Icon name="check" size={18} label="Done" /> : <Icon name="plus" size={18} label="To do" />}
            </span>
            <div>
              <strong>{s.title}</strong>
              {!s.done && <p className="quiet small">{s.text}</p>}
            </div>
            {!s.done &&
              (s === steps[0] && brain ? (
                <button
                  type="button"
                  className={s === next ? 'primary' : ''}
                  onClick={() => run(() => actions.runCrew('suggest'))}
                >
                  Find them for me
                </button>
              ) : (
                <Link className={`button${s === next ? ' primary' : ''}`} href={s.href}>
                  {s.button}
                </Link>
              ))}
          </li>
        ))}
      </ol>
    </section>
  );
}
