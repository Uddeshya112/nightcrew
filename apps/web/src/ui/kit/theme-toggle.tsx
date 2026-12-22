'use client';
/** Dark unless the device or the person says otherwise. The script in the root layout applies it before paint. */
export function ThemeToggle() {
  return (
    <button
      type="button"
      className="plain icon"
      aria-label="Switch between dark and light"
      onClick={() => {
        const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
        document.documentElement.dataset.theme = next;
        try {
          localStorage.setItem('nightcrew-theme', next);
        } catch {
          /* private browsing */
        }
      }}
    >
      <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
        <circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" strokeWidth="1.700" />
        <path d="M10 3a7 7 0 0 1 0 14z" fill="currentColor" />
      </svg>
    </button>
  );
}
