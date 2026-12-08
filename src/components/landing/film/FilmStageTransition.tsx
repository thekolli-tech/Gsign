import React from 'react';
import { clamp01, easeOutCubic, lerp, seg } from './useScrollScrub';

/**
 * Computes smooth cinema exit & entry transform styles for a sticky film reel
 * so sections dissolve and morph seamlessly from one chapter to the next.
 */
export function getReelTransitionStyle(
  progress: number,
  options: { fadeInStart?: boolean; fadeOutEnd?: boolean } = {},
): React.CSSProperties {
  const { fadeInStart = true, fadeOutEnd = true } = options;

  let opacity = 1;
  let scale = 1;
  let translateY = 0;

  if (fadeInStart && progress < 0.12) {
    const enterT = easeOutCubic(seg(progress, 0.0, 0.12));
    opacity = lerp(0.25, 1, enterT);
    scale = lerp(0.95, 1, enterT);
    translateY = lerp(24, 0, enterT);
  } else if (fadeOutEnd && progress > 0.86) {
    const exitT = clamp01((progress - 0.86) / 0.14);
    opacity = lerp(1, 0.12, exitT);
    scale = lerp(1, 0.93, exitT);
    translateY = lerp(0, -28, exitT);
  }

  return {
    opacity,
    transform: `translate3d(0, ${translateY.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`,
    transition: 'opacity 60ms linear, transform 60ms linear',
    willChange: 'transform, opacity',
  };
}

/**
 * Soft atmospheric gradient bridge between chapters to eliminate hard box borders.
 */
export const ChapterBridge: React.FC<{ label?: string }> = ({ label }) => (
  <div className="pointer-events-none relative h-16 sm:h-24 -my-8 z-20 flex items-center justify-center">
    <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#F6D5DC]/35 dark:via-[#2B1B1E]/55 to-transparent backdrop-blur-[2px]" />
    {label && (
      <span className="relative z-10 rounded-full border border-[#C86B82]/35 bg-white/80 dark:bg-[#3B2429]/85 px-3.5 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#9E3F55] dark:text-[#E8A8B8] shadow-xs">
        {label}
      </span>
    )}
  </div>
);
