/** Three clips on a timeline, and the playhead. */
export function Logo({ mark = false }: { mark?: boolean }) {
  return (
    <span className="logo">
      <svg viewBox="0 0 28 26" width="27" height="25" aria-hidden="true">
        <rect x="1" y="5" width="13" height="4.600" rx="1.400" fill="var(--write)" />
        <rect x="8" y="11" width="18" height="4.600" rx="1.400" fill="var(--publish)" />
        <rect x="3" y="17" width="10" height="4.600" rx="1.400" fill="var(--decide)" />
        <path d="M18 2v23" stroke="var(--head)" strokeWidth="2" />
        <path d="M14.500 .5h7L18 5z" fill="var(--head)" />
      </svg>
      {mark ? <span className="sr">Nightcrew</span> : 'Nightcrew'}
    </span>
  );
}
