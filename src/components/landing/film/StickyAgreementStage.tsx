import React from 'react';
import { clamp01, easeOutCubic, lerp } from './useScrollScrub';

export interface AgreementStagePage {
  id: string;
  start: number;
  end: number;
  render: (ctx: {
    localProgress: number;
    turnOutAmount: number;
    enterAmount: number;
    jumpToLocal: (targetLocalProgress: number) => void;
  }) => React.ReactNode;
}

export const AGREEMENT_SECTION_TARGETS: Record<string, number> = {
  top: 0.02,
  problem: 0.20,
  solution: 0.38,
  about: 0.56,
  pricing: 0.74,
  connect: 0.92,
};

interface StickyAgreementStageProps {
  stageRef: React.RefObject<HTMLDivElement | null>;
  progress: number;
  pages: AgreementStagePage[];
  onJumpToProgress: (targetProgress: number) => void;
}

/**
 * Keeps the user on ONE pinned Agreement screen while scrolling drives:
 * 1) In-page clause/scene progression (content coming and going smoothly)
 * 2) Realistic 3D left-spine physical page turns revealing the next page directly underneath.
 */
export const StickyAgreementStage: React.FC<StickyAgreementStageProps> = ({
  stageRef,
  progress: p,
  pages,
  onJumpToProgress,
}) => {
  // Determine which page is currently on top
  const activeIdx = Math.max(
    0,
    pages.findIndex((pg, idx) => p < pg.end || idx === pages.length - 1),
  );

  return (
    <div ref={stageRef} className="relative h-[640vh]">
      <div className="sticky top-16 h-[calc(100vh-4rem)] w-full overflow-hidden flex items-center justify-center bg-gradient-to-br from-[#FDF5F7] via-[#F6D5DC] to-[#E8A8B8] dark:from-[#2B1B1E] dark:via-[#3B2429] dark:to-[#4A2C33]">
        {/* Ambient Parallax Desk Glow that gently shifts as pages turn */}
        <div
          className="pointer-events-none absolute -top-24 -left-24 h-96 w-96 rounded-full bg-[#C86B82]/30 dark:bg-[#C86B82]/20 blur-3xl"
          style={{
            transform: `translate3d(${lerp(-20, 70, p)}px, ${lerp(0, 50, p)}px, 0)`,
          }}
        />
        <div
          className="pointer-events-none absolute -bottom-24 right-0 h-[420px] w-[420px] rounded-full bg-[#9E3F55]/20 dark:bg-[#9E3F55]/30 blur-3xl"
          style={{
            transform: `translate3d(${lerp(20, -70, p)}px, ${lerp(0, -40, p)}px, 0)`,
          }}
        />

        {/* 3D Pinned Bound Agreement Desk Stage */}
        <div
          className="relative w-full h-full flex items-center justify-center"
          style={{ perspective: '2000px' }}
        >
          {pages.map((page, idx) => {
            const hasNext = idx < pages.length - 1;
            const span = Math.max(0.01, page.end - page.start);
            const localProgress = clamp01((p - page.start) / span);

            // Render active page + next page underneath (+ previous page briefly if mid-flip)
            const isCurrent = idx === activeIdx;
            const isNextUnderneath = idx === activeIdx + 1;
            const isMounted = isCurrent || isNextUnderneath;
            if (!isMounted) return null;

            // Current page turns out around left spine during the last 18% of its window
            const turnOutAmount =
              isCurrent && hasNext ? clamp01((localProgress - 0.82) / 0.18) : 0;

            // Next page sitting underneath wakes up as current page starts turning
            const prevPage = pages[activeIdx];
            const prevSpan = prevPage ? Math.max(0.01, prevPage.end - prevPage.start) : 1;
            const prevLocal = prevPage ? clamp01((p - prevPage.start) / prevSpan) : 0;
            const prevTurn = clamp01((prevLocal - 0.82) / 0.18);
            const enterAmount = isNextUnderneath ? 1 - easeOutCubic(prevTurn) : 0;

            let wrapperStyle: React.CSSProperties;
            if (isCurrent) {
              const easedTurn = easeOutCubic(turnOutAmount);
              const rotateY = lerp(0, -104, easedTurn);
              const rotateX = lerp(0, 4.5, easedTurn);
              const rotateZ = lerp(0, -1.5, easedTurn);
              const translateX = lerp(0, -28, easedTurn);
              const scale = lerp(1, 0.94, easedTurn);
              const opacity = turnOutAmount > 0.65 ? lerp(1, 0.04, (turnOutAmount - 0.65) / 0.35) : 1;

              wrapperStyle = {
                zIndex: 30,
                opacity,
                pointerEvents: turnOutAmount > 0.45 ? 'none' : 'auto',
                transformOrigin: '4% 50%',
                transform:
                  turnOutAmount > 0.001
                    ? `perspective(2000px) translate3d(${translateX.toFixed(1)}px, 0, 0) rotateY(${rotateY.toFixed(2)}deg) rotateX(${rotateX.toFixed(2)}deg) rotateZ(${rotateZ.toFixed(2)}deg) scale(${scale.toFixed(3)})`
                    : 'perspective(2000px) translate3d(0, 0, 0) rotateY(0deg) scale(1)',
                willChange: 'transform, opacity',
              };
            } else {
              // Next sheet resting directly underneath the active page
              const underScale = lerp(0.975, 1, prevTurn);
              const underY = lerp(8, 0, prevTurn);
              const underOpacity = lerp(0.38, 1, prevTurn);

              wrapperStyle = {
                zIndex: 20,
                opacity: underOpacity,
                pointerEvents: 'none',
                transformOrigin: '50% 50%',
                transform: `translate3d(0, ${underY.toFixed(1)}px, -24px) scale(${underScale.toFixed(3)})`,
                willChange: 'transform, opacity',
              };
            }

            return (
              <div
                key={page.id}
                style={wrapperStyle}
                className="absolute inset-0 flex items-center justify-center px-1 sm:px-2"
              >
                <div className="w-full">
                  {page.render({
                    localProgress,
                    turnOutAmount,
                    enterAmount,
                    jumpToLocal: (targetLocal) => {
                      const clamped = clamp01(targetLocal);
                      onJumpToProgress(page.start + clamped * span);
                    },
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
