import React from 'react';
import { ArrowRight, Check, CheckCircle2, FileText, Zap } from 'lucide-react';

interface LandingHeroProps {
  onRegister: () => void;
  onSignIn: () => void;
}

const PREVIEW_AGREEMENTS = [
  {
    title: 'Master Services Agreement',
    status: 'Completed',
    dotClass: 'bg-emerald-600',
    pillClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
  },
  {
    title: 'Mutual NDA — Partner Onboarding',
    status: 'Partially signed',
    dotClass: 'bg-brand-600',
    pillClass: 'bg-brand-50 text-brand-700 border-brand-200/80',
  },
  {
    title: 'Vendor Statement of Work',
    status: 'Sent',
    dotClass: 'bg-blue-500',
    pillClass: 'bg-blue-50 text-blue-700 border-blue-200/80',
  },
];

export const LandingHero: React.FC<LandingHeroProps> = ({ onRegister, onSignIn }) => {
  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-brand-50/70 via-[#FBFBFC] to-[#FBFBFC] py-16 sm:py-24">
      {/* Ambient radial blur orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-10 h-72 w-72 rounded-full bg-brand-500/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-28 right-10 h-64 w-64 rounded-full bg-indigo-500/10 blur-3xl"
      />

      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2">
        {/* Left Copy Column */}
        <div className="min-w-0 space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
            <Zap size={13} className="text-brand-600" />
            <span>Enterprise Agreement &amp; e-Signing Platform</span>
          </div>

          <h1 className="text-4xl font-extrabold tracking-tight text-slate-950 sm:text-5xl lg:text-6xl lg:leading-[1.05]">
            Sign Agreements{' '}
            <span className="bg-gradient-to-r from-brand-600 to-indigo-500 bg-clip-text text-transparent">
              Faster, Smarter
            </span>
          </h1>

          <p className="max-w-xl text-lg leading-7 text-slate-600">
            Create agreements from templates or uploaded PDFs, assign recipients and signing fields, collect verified electronic signatures, and track every document with complete audit trails.
          </p>

          <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
            <button
              type="button"
              onClick={onRegister}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-brand-600 px-5 text-sm font-medium text-white shadow-lg shadow-brand-600/20 transition-colors hover:bg-brand-700 sm:w-auto"
            >
              <span>Register Company</span>
              <ArrowRight size={16} />
            </button>
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex h-10 w-full items-center justify-center rounded-md border border-slate-200 bg-white px-5 text-sm font-medium text-slate-900 shadow-sm transition-colors hover:bg-slate-50 sm:w-auto"
            >
              Sign In
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs font-medium text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <Check size={14} className="text-emerald-600" />
              Original PDF overlay
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Check size={14} className="text-emerald-600" />
              Verified signing methods
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Check size={14} className="text-emerald-600" />
              Completion certificates &amp; audit trail
            </span>
          </div>
        </div>

        {/* Right Product Workspace Mockup */}
        <div className="relative min-w-0">
          <div className="rounded-xl border border-slate-200/90 bg-white p-1.5 shadow-2xl shadow-brand-600/10">
            <div className="rounded-lg bg-slate-50/70 p-4 sm:p-5">
              {/* Browser Chrome */}
              <div className="mb-4 flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                </div>
                <div className="flex-1 rounded-md border border-slate-200/80 bg-white px-3 py-1 text-[11px] font-medium text-slate-400">
                  gsign.in — Agreement Workspace Preview
                </div>
              </div>

              {/* 4-Column Status Strip */}
              <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-lg border border-slate-200/80 bg-white p-2.5">
                  <div className="text-[11px] text-slate-500">Templates</div>
                  <div className="mt-0.5 text-base font-bold text-slate-950">Reusable</div>
                </div>
                <div className="rounded-lg border border-slate-200/80 bg-white p-2.5">
                  <div className="text-[11px] text-slate-500">Completed</div>
                  <div className="mt-0.5 text-base font-bold text-emerald-600">Signed PDF</div>
                </div>
                <div className="rounded-lg border border-slate-200/80 bg-white p-2.5">
                  <div className="text-[11px] text-slate-500">Fields</div>
                  <div className="mt-0.5 text-base font-bold text-brand-600">7 Types</div>
                </div>
                <div className="rounded-lg border border-slate-200/80 bg-white p-2.5">
                  <div className="text-[11px] text-slate-500">History</div>
                  <div className="mt-0.5 text-base font-bold text-indigo-600">Audit Log</div>
                </div>
              </div>

              {/* Agreement Queue Card */}
              <div className="rounded-lg border border-slate-200/80 bg-white">
                <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5 text-xs font-medium text-slate-500">
                  <span>Agreement Workflow</span>
                  <span>Status</span>
                </div>
                <div className="divide-y divide-slate-100">
                  {PREVIEW_AGREEMENTS.map((item) => (
                    <div
                      key={item.title}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <FileText size={14} className="shrink-0 text-slate-400" />
                        <span className="truncate text-xs font-medium text-slate-800">
                          {item.title}
                        </span>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${item.pillClass}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${item.dotClass}`} />
                        {item.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Floating Status Pill */}
          <div className="absolute -bottom-4 right-2 flex items-center gap-2.5 rounded-full border border-slate-200 bg-white px-4 py-2 shadow-lg sm:-right-4">
            <CheckCircle2 size={18} className="text-emerald-600" />
            <div className="leading-tight">
              <div className="text-xs font-semibold text-slate-950">Signed &amp; Verified</div>
              <div className="text-[11px] text-slate-500">Certificate ready</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
