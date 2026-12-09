import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FolderLock,
  Layers,
  MessageCircle,
  PenTool,
  Sparkles,
} from 'lucide-react';
import { easeOutCubic, lerp, scrollToSectionProgress, seg, useScrollScrub } from './useScrollScrub';
import { getPageTurnAmount, getReelTransitionStyle } from './FilmStageTransition';
import { AgreementPageSheet } from './AgreementPageSheet';

const OFFERINGS = [
  {
    num: '01',
    icon: Sparkles,
    badge: 'INK AI Assistant',
    title: 'Conversational Drafting, Scan & Risk Review',
    description:
      'Built exclusively on OpenAI’s Responses API (store: false). Draft contracts from natural prompts, dictate via voice, scan uploaded PDFs for hidden obligations, and surface missing clauses before signing.',
    points: ['OpenAI Responses API', 'Zero External Training Retention', 'Document Scan & Risk Alerts'],
  },
  {
    num: '02',
    icon: Layers,
    badge: 'Dynamic 94-Type Builder',
    title: '15 Handbook Categories + Custom Agreements',
    description:
      'Every agreement dynamically adapts its form fields, conditional clauses, repeatable party/property schedules, and IT Act First Schedule + state stamp-duty safeguards.',
    points: ['8 Deep Flagship Templates', 'Custom Clause Builder', 'Explicit [TO BE COMPLETED] Guards'],
  },
  {
    num: '03',
    icon: PenTool,
    badge: 'Verifiable eSign Engine',
    title: 'Electronic, Email OTP, Aadhaar & DSC Signing',
    description:
      'Place calibrated signature, date, and initial boxes across multi-page PDFs. Route sequentially or in parallel to Signers, Approvers, Viewers, and CC recipients.',
    points: ['Drawn & Typed Signatures', '6-Digit Email OTP 2FA', 'Aadhaar eSign & DSC Ready'],
  },
  {
    num: '04',
    icon: FolderLock,
    badge: 'Immutable S3 Vault',
    title: 'Encrypted Storage & SHA-256 Audit Certificates',
    description:
      'Every finalized contract and supporting annexure lives in tenant-isolated private S3 storage with chronological IP/timestamp audit logs and instant public verification.',
    points: ['Row-Level Tenant Isolation', 'SHA-256 Tamper Fingerprints', 'Completion Certificates'],
  },
  {
    num: '05',
    icon: MessageCircle,
    badge: 'Omnichannel & Team Ops',
    title: 'WhatsApp Dispatch, RBAC & GST Billing',
    description:
      'Send signing links and reminders over WhatsApp or Email, manage team roles cleanly, and scale with transparent monthly/annual plans and add-on document credits.',
    points: ['WhatsApp Signing Links', 'Department RBAC Controls', '18% GST Ready Invoicing'],
  },
];

interface FilmOfferingReelProps {
  onRegister: () => void;
  pinnedMode?: boolean;
  externalProgress?: number;
  externalTurnOut?: number;
  externalEnter?: number;
  onRequestLocalProgress?: (targetP: number) => void;
}

export const FilmOfferingReel: React.FC<FilmOfferingReelProps> = ({
  onRegister,
  pinnedMode = false,
  externalProgress,
  externalTurnOut,
  externalEnter,
  onRequestLocalProgress,
}) => {
  const { containerRef, progress: ownProgress } = useScrollScrub<HTMLElement>();
  const p = externalProgress ?? ownProgress;
  const activeIdx = Math.min(OFFERINGS.length - 1, Math.floor(p * OFFERINGS.length * 0.999));
  const current = OFFERINGS[activeIdx];
  const ActiveIcon = current.icon;
  const localT = easeOutCubic(seg(p, activeIdx / 5, (activeIdx + 0.7) / 5));
  const turn = getPageTurnAmount(p, { fadeInStart: true, fadeOutEnd: true });

  const sheetNode = (
          <AgreementPageSheet
            pageNumber="04"
            totalPages="06"
            articleLabel="ARTICLE III · SCHEDULE A — WHAT WE OFFER (ABOUT GSIGN)"
            turnOutAmount={externalTurnOut ?? turn.turnOutAmount}
            enterAmount={externalEnter ?? turn.enterAmount}
            pinnedBody={pinnedMode}
          >
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            {/* Left: Complete Product Explanation Index */}
            <div className="lg:col-span-5 space-y-5">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C86B82]/45 bg-[#F6D5DC]/60 dark:bg-[#4A2C33]/70 px-3.5 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#7A1E33] dark:text-[#E8A8B8]">
                  Chapter 03 · About &amp; What We Offer
                </span>
                <h2 className="mt-3 text-3xl sm:text-4xl font-extrabold tracking-tight text-[#2B1B1E] dark:text-[#F6D5DC]">
                  Everything Inside GSign.
                </h2>
                <p className="mt-2 text-xs sm:text-sm text-[#2B1B1E]/75 dark:text-[#F6D5DC]/75">
                  Scroll to inspect each pillar of the GSign product suite:
                </p>
              </div>

              <div className="space-y-2">
                {OFFERINGS.map((off, idx) => {
                  const isActive = idx === activeIdx;
                  return (
                    <button
                      key={off.num}
                      type="button"
                      onClick={() =>
                        onRequestLocalProgress
                          ? onRequestLocalProgress(idx / 5 + 0.04)
                          : scrollToSectionProgress(containerRef.current, idx / 5 + 0.04)
                      }
                      className={`w-full text-left flex items-center justify-between rounded-2xl border px-4 py-3 transition-all cursor-pointer ${
                        isActive
                          ? 'liquid-glass-dark border-[#9E3F55] dark:border-[#E8A8B8]/60 shadow-md scale-[1.01]'
                          : 'border-[#E8A8B8]/35 dark:border-[#C86B82]/20 bg-white/45 dark:bg-[#2B1B1E]/45 opacity-70 hover:opacity-100'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-xs font-bold text-[#9E3F55] dark:text-[#E8A8B8]">
                          {off.num}
                        </span>
                        <span className="text-xs sm:text-sm font-bold text-[#2B1B1E] dark:text-[#F6D5DC]">
                          {off.badge}
                        </span>
                      </div>
                      <ArrowRight
                        size={14}
                        className={`transition-transform ${isActive ? 'translate-x-0 text-[#9E3F55]' : '-translate-x-1 opacity-40'}`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Scroll-Scrubbed Offering Spotlight Stage */}
            <div className="lg:col-span-7">
              <div
                key={`offer-cut-${current.num}`}
                className="relative overflow-hidden rounded-3xl liquid-glass p-7 sm:p-9 shadow-2xl min-h-[380px] flex flex-col justify-between cut-whip-in"
              >
                <div className="relative z-10">
                  <div className="flex items-center gap-3">
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#C86B82] to-[#9E3F55] text-white shadow-md">
                      <ActiveIcon size={22} />
                    </span>
                    <div>
                      <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#9E3F55] dark:text-[#E8A8B8]">
                        Pillar {current.num} of 05 · {current.badge}
                      </span>
                      <h3 className="text-xl sm:text-2xl font-extrabold text-[#2B1B1E] dark:text-[#F6D5DC]">
                        {current.title}
                      </h3>
                    </div>
                  </div>

                  <p className="mt-5 text-sm sm:text-base leading-relaxed text-[#2B1B1E]/85 dark:text-[#F6D5DC]/85">
                    {current.description}
                  </p>

                  <div className="mt-6 flex flex-wrap gap-2">
                    {current.points.map((pt) => (
                      <span
                        key={pt}
                        className="inline-flex items-center gap-1.5 rounded-full bg-white/85 dark:bg-[#2B1B1E]/85 border border-[#E8A8B8]/55 dark:border-[#C86B82]/30 px-3.5 py-1.5 text-xs font-semibold text-[#7A1E33] dark:text-[#F6D5DC]"
                      >
                        <CheckCircle2 size={13} className="text-emerald-600" />
                        <span>{pt}</span>
                      </span>
                    ))}
                  </div>
                </div>

                <div className="relative z-10 mt-8 pt-4 border-t border-[#E8A8B8]/40 dark:border-[#C86B82]/25 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 text-xs font-mono font-bold text-[#7A1E33] dark:text-[#E8A8B8]">
                    <span>94 Types</span>
                    <span>·</span>
                    <span>15+1 Categories</span>
                    <span>·</span>
                    <span>SHA-256 Vault</span>
                  </div>
                  <button
                    type="button"
                    onClick={onRegister}
                    className="landing-cta-shine inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#C86B82] to-[#9E3F55] px-5 py-2 text-xs font-semibold text-white shadow-md cursor-pointer"
                  >
                    <span>Start Using {current.badge}</span>
                    <ArrowRight size={13} />
                  </button>
                </div>
              </div>
            </div>
          </div>
          </AgreementPageSheet>
  );

  if (pinnedMode) {
    return sheetNode;
  }

  return (
    <section
      id="about"
      ref={containerRef}
      className="relative lg:h-[320vh]"
    >
      <div className="lg:sticky lg:top-16 lg:h-[calc(100vh-4rem)] flex items-center py-8 lg:py-0 overflow-hidden">
        <div
          className="mx-auto w-full max-w-6xl"
          style={getReelTransitionStyle(p, { fadeInStart: true, fadeOutEnd: true })}
        >
          {sheetNode}
        </div>
      </div>
    </section>
  );
};
