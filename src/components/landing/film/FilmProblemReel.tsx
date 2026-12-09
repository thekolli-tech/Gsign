import React from 'react';
import { AlertTriangle, Clock, FileWarning, FolderSearch } from 'lucide-react';
import { easeOutCubic, lerp, scrollToSectionProgress, seg, useScrollScrub } from './useScrollScrub';
import { getPageTurnAmount, getReelTransitionStyle } from './FilmStageTransition';
import { AgreementPageSheet } from './AgreementPageSheet';

const PROBLEM_SCENES = [
  {
    num: '01',
    icon: FileWarning,
    title: 'Copy-Pasted Word Templates',
    headline: 'Old filenames, wrong names & silent legal errors.',
    detail:
      'Teams copy last year’s DOCX contract, miss replacing a party name or payment date, and ship conflicting clauses that expose the business.',
    metric: '4.2 hrs wasted per manual draft',
    visualTag: 'BROKEN DRAFT · DOCX CHAOS',
  },
  {
    num: '02',
    icon: Clock,
    title: 'Endless Print, Scan & Email Chasing',
    headline: 'Deals stall for days in cluttered inboxes.',
    detail:
      'Downloading PDFs, printing pages, signing with a pen, scanning blurry photos, and chasing 3 signers over email destroys deal momentum.',
    metric: '3–7 day average signature delay',
    visualTag: 'STALLED INBOX · 14 FOLLOW-UPS',
  },
  {
    num: '03',
    icon: AlertTriangle,
    title: 'Compliance & Stamp-Duty Blindspots',
    headline: 'Signing without statutory checks creates invalid documents.',
    detail:
      'Ordinary tools ignore IT Act First Schedule exclusions, state stamp-duty obligations, and DPDP Act, 2023 data-processing clauses.',
    metric: 'Zero automated legal safeguards',
    visualTag: 'COMPLIANCE ALERT · UNVERIFIED',
  },
  {
    num: '04',
    icon: FolderSearch,
    title: 'Lost PDFs & Zero Audit Proof',
    headline: 'When a dispute arises, nobody can prove integrity.',
    detail:
      'Final contracts sit across personal drives and WhatsApp chats without cryptographic hashes, IP records, or completion certificates.',
    metric: 'No SHA-256 tamper evidence',
    visualTag: 'MISSING AUDIT TRAIL',
  },
];

interface FilmProblemReelProps {
  pinnedMode?: boolean;
  externalProgress?: number;
  externalTurnOut?: number;
  externalEnter?: number;
  onRequestLocalProgress?: (targetP: number) => void;
}

export const FilmProblemReel: React.FC<FilmProblemReelProps> = ({
  pinnedMode = false,
  externalProgress,
  externalTurnOut,
  externalEnter,
  onRequestLocalProgress,
}) => {
  const { containerRef, progress: ownProgress } = useScrollScrub<HTMLElement>();
  const p = externalProgress ?? ownProgress;
  const activeIdx = Math.min(PROBLEM_SCENES.length - 1, Math.floor(p * PROBLEM_SCENES.length * 0.999));
  const scene = PROBLEM_SCENES[activeIdx];
  const Icon = scene.icon;
  const localT = easeOutCubic(seg(p, activeIdx / 4, (activeIdx + 0.75) / 4));
  const turn = getPageTurnAmount(p, { fadeInStart: true, fadeOutEnd: true });

  const sheetNode = (
          <AgreementPageSheet
            pageNumber="02"
            totalPages="06"
            articleLabel="ARTICLE I · STATEMENT OF THE PROBLEM"
            turnOutAmount={externalTurnOut ?? turn.turnOutAmount}
            enterAmount={externalEnter ?? turn.enterAmount}
            pinnedBody={pinnedMode}
          >
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            {/* Left Narrative Frame (Scrubbed by Scroll) */}
            <div className="lg:col-span-6 space-y-5">
              <div className="flex items-center gap-3">
                <span className="rounded-full border border-rose-400/45 bg-rose-500/10 px-3.5 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#9E3F55] dark:text-[#E8A8B8]">
                  Chapter 01 · What Is the Problem?
                </span>
                <span className="font-mono text-xs font-bold text-[#9E3F55] dark:text-[#E8A8B8]">
                  {scene.num} / 04
                </span>
              </div>

              <div
                key={`prob-copy-${scene.num}`}
                className="cut-whip-in"
              >
                <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 text-[#9E3F55] dark:text-[#E8A8B8] cut-zoom-punch">
                  <Icon size={24} />
                </div>
                <div className="overflow-hidden mt-4">
                  <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#2B1B1E] dark:text-[#F6D5DC] cut-text-mask">
                    {scene.title}
                  </h2>
                </div>
                <p className="mt-2 text-base font-semibold text-[#7A1E33] dark:text-[#E8A8B8] cut-shutter-wipe">
                  {scene.headline}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-[#2B1B1E]/80 dark:text-[#F6D5DC]/80">
                  {scene.detail}
                </p>
                <div className="mt-5 inline-flex items-center gap-2 rounded-full bg-rose-500/10 border border-rose-400/35 px-4 py-1.5 font-mono text-xs font-bold text-[#9E3F55] dark:text-[#E8A8B8]">
                  {scene.metric}
                </div>
              </div>

              {/* Film Scene Scrubber */}
              <div className="pt-4">
                <div className="h-1.5 w-full rounded-full bg-[#E8A8B8]/40 dark:bg-[#C86B82]/25 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#E8A8B8] to-[#9E3F55]"
                    style={{ width: `${Math.round(p * 100)}%` }}
                  />
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {PROBLEM_SCENES.map((s, idx) => (
                    <button
                      key={s.num}
                      type="button"
                      onClick={() =>
                        onRequestLocalProgress
                          ? onRequestLocalProgress(idx / 4 + 0.05)
                          : scrollToSectionProgress(containerRef.current, idx / 4 + 0.05)
                      }
                      className={`rounded-full px-3 py-1 font-mono text-[10px] font-bold transition-all cursor-pointer ${
                        idx === activeIdx
                          ? 'bg-[#9E3F55] text-white shadow-xs'
                          : 'bg-white/60 dark:bg-[#3B2429]/60 text-[#2B1B1E]/75 dark:text-[#F6D5DC]/80 hover:bg-white dark:hover:bg-[#4A2C33]'
                      }`}
                    >
                      {s.num} · {s.title.split(' ')[0]}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Visual Cinema Stage (Physically animated by scroll `p`) */}
            <div className="lg:col-span-6">
              <div className="relative h-[360px] sm:h-[400px] overflow-hidden rounded-3xl liquid-glass-dark p-6 shadow-2xl flex flex-col justify-between">
                <div className="relative z-10 flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#9E3F55] dark:text-[#E8A8B8]">
                    {scene.visualTag}
                  </span>
                </div>

                {/* Scene-specific scroll-scrubbed + cut visual metaphor */}
                <div key={`prob-vis-${activeIdx}`} className="relative z-10 my-auto flex flex-col items-center justify-center py-4 cut-zoom-punch">
                  {activeIdx === 0 && (
                    <div className="relative w-full max-w-sm h-48">
                      {[
                        { label: 'Final_Contract_v2_OLD.docx', rot: lerp(-12, -3, p * 4), y: lerp(14, 0, p * 4) },
                        { label: 'NDA_Copy_FINAL_FIXED(3).docx', rot: lerp(10, 4, p * 4), y: lerp(-8, 12, p * 4) },
                        { label: '[Wrong Client Name Left In]', rot: lerp(-4, 2, p * 4), y: lerp(28, 36, p * 4) },
                      ].map((doc) => (
                        <div
                          key={doc.label}
                          style={{ transform: `translateY(${doc.y}px) rotate(${doc.rot}deg)` }}
                          className="mb-2 rounded-xl border border-rose-400/50 bg-white/90 dark:bg-[#2B1B1E]/90 px-4 py-3 text-xs font-mono font-semibold text-rose-700 dark:text-rose-300 shadow-md"
                        >
                          {doc.label}
                        </div>
                      ))}
                    </div>
                  )}

                  {activeIdx === 1 && (
                    <div className="w-full max-w-sm space-y-3">
                      {['Day 1 · Printed & Signed Manually', 'Day 3 · Blurry Scan Emailed Back', 'Day 6 · Still Waiting for Signer #2'].map(
                        (stepLabel, sIdx) => (
                          <div
                            key={stepLabel}
                            style={{
                              transform: `translateX(${lerp(24 * (sIdx + 1), 0, localT)}px)`,
                              opacity: lerp(0.4, 1, localT),
                            }}
                            className="rounded-xl border border-amber-400/45 bg-white/90 dark:bg-[#2B1B1E]/90 px-4 py-3 text-xs font-semibold text-[#2B1B1E] dark:text-[#F6D5DC] flex items-center justify-between"
                          >
                            <span>{stepLabel}</span>
                            <Clock size={14} className="text-amber-600" />
                          </div>
                        ),
                      )}
                    </div>
                  )}

                  {activeIdx === 2 && (
                    <div className="w-full max-w-sm space-y-3">
                      <div
                        style={{ transform: `scale(${lerp(0.92, 1.03, localT)})` }}
                        className="rounded-2xl border-2 border-rose-500/60 bg-rose-500/10 p-5 text-center space-y-2"
                      >
                        <AlertTriangle size={28} className="mx-auto text-rose-600 dark:text-rose-400" />
                        <div className="text-sm font-bold text-rose-700 dark:text-rose-300">
                          IT Act First Schedule &amp; Stamp Duty Unchecked
                        </div>
                        <p className="text-[11px] text-[#2B1B1E]/85 dark:text-[#F6D5DC]/85">
                          Generic PDFs fail to flag excluded instruments or state stamp-duty rules before execution.
                        </p>
                      </div>
                    </div>
                  )}

                  {activeIdx === 3 && (
                    <div className="w-full max-w-sm space-y-3">
                      <div
                        style={{ transform: `translateY(${lerp(18, 0, localT)}px)` }}
                        className="rounded-2xl border border-rose-400/45 bg-white/90 dark:bg-[#2B1B1E]/90 p-5 font-mono text-xs text-[#2B1B1E] dark:text-[#F6D5DC] space-y-2"
                      >
                        <div className="text-rose-600 dark:text-rose-400 font-bold">VERIFICATION FAILED</div>
                        <div>Signer IP: UNKNOWN</div>
                        <div>Timestamp: NOT RECORDED</div>
                        <div>SHA-256 Hash: MISSING</div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="relative z-10 text-[11px] font-medium text-[#2B1B1E]/70 dark:text-[#F6D5DC]/70">
                  Proceed to Article II (Page 03) for the GSign Solution →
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
      id="problem"
      ref={containerRef}
      className="relative lg:h-[300vh]"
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
