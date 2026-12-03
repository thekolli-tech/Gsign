import React from 'react';
import { MessageSquare, Sparkles, PenTool, FolderCheck, ArrowRight } from 'lucide-react';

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
  return (
    <section id="how-it-works" className="bg-violet-100/45 backdrop-blur-md border-y border-white/60 py-14 sm:py-18">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-violet-700">
            HOW IT WORKS
          </p>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
            From Idea to Signed Agreement in 4 Simple Steps
          </h2>
        </div>

        {/* Desktop horizontal flow */}
        <div className="mt-10 hidden items-center justify-between gap-2 lg:flex">
          {STEPS.map((step, idx) => {
            const Icon = step.icon;
            return (
              <React.Fragment key={step.num}>
                <div className="flex flex-1 flex-col items-center text-center">
                  <div className="flex items-center gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-violet-700 text-xs font-bold text-white shadow-sm">
                      {step.num}
                    </span>
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-200 bg-white text-violet-700 shadow-xs">
                      <Icon size={20} />
                    </span>
                  </div>
                  <p className="mt-3 max-w-[160px] text-sm font-semibold text-slate-800">
                    {step.title}
                  </p>
                </div>
                {idx < STEPS.length - 1 && (
                  <ArrowRight size={20} className="shrink-0 text-violet-400" />
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* Mobile vertical stacked list */}
        <div className="mt-8 space-y-3 lg:hidden">
          {STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.num}
                className="flex items-center gap-3.5 rounded-2xl border border-violet-100 bg-white p-4 shadow-xs"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-violet-700 text-xs font-bold text-white">
                  {step.num}
                </span>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
                  <Icon size={17} />
                </span>
                <span className="text-sm font-semibold text-slate-800">{step.title}</span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
