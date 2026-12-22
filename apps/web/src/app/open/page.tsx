'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Logo } from '@/ui/kit/logo.tsx';
import { open } from './actions.ts';

/** The key travels after the # so it never reaches server logs, and is cleared from the address at once. */
export default function OpenPage() {
  const [message, setMessage] = useState('');
  const enter = useCallback(async (key: string) => {
    setMessage('Opening your desk');
    const r = await open(key);
    if (r.ok) location.replace('/desk');
    else setMessage(r.message ?? 'That key is not right.');
  }, []);
  useEffect(() => {
    const fromAddress = () => {
      const key = location.hash.slice(1);
      if (!key) return;
      history.replaceState(null, '', location.pathname);
      void enter(decodeURIComponent(key));
    };
    fromAddress();
    // The link may be pasted into a tab that already shows this page.
    addEventListener('hashchange', fromAddress);
    return () => removeEventListener('hashchange', fromAddress);
  }, [enter]);
  return (
    <main className="door">
      <Link href="/">
        <Logo />
      </Link>
      <h1>This desk has one owner</h1>
      <p>There is no account to create. Open the private link on this device once, or paste the key from it.</p>
      <form
        className="row nowrap"
        onSubmit={(e) => {
          e.preventDefault();
          void enter(String(new FormData(e.currentTarget).get('key')));
        }}
      >
        <input name="key" type="password" required aria-label="Owner key" autoComplete="current-password" />
        <button type="submit" className="primary">
          Open
        </button>
      </form>
      <p role="status">{message}</p>
      <p className="quiet">
        Just looking around? <Link href="/demo">Try the demo</Link>
      </p>
    </main>
  );
}
