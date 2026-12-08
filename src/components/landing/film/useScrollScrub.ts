import { useEffect, useRef, useState } from 'react';

export function clamp01(val: number): number {
  return Math.min(1, Math.max(0, val));
}

/**
 * Maps overall progress `p` (0..1) into a clamped 0..1 segment between `start` and `end`.
 */
export function seg(p: number, start: number, end: number): number {
  if (end <= start) return p >= end ? 1 : 0;
  return clamp01((p - start) / (end - start));
}

export function easeOutCubic(t: number): number {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp01(t);
}

/**
 * Returns continuous 0..1 scroll progress while scrolling through a tall sticky container.
 */
export function useScrollScrub<T extends HTMLElement = HTMLElement>() {
  const containerRef = useRef<T | null>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let raf = 0;
    const measure = () => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const travel = Math.max(1, el.offsetHeight - vh);
      const raw = -rect.top / travel;
      setProgress(clamp01(raw));
    };

    const onScroll = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return { containerRef, progress };
}

/**
 * Helper to smoothly scroll the viewport to a specific normalized progress (0..1) inside a sticky container.
 */
export function scrollToSectionProgress(el: HTMLElement | null, targetProgress: number) {
  if (!el) return;
  const top = el.getBoundingClientRect().top + window.scrollY;
  const travel = Math.max(1, el.offsetHeight - window.innerHeight);
  window.scrollTo({
    top: top + travel * clamp01(targetProgress),
    behavior: 'smooth',
  });
}
