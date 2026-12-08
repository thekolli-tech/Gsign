import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, Layers, ScanText, Mic, ArrowRight } from 'lucide-react';
import { SpotlightTiltCard } from '../MotionPrimitives';

const CORE_SCENES = [
  {
    num: '01',
    sceneLabel: 'SCENE 01 · INK CONVERSATIONAL ENGINE',
    icon: Sparkles,
    title: 'Prompt-to-Agreement Intelligence',
    summary:
      'Describe your business need in natural language. INK parses parties, commercial terms, jurisdiction, and risk boundaries using OpenAI Responses API.',
    nodes: ['Natural Prompt', 'INK Intent Parser', 'Clause & Legal Mapper', 'Structured Draft'],
    metrics: ['OpenAI Responses API', 'Zero Hallucinated Facts', 'Multi-Language Ready'],
  },
  {
    num: '02',
    sceneLabel: 'SCENE 02 · DYNAMIC 94-TYPE BUILDER',
    icon: Layers,
    title: '15 Categories + Custom Agreements',
    summary:
      'Cascading category and document-type schemas dynamically render conditional fields, repeatable party blocks, and IT Act First Schedule safeguards.',
    nodes: ['15 Categories + Custom', 'Conditional Field Tree', 'Clause Template Engine', 'PDF / eSign Pack'],
    metrics: ['94 Document Types', '8 High-Priority Templates', 'Private S3 Annexures'],
  },
  {
    num: '03',
    sceneLabel: 'SCENE 03 · SMART DOCUMENT SCAN',
    icon: ScanText,
    title: 'Upload, Extract & Risk Review',
    summary:
      'Drop existing contracts or scanned PDFs. INK extracts party obligations, renewal traps, and missing statutory clauses with side-by-side citations.',
    nodes: ['Uploaded PDF / Scan', 'Clause Extractor', 'Risk & Gap Analyzer', 'Actionable Summary'],
    metrics: ['Risk Scoring', 'Missing Clause Alerts', 'Tenant-Isolated'],
  },
  {
    num: '04',
    sceneLabel: 'SCENE 04 · VOICE & WHATSAPP FLOWS',
    icon: Mic,
    title: 'Dictate & Dispatch Anywhere',
    summary:
      'Speak requirements hands-free to INK or send tamper-proof signing invitations and automated reminders directly over WhatsApp and Email OTP.',
    nodes: ['Voice / Chat Input', 'INK Orchestrator', 'WhatsApp & Email OTP', 'Instant Audit Log'],
    metrics: ['Voice Assistant', 'WhatsApp Dispatch', 'OTP Verification'],
  },
];

export const StoryIntelligenceCore: React.FC = () => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = sectionRef.current;
        if (!el || window.innerWidth < 1024) return;
        const rect = el.getBoundingClientRect();
        const travel = Math.max(1, el.offsetHeight - window.innerHeight);
        const progress = Math.min(0.999, Math.max(0, -rect.top / travel));
        const idx = Math.min(CORE_SCENES.length - 1, Math.floor(progress * CORE_SCENES.length));
        setActiveIdx(idx);
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  const current = CORE_SCENES[activeIdx];
  const ActiveIcon = current.icon;

  return (
    <section ref={sectionRef} id="features" className="relative lg:h-[260vh]">
      <div className="lg:sticky lg:top-0 lg:min-h-screen flex items-center py-16 lg:py-20">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            {/* Left: Narrative Chapters 01–04 */}
            <div className="lg:col-span-6 space-y-5">
              <div>
                <span className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#9E3F55] dark:text-[#E8A8B8]">
                  ACT 01 · THE INK CORE
                </span>
                <h2 className="mt-2 text-3xl sm:text-4xl font-extrabold tracking-tight text-[#2B1B1E] dark:text-[#F6D5DC]">
                  Four Intelligent Engines. One Legal Brain.
                </h2>
              </div>

              <div className="space-y-2.5">
                {CORE_SCENES.map((scene, idx) => {
                  const Icon = scene.icon;
                  const isActive = idx === activeIdx;
                  return (
                    <button
                      key={scene.num}
                      type="button"
                      onClick={() => setActiveIdx(idx)}
                      className={`w-full text-left rounded-2xl border p-4 transition-all duration-300 cursor-pointer ${
                        isActive
                          ? 'liquid-glass-dark border-[#9E3F55] dark:border-[#E8A8B8]/50 shadow-lg scale-[1.01]'
                          : 'border-[#E8A8B8]/40 dark:border-[#C86B82]/20 bg-white/45 dark:bg-[#2B1B1E]/45 opacity-75 hover:opacity-100'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
                            isActive
                              ? 'bg-gradient-to-br from-[#C86B82] to-[#9E3F55] text-white'
                              : 'bg-[#F6D5DC] dark:bg-[#4A2C33] text-[#7A1E33] dark:text-[#E8A8B8]'
                          }`}
                        >
                          <Icon size={17} />
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[10px] font-bold text-[#9E3F55] dark:text-[#E8A8B8]">
                              {scene.num}
                            </span>
                            <h3 className="text-sm font-bold text-[#2B1B1E] dark:text-[#F6D5DC]">
                              {scene.title}
                            </h3>
                          </div>
                          {isActive && (
                            <p className="mt-1.5 text-xs leading-relaxed text-[#2B1B1E]/80 dark:text-[#F6D5DC]/80">
                              {scene.summary}
                            </p>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Architectural Scene Blueprint Card */}
            <div className="lg:col-span-6">
              <SpotlightTiltCard
                maxTilt={5}
                className="relative overflow-hidden rounded-3xl liquid-glass p-6 sm:p-7 shadow-2xl"
              >
                <div className="relative z-10 flex items-center justify-between gap-2 border-b border-[#E8A8B8]/40 dark:border-[#C86B82]/25 pb-4">
                  <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-[#9E3F55] dark:text-[#E8A8B8]">
                    {current.sceneLabel}
                  </span>
                  <span className="font-mono text-xs font-bold text-[#7A1E33] dark:text-[#F6D5DC]">
                    {current.num} / 04
                  </span>
                </div>

                <div className="relative z-10 mt-5 flex items-center gap-3">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#C86B82] to-[#9E3F55] text-white shadow-md">
                    <ActiveIcon size={22} />
                  </span>
                  <div>
                    <h3 className="text-lg font-extrabold text-[#2B1B1E] dark:text-[#F6D5DC]">
                      {current.title}
                    </h3>
                    <p className="text-xs text-[#2B1B1E]/70 dark:text-[#F6D5DC]/70">
                      Live Architectural Pipeline
                    </p>
                  </div>
                </div>

                {/* Visual Pipeline Diagram */}
                <div className="relative z-10 mt-6 space-y-2.5">
                  {current.nodes.map((node, nIdx) => (
                    <div key={node} className="flex items-center gap-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F6D5DC] dark:bg-[#4A2C33] font-mono text-[11px] font-bold text-[#7A1E33] dark:text-[#E8A8B8]">
                        0{nIdx + 1}
                      </span>
                      <div className="flex-1 rounded-xl border border-[#E8A8B8]/55 dark:border-[#C86B82]/30 bg-white/80 dark:bg-[#2B1B1E]/75 px-3.5 py-2.5 text-xs font-semibold text-[#2B1B1E] dark:text-[#F6D5DC] flex items-center justify-between">
                        <span>{node}</span>
                        <ArrowRight size={13} className="text-[#C86B82]" />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Metric Pills */}
                <div className="relative z-10 mt-6 flex flex-wrap gap-2">
                  {current.metrics.map((m) => (
                    <span
                      key={m}
                      className="rounded-full border border-[#C86B82]/40 bg-[#F6D5DC]/60 dark:bg-[#4A2C33]/70 px-3 py-1 font-mono text-[10px] font-semibold text-[#7A1E33] dark:text-[#F6D5DC]"
                    >
                      {m}
                    </span>
                  ))}
                </div>
              </SpotlightTiltCard>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
