import React from 'react';
import { ArrowRight, CheckCircle2, ChevronDown, Lock, ShieldCheck, Sparkles, Stamp } from 'lucide-react';
import { easeOutCubic, lerp, seg, useScrollScrub } from './useScrollScrub';
import { getPageTurnAmount, getReelTransitionStyle } from './FilmStageTransition';
import { AgreementPageSheet } from './AgreementPageSheet';

interface FilmOpeningReelProps {
  onRegister: () => void;
  onWatchStory: () => void;
}

const PROMPT_TEXT =
  '“Draft an Employment Agreement for Senior Engineer in Bengaluru with 6-month probation & IP assignment.”';

const CLAUSES = [
  { id: 'c1', label: 'Clause 3 · 6-Month Probation & Confirmation Rules', start: 0.14, end: 0.36 },
  { id: 'c2', label: 'Clause 6 · Work-Product IP Assignment & Confidentiality', start: 0.30, end: 0.52 },
  { id: 'c3', label: 'Clause 8 · 60-Day Notice & Section 27 Compliance Note', start: 0.46, end: 0.68 },
];

export const FilmOpeningReel: React.FC<FilmOpeningReelProps> = ({
  onRegister,
  onWatchStory,
}) => {
  const { containerRef, progress: p } = useScrollScrub<HTMLElement>();

  // Scroll-scrubbed prompt typing (shows first 34 chars at p=0 so hero is immediately rich, types rest on scroll)
  const typeRatio = easeOutCubic(seg(p, 0.0, 0.42));
  const visibleChars = Math.round(lerp(36, PROMPT_TEXT.length, typeRatio));
  const sigDraw = easeOutCubic(seg(p, 0.56, 0.88));
  const sealPop = easeOutCubic(seg(p, 0.82, 0.96));
  const turn = getPageTurnAmount(p, { fadeInStart: false, fadeOutEnd: true });

  return (
    <section
      id="top"
      ref={containerRef}
      className="relative lg:h-[240vh] bg-gradient-to-br from-[#FDF5F7] via-[#F6D5DC] to-[#E8A8B8] dark:from-[#2B1B1E] dark:via-[#3B2429] dark:to-[#4A2C33] text-[#2B1B1E] dark:text-[#F6D5DC]"
    >
      <div className="lg:sticky lg:top-16 lg:h-[calc(100vh-4rem)] flex items-center overflow-hidden">
        {/* Scroll-scrubbed parallax ambient orbs */}
        <div
          className="pointer-events-none absolute -top-24 -left-24 h-96 w-96 rounded-full bg-[#C86B82]/35 dark:bg-[#C86B82]/25 blur-3xl"
          style={{
            transform: `translate3d(${lerp(-20, 60, p)}px, ${lerp(0, 45, p)}px, 0) scale(${lerp(1, 1.18, p)})`,
          }}
        />
        <div
          className="pointer-events-none absolute -bottom-24 right-0 h-[420px] w-[420px] rounded-full bg-[#9E3F55]/25 dark:bg-[#9E3F55]/30 blur-3xl"
          style={{
            transform: `translate3d(${lerp(20, -70, p)}px, ${lerp(0, -40, p)}px, 0) scale(${lerp(1, 1.15, p)})`,
          }}
        />

        <div
          className="relative mx-auto w-full max-w-7xl py-6 sm:py-8"
          style={getReelTransitionStyle(p, { fadeInStart: false, fadeOutEnd: true })}
        >
          <AgreementPageSheet
            pageNumber="01"
            totalPages="06"
            articleLabel="PREAMBLE & RECITALS · MASTER AGREEMENT"
            turnOutAmount={turn.turnOutAmount}
            enterAmount={turn.enterAmount}
          >
          <div className="grid items-center gap-10 lg:grid-cols-12">
            {/* Left Copy */}
            <div className="text-center lg:col-span-6 lg:text-left">
              <div className="inline-flex items-center gap-2 rounded-full liquid-glass-dark px-3.5 py-1 text-xs font-semibold">
                <Sparkles size={13} className="text-[#9E3F55] dark:text-[#E8A8B8]" />
                <span>BETWEEN: YOUR ORGANISATION &amp; GSIGN</span>
              </div>

              <h1 className="mt-4 text-3xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl">
                Where Words Become{' '}
                <span className="bg-gradient-to-r from-[#7A1E33] to-[#C86B82] dark:from-[#F6D5DC] dark:to-[#C86B82] bg-clip-text text-transparent">
                  Binding.
                </span>
              </h1>

              <p className="mx-auto mt-3.5 max-w-lg text-xs sm:text-sm leading-relaxed text-[#2B1B1E]/85 dark:text-[#F6D5DC]/85 lg:mx-0">
                <strong className="font-mono text-[#7A1E33] dark:text-[#E8A8B8]">WHEREAS</strong>, teams lose days drafting, chasing, and verifying contracts; scroll through Pages 01–06 of this Agreement to see how GSign solves every clause.
              </p>

              <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row lg:justify-start">
                <button
                  type="button"
                  onClick={onRegister}
                  className="group landing-cta-shine inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#C86B82] to-[#9E3F55] px-6 text-sm font-semibold text-white shadow-lg shadow-[#9E3F55]/30 transition-all hover:-translate-y-0.5 sm:w-auto cursor-pointer"
                >
                  <span>Start Free with INK AI</span>
                  <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" />
                </button>
                <button
                  type="button"
                  onClick={onWatchStory}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full liquid-glass-dark px-6 text-sm font-semibold transition-all hover:bg-white/90 dark:hover:bg-[#4A2C33] sm:w-auto cursor-pointer"
                >
                  <span>Watch the Film</span>
                  <ChevronDown size={15} className="animate-bounce text-[#9E3F55] dark:text-[#E8A8B8]" />
                </button>
              </div>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-4 text-[11px] font-semibold opacity-80 lg:justify-start">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck size={14} className="text-[#9E3F55] dark:text-[#E8A8B8]" />
                  IT Act, 2000 Safeguards
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Lock size={14} className="text-[#9E3F55] dark:text-[#E8A8B8]" />
                  Private S3 Vault
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Stamp size={14} className="text-[#9E3F55] dark:text-[#E8A8B8]" />
                  SHA-256 Sealed
                </span>
              </div>
            </div>

            {/* Right: Scroll-Scrubbed Living Contract Film */}
            <div className="lg:col-span-6">
              <div
                className="relative mx-auto max-w-xl rounded-3xl liquid-glass-dark p-5 sm:p-6 shadow-2xl"
                style={{
                  transform: `perspective(1200px) rotateY(${lerp(-4, 0, easeOutCubic(seg(p, 0, 0.5)))}deg) scale(${lerp(0.96, 1.01, p)})`,
                }}
              >
                <div className="mb-3 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 dark:bg-[#2B1B1E]/90 px-3 py-1 text-[11px] font-semibold text-[#7A1E33] dark:text-[#F6D5DC]">
                    <Sparkles size={12} />
                    <span>INK Prompt</span>
                  </span>
                  <span className="font-mono text-[10px] font-bold text-[#9E3F55] dark:text-[#E8A8B8]">
                    SCROLL PROGRESS · {Math.round(p * 100)}%
                  </span>
                </div>

                {/* Typewriter scrubbed by scroll */}
                <div className="min-h-[56px] rounded-2xl border border-[#C86B82]/40 bg-white/85 dark:bg-[#2B1B1E]/80 px-4 py-2.5 text-xs sm:text-sm font-medium shadow-xs">
                  <span>{PROMPT_TEXT.slice(0, visibleChars)}</span>
                  {visibleChars < PROMPT_TEXT.length && (
                    <span className="ml-0.5 inline-block h-3.5 w-[2px] animate-pulse bg-[#9E3F55] align-middle" />
                  )}
                </div>

                {/* Living Document Stage */}
                <div className="mt-4 rounded-2xl border border-[#C86B82]/40 bg-white/95 dark:bg-[#3B2429]/95 p-5 shadow-lg">
                  <div className="flex items-center justify-between border-b border-[#E8A8B8]/40 dark:border-[#C86B82]/25 pb-3">
                    <div>
                      <h3 className="text-sm sm:text-base font-extrabold">Employment Agreement</h3>
                      <span className="font-mono text-[10px] text-[#9E3F55] dark:text-[#E8A8B8]">
                        Template Engine · Scroll-Mapped
                      </span>
                    </div>
                    <span className="rounded-full bg-[#F6D5DC] dark:bg-[#4A2C33] px-2.5 py-0.5 text-[10px] font-bold text-[#7A1E33] dark:text-[#E8A8B8]">
                      Live Draft
                    </span>
                  </div>

                  {/* Clauses scrubbed into place */}
                  <div className="mt-3.5 space-y-2">
                    {CLAUSES.map((cl) => {
                      const t = easeOutCubic(seg(p, cl.start, cl.end));
                      return (
                        <div
                          key={cl.id}
                          style={{
                            opacity: lerp(0.28, 1, t),
                            transform: `translate3d(${lerp(28, 0, t)}px, 0, 0)`,
                          }}
                          className="flex items-center justify-between rounded-xl bg-[#FDF5F7] dark:bg-[#2B1B1E]/75 px-3 py-2 text-[11px] font-medium border border-[#E8A8B8]/45 dark:border-[#C86B82]/25"
                        >
                          <span>{cl.label}</span>
                          <CheckCircle2
                            size={13}
                            className="shrink-0 text-emerald-600 transition-opacity"
                            style={{ opacity: t }}
                          />
                        </div>
                      );
                    })}
                  </div>

                  {/* Calligraphy Signature scrubbed by scroll */}
                  <div className="mt-4 flex items-center justify-between gap-3 pt-3 border-t border-[#E8A8B8]/30 dark:border-[#C86B82]/20">
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider opacity-60">
                        Scroll to Draw Signature
                      </span>
                      <svg viewBox="0 0 180 42" className="mt-0.5 h-8 w-36 overflow-visible">
                        <path
                          d="M 8 34 C 18 10, 32 8, 34 26 C 36 42, 48 14, 58 22 C 64 26, 68 18, 76 24 C 84 30, 96 16, 118 22 C 132 26, 146 19, 162 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="text-[#7A1E33] dark:text-[#F6D5DC]"
                          style={{
                            strokeDasharray: 320,
                            strokeDashoffset: 320 * (1 - sigDraw),
                          }}
                        />
                      </svg>
                    </div>
                    <span
                      style={{
                        opacity: sealPop,
                        transform: `scale(${lerp(0.6, 1, sealPop)})`,
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm"
                    >
                      <CheckCircle2 size={13} />
                      <span>Sealed &amp; Verified</span>
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
          </AgreementPageSheet>
        </div>
      </div>
    </section>
  );
};
