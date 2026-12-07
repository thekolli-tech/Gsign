import React, { useEffect, useState } from 'react';
import { MessageSquare, Sparkles, PenTool, FolderCheck } from 'lucide-react';
import { useScrollReveal } from './useScrollReveal';

const STEPS = [
  {
    num: 1,
    threshold: 0.05,
    icon: MessageSquare,
    title: 'Describe Your Requirement',
  },
  {
    num: 2,
    threshold: 0.34,
    icon: Sparkles,
    title: 'Generate Your Agreement',
  },
  {
    num: 3,
    threshold: 0.66,
    icon: PenTool,
    title: 'Review & Sign Securely',
  },
  {
    num: 4,
    threshold: 0.92,
    icon: FolderCheck,
    title: 'Manage Your Documents',
  },
];

export const LandingHowItWorks: React.FC = () => {
  const { ref, visible } = useScrollReveal<HTMLElement>(0.15);
  const [threadProgress, setThreadProgress] = useState(0);

  useEffect(() => {
    let raf = 0;
    const updateProgress = () => {
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      // Start filling when section enters lower 82% of viewport; reach 100% by upper 28%
      const startY = vh * 0.82;
      const endY = vh * 0.28;
      const raw = (startY - rect.top) / (startY - endY + rect.height * 0.25);
      const clamped = Math.min(1, Math.max(0, raw));
      setThreadProgress(clamped);
    };

    const onScroll = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(updateProgress);
    };

    updateProgress();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [ref]);

  const pct = Math.round(threadProgress * 100);

  return (
    <section
      ref={ref}
      id="how-it-works"
      className="bg-violet-100/45 dark:bg-rose-950/30 backdrop-blur-md border-y border-white/60 dark:border-rose-300/15 py-14 sm:py-18"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className={`mx-auto max-w-2xl text-center landing-reveal ${visible ? 'is-visible' : ''}`}>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-violet-700 dark:text-rose-300">
            HOW IT WORKS
          </p>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950 dark:text-rose-50 sm:text-3xl">
            From Idea to Signed Agreement in 4 Simple Steps
          </h2>
        </div>

        {/* Desktop horizontal flow with scroll-driven filling thread */}
        <div className="relative mt-12 hidden lg:block">
          {/* Background Thread Rail spanning center of Step 1 to center of Step 4 */}
          <div className="pointer-events-none absolute top-7 left-[12.5%] right-[12.5%] h-[3px] rounded-full bg-[#E8A8B8]/45 dark:bg-[#C86B82]/25">
            {/* Scroll-filled Thread */}
            <div
              className="relative h-full rounded-full bg-gradient-to-r from-[#E8A8B8] via-[#C86B82] to-[#9E3F55] shadow-[0_0_12px_rgba(158,63,85,0.55)] transition-[width] duration-75 ease-out"
              style={{ width: `${pct}%` }}
            >
              {pct > 1 && pct < 100 && (
                <span className="absolute right-0 top-1/2 h-3 w-3 -translate-y-1/2 translate-x-1/2 rounded-full bg-[#9E3F55] ring-4 ring-[#F6D5DC]/90 dark:ring-[#4A2C33]" />
              )}
            </div>
          </div>

          <div className="relative z-10 grid grid-cols-4 gap-6">
            {STEPS.map((step, idx) => {
              const Icon = step.icon;
              const isFilled = threadProgress >= step.threshold;
              return (
                <div
                  key={step.num}
                  style={{ transitionDelay: `${idx * 90}ms` }}
                  className={`group flex flex-col items-center text-center landing-reveal ${visible ? 'is-visible' : ''}`}
                >
                  <span
                    className={`relative flex h-14 w-14 items-center justify-center rounded-2xl border-2 transition-all duration-300 ${
                      isFilled
                        ? 'scale-105 border-[#9E3F55] bg-gradient-to-br from-[#C86B82] to-[#9E3F55] text-white shadow-lg shadow-[#9E3F55]/30'
                        : 'border-[#E8A8B8] dark:border-[#C86B82]/40 bg-white dark:bg-[#3B2429] text-[#9E3F55] dark:text-[#E8A8B8] shadow-xs'
                    }`}
                  >
                    <Icon size={22} strokeWidth={2} />
                  </span>
                  <p className="mt-3.5 max-w-[170px] text-sm font-semibold text-slate-800 dark:text-[#F6D5DC]">
                    {step.title}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Mobile vertical stacked list with scroll-driven vertical thread */}
        <div className="relative mt-8 space-y-3.5 lg:hidden">
          <div className="pointer-events-none absolute top-7 bottom-7 left-[2.05rem] w-[3px] rounded-full bg-[#E8A8B8]/40 dark:bg-[#C86B82]/25">
            <div
              className="w-full rounded-full bg-gradient-to-b from-[#E8A8B8] via-[#C86B82] to-[#9E3F55] transition-[height] duration-75 ease-out"
              style={{ height: `${pct}%` }}
            />
          </div>

          {STEPS.map((step, idx) => {
            const Icon = step.icon;
            const isFilled = threadProgress >= step.threshold;
            return (
              <div
                key={step.num}
                style={{ transitionDelay: `${idx * 70}ms` }}
                className={`relative z-10 flex items-center gap-3.5 rounded-2xl border border-violet-100 dark:border-[#C86B82]/30 bg-white/95 dark:bg-[#3B2429]/95 p-4 shadow-xs landing-reveal ${visible ? 'is-visible' : ''}`}
              >
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-all duration-300 ${
                    isFilled
                      ? 'border-[#9E3F55] bg-gradient-to-br from-[#C86B82] to-[#9E3F55] text-white shadow-sm'
                      : 'border-[#E8A8B8]/70 dark:border-[#C86B82]/40 bg-rose-50 dark:bg-[#4A2C33] text-[#9E3F55] dark:text-[#E8A8B8]'
                  }`}
                >
                  <Icon size={18} />
                </span>
                <span className="text-sm font-semibold text-slate-800 dark:text-[#F6D5DC]">{step.title}</span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
