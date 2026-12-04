import React from 'react';
import { PenTool, Fingerprint, ShieldCheck, Users, Scale, Building2, GraduationCap, Landmark } from 'lucide-react';

const SIGNING_METHODS = [
  {
    icon: PenTool,
    title: 'Electronic Signature',
    subtitle: 'Draw, type or upload',
    tone: 'bg-violet-50 text-violet-700',
  },
  {
    icon: Fingerprint,
    title: 'Aadhaar eSign',
    subtitle: 'OTP based signing',
    tone: 'bg-amber-50 text-amber-600',
  },
  {
    icon: ShieldCheck,
    title: 'Digital Signature (DSC)',
    subtitle: 'Certificate-based',
    tone: 'bg-violet-50 text-violet-700',
  },
];

const SOLUTIONS = [
  { icon: Users, label: 'HR & Recruitment' },
  { icon: Scale, label: 'Legal Professionals' },
  { icon: Building2, label: 'Businesses & Startups' },
  { icon: GraduationCap, label: 'Education' },
  { icon: Landmark, label: 'Finance' },
];

export const LandingComparison: React.FC = () => {
  return (
    <section id="solutions" className="py-14 sm:py-16">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
          {/* Left: Signing Methods */}
          <div id="compare" className="lg:col-span-6">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-violet-700 dark:text-rose-300 text-center lg:text-left">
              SIGNING METHODS
            </p>
            <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight text-slate-950 dark:text-rose-50 text-center lg:text-left">
              Choose Your Way to Sign
            </h2>
            <div className="mt-5 grid gap-3 sm:grid-cols-3 lg:grid-cols-3">
              {SIGNING_METHODS.map(({ icon: Icon, title, subtitle, tone }) => (
                <div
                  key={title}
                  className="flex items-center gap-3 rounded-2xl liquid-glass p-4 sm:flex-col sm:text-center"
                >
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone} dark:bg-rose-950/70 dark:text-rose-300`}>
                    <Icon size={18} />
                  </span>
                  <div>
                    <h3 className="text-xs font-bold text-slate-950 dark:text-rose-50">{title}</h3>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-rose-200/75">{subtitle}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Solutions */}
          <div className="lg:col-span-6">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-violet-700 dark:text-rose-300 text-center lg:text-left">
              SOLUTIONS
            </p>
            <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight text-slate-950 dark:text-rose-50 text-center lg:text-left">
              Designed for Every Business
            </h2>
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
              {SOLUTIONS.map(({ icon: Icon, label }) => (
                <div
                  key={label}
                  className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/90 dark:border-rose-300/20 bg-[#fff5f8] dark:bg-[#2D1926] p-3.5 text-center shadow-xs transition-colors hover:border-violet-200 dark:hover:border-rose-300/40"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white dark:bg-rose-950/70 text-violet-700 dark:text-rose-300 shadow-xs">
                    <Icon size={17} />
                  </span>
                  <span className="mt-2 text-[11px] font-semibold leading-tight text-slate-800 dark:text-rose-100">{label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
