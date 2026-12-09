import React, { useEffect, useRef, useState } from 'react';
import { ThemeLogo } from '../../shared/ThemeLogo';

interface LogoIntroSplashProps {
  onComplete?: () => void;
}

export const LogoIntroSplash: React.FC<LogoIntroSplashProps> = ({ onComplete }) => {
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [phase, setPhase] = useState<'playing' | 'exiting' | 'done'>(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return 'done';
    }
    return 'playing';
  });

  useEffect(() => {
    if (phase === 'done') {
      onCompleteRef.current?.();
      return;
    }

    const exitTimer = window.setTimeout(() => setPhase('exiting'), 1900);
    const doneTimer = window.setTimeout(() => {
      setPhase('done');
      onCompleteRef.current?.();
    }, 2550);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
    // Run timeline once on mount so parent re-renders never reset the intro
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (phase === 'done') return null;

  const handleSkip = () => {
    setPhase('exiting');
    window.setTimeout(() => {
      setPhase('done');
      onCompleteRef.current?.();
    }, 320);
  };

  return (
    <div
      role="status"
      aria-label="GSign Intro"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#2B1B1E] via-[#4A2C33] to-[#1D1013] text-[#F6D5DC] transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        phase === 'exiting'
          ? 'opacity-0 scale-105 blur-md pointer-events-none'
          : 'opacity-100 scale-100'
      }`}
    >
      {/* Ambient Cosmic Rose-Gold Aurora */}
      <div className="pointer-events-none absolute -top-32 left-1/4 h-[420px] w-[420px] rounded-full bg-[#C86B82]/25 blur-[110px]" />
      <div className="pointer-events-none absolute -bottom-32 right-1/4 h-[460px] w-[460px] rounded-full bg-[#9E3F55]/30 blur-[120px]" />

      {/* Subtle Agreement Parchment Grid Backdrop */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #F6D5DC 1px, transparent 1px), linear-gradient(to bottom, #F6D5DC 1px, transparent 1px)',
          backgroundSize: '40px 40px',
        }}
      />

      {/* Center Emblem Stage */}
      <div className="relative flex flex-col items-center text-center px-6">
        <div className="relative flex h-40 w-40 items-center justify-center">
          {/* Outer Rotating Halo Ring */}
          <div className="intro-orbit-spin absolute inset-0 rounded-full border border-dashed border-[#E8A8B8]/40" />

          {/* SVG 360° Calligraphy Light-Trace Ring */}
          <svg viewBox="0 0 130 130" className="absolute inset-0 h-full w-full -rotate-90">
            <circle
              cx="65"
              cy="65"
              r="58"
              fill="none"
              stroke="url(#gsignIntroGrad)"
              strokeWidth="2.5"
              strokeLinecap="round"
              className="intro-ring-draw"
            />
            <defs>
              <linearGradient id="gsignIntroGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#F6D5DC" />
                <stop offset="50%" stopColor="#C86B82" />
                <stop offset="100%" stopColor="#9E3F55" />
              </linearGradient>
            </defs>
          </svg>

          {/* Liquid Glass Core Medallion with crisp contrast in light & dark mode */}
          <div className="intro-logo-rise relative flex h-24 w-24 items-center justify-center rounded-3xl border border-[#E8A8B8]/60 bg-white/92 dark:bg-[#2F1D21]/92 backdrop-blur-2xl shadow-[0_0_50px_rgba(200,107,130,0.5)]">
            <ThemeLogo alt="GSign" className="h-14 w-14 object-contain drop-shadow-md" />
          </div>
        </div>

        {/* Masked Kinetic Wordmark */}
        <div className="mt-6 overflow-hidden">
          <div
            className="cut-text-mask text-3xl sm:text-4xl font-extrabold tracking-tight text-white"
            style={{ animationDelay: '320ms' }}
          >
            <span className="text-[#E8A8B8]">G</span>Sign
          </div>
        </div>

        <div className="mt-2 overflow-hidden">
          <p
            className="cut-text-mask font-mono text-[11px] sm:text-xs font-semibold uppercase tracking-[0.32em] text-[#E8A8B8]/90"
            style={{ animationDelay: '540ms' }}
          >
            Where Words Become Binding
          </p>
        </div>

        <div className="mt-3 overflow-hidden">
          <span
            className="cut-text-mask inline-block rounded-full border border-[#E8A8B8]/30 bg-white/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.22em] text-[#F6D5DC]/85"
            style={{ animationDelay: '720ms' }}
          >
            Unsealing Master Agreement · Ref GS-2026
          </span>
        </div>
      </div>

      {/* Skip Intro Pill */}
      <button
        type="button"
        onClick={handleSkip}
        className="mt-8 rounded-full border border-[#E8A8B8]/35 bg-white/12 px-4 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-[#F6D5DC]/90 backdrop-blur-md transition-colors hover:bg-white/20 hover:text-white cursor-pointer"
      >
        Open Agreement →
      </button>
    </div>
  );
};
