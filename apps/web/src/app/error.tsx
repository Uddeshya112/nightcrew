'use client';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="door">
      <h1>This page could not load</h1>
      <p>Often the free database is only waking up. Give it a few seconds and try again.</p>
      <div>
        <button type="button" className="primary" onClick={reset}>
          Try again
        </button>
      </div>
    </main>
  );
}
