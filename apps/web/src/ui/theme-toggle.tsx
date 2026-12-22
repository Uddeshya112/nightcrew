'use client';
/** Night by default. The choice is applied before paint by the script in the root layout. */
export function ThemeToggle({ store = 'theme' }: { store?: string }) {
  return (
    <button
      className="icon-button"
      aria-label="Switch between night and day"
      onClick={() => {
        const next = document.documentElement.dataset.theme === 'day' ? 'night' : 'day';
        document.documentElement.dataset.theme = next;
        try { localStorage.setItem(store, next); } catch { /* private browsing */ }
      }}
    >
      <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M16.5 12.4A7 7 0 0 1 7.6 3.5a7 7 0 1 0 8.9 8.9z" fill="currentColor" /></svg>
    </button>
  );
}
