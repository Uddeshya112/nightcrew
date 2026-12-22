'use client';
import { useEffect, useRef, useState } from 'react';

/** True from the moment the element has been scrolled into view. */
export function useSeen<T extends HTMLElement>(threshold = 0.35) {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    const watcher = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { setSeen(true); watcher.disconnect(); } }, { threshold });
    watcher.observe(ref.current);
    return () => watcher.disconnect();
  }, [threshold]);
  return [ref, seen] as const;
}
