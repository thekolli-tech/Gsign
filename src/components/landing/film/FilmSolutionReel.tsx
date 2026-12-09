import React from 'react';
import { CheckCircle2, FolderLock, Layers, PenTool, ShieldCheck, Sparkles, Stamp } from 'lucide-react';
import { easeOutCubic, lerp, scrollToSectionProgress, seg, useScrollScrub } from './useScrollScrub';
import { getPageTurnAmount, getReelTransitionStyle } from './FilmStageTransition';
import { AgreementPageSheet } from './AgreementPageSheet';

const SOLUTION_STEPS = [
  {
    num: '01',
    icon: Sparkles,
    title: 'Describe to INK AI',
    desc: 'Speak or type your business requirement. INK parses parties, commercial figures, and jurisdiction via OpenAI Responses API—never inventing missing facts.',
  },
  {
    num: '02',
    icon: Layers,
    title: 'Generate Structured Clauses',
    desc: 'Select from 94 dynamic handbook types or Custom Agreements. Conditional clauses, IT Act First Schedule safeguards, and stamp-duty notes populate automatically.',
  },
  {
    num: '03',
    icon: PenTool,
    title: 'Verify & Sign on Any Device',
    desc: 'Dispatch sequentially or in parallel via Email OTP, WhatsApp, Aadhaar eSign, or DSC with calibrated multi-page PDF signature fields.',
  },
  {
    num: '04',
    icon: FolderLock,
    title: 'Seal in Encrypted S3 Vault',
    desc: 'Every signed agreement and supporting annexure is hashed with SHA-256 and archived with an immutable IP and timestamp audit certificate.',
  },
];

interface FilmSolutionReelProps {
  pinnedMode?: boolean;
  externalProgress?: number;
  externalTurnOut?: number;
  externalEnter?: number;
  onRequestLocalProgress?: (targetP: number) => void;
}

export const FilmSolutionReel: React.FC<FilmSolutionReelProps> = ({
  pinnedMode = false,
  externalProgress,
  externalTurnOut,
  externalEnter,
  onRequestLocalProgress,
}) => {
  const { containerRef, progress: ownProgress } = useScrollScrub<HTMLElement>();
  const p = externalProgress ?? ownProgress;
  const activeIdx = Math.min(SOLUTION_STEPS.length - 1, Math.floor(p * SOLUTION_STEPS.length * 0.999));
  const localT = easeOutCubic(seg(p, activeIdx / 4, (activeIdx + 0.75) / 4));
  const pct = Math.round(p * 100);
  const turn = getPageTurnAmount(p, { fadeInStart: true, fadeOutEnd: true });

  const sheetNode = (
          <AgreementPageSheet
            pageNumber="03"
            totalPages="06"
            articleLabel="ARTICLE II · THE UNIFIED SOLUTION"
            turnOutAmount={externalTurnOut ?? turn.turnOutAmount}
            enterAmount={externalEnter ?? turn.enterAmount}
            pinnedBody={pinnedMode}
          >
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            {/* Left: Scroll-Driven Vertical Filling Ink Thread */}
            <div className="lg:col-span-6 space-y-5">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">
                  Chapter 02 · What Is the Solution?
                </span>
                <h2 className="mt-3 text-3xl sm:text-4xl font-extrabold tracking-tight text-[#2B1B1E] dark:text-[#F6D5DC]">
                  One Unified Flow. Driven by Ink &amp; Proof.
                </h2>
              </div>

              <div className="relative pl-8 space-y-3.5">
                {/* Vertical Thread Rail */}
                <div className="pointer-events-none absolute left-3 top-4 bottom-4 w-[3px] rounded-full bg-[#E8A8B8]/45 dark:bg-[#C86B82]/25">
                  <div
                    className="w-full rounded-full bg-gradient-to-b from-[#E8A8B8] via-[#C86B82] to-[#9E3F55] shadow-[0_0_10px_rgba(158,63,85,0.6)]"
                    style={{ height: `${pct}%` }}
                  />
                </div>

                {SOLUTION_STEPS.map((st, idx) => {
                  const Icon = st.icon;
                  const isActive = idx === activeIdx;
                  const isReached = p >= idx / 4;
                  return (
                    <button
                      key={st.num}
                      type="button"
                      onClick={() =>
                        onRequestLocalProgress
                          ? onRequestLocalProgress(idx / 4 + 0.05)
                          : scrollToSectionProgress(containerRef.current, idx / 4 + 0.05)
                      }
                      className={`relative w-full text-left rounded-2xl border p-3.5 transition-all duration-300 cursor-pointer ${
                        isActive
                          ? 'liquid-glass-dark border-[#9E3F55] dark:border-[#E8A8B8]/55 shadow-lg'
                          : 'border-[#E8A8B8]/40 dark:border-[#C86B82]/20 bg-white/50 dark:bg-[#2B1B1E]/45 opacity-75 hover:opacity-100'
                      }`}
                    >
                      {/* Thread Node Dot */}
                      <span
                        className={`absolute -left-[25px] top-5 h-3.5 w-3.5 rounded-full border-2 transition-all ${
                          isReached
                            ? 'border-white bg-[#9E3F55] scale-110 shadow-sm'
                            : 'border-[#C86B82] bg-white dark:bg-[#2B1B1E]'
                        }`}
                      />
                      <div className="flex items-start gap-3">
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                            isActive
                              ? 'bg-gradient-to-br from-[#C86B82] to-[#9E3F55] text-white'
                              : 'bg-[#F6D5DC] dark:bg-[#4A2C33] text-[#7A1E33] dark:text-[#E8A8B8]'
                          }`}
                        >
                          <Icon size={17} />
                        </span>
                        <div>
                          <div className="text-xs font-bold text-[#2B1B1E] dark:text-[#F6D5DC]">
                            {st.num}. {st.title}
                          </div>
                          {isActive && (
                            <p className="mt-1 text-xs leading-relaxed text-[#2B1B1E]/80 dark:text-[#F6D5DC]/80">
                              {st.desc}
                            </p>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Scroll-Scrubbed Visual Transformation Stage */}
            <div className="lg:col-span-6">
              <div className="relative h-[380px] sm:h-[420px] overflow-hidden rounded-3xl liquid-glass p-6 sm:p-7 shadow-2xl flex flex-col justify-between">
                <div className="flex items-center justify-between border-b border-[#E8A8B8]/40 dark:border-[#C86B82]/25 pb-3">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#9E3F55] dark:text-[#E8A8B8]">
                    SOLUTION SCENE {SOLUTION_STEPS[activeIdx].num} / 04
                  </span>
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                    Active Workflow
                  </span>
                </div>

                <div
                  key={`sol-cut-${activeIdx}`}
                  className="my-auto space-y-3 cut-shutter-wipe"
                >
                  {activeIdx === 0 && (
                    <div className="space-y-2.5">
                      <div className="rounded-xl bg-[#FDF5F7] dark:bg-[#2B1B1E]/80 border border-[#C86B82]/35 p-3.5 text-xs font-medium text-[#2B1B1E] dark:text-[#F6D5DC]">
                        Prompt: “Create a Mutual NDA for 3 years in Karnataka”
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        {['Mutuality: Bilateral', 'Survival: 3 Years', 'Jurisdiction: Karnataka', 'Store: false (Private)'].map((tok) => (
                          <div key={tok} className="rounded-lg bg-white/90 dark:bg-[#3B2429]/90 px-3 py-2 font-mono font-semibold text-[#2B1B1E] dark:text-[#F6D5DC] border border-[#E8A8B8]/40 flex items-center gap-1.5">
                            <CheckCircle2 size={12} className="text-emerald-600 shrink-0" />
                            <span>{tok}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeIdx === 1 && (
                    <div className="space-y-2.5">
                      <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                        <ShieldCheck size={16} />
                        <span>IT Act, 2000 First Schedule Check: Eligible for eSign</span>
                      </div>
                      <div className="rounded-xl bg-white/90 dark:bg-[#2B1B1E]/85 p-4 border border-[#E8A8B8]/45 text-xs text-[#2B1B1E] dark:text-[#F6D5DC] space-y-1.5">
                        <div className="font-bold">Structured Clauses Mapped:</div>
                        <div>1. Recitals &amp; Party Legal Capacities</div>
                        <div>2. Bilateral Confidentiality &amp; Exclusions</div>
                        <div>3. Compelled Disclosure &amp; Return Schedule</div>
                      </div>
                    </div>
                  )}

                  {activeIdx === 2 && (
                    <div className="space-y-3">
                      <div className="rounded-xl bg-white/90 dark:bg-[#2B1B1E]/85 p-4 border border-[#E8A8B8]/45 space-y-2 text-xs text-[#2B1B1E] dark:text-[#F6D5DC]">
                        <div className="flex items-center justify-between font-bold">
                          <span>Signer #1 · Email OTP Verified</span>
                          <CheckCircle2 size={14} className="text-emerald-600" />
                        </div>
                        <div className="flex items-center justify-between font-bold">
                          <span>Signer #2 · Aadhaar / Drawn Sign</span>
                          <CheckCircle2 size={14} className="text-emerald-600" />
                        </div>
                        <div className="text-[11px] opacity-75">Sequential &amp; Parallel routing supported</div>
                      </div>
                    </div>
                  )}

                  {activeIdx === 3 && (
                    <div className="rounded-2xl border-2 border-emerald-500/50 bg-emerald-500/10 p-5 text-center space-y-2 cut-stamp-slam">
                      <Stamp size={28} className="mx-auto text-emerald-600 dark:text-emerald-300" />
                      <div className="text-sm font-extrabold text-emerald-800 dark:text-emerald-200">
                        Sealed in Private S3 Vault
                      </div>
                      <div className="font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
                        SHA-256: 9f4a8c12e7b044a1...31d4
                      </div>
                      <p className="text-[11px] opacity-80">
                        Tamper-evident completion certificate ready for audit or court verification.
                      </p>
                    </div>
                  )}
                </div>

                <div className="text-[11px] font-mono text-[#9E3F55] dark:text-[#E8A8B8]">
                  Turn to Schedule A (Page 04) for full offerings →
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
      id="solution"
      ref={containerRef}
      className="relative lg:h-[300vh] bg-violet-100/35 dark:bg-rose-950/25"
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
