import React, { useState } from 'react';
import {
  AlertTriangle,
  Clock,
  FileWarning,
  FolderSearch,
  CheckCircle2,
  Mail,
  MessageSquare,
  Building2,
  ArrowRight,
  Sparkles,
  PhoneCall,
} from 'lucide-react';
import { SpotlightTiltCard } from '../MotionPrimitives';
import { useScrollReveal } from '../useScrollReveal';

const PAIN_POINTS = [
  {
    icon: FileWarning,
    num: '01',
    problem: 'Copy-Pasted Word Templates',
    pain: 'Teams reuse outdated DOCX files from old folders, leaving wrong party names, stale amounts, or conflicting clauses inside active contracts.',
    cost: 'Hours wasted per draft & silent legal exposure',
    fix: 'INK AI + 94 dynamic handbook schemas map every field into structured clauses & mark missing items explicitly.',
  },
  {
    icon: Clock,
    num: '02',
    problem: 'Endless Email & Print-Scan Chasing',
    pain: 'Printing, wet-signing, scanning blurry pages, and emailing attachments back and forth stalls hiring, vendor onboarding, and sales closures for days.',
    cost: '3–7 day turnaround delays & dropped deals',
    fix: 'One-click Email OTP, drawn eSign, Aadhaar eSign & WhatsApp dispatch with automated sequential or parallel routing.',
  },
  {
    icon: AlertTriangle,
    num: '03',
    problem: 'Compliance & Stamp-Duty Blindspots',
    pain: 'Most tools let users e-sign documents excluded under the IT Act First Schedule or skip state stamp-duty and DPDP 2023 safeguards.',
    cost: 'Unenforceable instruments & audit failures',
    fix: 'Built-in IT Act First Schedule classification, state stamp-duty reminders & jurisdiction-specific legal review notices.',
  },
  {
    icon: FolderSearch,
    num: '04',
    problem: 'Lost PDFs & Zero Tamper Proof',
    pain: 'Final signed agreements sit scattered across personal inboxes and local drives with no cryptographic proof of who signed, when, or from where.',
    cost: 'No verifiable audit trail during disputes or diligence',
    fix: 'Private tenant-isolated S3 vault with SHA-256 document hashing and instant IP/timestamp completion certificates.',
  },
];

export const GsProblemChapter: React.FC<{ onSeeSolution: () => void }> = ({ onSeeSolution }) => {
  const { ref, visible } = useScrollReveal<HTMLElement>(0.1);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [viewMode, setViewMode] = useState<'problem' | 'solved'>('problem');
  const active = PAIN_POINTS[selectedIdx];

  return (
    <section
      ref={ref}
      id="problem"
      className="relative py-16 sm:py-22 border-b border-[#E8A8B8]/40 dark:border-[#C86B82]/20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className={`mx-auto max-w-3xl text-center landing-reveal ${visible ? 'is-visible' : ''}`}>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/40 bg-rose-500/10 px-3.5 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#9E3F55] dark:text-[#E8A8B8]">
            Chapter 01 · What Is the Problem?
          </span>
          <h2 className="mt-3 text-3xl sm:text-4xl font-extrabold tracking-tight text-[#2B1B1E] dark:text-[#F6D5DC]">
            Regular Agreements Are Slow, Fragmented &amp; Risk-Prone.
          </h2>
          <p className="mt-3 text-sm sm:text-base leading-relaxed text-[#2B1B1E]/80 dark:text-[#F6D5DC]/80">
            Every day, businesses lose deals and expose themselves to legal risk because drafting, reviewing, signing, and storing agreements live in four disconnected tools.
          </p>
        </div>

        {/* Interactive Problem -> Solution Toggle */}
        <div className="mt-8 flex justify-center">
          <div className="inline-flex rounded-full liquid-glass p-1 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('problem')}
              className={`rounded-full px-4 py-1.5 font-semibold transition-all cursor-pointer ${
                viewMode === 'problem'
                  ? 'bg-[#9E3F55] text-white shadow-sm'
                  : 'text-[#2B1B1E]/75 dark:text-[#F6D5DC]/75'
              }`}
            >
              Without GSign (The Problem)
            </button>
            <button
              type="button"
              onClick={() => setViewMode('solved')}
              className={`rounded-full px-4 py-1.5 font-semibold transition-all cursor-pointer ${
                viewMode === 'solved'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-[#2B1B1E]/75 dark:text-[#F6D5DC]/75'
              }`}
            >
              With GSign (Solved)
            </button>
          </div>
        </div>

        <div className="mt-8 grid gap-5 lg:grid-cols-12 lg:items-stretch">
          {/* Left 4 Problem Cards */}
          <div className="lg:col-span-7 grid gap-4 sm:grid-cols-2">
            {PAIN_POINTS.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === selectedIdx;
              return (
                <button
                  key={item.num}
                  type="button"
                  onClick={() => setSelectedIdx(idx)}
                  style={{ transitionDelay: `${idx * 70}ms` }}
                  className={`text-left rounded-2xl p-5 border transition-all duration-300 cursor-pointer landing-reveal ${visible ? 'is-visible' : ''} ${
                    isSelected
                      ? 'liquid-glass-dark border-[#9E3F55] dark:border-[#E8A8B8]/60 shadow-lg scale-[1.01]'
                      : 'liquid-glass hover:-translate-y-0.5'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                        viewMode === 'solved'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-500/15 text-[#9E3F55] dark:text-[#E8A8B8]'
                      }`}
                    >
                      {viewMode === 'solved' ? <CheckCircle2 size={19} /> : <Icon size={19} />}
                    </span>
                    <span className="font-mono text-xs font-bold text-[#9E3F55]/70 dark:text-[#E8A8B8]/70">
                      {item.num}
                    </span>
                  </div>
                  <h3 className="mt-3.5 text-sm font-bold text-[#2B1B1E] dark:text-[#F6D5DC]">
                    {item.problem}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#2B1B1E]/75 dark:text-[#F6D5DC]/75">
                    {viewMode === 'solved' ? item.fix : item.pain}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Right Spotlight Comparison Card */}
          <SpotlightTiltCard
            maxTilt={4}
            className="lg:col-span-5 rounded-3xl liquid-glass-dark p-6 flex flex-col justify-between shadow-xl"
          >
            <div className="relative z-10 space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#9E3F55] dark:text-[#E8A8B8]">
                  Pain Point {active.num} Breakdown
                </span>
                <span className="rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[10px] font-bold text-[#9E3F55] dark:text-[#E8A8B8]">
                  Impact Analysis
                </span>
              </div>

              <h3 className="text-xl font-extrabold text-[#2B1B1E] dark:text-[#F6D5DC]">
                {active.problem}
              </h3>

              <div className="rounded-2xl border border-rose-400/35 bg-rose-500/10 p-4 space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                  The Regular Workflow Bottleneck
                </div>
                <p className="text-xs leading-relaxed text-[#2B1B1E]/85 dark:text-[#F6D5DC]/85">
                  {active.pain}
                </p>
                <div className="pt-1 font-mono text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                  Cost: {active.cost}
                </div>
              </div>

              <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  How GSign Eliminates It
                </div>
                <p className="text-xs leading-relaxed text-[#2B1B1E]/85 dark:text-[#F6D5DC]/85">
                  {active.fix}
                </p>
              </div>
            </div>

            <div className="relative z-10 mt-6 pt-4 border-t border-[#E8A8B8]/40 dark:border-[#C86B82]/20 flex items-center justify-between">
              <span className="text-xs font-medium text-[#2B1B1E]/75 dark:text-[#F6D5DC]/75">
                Next: See the full solution
              </span>
              <button
                type="button"
                onClick={onSeeSolution}
                className="landing-cta-shine inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#C86B82] to-[#9E3F55] px-4 py-2 text-xs font-semibold text-white shadow-md cursor-pointer"
              >
                <span>Explore Solution</span>
                <ArrowRight size={13} />
              </button>
            </div>
          </SpotlightTiltCard>
        </div>
      </div>
    </section>
  );
};

interface GsConnectChapterProps {
  onRegister: () => void;
  onContactSales: () => void;
  onSignIn: () => void;
}

export const GsConnectChapter: React.FC<GsConnectChapterProps> = ({
  onRegister,
  onContactSales,
  onSignIn,
}) => {
  const { ref, visible } = useScrollReveal<HTMLElement>(0.12);

  return (
    <section
      ref={ref}
      id="connect"
      className="relative py-18 sm:py-24 border-t border-[#E8A8B8]/40 dark:border-[#C86B82]/20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className={`mx-auto max-w-3xl text-center landing-reveal ${visible ? 'is-visible' : ''}`}>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C86B82]/45 bg-[#F6D5DC]/60 dark:bg-[#4A2C33]/70 px-3.5 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#7A1E33] dark:text-[#E8A8B8]">
            Chapter 05 · How to Connect With Us
          </span>
          <h2 className="mt-3 text-3xl sm:text-4xl font-extrabold tracking-tight text-[#2B1B1E] dark:text-[#F6D5DC]">
            Start Self-Serve in 60 Seconds or Talk to Our Team.
          </h2>
          <p className="mt-3 text-sm sm:text-base text-[#2B1B1E]/80 dark:text-[#F6D5DC]/80">
            Whether you are signing your first NDA or rolling out enterprise compliance workflows across departments, connecting with GSign is effortless.
          </p>
        </div>

        <div className="mt-10 grid gap-5 lg:grid-cols-3">
          <SpotlightTiltCard maxTilt={4} className="rounded-3xl liquid-glass p-6 flex flex-col justify-between">
            <div className="relative z-10">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F6D5DC] dark:bg-[#4A2C33] text-[#7A1E33] dark:text-[#E8A8B8]">
                <Sparkles size={20} />
              </span>
              <h3 className="mt-4 text-lg font-extrabold text-[#2B1B1E] dark:text-[#F6D5DC]">
                Launch Free Workspace
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#2B1B1E]/80 dark:text-[#F6D5DC]/80">
                Create your organization account, try INK AI drafting, and test the 94-type Dynamic Agreement Builder immediately.
              </p>
            </div>
            <button
              type="button"
              onClick={onRegister}
              className="relative z-10 mt-6 landing-cta-shine inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C86B82] to-[#9E3F55] py-2.5 text-xs font-semibold text-white shadow-md cursor-pointer"
            >
              <span>Create Account</span>
              <ArrowRight size={13} />
            </button>
          </SpotlightTiltCard>

          <SpotlightTiltCard maxTilt={4} className="rounded-3xl liquid-glass-dark p-6 flex flex-col justify-between">
            <div className="relative z-10">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/85 dark:bg-[#2B1B1E]/85 text-[#7A1E33] dark:text-[#E8A8B8]">
                <Building2 size={20} />
              </span>
              <h3 className="mt-4 text-lg font-extrabold text-[#2B1B1E] dark:text-[#F6D5DC]">
                Book a Live Demo &amp; Enterprise Setup
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#2B1B1E]/80 dark:text-[#F6D5DC]/80">
                Need custom volume pricing, dedicated onboarding, Aadhaar eSign configuration, or Complete AI (300+ docs/mo)? Message our team directly.
              </p>
            </div>
            <button
              type="button"
              onClick={onContactSales}
              className="relative z-10 mt-6 inline-flex items-center justify-center gap-2 rounded-xl border border-[#9E3F55]/50 bg-white/85 dark:bg-[#2B1B1E]/85 py-2.5 text-xs font-semibold text-[#7A1E33] dark:text-[#F6D5DC] hover:bg-white dark:hover:bg-[#4A2C33] cursor-pointer"
            >
              <PhoneCall size={13} />
              <span>Contact Sales Team</span>
            </button>
          </SpotlightTiltCard>

          <SpotlightTiltCard maxTilt={4} className="rounded-3xl liquid-glass p-6 flex flex-col justify-between">
            <div className="relative z-10 space-y-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F6D5DC] dark:bg-[#4A2C33] text-[#7A1E33] dark:text-[#E8A8B8]">
                <MessageSquare size={20} />
              </span>
              <h3 className="text-lg font-extrabold text-[#2B1B1E] dark:text-[#F6D5DC]">
                Direct Channels &amp; Existing Users
              </h3>
              <div className="space-y-2 text-xs text-[#2B1B1E]/85 dark:text-[#F6D5DC]/85">
                <a
                  href="mailto:support@gsign.in"
                  className="flex items-center gap-2 hover:text-[#9E3F55] dark:hover:text-[#E8A8B8]"
                >
                  <Mail size={14} className="text-[#9E3F55] dark:text-[#E8A8B8]" />
                  <span>support@gsign.in</span>
                </a>
                <div className="text-[11px] text-[#2B1B1E]/70 dark:text-[#F6D5DC]/70">
                  Built by Genemax · Bengaluru, India · Mon–Sat Support
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onSignIn}
              className="relative z-10 mt-6 inline-flex items-center justify-center gap-2 rounded-xl glass-btn-secondary py-2.5 text-xs font-semibold cursor-pointer"
            >
              <span>Sign In to Existing Workspace</span>
              <ArrowRight size={13} />
            </button>
          </SpotlightTiltCard>
        </div>
      </div>
    </section>
  );
};
