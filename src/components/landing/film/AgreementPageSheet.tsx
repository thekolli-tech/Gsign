import React, { useEffect, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { clamp01, easeOutCubic, lerp } from './useScrollScrub';

interface AgreementPageSheetProps {
  pageNumber: string;
  totalPages?: string;
  articleLabel: string;
  headerNote?: string;
  /** Optional 0..1 turn-out intensity driven by a parent sticky reel */
  turnOutAmount?: number;
  /** Optional 0..1 enter-from-underneath intensity driven by a parent sticky reel */
  enterAmount?: number;
  /** Enable automatic viewport-scroll 3D page turn when not inside a sticky reel */
  selfTurn?: boolean;
  /** Constrain sheet body height to stay comfortably inside the pinned single-screen stage */
  pinnedBody?: boolean;
  children: React.ReactNode;
  className?: string;
}

/**
 * Physical Liquid Glass Agreement Page wrapper with:
 * - Bound left spine, stitch marks & stacked paper sheets underneath
 * - Realistic 3D left-spine page-turn rotation & paper-curl lighting sweep
 * - Interactive bottom-right dog-ear corner peel
 */
export const AgreementPageSheet: React.FC<AgreementPageSheetProps> = ({
  pageNumber,
  totalPages = '06',
  articleLabel,
  headerNote = 'GSIGN MASTER STORY AGREEMENT · REF: GS-2026',
  turnOutAmount: externalTurnOut,
  enterAmount: externalEnter,
  selfTurn = false,
  pinnedBody = false,
  children,
  className = '',
}) => {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [scrollTurn, setScrollTurn] = useState({ enter: 0, exit: 0 });

  useEffect(() => {
    if (!selfTurn) return;
    if (
      typeof window === 'undefined' ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    let rafId = 0;
    const update = () => {
      const el = sheetRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 1;

      // Entering from bottom of viewport (rect.top goes from vh*1.05 -> vh*0.62)
      const enterProgress = clamp01((vh * 1.02 - rect.top) / (vh * 0.42));
      const enter = 1 - easeOutCubic(enterProgress);

      // Exiting past top of viewport (rect.bottom goes from vh*0.42 -> -40)
      const exitRaw = clamp01((vh * 0.42 - rect.bottom) / (vh * 0.55));
      const exit = rect.top < 0 ? exitRaw : 0;

      setScrollTurn((prev) =>
        Math.abs(prev.enter - enter) < 0.01 && Math.abs(prev.exit - exit) < 0.01
          ? prev
          : { enter, exit },
      );
    };

    const onScroll = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [selfTurn]);

  const enterAmt = externalEnter ?? (selfTurn ? scrollTurn.enter : 0);
  const turnAmt = externalTurnOut ?? (selfTurn ? scrollTurn.exit : 0);

  // Compute self-turn 3D transform when selfTurn is active
  let selfStyle: React.CSSProperties | undefined;
  if (selfTurn) {
    if (enterAmt > 0.01) {
      selfStyle = {
        opacity: lerp(1, 0.35, enterAmt),
        transformOrigin: '4% 50%',
        transform: `perspective(1800px) translate3d(${lerp(0, 14, enterAmt).toFixed(1)}px, ${lerp(0, 22, enterAmt).toFixed(1)}px, 0) rotateY(${lerp(0, 12, enterAmt).toFixed(2)}deg) rotateX(${lerp(0, -3, enterAmt).toFixed(2)}deg) scale(${lerp(1, 0.965, enterAmt).toFixed(3)})`,
        willChange: 'transform, opacity',
      };
    } else if (turnAmt > 0.01) {
      const eased = easeOutCubic(turnAmt);
      selfStyle = {
        opacity: lerp(1, 0.14, Math.pow(turnAmt, 1.3)),
        transformOrigin: '4% 48%',
        transform: `perspective(1800px) translate3d(${lerp(0, -20, eased).toFixed(1)}px, ${lerp(0, -14, eased).toFixed(1)}px, 0) rotateY(${lerp(0, -48, eased).toFixed(2)}deg) rotateX(${lerp(0, 3.5, eased).toFixed(2)}deg) scale(${lerp(1, 0.95, eased).toFixed(3)})`,
        willChange: 'transform, opacity',
      };
    } else {
      selfStyle = {
        opacity: 1,
        transformOrigin: '4% 50%',
        transform: 'perspective(1800px) translate3d(0, 0, 0) rotateY(0deg) scale(1)',
      };
    }
  }

  // Dynamic paper-curl sheen & corner lift driven by active turn amount
  const activeTurn = clamp01(Math.max(turnAmt, enterAmt * 0.45));
  const cornerScale = 1 + activeTurn * 0.55;

  return (
    <div
      ref={sheetRef}
      style={selfStyle}
      className={`group/sheet relative mx-auto w-full max-w-6xl px-3 sm:px-6 ${className}`}
    >
      {/* Multi-sheet physical stack underneath */}
      <div className="pointer-events-none mx-7 -mb-2.5 h-3.5 rounded-t-3xl border border-b-0 border-[#E8A8B8]/35 dark:border-[#C86B82]/15 bg-white/30 dark:bg-[#3B2429]/30 backdrop-blur-xs" />
      <div className="pointer-events-none mx-4 -mb-3 h-4 rounded-t-3xl border border-b-0 border-[#E8A8B8]/50 dark:border-[#C86B82]/25 bg-white/55 dark:bg-[#3B2429]/50 backdrop-blur-sm" />

      <article className="relative overflow-hidden rounded-3xl border border-[#C86B82]/45 dark:border-[#E8A8B8]/25 bg-white/90 dark:bg-[#2F1D21]/92 backdrop-blur-2xl shadow-[0_24px_64px_-16px_rgba(122,30,51,0.22)] dark:shadow-[0_28px_72px_-16px_rgba(0,0,0,0.65)]">
        {/* Bound Left Spine Gutter & Physical Binding Stitches */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-7 bg-gradient-to-r from-[#7A1E33]/12 via-[#C86B82]/5 to-transparent dark:from-black/35 dark:via-[#C86B82]/10 dark:to-transparent z-10"
        >
          <div className="flex h-full flex-col justify-evenly pl-1.5 py-12">
            {[0, 1, 2].map((stitch) => (
              <span
                key={stitch}
                className="block h-3.5 w-1.5 rounded-full border border-[#9E3F55]/45 dark:border-[#E8A8B8]/35 bg-[#FDF5F7]/90 dark:bg-[#1D1013]/80 shadow-inner"
              />
            ))}
          </div>
        </div>

        {/* Dynamic Page-Curl Specular Highlight & Fold Shadow Sweep during turn */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 transition-opacity duration-75"
          style={{
            opacity: activeTurn * 0.85,
            background: `linear-gradient(105deg, rgba(122,30,51,0.14) 0%, rgba(255,255,255,0.42) ${Math.round(lerp(82, 34, activeTurn))}%, rgba(43,27,30,0.24) ${Math.round(lerp(96, 54, activeTurn))}%, rgba(43,27,30,0.06) 100%)`,
          }}
        />

        {/* Top Legal Page Running Header */}
        <header className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-[#E8A8B8]/55 dark:border-[#C86B82]/25 bg-[#FDF5F7]/85 dark:bg-[#26161A]/85 px-5 py-3 pl-8 sm:px-8 sm:pl-10">
          <div className="flex items-center gap-2.5">
            <span className="h-2 w-2 rounded-full bg-[#9E3F55] dark:bg-[#E8A8B8]" />
            <span className="font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.18em] text-[#7A1E33] dark:text-[#E8A8B8]">
              {articleLabel}
            </span>
          </div>
          <div className="flex items-center gap-3 font-mono text-[10px] font-semibold text-[#2B1B1E]/65 dark:text-[#F6D5DC]/65">
            <span className="hidden sm:inline">{headerNote}</span>
            <span className="rounded-full border border-[#C86B82]/40 bg-white/80 dark:bg-[#3B2429] px-2.5 py-0.5 text-[#7A1E33] dark:text-[#F6D5DC]">
              PAGE {pageNumber} / {totalPages}
            </span>
          </div>
        </header>

        {/* Subtle Left Margin Legal Redline */}
        <div className="relative z-10">
          <div className="pointer-events-none absolute top-0 bottom-0 left-7 sm:left-10 hidden md:block w-[1px] bg-[#E8A8B8]/40 dark:bg-[#C86B82]/25" />
          <div
            className={`relative px-5 py-6 pl-8 sm:px-9 sm:py-7 sm:pl-14 ${
              pinnedBody ? 'max-h-[calc(100vh-11.5rem)] overflow-y-auto' : ''
            }`}
          >
            {children}
          </div>
        </div>

        {/* Bottom Legal Page Running Footer */}
        <footer className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-[#E8A8B8]/45 dark:border-[#C86B82]/20 bg-[#FDF5F7]/65 dark:bg-[#26161A]/70 px-5 py-2.5 pl-8 sm:px-8 sm:pl-10 pr-12 text-[10px] font-mono text-[#2B1B1E]/65 dark:text-[#F6D5DC]/65">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck size={12} className="text-[#9E3F55] dark:text-[#E8A8B8]" />
            <span>GSIGN ELECTRONIC AGREEMENT RECORD · SHA-256 PROTECTED</span>
          </span>
          <span>INITIALS: [ GSIGN ] · PAGE {pageNumber}</span>
        </footer>

        {/* Physical Bottom-Right Paper Corner Peel / Dog-Ear */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-0 bottom-0 z-30 h-9 w-9 origin-bottom-right transition-transform duration-300 ease-out group-hover/sheet:scale-125"
          style={{
            transform: `scale(${cornerScale.toFixed(2)})`,
          }}
        >
          <div
            className="h-full w-full"
            style={{
              background:
                'linear-gradient(135deg, rgba(255,255,255,0.92) 0%, rgba(246,213,220,0.88) 45%, rgba(158,63,85,0.28) 50%, rgba(43,27,30,0.18) 52%, transparent 55%)',
              boxShadow: '-3px -3px 10px rgba(122,30,51,0.14)',
              borderTopLeftRadius: '10px',
            }}
          />
        </div>
      </article>
    </div>
  );
};
