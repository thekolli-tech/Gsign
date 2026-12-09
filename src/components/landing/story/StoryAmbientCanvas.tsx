import React, { useEffect, useRef, useState } from 'react';

export const STORY_CHAPTERS = [
  { id: 'top', num: 'P1', label: 'Preamble' },
  { id: 'problem', num: 'P2', label: 'Problem' },
  { id: 'solution', num: 'P3', label: 'Solution' },
  { id: 'about', num: 'P4', label: 'Offerings' },
  { id: 'pricing', num: 'P5', label: 'Pricing' },
  { id: 'connect', num: 'P6', label: 'Execution' },
];

export const StoryAmbientCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const nodeCount = Math.min(44, Math.max(22, Math.floor((width * height) / 36000)));
    const nodes = Array.from({ length: nodeCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.36,
      vy: (Math.random() - 0.5) * 0.36,
      r: 1.3 + Math.random() * 1.6,
    }));

    const onResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', onResize, { passive: true });

    const render = () => {
      const isDark = document.documentElement.classList.contains('dark');
      ctx.clearRect(0, 0, width, height);

      const dotColor = isDark ? 'rgba(232, 168, 184, 0.38)' : 'rgba(158, 63, 85, 0.22)';
      const lineRgb = isDark ? '232, 168, 184' : '158, 63, 85';

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        n.x += n.vx;
        n.y += n.vy;
        if (n.x < 0 || n.x > width) n.vx *= -1;
        if (n.y < 0 || n.y > height) n.vy *= -1;

        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fillStyle = dotColor;
        ctx.fill();

        for (let j = i + 1; j < nodes.length; j++) {
          const m = nodes[j];
          const dx = n.x - m.x;
          const dy = n.y - m.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 145) {
            const alpha = (1 - dist / 145) * (isDark ? 0.16 : 0.11);
            ctx.beginPath();
            ctx.moveTo(n.x, n.y);
            ctx.lineTo(m.x, m.y);
            ctx.strokeStyle = `rgba(${lineRgb}, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 0.8;
            ctx.stroke();
          }
        }
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 opacity-85"
    />
  );
};

interface ChapterScrollRailProps {
  onSelectChapter: (id: string) => void;
  activeChapterId?: string;
}

export const ChapterScrollRail: React.FC<ChapterScrollRailProps> = ({
  onSelectChapter,
  activeChapterId,
}) => {
  const [scrollActiveId, setScrollActiveId] = useState('top');
  const activeId = activeChapterId ?? scrollActiveId;

  useEffect(() => {
    if (activeChapterId) return;
    const onScroll = () => {
      const mid = window.innerHeight * 0.42;
      for (let i = STORY_CHAPTERS.length - 1; i >= 0; i--) {
        const el = document.getElementById(STORY_CHAPTERS[i].id);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= mid) {
            setScrollActiveId(STORY_CHAPTERS[i].id);
            break;
          }
        }
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [activeChapterId]);

  return (
    <nav
      aria-label="Story Chapters"
      className="fixed right-3 top-1/2 z-40 hidden -translate-y-1/2 flex-col items-end gap-2.5 xl:flex"
    >
      {STORY_CHAPTERS.map((ch) => {
        const isActive = ch.id === activeId;
        return (
          <button
            key={ch.id}
            type="button"
            onClick={() => onSelectChapter(ch.id)}
            className="group flex items-center gap-2 cursor-pointer"
          >
            <span
              className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold transition-all duration-200 ${
                isActive
                  ? 'opacity-100 bg-[#9E3F55] text-white shadow-xs'
                  : 'opacity-0 group-hover:opacity-100 bg-white/85 dark:bg-[#3B2429]/90 text-[#7A1E33] dark:text-[#F6D5DC] border border-[#E8A8B8]/60'
              }`}
            >
              {ch.num} · {ch.label}
            </span>
            <span
              className={`block rounded-full transition-all duration-300 ${
                isActive
                  ? 'h-3 w-3 bg-[#9E3F55] ring-4 ring-[#C86B82]/30 dark:bg-[#E8A8B8]'
                  : 'h-2 w-2 bg-[#C86B82]/50 group-hover:scale-125 group-hover:bg-[#9E3F55]'
              }`}
            />
          </button>
        );
      })}
    </nav>
  );
};
