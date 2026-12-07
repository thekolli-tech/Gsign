import React, { useEffect, useState } from 'react';
import { MessageSquare, Sparkles, PenTool, FolderCheck } from 'lucide-react';
import { useScrollReveal } from './useScrollReveal';

const STEPS = [
  {
    num: 1,
    icon: MessageSquare,
    title: 'Describe Your Requirement',
  },
  {
    num: 2,
    icon: Sparkles,
    title: 'Generate Your Agreement',
  },
  {
    num: 3,
    icon: PenTool,
    title: 'Review & Sign Securely',
  },
  {
    num: 4,
    icon: FolderCheck,
    title: 'Manage Your Documents',
  },
];

export const LandingHowItWorks: React.FC = () => {
  const { ref, visible } = useScrollReveal<HTMLElement>(0.15);
  const [activeStep, setActiveStep] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveStep((prev) => (prev + 1) % STEPS.length);
    }, 1800);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <section ref={ref} id="how-it-works" className="bg-violet-100/45 dark:bg-rose-950/30 backdrop-blur-md border-y border-white/60 dark:border-rose-300/15 py-14 sm:py-18">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className={`mx-auto max-w-2xl text-center landing-reveal ${visible ? 'is-visible' : ''}`}>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-violet-700 dark:text-rose-300">
            HOW IT WORKS
          </p>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950 dark:text-rose-50 sm:text-3xl">
            From Idea to Signed Agreement in 4 Simple Steps
          </h2>
        </div>

        {/* Desktop horizontal flow with animated SVG ink beam */}
        <div className="mt-10 hidden items-center justify-between gap-2 lg:flex">
          {STEPS.map((step, idx) => {
            const Icon = step.icon;
            const isActive = idx === activeStep;
            return (
              <React.Fragment key={step.num}>
                <div
                  style={{ transitionDelay: `${idx * 100}ms` }}
                  onMouseEnter={() => setActiveStep(idx)}
                  className={`group flex flex-1 flex-col items-center text-center landing-reveal cursor-pointer ${visible ? 'is-visible' : ''}`}
                >
                  <span
                    className={`relative flex h-13 w-13 items-center justify-center rounded-2xl border transition-all duration-300 ${
                      isActive
                        ? 'scale-110 -translate-y-1 border-[#9E3F55] bg-gradient-to-br from-[#C86B82] to-[#9E3F55] text-white shadow-lg shadow-[#9E3F55]/30'
                        : 'border-violet-200 dark:border-[#C86B82]/40 bg-white dark:bg-[#3B2429] text-violet-700 dark:text-[#E8A8B8] shadow-xs'
                    }`}
                  >
                    <Icon size={20} />
                  </span>
                  <p className="mt-3 max-w-[160px] text-sm font-semibold text-slate-800 dark:text-[#F6D5DC]">
                    {step.title}
                  </p>
                </div>
                {idx < STEPS.length - 1 && (
                  <svg viewBox="0 0 64 12" className="h-3 w-14 shrink-0 overflow-visible" aria-hidden="true">
                    <line
                      x1="0"
                      y1="6"
                      x2="56"
                      y2="6"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      className="landing-beam-line text-[#C86B82] dark:text-[#E8A8B8]"
                    />
                    <polyline
                      points="51,2 58,6 51,10"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="text-[#9E3F55] dark:text-[#E8A8B8]"
                    />
                  </svg>
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* Mobile vertical stacked list */}
        <div className="mt-8 space-y-3 lg:hidden">
          {STEPS.map((step, idx) => {
            const Icon = step.icon;
            return (
              <div
                key={step.num}
                style={{ transitionDelay: `${idx * 80}ms` }}
                className={`flex items-center gap-3.5 rounded-2xl border border-violet-100 dark:border-[#C86B82]/30 bg-white dark:bg-[#3B2429] p-4 shadow-xs landing-reveal ${visible ? 'is-visible' : ''}`}
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 dark:bg-[#4A2C33] text-violet-700 dark:text-[#E8A8B8]">
                  <Icon size={17} />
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
