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
    <section id="how-it-works" className="border-t border-slate-200/80 bg-slate-100/60 py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto mb-14 max-w-2xl text-center">
          <span className="inline-flex items-center rounded-full border border-slate-200/80 bg-white px-3 py-1 text-xs font-medium text-slate-700">
            How It Works
          </span>
          <h2 className="mt-4 text-3xl font-bold tracking-tight text-slate-950">
            From Preparation to Signed PDF in Four Steps
          </h2>
        </div>

        <div className="grid gap-8 md:grid-cols-4">
          {STEPS.map((step, index) => (
            <div key={step.number} className="relative flex flex-col items-center text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-600 text-xl font-bold text-white shadow-md shadow-brand-600/20">
                {step.number}
              </div>
              {index < STEPS.length - 1 && (
                <ChevronRight
                  aria-hidden="true"
                  size={20}
                  className="hidden text-slate-400 md:block md:absolute md:-right-5 md:top-5"
                />
              )}
              <h3 className="mt-5 text-lg font-semibold text-slate-950">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-500">{step.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
