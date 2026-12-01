import React from 'react';
import { ChevronRight } from 'lucide-react';

const STEPS = [
  {
    number: '1',
    title: 'Create or Upload',
    description: 'Start from a reusable template or upload your existing PDF document.',
  },
  {
    number: '2',
    title: 'Assign Recipients & Fields',
    description: 'Add signers and position signature, initials, date, and text fields.',
  },
  {
    number: '3',
    title: 'Verify & Sign',
    description: 'Recipients complete assigned fields and sign with supported verification.',
  },
  {
    number: '4',
    title: 'Download & Audit',
    description: 'Access the final signed PDF, completion certificate, and audit history.',
  },
];

export const LandingHowItWorks: React.FC = () => {
  return (
    <section id="how-it-works" className="py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="rounded-[30px] glass-app-shell p-8 sm:p-12">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <span className="inline-flex items-center rounded-full glass-panel px-3.5 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
              How It Works
            </span>
            <h2 className="mt-4 text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white">
              From Preparation to Signed PDF in Four Steps
            </h2>
          </div>

          <div className="grid gap-5 md:grid-cols-4">
            {STEPS.map((step, index) => (
              <div key={step.number} className="relative rounded-3xl glass-panel p-6 flex flex-col items-center text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl glass-btn-primary text-lg font-bold">
                  {step.number}
                </div>
                {index < STEPS.length - 1 && (
                  <ChevronRight
                    aria-hidden="true"
                    size={18}
                    className="hidden text-indigo-400 md:block md:absolute md:-right-3.5 md:top-10 z-10"
                  />
                )}
                <h3 className="mt-4 text-base font-bold text-slate-950 dark:text-white">{step.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{step.description}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
