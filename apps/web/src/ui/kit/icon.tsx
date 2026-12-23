const PATHS = {
  today: 'M3 6h9v4H3zM8 12h10v4H8zM14 3v16',
  videos: 'M3 4h15v13H3zM3 8h15M7 4v4M13 4v4M9 11l4 2-4 2z',
  autopilot: 'M10.500 3a7.500 7.500 0 1 0 0 15 7.500 7.500 0 0 0 0-15zM9 7.500l4.500 3-4.500 3z',
  brain:
    'M6 6.500a2 2 0 1 0 0-.010M15.500 5a1.700 1.700 0 1 0 0-.010M10.500 11.500a2.200 2.200 0 1 0 0-.010M5 16.500a1.700 1.700 0 1 0 0-.010M16 16a2 2 0 1 0 0-.010M7.300 7.900l2 2.300M14.300 6.400l-2.600 3.500M6.200 15.400l2.700-2.500M14.500 14.900l-2.200-2',
  channel: 'M3 15l5-6 3.500 3.500L18 5M3 18h15',
  research: 'M9 4a5 5 0 1 0 0 10A5 5 0 0 0 9 4zM13 13l4.500 4.500',
  comments: 'M3 4.500h15v10H9.500L5.500 18v-3.500H3z',
  shorts: 'M6 3h9v15H6zM9 8l4 2.500L9 13z',
  runs: 'M10.500 3a7.500 7.500 0 1 0 0 15 7.500 7.500 0 0 0 0-15zM10.500 6.500v4l3 2',
  settings: 'M3 6h9M16 6h2M3 15h3M10 15h8M14 4v4M8 13v4',
  ask: 'M3 10.500a7.500 6.500 0 1 1 4 5.800L3.500 18l.8-3.300A6.200 6.200 0 0 1 3 10.500zM7.500 10.500h.01M10.500 10.500h.01M13.500 10.500h.01',
  more: 'M4 10.500h.01M10.500 10.500h.01M17 10.500h.01',
  plus: 'M10.500 4v13M4 10.500h13',
  check: 'M4 11l4.500 4.500L17 6',
  warn: 'M10.500 3.500v9M10.500 16.500v.5',
  back: 'M12.500 4.500l-6 6 6 6',
  close: 'M5 5l11 11M16 5L5 16',
  pin: 'M8 3h5l-.7 5.500L15 11v1.500H6V11l2.700-2.500zM10.500 12.500V18',
  file: 'M5 3h7l4 4v11H5zM12 3v4h4',
  pc: 'M3 4h15v10H3zM7 18h7M10.500 14v4',
  play: 'M7 4.500l9 6-9 6z',
  pause: 'M7.500 5v11M13.500 5v11',
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, label }: { name: IconName; size?: number; label?: string }) {
  const heavy = name === 'more' || name === 'ask';
  return (
    <svg
      viewBox="0 0 21 21"
      width={size}
      height={size}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <path
        d={PATHS[name]}
        fill="none"
        stroke="currentColor"
        strokeWidth={heavy ? 2 : 1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
