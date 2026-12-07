import React, { useEffect, useRef, useState } from 'react';

interface SpotlightTiltCardProps {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
  style?: React.CSSProperties;
}

/**
 * 3D perspective tilt + cursor-tracking Liquid Glass specular spotlight.
 */
export const SpotlightTiltCard: React.FC<SpotlightTiltCardProps> = ({
  children,
  className = '',
  maxTilt = 6,
  style,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;

    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const rx = ((0.5 - y) * maxTilt * 2).toFixed(2);
      const ry = ((x - 0.5) * maxTilt * 2).toFixed(2);
      el.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
      el.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
      el.style.setProperty('--rx', `${rx}deg`);
      el.style.setProperty('--ry', `${ry}deg`);
      el.style.setProperty('--spot-opacity', '1');
    });
  };

  const handleMouseLeave = () => {
    const el = cardRef.current;
    if (!el) return;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--spot-opacity', '0');
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={style}
      className={`glass-spotlight-card ${className}`}
    >
      {children}
    </div>
  );
};

export const ScrollProgressBar: React.FC = () => {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const pct = docHeight > 0 ? Math.min(100, Math.max(0, (scrollTop / docHeight) * 100)) : 0;
      setProgress(pct);
    };
    const onScroll = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed top-0 left-0 right-0 z-50 h-[3px] bg-transparent">
      <div
        className="h-full bg-gradient-to-r from-[#E8A8B8] via-[#C86B82] to-[#7A1E33] shadow-[0_0_10px_rgba(200,107,130,0.75)] transition-[width] duration-75"
        style={{ width: `${progress}%` }}
      />
    </div>
  );
};

const MARQUEE_ITEMS = [
  'Non-Disclosure Agreement (NDA)',
  'Employment Agreement',
  'Offer Letter',
  'Appointment Letter',
  'SaaS Subscription Agreement',
  'Data Processing Agreement (DPA)',
  'Partnership Agreement',
  'Shareholders Agreement',
  'Leave & License Agreement',
  'Master Service Agreement (MSA)',
  'Service Level Agreement (SLA)',
  'Custom Agreements',
];

export const AgreementMarquee: React.FC = () => {
  return (
    <div className="relative overflow-hidden border-b border-[#E8A8B8]/40 dark:border-[#C86B82]/20 bg-white/45 dark:bg-[#2B1B1E]/60 backdrop-blur-xl py-3">
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-[#FDF5F7] dark:from-[#2B1B1E] to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-[#FDF5F7] dark:from-[#2B1B1E] to-transparent" />
      <div className="landing-marquee-track flex w-max items-center gap-3">
        {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
          <span
            key={`${item}-${idx}`}
            className="inline-flex items-center gap-2 rounded-full border border-[#E8A8B8]/60 dark:border-[#C86B82]/30 bg-white/75 dark:bg-[#3B2429]/75 px-3.5 py-1 text-[11px] font-semibold text-[#7A1E33] dark:text-[#F6D5DC] shadow-xs whitespace-nowrap"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#C86B82]" />
            {item}
          </span>
        ))}
      </div>
    </div>
  );
};
