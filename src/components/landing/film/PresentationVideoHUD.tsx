import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';

interface PresentationVideoHUDProps {
  onSelectSection: (id: string) => void;
}

const CUT_MARKS = [
  { id: 'top', label: '00 Intro' },
  { id: 'problem', label: '01 Problem' },
  { id: 'solution', label: '02 Solution' },
  { id: 'about', label: '03 Offer' },
  { id: 'pricing', label: '04 Price' },
  { id: 'connect', label: '05 Connect' },
];

export const PresentationVideoHUD: React.FC<PresentationVideoHUDProps> = ({
  onSelectSection,
}) => {
  const [playing, setPlaying] = useState(false);
  const [ratio, setRatio] = useState(0);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    const updateRatio = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      setRatio(Math.min(1, Math.max(0, window.scrollY / maxScroll)));
    };
    updateRatio();
    window.addEventListener('scroll', updateRatio, { passive: true });
    return () => window.removeEventListener('scroll', updateRatio);
  }, []);

  useEffect(() => {
    if (!playing) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    // Pause automatically if user manually scrolls with wheel or touch
    const stopOnUserInput = () => setPlaying(false);
    window.addEventListener('wheel', stopOnUserInput, { passive: true });
    window.addEventListener('touchstart', stopOnUserInput, { passive: true });

    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      if (window.scrollY >= maxScroll - 2) {
        setPlaying(false);
        return;
      }
      // Smooth cinema playback speed (~220px/sec)
      window.scrollBy(0, 220 * dt);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      window.removeEventListener('wheel', stopOnUserInput);
      window.removeEventListener('touchstart', stopOnUserInput);
    };
  }, [playing]);

  const currentSec = Math.round(ratio * 60);
  const timeStr = `00:${String(currentSec).padStart(2, '0')} / 01:00`;

  return (
    <div className="fixed bottom-4 left-1/2 z-40 -translate-x-1/2 max-w-[94vw]">
      <div className="flex items-center gap-2 rounded-full liquid-glass-dark px-3 py-1.5 shadow-2xl border border-[#C86B82]/50">
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#C86B82] to-[#9E3F55] px-3 py-1 text-[11px] font-bold text-white shadow-sm cursor-pointer shrink-0"
        >
          {playing ? <Pause size={12} /> : <Play size={12} className="fill-current" />}
          <span>{playing ? 'Pause Film' : 'Play Film'}</span>
        </button>

        <span className="hidden sm:inline-block font-mono text-[10px] font-bold text-[#7A1E33] dark:text-[#E8A8B8] px-1.5 shrink-0">
          {timeStr}
        </span>

        <div className="hidden md:flex items-center gap-1">
          {CUT_MARKS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setPlaying(false);
                onSelectSection(m.id);
              }}
              className="rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold text-[#2B1B1E]/80 dark:text-[#F6D5DC]/80 hover:bg-white/80 dark:hover:bg-[#3B2429] transition-colors cursor-pointer whitespace-nowrap"
            >
              {m.label}
            </button>
          ))}
        </div>

        {ratio > 0.08 && (
          <button
            type="button"
            title="Replay from start"
            onClick={() => {
              setPlaying(false);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="p-1.5 rounded-full text-[#7A1E33] dark:text-[#E8A8B8] hover:bg-white/70 dark:hover:bg-[#3B2429] cursor-pointer shrink-0"
          >
            <RotateCcw size={12} />
          </button>
        )}
      </div>
    </div>
  );
};
