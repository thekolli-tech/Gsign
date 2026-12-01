import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  FileText,
  Lock,
  PenTool,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';

interface LandingHeroProps {
  onRegister: () => void;
  onSignIn: () => void;
}

type PreviewTab = 'workspace' | 'ai' | 'signing';

const PREVIEW_AGREEMENTS = [
  {
    title: 'Master Services Agreement',
    party: 'Genemax Enterprise',
    status: 'Completed',
    dotClass: 'bg-emerald-500',
    pillClass: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20',
  },
  {
    title: 'Mutual NDA — Partner Onboarding',
    party: 'Apex Cloud Systems',
    status: 'Partially signed',
    dotClass: 'bg-indigo-500',
    pillClass: 'bg-indigo-500/10 text-indigo-700 border-indigo-500/20',
  },
  {
    title: 'Employment Offer — Senior Engineer',
    party: 'Anand Kumar',
    status: 'Awaiting OTP',
    dotClass: 'bg-amber-500',
    pillClass: 'bg-amber-500/10 text-amber-700 border-amber-500/20',
  },
];

export const LandingHero: React.FC<LandingHeroProps> = ({ onRegister, onSignIn }) => {
  const [activeTab, setActiveTab] = useState<PreviewTab>('workspace');

  return (
    <section className="relative overflow-hidden pt-12 pb-16 sm:pt-16 sm:pb-24">
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          {/* Left Editorial Copy (6 cols) */}
          <div className="lg:col-span-6 min-w-0 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full glass-panel px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                <Zap size={12} />
              </span>
              <span>Liquid Glass Enterprise Agreement Platform</span>
            </div>

            <h1 className="text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white sm:text-5xl lg:text-[3.35rem] lg:leading-[1.06]">
              Sign Agreements{' '}
              <span className="bg-gradient-to-r from-[#5b6ef5] via-[#7c5dfa] to-[#38bdf8] bg-clip-text text-transparent">
                Faster, Smarter, Verified
              </span>
            </h1>

            <p className="max-w-xl text-base sm:text-lg leading-relaxed text-slate-600 dark:text-slate-300">
              Draft contracts with GSIGN AI, overlay signatures onto original multi-page PDFs, verify signers with Email OTP or WebAuthn biometrics, and ship tamper-evident completion certificates.
            </p>

            <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
              <button
                type="button"
                onClick={onRegister}
                className="glass-btn-primary h-12 w-full rounded-full px-7 text-sm sm:w-auto"
              >
                <span>Start Your Workspace</span>
                <ArrowRight size={16} />
              </button>
              <button
                type="button"
                onClick={onSignIn}
                className="glass-btn-secondary h-12 w-full rounded-full px-7 text-sm sm:w-auto"
              >
                Sign In to Workspace
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs font-medium text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <Check size={14} className="text-emerald-600" />
                Original PDF overlay
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check size={14} className="text-emerald-600" />
                5-language Gemini AI
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check size={14} className="text-emerald-600" />
                Audit trail &amp; SHA-256 seal
              </span>
            </div>
          </div>

          {/* Right Interactive God-Mode Showcase (6 cols) */}
          <div className="lg:col-span-6 relative min-w-0">
            <div className="rounded-[28px] glass-app-shell p-3 sm:p-4">
              {/* Interactive Tab Switcher */}
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-400/90" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400/90" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/90" />
                </div>

                <div className="inline-flex items-center gap-1 rounded-full glass-surface-subtle p-1 text-[11px] font-medium">
                  {(
                    [
                      { id: 'workspace', label: 'Workspace' },
                      { id: 'ai', label: 'GSIGN AI' },
                      { id: 'signing', label: 'Signing Portal' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`px-3 py-1 rounded-full transition-all cursor-pointer ${
                        activeTab === tab.id
                          ? 'glass-nav-active text-slate-900 dark:text-white'
                          : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Tab 1: Workspace Overview */}
              {activeTab === 'workspace' && (
                <div className="space-y-3 glass-page-enter">
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="rounded-2xl glass-panel p-3">
                      <div className="text-[10px] text-slate-500">Completion Rate</div>
                      <div className="mt-1 text-lg font-bold text-slate-950 dark:text-white tabular-nums">94%</div>
                      <div className="mt-2 h-1 w-full rounded-full bg-slate-200/60 overflow-hidden">
                        <div className="h-full w-4/5 rounded-full bg-gradient-to-r from-[#86e3ec] to-[#a5b4fc]" />
                      </div>
                    </div>
                    <div className="rounded-2xl glass-panel p-3">
                      <div className="text-[10px] text-slate-500">Signing Fields</div>
                      <div className="mt-1 text-lg font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">7 Types</div>
                      <div className="mt-2 h-1 w-full rounded-full bg-slate-200/60 overflow-hidden">
                        <div className="h-full w-3/4 rounded-full bg-gradient-to-r from-[#a5b4fc] to-[#c4b5fd]" />
                      </div>
                    </div>
                    <div className="rounded-2xl glass-panel p-3">
                      <div className="text-[10px] text-slate-500">Verification</div>
                      <div className="mt-1 text-lg font-bold text-emerald-600 dark:text-emerald-400">SHA-256</div>
                      <div className="mt-2 h-1 w-full rounded-full bg-slate-200/60 overflow-hidden">
                        <div className="h-full w-full rounded-full bg-gradient-to-r from-[#fde68a] to-[#86efac]" />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl glass-panel overflow-hidden">
                    <div className="flex items-center justify-between border-b border-slate-200/50 dark:border-white/10 px-4 py-2.5 text-[11px] font-semibold text-slate-500">
                      <span>Live Agreement Pipeline</span>
                      <span>Status</span>
                    </div>
                    <div className="divide-y divide-slate-200/40 dark:divide-white/5">
                      {PREVIEW_AGREEMENTS.map((item) => (
                        <div key={item.title} className="flex items-center justify-between gap-3 px-4 py-2.5">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <FileText size={14} className="shrink-0 text-indigo-500" />
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                                {item.title}
                              </div>
                              <div className="truncate text-[10px] text-slate-400">{item.party}</div>
                            </div>
                          </div>
                          <span
                            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${item.pillClass}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${item.dotClass}`} />
                            {item.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 2: GSIGN AI Assistant */}
              {activeTab === 'ai' && (
                <div className="rounded-2xl glass-panel p-4 space-y-3 glass-page-enter">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="h-7 w-7 rounded-xl bg-indigo-500/15 text-indigo-600 flex items-center justify-center">
                        <Sparkles size={14} />
                      </span>
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">GSIGN AI Assistant</div>
                        <div className="text-[10px] text-slate-400">English · తెలుగు · हिन्दी · தமிழ் · ಕನ್ನಡ</div>
                      </div>
                    </div>
                    <span className="glass-ai-pill px-2.5 py-0.5 text-[10px]">Gemini Powered</span>
                  </div>

                  <div className="rounded-xl glass-surface-subtle p-3 text-xs text-slate-700 dark:text-slate-200 space-y-2">
                    <div className="font-semibold text-indigo-700 dark:text-indigo-300">
                      Interactive Offer Letter Form Ready
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div className="rounded-lg bg-white/80 dark:bg-slate-900/70 px-2.5 py-1.5 border border-white/80">
                        <span className="text-slate-400 block text-[9px]">Candidate</span>
                        <span className="font-medium text-slate-800 dark:text-slate-100">Priya Sharma</span>
                      </div>
                      <div className="rounded-lg bg-white/80 dark:bg-slate-900/70 px-2.5 py-1.5 border border-white/80">
                        <span className="text-slate-400 block text-[9px]">Compensation</span>
                        <span className="font-medium text-slate-800 dark:text-slate-100">₹1,20,000 / mo</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[10px] text-slate-500">Human confirmation required before sending</span>
                      <span className="px-2.5 py-1 rounded-full bg-indigo-600 text-white text-[10px] font-semibold">
                        Create Draft →
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 3: Signing Portal */}
              {activeTab === 'signing' && (
                <div className="rounded-2xl glass-panel p-4 space-y-3 glass-page-enter">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                      <Lock size={13} className="text-emerald-600" />
                      <span>Verified Signatory Portal</span>
                    </div>
                    <span className="rounded-full bg-emerald-500/10 text-emerald-700 border border-emerald-500/20 px-2.5 py-0.5 text-[10px] font-semibold">
                      Email OTP Verified
                    </span>
                  </div>

                  <div className="rounded-xl bg-white/90 dark:bg-slate-900/70 border border-white/90 p-3.5 space-y-2.5">
                    <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                      Electronic Signature &amp; Consent
                    </div>
                    <div className="h-14 rounded-xl border border-dashed border-indigo-300/80 bg-indigo-50/40 dark:bg-indigo-950/20 flex items-center justify-center gap-2 text-xs text-indigo-600 dark:text-indigo-300 italic font-medium">
                      <PenTool size={14} />
                      <span>Signed cleanly with drawn or biometric verification</span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <ShieldCheck size={12} className="text-emerald-600" />
                        Certificate &amp; audit trail generated automatically
                      </span>
                      <span className="font-semibold text-indigo-600">Complete →</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Floating Trust Pill */}
            <div className="mt-3 sm:mt-0 sm:absolute sm:-bottom-4 sm:-right-3 inline-flex items-center gap-2.5 rounded-full glass-panel-elevated px-4 py-2">
              <CheckCircle2 size={18} className="text-emerald-600" />
              <div className="leading-tight">
                <div className="text-xs font-bold text-slate-950 dark:text-white">Tamper-Evident PDF</div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">Audit certificate included</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
