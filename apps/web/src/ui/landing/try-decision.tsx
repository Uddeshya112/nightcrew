'use client';
import { type Forecast, startingStrength } from '@nightcrew/core';
import Link from 'next/link';
import { useEffect, useState } from 'react';

type Moment = 'asking' | 'why' | 'writing' | 'ready' | 'learned';
interface Props {
  title: string;
  minutes: number;
  story: string;
  why: string;
  forecast: Forecast;
  evidence: { ratio: number; title: string; rival: string };
  /** The slot an approved idea would take, in words. */
  slot: string;
}
const WRITING = ['Writing the script', 'Writing titles, thumbnails and tags', 'Checking it against your rules'];

/** A decision you can really make. The live micro-demo idea comes from Bento Features by Caliper UI (https://21st.dev/@sarmaasis/components/bento-features). */
export function TryDecision({ title, minutes, story, why, forecast, evidence, slot }: Props) {
  const [moment, setMoment] = useState<Moment>('asking');
  const [step, setStep] = useState(0);
  const [reason, setReason] = useState('');
  useEffect(() => {
    if (moment !== 'writing') return;
    const t = setTimeout(() => (step < WRITING.length - 1 ? setStep(step + 1) : setMoment('ready')), 1_300);
    return () => clearTimeout(t);
  }, [moment, step]);
  const again = () => {
    setMoment('asking');
    setStep(0);
    setReason('');
  };
  const stage = moment === 'writing' ? 'write' : moment === 'ready' ? 'make' : moment === 'learned' ? 'live' : 'decide';
  return (
    <article className="clip decision try" data-stage={stage}>
      <h3 className="clip-bar">
        <span>{title}</span>
        <small className="figure">{minutes} min</small>
      </h3>
      <div className="clip-body" aria-live="polite">
        {(moment === 'asking' || moment === 'why') && (
          <>
            <p>{story}</p>
            <dl className="why small">
              <div>
                <dt>Why now</dt>
                <dd>{why}</dd>
              </div>
              <div>
                <dt>Forecast</dt>
                <dd className="figure">
                  {forecast.low}x to {forecast.high}x your usual views
                </dd>
              </div>
              <div>
                <dt className="figure">{evidence.ratio}x</dt>
                <dd>
                  “{evidence.title}” on {evidence.rival}
                </dd>
              </div>
            </dl>
          </>
        )}
        {moment === 'asking' && (
          <div className="row">
            <button type="button" className="primary" onClick={() => setMoment('writing')}>
              Approve
            </button>
            <button type="button" className="plain" onClick={() => setMoment('why')}>
              Turn down
            </button>
          </div>
        )}
        {moment === 'why' && (
          <form
            className="row nowrap"
            onSubmit={(e) => {
              e.preventDefault();
              setMoment('learned');
            }}
          >
            <input
              aria-label="Why not"
              placeholder="Why not? One line is enough"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={120}
              required
              autoFocus
            />
            <button type="submit" className="primary">
              Turn down
            </button>
          </form>
        )}
        {moment === 'writing' && (
          <>
            <p>It takes the slot on {slot}.</p>
            <ol className="try-steps">
              {WRITING.map((s, i) => (
                <li key={s} data-state={i < step ? 'done' : i === step ? 'now' : 'next'}>
                  {s}
                </li>
              ))}
            </ol>
          </>
        )}
        {moment === 'ready' && (
          <>
            <p>
              Script, shot list, three titles, thumbnail prompts, captions and tags are ready. The voiceover is due two
              days before {slot}.
            </p>
            <div className="row">
              <Link className="button primary" href="/demo/videos/5">
                Open a finished one
              </Link>
              <button type="button" className="plain" onClick={again}>
                Start over
              </button>
            </div>
          </>
        )}
        {moment === 'learned' && (
          <>
            <p>Remembered, and read before every idea after this one:</p>
            <p className="try-memory">
              <i
                className="strength"
                style={{ '--s': startingStrength(1) } as React.CSSProperties}
                aria-hidden="true"
              />
              <span>
                Turned down “{title}”: {reason}
              </span>
            </p>
            <p className="quiet small">One time is a hint. Say it again and it becomes your taste.</p>
            <div>
              <button type="button" onClick={again}>
                Start over
              </button>
            </div>
          </>
        )}
      </div>
    </article>
  );
}
