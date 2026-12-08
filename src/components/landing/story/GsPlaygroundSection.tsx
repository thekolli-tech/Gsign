import React, { useRef, useState } from 'react';
import { CheckCircle2, Eraser, PenTool, Sparkles, Stamp, ArrowRight } from 'lucide-react';
import { SpotlightTiltCard } from '../MotionPrimitives';
import { useScrollReveal } from '../useScrollReveal';

const FLAGSHIP_TEMPLATES = [
  {
    name: 'Non-Disclosure Agreement (NDA)',
    category: 'Business & Corporate',
    clauses: [
      'Mutual vs. Unilateral confidentiality scope',
      'Exclusions & compelled disclosure procedure',
      'Configurable survival period & return/destruction window',
    ],
  },
  {
    name: 'Employment Agreement',
    category: 'Employment & HR',
    clauses: [
      'Designation, duties & conditional probation period',
      'CTC breakdown, statutory deductions & work-product IP',
      'Notice period & Section 27 restraint compliance note',
    ],
  },
  {
    name: 'Offer Letter',
    category: 'Employment & HR',
    clauses: [
      'Role, work location & joining date summary',
      'Conditional background & reference verification',
      'Acceptance deadline & non-conflict clause',
    ],
  },
  {
    name: 'SaaS Subscription Agreement',
    category: 'Technology & IP',
    clauses: [
      'Subscription seats, usage limits & GST billing',
      'Uptime SLA %, support tier & auto-renewal toggle',
      'Post-termination data export & secure deletion',
    ],
  },
  {
    name: 'Data Processing Agreement (DPA)',
    category: 'Technology & IP',
    clauses: [
      'Data Fiduciary / Processor roles (DPDP Act, 2023)',
      'Breach notification SLA & security controls',
      'Subprocessor flow-down & cross-border transfer controls',
    ],
  },
  {
    name: 'Shareholders Agreement',
    category: 'Business & Corporate',
    clauses: [
      'Cap table, board reserved matters & AoA consistency',
      'ROFR, Tag-Along, Drag-Along & pre-emption rights',
      'Deadlock resolution mechanisms & Companies Act notice',
    ],
  },
];

export const GsPlaygroundSection: React.FC<{ onRegister: () => void }> = ({ onRegister }) => {
  const { ref, visible } = useScrollReveal<HTMLElement>(0.1);
  const [tplIdx, setTplIdx] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [hasStroke, setHasStroke] = useState(false);
  const [sealedHash, setSealedHash] = useState<string | null>(null);

  const selectedTpl = FLAGSHIP_TEMPLATES[tplIdx];

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const { x, y } = getPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.strokeStyle = document.documentElement.classList.contains('dark') ? '#F6D5DC' : '#7A1E33';
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    setHasStroke(true);
    setSealedHash(null);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
    setSealedHash(null);
  };

  const applyDemoSeal = () => {
    const rand = Math.random().toString(16).slice(2, 10) + Date.now().toString(16).slice(-6);
    setSealedHash(`sha256:${rand}...verified`);
  };

  return (
    <section ref={ref} id="features" className="py-16 sm:py-22">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className={`mx-auto max-w-2xl text-center landing-reveal ${visible ? 'is-visible' : ''}`}>
          <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#9E3F55] dark:text-[#E8A8B8]">
            Interactive Experience
          </span>
          <h2 className="mt-2 text-3xl sm:text-4xl font-extrabold tracking-tight text-[#2B1B1E] dark:text-[#F6D5DC]">
            Inspect Real Clauses. Test Live Signing.
          </h2>
          <p className="mt-2.5 text-sm text-[#2B1B1E]/75 dark:text-[#F6D5DC]/75">
            Preview how GSIGN maps structured templates on the left—and try drawing &amp; sealing your signature live on the right.
          </p>
        </div>

        <div id="solutions" className="mt-10 grid gap-6 lg:grid-cols-12">
          {/* Left: Structured Template Explorer */}
          <SpotlightTiltCard
            maxTilt={3}
            className={`lg:col-span-6 rounded-3xl liquid-glass p-6 flex flex-col justify-between landing-reveal ${visible ? 'is-visible' : ''}`}
          >
            <div className="relative z-10">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F6D5DC] dark:bg-[#4A2C33] px-3 py-1 text-[11px] font-bold text-[#7A1E33] dark:text-[#E8A8B8]">
                  <Sparkles size={12} />
                  <span>Structured Legal Templates</span>
                </span>
                <span className="text-[11px] font-semibold text-[#9E3F55] dark:text-[#E8A8B8]">
                  94 Total Types
                </span>
              </div>

              <div className="mt-4 flex flex-wrap gap-1.5">
                {FLAGSHIP_TEMPLATES.map((tpl, idx) => (
                  <button
                    key={tpl.name}
                    type="button"
                    onClick={() => setTplIdx(idx)}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                      idx === tplIdx
                        ? 'bg-[#9E3F55] text-white shadow-sm'
                        : 'bg-white/75 dark:bg-[#2B1B1E]/75 border border-[#E8A8B8]/60 dark:border-[#C86B82]/30 text-[#2B1B1E] dark:text-[#F6D5DC] hover:bg-white'
                    }`}
                  >
                    {tpl.name.replace(' (NDA)', '').replace(' (DPA)', '')}
                  </button>
                ))}
              </div>

              <div className="mt-5 rounded-2xl border border-[#E8A8B8]/55 dark:border-[#C86B82]/30 bg-white/85 dark:bg-[#2B1B1E]/80 p-5 space-y-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#9E3F55] dark:text-[#E8A8B8]">
                  {selectedTpl.category}
                </div>
                <h3 className="text-lg font-extrabold text-[#2B1B1E] dark:text-[#F6D5DC]">
                  {selectedTpl.name}
                </h3>
                <ul className="space-y-2 pt-1">
                  {selectedTpl.clauses.map((cl) => (
                    <li key={cl} className="flex items-start gap-2 text-xs text-[#2B1B1E]/85 dark:text-[#F6D5DC]/85">
                      <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-600" />
                      <span>{cl}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="relative z-10 mt-5 flex items-center justify-between pt-3 border-t border-[#E8A8B8]/40 dark:border-[#C86B82]/20">
              <span className="text-[11px] text-[#2B1B1E]/70 dark:text-[#F6D5DC]/70">
                Missing values never invented—marked cleanly
              </span>
              <button
                type="button"
                onClick={onRegister}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#9E3F55] dark:text-[#E8A8B8] hover:underline cursor-pointer"
              >
                <span>Build Now</span>
                <ArrowRight size={13} />
              </button>
            </div>
          </SpotlightTiltCard>

          {/* Right: Interactive Live Signature & Seal Pad */}
          <SpotlightTiltCard
            maxTilt={3}
            style={{ transitionDelay: '100ms' }}
            className={`lg:col-span-6 rounded-3xl liquid-glass-dark p-6 flex flex-col justify-between landing-reveal ${visible ? 'is-visible' : ''}`}
          >
            <div className="relative z-10">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/85 dark:bg-[#2B1B1E]/85 px-3 py-1 text-[11px] font-bold text-[#7A1E33] dark:text-[#F6D5DC]">
                  <PenTool size={12} />
                  <span>Try Live Signature Pad</span>
                </span>
                <button
                  type="button"
                  onClick={clearCanvas}
                  className="inline-flex items-center gap-1 rounded-full bg-white/70 dark:bg-[#2B1B1E]/70 px-2.5 py-1 text-[11px] font-semibold text-[#7A1E33] dark:text-[#E8A8B8] hover:bg-white cursor-pointer"
                >
                  <Eraser size={11} />
                  <span>Clear</span>
                </button>
              </div>

              <p className="mt-3 text-xs text-[#2B1B1E]/80 dark:text-[#F6D5DC]/80">
                Draw your signature below with your mouse or finger, then apply a cryptographic seal preview:
              </p>

              <div className="relative mt-3 overflow-hidden rounded-2xl border-2 border-dashed border-[#C86B82]/55 bg-white/90 dark:bg-[#2B1B1E]/85">
                {!hasStroke && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs font-medium text-[#C86B82]/70 dark:text-[#E8A8B8]/50">
                    Sign inside this Liquid Glass pad...
                  </div>
                )}
                <canvas
                  ref={canvasRef}
                  width={520}
                  height={165}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerLeave={handlePointerUp}
                  className="h-40 w-full touch-none cursor-crosshair"
                />
              </div>
            </div>

            <div className="relative z-10 mt-5 flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E8A8B8]/40 dark:border-[#C86B82]/20">
              {sealedHash ? (
                <div className="inline-flex items-center gap-2 rounded-full bg-emerald-600/15 border border-emerald-500/40 px-3 py-1.5 text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 size={13} />
                  <span>{sealedHash}</span>
                </div>
              ) : (
                <span className="text-[11px] text-[#2B1B1E]/70 dark:text-[#F6D5DC]/70">
                  Supports Drawn, Email OTP &amp; Aadhaar eSign
                </span>
              )}
              <button
                type="button"
                disabled={!hasStroke}
                onClick={applyDemoSeal}
                className="landing-cta-shine inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#C86B82] to-[#9E3F55] px-4 py-2 text-xs font-semibold text-white shadow-md disabled:opacity-45 cursor-pointer"
              >
                <Stamp size={13} />
                <span>Apply Cryptographic Seal</span>
              </button>
            </div>
          </SpotlightTiltCard>
        </div>
      </div>
    </section>
  );
};
