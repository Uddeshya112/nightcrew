'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { findModel } from '@/studio/gemini.ts';
import { Logo } from '../kit/logo.tsx';
import { Dialog } from '../kit/parts.tsx';
import { ThemeToggle } from '../kit/theme-toggle.tsx';
import { StudioProvider, useStudio } from './context.tsx';

const VIEWS = [
  ['/studio', 'Studio'],
  ['/studio/agents', 'All 53 Agents'],
  ['/studio/audit', 'Analytics Audit'],
  ['/studio/brain', 'Local Brain & History'],
] as const;

export const StudioFrame = ({ children }: { children: React.ReactNode }) => (
  <StudioProvider>
    <Shell>{children}</Shell>
  </StudioProvider>
);

function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { key, blocked, message } = useStudio();
  const [asking, setAsking] = useState(false);
  return (
    <div className="studio">
      <header>
        <a href="/" aria-label="Nightcrew home">
          <Logo />
        </a>
        <nav aria-label="Studio">
          {VIEWS.map(([href, label]) => (
            <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>
              {label}
            </Link>
          ))}
        </nav>
        <div className="row nowrap">
          <button type="button" onClick={() => setAsking(true)}>
            <span className="lamp" data-on={Boolean(key)}>
              API key
            </span>
          </button>
          <ThemeToggle />
        </div>
      </header>
      {blocked && <p className="warn">{blocked}</p>}
      <main>{children}</main>
      <div className="toast" role="status" data-open={Boolean(message)}>
        {message}
      </div>
      {asking && <KeyDialog onClose={() => setAsking(false)} />}
    </div>
  );
}

function KeyDialog({ onClose }: { onClose: () => void }) {
  const { key, setKey, say } = useStudio();
  const [state, setState] = useState('');
  return (
    <Dialog title="Your Gemini key" onClose={onClose}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const k = String(new FormData(e.currentTarget).get('k')).trim();
          setState('Checking the key');
          try {
            const model = await findModel(k);
            setKey(k);
            say(`Key saved on this device. Using ${model}.`);
            onClose();
          } catch (x) {
            setState(x instanceof Error ? x.message : 'The key could not be checked.');
          }
        }}
      >
        <p>
          With a key, the Studio writes and checks the script for you. A free one from{' '}
          <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
            Google AI Studio
          </a>{' '}
          is enough to start.
        </p>
        <label className="field">
          <span>API key</span>
          <input name="k" type="password" autoComplete="off" required minLength={20} defaultValue={key} />
        </label>
        <p className="quiet">
          It stays in this browser and goes only to Google. On Gemini’s free tier Google may use what you send to
          improve its products, so leave out anything private.
        </p>
        <p role="status">{state}</p>
        <div className="row">
          <button type="submit" className="primary">
            Save key
          </button>
          {key && (
            <button
              type="button"
              onClick={() => {
                setKey('');
                say('Key removed.');
                onClose();
              }}
            >
              Remove key
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}
