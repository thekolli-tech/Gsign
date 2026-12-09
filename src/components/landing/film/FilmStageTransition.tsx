import React from 'react';
import { clamp01, easeOutCubic, lerp, seg } from './useScrollScrub';

/**
 * Returns a normalized 0..1 page-turn intensity when a reel is entering or exiting.
 * Positive values (0..1) represent turning forward around the left spine.
 */
export function getPageTurnAmount(
  progress: number,
  options: { fadeInStart?: boolean; fadeOutEnd?: boolean } = {},
): { enterAmount: number; turnOutAmount: number } {
  const { fadeInStart = true, fadeOutEnd = true } = options;
  const enterAmount = fadeInStart && progress < 0.14 ? 1 - easeOutCubic(seg(progress, 0.0, 0.14)) : 0;
  const turnOutAmount = fadeOutEnd && progress > 0.84 ? clamp01((progress - 0.84) / 0.16) : 0;
  return { enterAmount, turnOutAmount };
}

/**
 * Computes realistic 3D physical Agreement page-turn transforms anchored to the left bound spine.
 * Pages lift from the right edge and turn leftward like real bound paper sheets on scroll.
 */
export function getReelTransitionStyle(
  progress: number,
  options: { fadeInStart?: boolean; fadeOutEnd?: boolean } = {},
): React.CSSProperties {
  const { enterAmount, turnOutAmount } = getPageTurnAmount(progress, options);

  if (enterAmount > 0.001) {
    // Rising/uncurling from underneath the previously turned page
    const rotateY = lerp(0, 14, enterAmount);
    const rotateX = lerp(0, -3.5, enterAmount);
    const translateX = lerp(0, 18, enterAmount);
    const translateY = lerp(0, 24, enterAmount);
    const scale = lerp(1, 0.96, enterAmount);
    const opacity = lerp(1, 0.25, enterAmount);

    return {
      opacity,
      transformOrigin: '4% 50%',
      transform: `perspective(1800px) translate3d(${translateX.toFixed(1)}px, ${translateY.toFixed(1)}px, 0) rotateY(${rotateY.toFixed(2)}deg) rotateX(${rotateX.toFixed(2)}deg) scale(${scale.toFixed(3)})`,
      transition: 'opacity 60ms linear, transform 60ms linear',
      willChange: 'transform, opacity',
    };
  }

  if (turnOutAmount > 0.001) {
    // Right edge lifts toward the reader and turns leftward around the left spine
    const easedTurn = easeOutCubic(turnOutAmount);
    const rotateY = lerp(0, -64, easedTurn);
    const rotateX = lerp(0, 4.5, easedTurn);
    const rotateZ = lerp(0, -1.4, easedTurn);
    const translateX = lerp(0, -24, easedTurn);
    const translateY = lerp(0, -16, easedTurn);
    const scale = lerp(1, 0.94, easedTurn);
    const opacity = lerp(1, 0.08, Math.pow(turnOutAmount, 1.35));

    return {
      opacity,
      transformOrigin: '4% 48%',
      transform: `perspective(1800px) translate3d(${translateX.toFixed(1)}px, ${translateY.toFixed(1)}px, 0) rotateY(${rotateY.toFixed(2)}deg) rotateX(${rotateX.toFixed(2)}deg) rotateZ(${rotateZ.toFixed(2)}deg) scale(${scale.toFixed(3)})`,
      transition: 'opacity 60ms linear, transform 60ms linear',
      willChange: 'transform, opacity',
    };
  }

  return {
    opacity: 1,
    transformOrigin: '4% 50%',
    transform: 'perspective(1800px) translate3d(0, 0, 0) rotateY(0deg) rotateX(0deg) scale(1)',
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
