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

const INDUSTRY_ITEMS = [
  'HR & Recruitment',
  'Legal Counsel & Law Firms',
  'SaaS & Technology',
  'Startups & Founders',
  'Finance & Lending',
  'Real Estate & Leasing',
  'Healthcare & Clinics',
  'Logistics & Supply Chain',
  'Education & Training',
  'Enterprise Operations',
];

export const AgreementMarquee: React.FC = () => {
  return (
    <div className="relative overflow-hidden border-y border-[#E8A8B8]/40 dark:border-[#C86B82]/20 bg-white/45 dark:bg-[#2B1B1E]/60 backdrop-blur-xl py-4 space-y-2.5">
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-[#FDF5F7] dark:from-[#2B1B1E] to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-[#FDF5F7] dark:from-[#2B1B1E] to-transparent" />
      <div className="landing-marquee-track flex w-max items-center gap-3">
        {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
          <span
            key={`${item}-${idx}`}
            className="inline-flex items-center gap-2 rounded-full border border-[#E8A8B8]/60 dark:border-[#C86B82]/30 bg-white/80 dark:bg-[#3B2429]/80 px-3.5 py-1 text-[11px] font-semibold text-[#7A1E33] dark:text-[#F6D5DC] shadow-xs whitespace-nowrap"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#C86B82]" />
            {item}
          </span>
        ))}
      </div>
      <div className="landing-marquee-track-reverse flex w-max items-center gap-3">
        {[...INDUSTRY_ITEMS, ...INDUSTRY_ITEMS].map((item, idx) => (
          <span
            key={`${item}-${idx}`}
            className="inline-flex items-center gap-2 rounded-full border border-[#C86B82]/40 dark:border-[#E8A8B8]/25 bg-[#F6D5DC]/65 dark:bg-[#4A2C33]/75 px-3.5 py-1 font-mono text-[10px] font-semibold text-[#2B1B1E] dark:text-[#F6D5DC] shadow-xs whitespace-nowrap"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#9E3F55]" />
            {item}
          </span>
        ))}
      </div>
    </div>
  );
};

const SAKURA_PETALS = [
  { left: '4%', size: 13, fallDur: 13.5, swayDur: 4.2, delay: -2.5, opacity: 0.62, fill: '#F4B8C8' },
  { left: '11%', size: 10, fallDur: 16.0, swayDur: 3.8, delay: -9.0, opacity: 0.50, fill: '#FAD8E2' },
  { left: '18%', size: 15, fallDur: 12.0, swayDur: 4.8, delay: -5.2, opacity: 0.65, fill: '#E8A8B8' },
  { left: '26%', size: 11, fallDur: 17.5, swayDur: 4.0, delay: -12.4, opacity: 0.48, fill: '#F7C6D4' },
  { left: '34%', size: 14, fallDur: 14.2, swayDur: 5.1, delay: -3.8, opacity: 0.58, fill: '#F2B2C3' },
  { left: '42%', size: 10, fallDur: 18.0, swayDur: 3.6, delay: -14.0, opacity: 0.44, fill: '#FCE2E9' },
  { left: '50%', size: 16, fallDur: 12.8, swayDur: 4.5, delay: -7.1, opacity: 0.60, fill: '#E8A8B8' },
  { left: '58%', size: 12, fallDur: 15.5, swayDur: 4.9, delay: -1.6, opacity: 0.54, fill: '#F6C2D0' },
  { left: '66%', size: 14, fallDur: 13.2, swayDur: 3.9, delay: -10.5, opacity: 0.62, fill: '#F4B8C8' },
  { left: '74%', size: 11, fallDur: 16.8, swayDur: 4.6, delay: -6.3, opacity: 0.48, fill: '#FAD8E2' },
  { left: '82%', size: 15, fallDur: 14.8, swayDur: 5.2, delay: -13.1, opacity: 0.58, fill: '#E8A8B8' },
  { left: '90%', size: 12, fallDur: 12.4, swayDur: 4.1, delay: -4.4, opacity: 0.64, fill: '#F7C6D4' },
  { left: '95%', size: 10, fallDur: 17.0, swayDur: 3.7, delay: -8.7, opacity: 0.46, fill: '#FCE2E9' },
  { left: '22%', size: 12, fallDur: 19.0, swayDur: 4.4, delay: -15.2, opacity: 0.45, fill: '#F2B2C3' },
  { left: '62%', size: 11, fallDur: 18.5, swayDur: 4.3, delay: -11.8, opacity: 0.46, fill: '#F6C2D0' },
  { left: '86%', size: 13, fallDur: 15.0, swayDur: 4.7, delay: -2.0, opacity: 0.56, fill: '#F4B8C8' },
];

export const SakuraOverlay: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="sakura-layer pointer-events-none fixed inset-0 z-30 overflow-hidden"
    >
      {SAKURA_PETALS.map((p, idx) => (
        <div
          key={idx}
          className="sakura-petal-fall absolute -top-6"
          style={{
            left: p.left,
            animationDuration: `${p.fallDur}s`,
            animationDelay: `${p.delay}s`,
          }}
        >
          <svg
            width={p.size}
            height={p.size}
            viewBox="0 0 24 24"
            className="sakura-petal-sway drop-shadow-[0_2px_4px_rgba(158,63,85,0.18)]"
            style={{
              opacity: p.opacity,
              animationDuration: `${p.swayDur}s`,
              animationDelay: `${p.delay / 2}s`,
            }}
          >
            <path
              d="M12 2 C15.5 5.5, 19 9.5, 17 15.5 C15.5 19.5, 13.5 21, 12 22 C10.5 21, 8.5 19.5, 7 15.5 C5 9.5, 8.5 5.5, 12 2 Z"
              fill={p.fill}
            />
            <path
              d="M12 2 L12.6 5.4 L12 4.2 L11.4 5.4 Z"
              fill="#FFFFFF"
              fillOpacity="0.45"
            />
          </svg>
        </div>
      ))}
    </div>
  );
};
