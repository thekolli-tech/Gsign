import React, { useState } from 'react';
import {
  Sparkles,
  Layers,
  PenTool,
  FolderLock,
  MessageCircle,
  ShieldCheck,
  CheckCircle2,
  FileCheck2,
  ScanText,
  ArrowRight,
} from 'lucide-react';
import { SpotlightTiltCard } from '../MotionPrimitives';
import { useScrollReveal } from '../useScrollReveal';

const PRODUCT_PILLARS = [
  {
    icon: Sparkles,
    badge: 'INK AI Assistant',
    title: 'Conversational Legal Drafting & Risk Review',
    description:
      'Powered by OpenAI’s Responses API with zero external training retention. Chat or dictate requirements to draft agreements, scan uploaded PDFs for missing clauses, and review counterparty risks without leaving GSIGN.',
    highlights: ['OpenAI Responses API', 'PDF & Scan Extraction', 'Zero Hallucinated Facts'],
    span: 'lg:col-span-7',
  },
  {
    icon: Layers,
    badge: 'Dynamic Builder',
    title: '94 Agreement Types Across 15 Categories + Custom',
    description:
      'Every agreement type dynamically renders its own conditional fields, repeatable party/property schedules, IT Act First Schedule e-sign checks, and state-specific stamp-duty guidance.',
    highlights: ['15 Handbook Categories', 'Custom Clause Builder', 'IT Act Safeguards'],
    span: 'lg:col-span-5',
  },
  {
    icon: PenTool,
    badge: 'Verifiable Signing',
    title: 'Electronic, OTP, Aadhaar & DSC Signing',
    description:
      'Route agreements sequentially or in parallel to Signers, Approvers, Viewers, and CC recipients. Capture drawn signatures, Email OTP 2FA, or Aadhaar/DSC verification with calibrated multi-page PDF placement.',
    highlights: ['Sequential & Parallel Routing', 'Email OTP 2FA', 'Multi-Page Field Placement'],
    span: 'lg:col-span-4',
  },
  {
    icon: FolderLock,
    badge: 'Encrypted Vault',
    title: 'Private S3 Storage & SHA-256 Audit Certificates',
    description:
      'Every signed document and supporting annexure is stored in tenant-isolated private S3 storage with cryptographic SHA-256 verification and chronological IP/timestamp audit trails.',
    highlights: ['Tenant RLS Isolation', 'SHA-256 Verification', 'Completion Certificates'],
    span: 'lg:col-span-4',
  },
  {
    icon: MessageCircle,
    badge: 'Omnichannel Ops',
    title: 'WhatsApp Dispatch, Team RBAC & GST Billing',
    description:
      'Send signing invitations and reminders via Email or WhatsApp, enforce role-based access control across departments, and scale smoothly with transparent monthly/annual plans and add-on credits.',
    highlights: ['WhatsApp Integration', 'Team Roles & RBAC', '18% GST Invoicing'],
    span: 'lg:col-span-4',
  },
];

const ARCHITECTURE_STAGES = [
  {
    id: 'draft',
    label: '1. Draft with INK',
    headline: 'From Plain Prompt to Structured Legal Clauses',
    detail:
      'Instead of copying outdated templates, describe your scenario to INK or select from 94 dynamic types. GSIGN maps party capacities, commercial terms, conditional clauses, and explicit [TO BE COMPLETED] placeholders so nothing is ever silently invented.',
    bullets: [
      '8 flagship deep templates (NDA, Employment, Offer, Appointment, SaaS, DPA, Partnership, Shareholders)',
      'Custom Agreement mode for bespoke contracts & revenue-split terms',
      'Subscription-aware AI quotas cleanly enforced per billing cycle',
    ],
  },
  {
    id: 'safeguard',
    label: '2. Safeguard & Structure',
    headline: 'Built-In Indian & Cross-Border Legal Checks',
    detail:
      'GSIGN automatically surfaces IT Act, 2000 First Schedule exclusions (such as property conveyances or wills requiring physical registration), state stamp-duty reminders, and DPDP Act, 2023 obligations before dispatch.',
    bullets: [
      'Automatic e-sign eligibility classification (Eligible / Conditional / Excluded)',
      'Private supporting annexure checklist uploads (max 10 MB, SHA-256 hashed)',
      'Jurisdiction-specific legal review disclaimers—never false compliance claims',
    ],
  },
  {
    id: 'sign',
    label: '3. Route & Verify',
    headline: 'Frictionless Multi-Party Signing on Any Device',
    detail:
      'Prepare signature, date, initials, and text fields directly on your generated agreement or uploaded PDF. Recipients verify identity via Email OTP or Aadhaar eSign and sign smoothly in a dedicated mobile-ready portal.',
    bullets: [
      'Sequential (Step 1 → Step 2) or Parallel signing workflows',
      'Live recipient progress tracking, nudges, and decline/modification logs',
      'No account creation required for external signers',
    ],
  },
  {
    id: 'seal',
    label: '4. Seal & Verify',
    headline: 'Immutable Audit Trail & Public Document Verification',
    detail:
      'Once all parties sign, GSIGN seals the final PDF with an embedded SHA-256 fingerprint, IP addresses, user agents, and timestamps—ready for instant verification by auditors, banks, or regulators.',
    bullets: [
      'One-click completion certificate download alongside signed PDF',
      'Instant tamper verification via GSIGN Document Verifier',
      'Long-term encrypted S3 archival with strict Row-Level Security (RLS)',
    ],
  },
];

export const GsAboutSection: React.FC<{ onRegister: () => void }> = ({ onRegister }) => {
  const { ref, visible } = useScrollReveal<HTMLElement>(0.08);
  const [stageIdx, setStageIdx] = useState(0);
  const activeStage = ARCHITECTURE_STAGES[stageIdx];

  return (
    <section
      ref={ref}
      id="about"
      className="relative py-18 sm:py-24 border-b border-[#E8A8B8]/40 dark:border-[#C86B82]/20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* Section Intro */}
        <div className={`mx-auto max-w-3xl text-center landing-reveal ${visible ? 'is-visible' : ''}`}>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C86B82]/45 bg-[#F6D5DC]/60 dark:bg-[#4A2C33]/70 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-[#7A1E33] dark:text-[#E8A8B8]">
            <FileCheck2 size={12} />
            <span>About GSign</span>
          </span>
          <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#2B1B1E] dark:text-[#F6D5DC] sm:text-4xl">
            What Is GSign? The Complete Lifecycle of Modern Agreements.
          </h2>
          <p className="mt-3.5 text-sm sm:text-base leading-relaxed text-[#2B1B1E]/80 dark:text-[#F6D5DC]/80">
            Most businesses draft contracts in scattered word processors, email PDFs back and forth, chase signatures over chat, and lose track of signed copies.{' '}
            <strong className="font-semibold text-[#7A1E33] dark:text-[#E8A8B8]">GSign</strong> replaces that entire fragmented chain with one intelligent, legally structured, and cryptographically verifiable workspace.
          </p>
        </div>

        {/* 5-Tile Liquid Glass Product Bento */}
        <div className="mt-12 grid gap-5 lg:grid-cols-12">
          {PRODUCT_PILLARS.map((pillar, idx) => {
            const Icon = pillar.icon;
            return (
              <SpotlightTiltCard
                key={pillar.badge}
                maxTilt={4}
                style={{ transitionDelay: `${idx * 75}ms` }}
                className={`group rounded-3xl liquid-glass p-6 flex flex-col justify-between landing-reveal ${visible ? 'is-visible' : ''} ${pillar.span}`}
              >
                <div className="relative z-10">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F6D5DC] dark:bg-[#4A2C33] px-3 py-1 text-[11px] font-bold text-[#7A1E33] dark:text-[#E8A8B8]">
                      <Icon size={13} />
                      <span>{pillar.badge}</span>
                    </span>
                  </div>
                  <h3 className="mt-4 text-lg font-extrabold text-[#2B1B1E] dark:text-[#F6D5DC]">
                    {pillar.title}
                  </h3>
                  <p className="mt-2 text-xs sm:text-sm leading-relaxed text-[#2B1B1E]/80 dark:text-[#F6D5DC]/80">
                    {pillar.description}
                  </p>
                </div>

                <div className="relative z-10 mt-5 flex flex-wrap gap-1.5 pt-4 border-t border-[#E8A8B8]/40 dark:border-[#C86B82]/20">
                  {pillar.highlights.map((h) => (
                    <span
                      key={h}
                      className="inline-flex items-center gap-1 rounded-full bg-white/75 dark:bg-[#2B1B1E]/75 border border-[#E8A8B8]/55 dark:border-[#C86B82]/30 px-2.5 py-0.5 text-[10px] font-semibold text-[#7A1E33] dark:text-[#F6D5DC]"
                    >
                      <CheckCircle2 size={10} className="text-emerald-600" />
                      {h}
                    </span>
                  ))}
                </div>
              </SpotlightTiltCard>
            );
          })}
        </div>

        {/* Interactive End-to-End Architecture Walkthrough */}
        <div className={`mt-10 rounded-3xl liquid-glass-dark p-6 sm:p-8 shadow-xl landing-reveal ${visible ? 'is-visible' : ''}`}>
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E8A8B8]/40 dark:border-[#C86B82]/25 pb-5">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#9E3F55] dark:text-[#E8A8B8]">
                Inside the Platform
              </span>
              <h3 className="mt-1 text-xl font-extrabold text-[#2B1B1E] dark:text-[#F6D5DC]">
                Explore Every Layer of GSign
              </h3>
            </div>
            <div className="flex flex-wrap gap-2">
              {ARCHITECTURE_STAGES.map((st, idx) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStageIdx(idx)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                    idx === stageIdx
                      ? 'bg-gradient-to-r from-[#C86B82] to-[#9E3F55] text-white shadow-md'
                      : 'bg-white/75 dark:bg-[#2B1B1E]/70 text-[#2B1B1E] dark:text-[#F6D5DC] border border-[#E8A8B8]/60 dark:border-[#C86B82]/30 hover:bg-white'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7 space-y-3">
              <h4 className="text-xl font-extrabold text-[#2B1B1E] dark:text-[#F6D5DC]">
                {activeStage.headline}
              </h4>
              <p className="text-sm leading-relaxed text-[#2B1B1E]/85 dark:text-[#F6D5DC]/85">
                {activeStage.detail}
              </p>
              <ul className="space-y-2 pt-2">
                {activeStage.bullets.map((b) => (
                  <li key={b} className="flex items-start gap-2.5 text-xs sm:text-sm text-[#2B1B1E]/85 dark:text-[#F6D5DC]/85">
                    <ShieldCheck size={16} className="mt-0.5 shrink-0 text-[#9E3F55] dark:text-[#E8A8B8]" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-[#C86B82]/40 bg-white/80 dark:bg-[#2B1B1E]/80 p-5 space-y-3.5 shadow-inner">
                <div className="flex items-center justify-between text-xs font-bold text-[#7A1E33] dark:text-[#E8A8B8]">
                  <span className="inline-flex items-center gap-1.5">
                    <ScanText size={14} />
                    <span>Platform Guarantees</span>
                  </span>
                  <span>Production Verified</span>
                </div>
                <div className="grid grid-cols-2 gap-2.5 text-center">
                  {[
                    { val: '94', lbl: 'Document Types' },
                    { val: '15+1', lbl: 'Categories & Custom' },
                    { val: '2FA', lbl: 'OTP & Aadhaar eSign' },
                    { val: 'SHA-256', lbl: 'Vault Integrity' },
                  ].map((stat) => (
                    <div
                      key={stat.lbl}
                      className="rounded-xl bg-[#FDF5F7] dark:bg-[#3B2429]/80 border border-[#E8A8B8]/50 dark:border-[#C86B82]/25 p-3"
                    >
                      <div className="text-lg font-extrabold text-[#9E3F55] dark:text-[#F6D5DC]">
                        {stat.val}
                      </div>
                      <div className="text-[11px] font-medium text-[#2B1B1E]/75 dark:text-[#F6D5DC]/75">
                        {stat.lbl}
                      </div>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={onRegister}
                  className="landing-cta-shine w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C86B82] to-[#9E3F55] py-2.5 text-xs font-semibold text-white shadow-md cursor-pointer"
                >
                  <span>Try GSign Free Today</span>
                  <ArrowRight size={13} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
