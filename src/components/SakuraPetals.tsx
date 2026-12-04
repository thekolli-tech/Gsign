import React from 'react';

interface PetalConfig {
  id: number;
  left: string;
  size: number;
  duration: string;
  delay: string;
  swayDuration: string;
  opacity: number;
  fill: string;
}

const PETALS: PetalConfig[] = [
  { id: 1, left: '4%', size: 13, duration: '15s', delay: '-2s', swayDuration: '4.2s', opacity: 0.55, fill: '#FADADD' },
  { id: 2, left: '11%', size: 10, duration: '18s', delay: '-7s', swayDuration: '5.1s', opacity: 0.45, fill: '#F7B9C4' },
  { id: 3, left: '19%', size: 15, duration: '14s', delay: '-4s', swayDuration: '3.8s', opacity: 0.5, fill: '#FFE4EC' },
  { id: 4, left: '27%', size: 11, duration: '20s', delay: '-11s', swayDuration: '4.6s', opacity: 0.42, fill: '#F7B9C4' },
  { id: 5, left: '35%', size: 14, duration: '16s', delay: '-1s', swayDuration: '4.0s', opacity: 0.52, fill: '#FADADD' },
  { id: 6, left: '43%', size: 9, duration: '19s', delay: '-9s', swayDuration: '5.4s', opacity: 0.4, fill: '#F291A3' },
  { id: 7, left: '52%', size: 13, duration: '15.5s', delay: '-5s', swayDuration: '4.3s', opacity: 0.48, fill: '#FFE4EC' },
  { id: 8, left: '60%', size: 11, duration: '17.5s', delay: '-13s', swayDuration: '4.9s', opacity: 0.45, fill: '#FADADD' },
  { id: 9, left: '68%', size: 15, duration: '14.5s', delay: '-3s', swayDuration: '3.9s', opacity: 0.5, fill: '#F7B9C4' },
  { id: 10, left: '76%', size: 10, duration: '21s', delay: '-8s', swayDuration: '5.2s', opacity: 0.4, fill: '#FFE4EC' },
  { id: 11, left: '84%', size: 13, duration: '16.5s', delay: '-6s', swayDuration: '4.4s', opacity: 0.52, fill: '#FADADD' },
  { id: 12, left: '91%', size: 11, duration: '18.5s', delay: '-10s', swayDuration: '4.7s', opacity: 0.45, fill: '#F7B9C4' },
  { id: 13, left: '96%', size: 12, duration: '15s', delay: '-14s', swayDuration: '4.1s', opacity: 0.48, fill: '#FFE4EC' },
  { id: 14, left: '23%', size: 12, duration: '17s', delay: '-15s', swayDuration: '4.5s', opacity: 0.42, fill: '#FADADD' },
];

/**
 * Subtle falling cherry-blossom petals overlay (non-interactive, honors reduced motion).
 */
export const SakuraPetals: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="sakura-layer pointer-events-none fixed inset-0 z-10 overflow-hidden select-none"
    >
      {PETALS.map((petal) => (
        <div
          key={petal.id}
          className="sakura-petal-fall absolute -top-8"
          style={{
            left: petal.left,
            animationDuration: petal.duration,
            animationDelay: petal.delay,
          }}
        >
          <svg
            width={petal.size}
            height={petal.size}
            viewBox="0 0 24 24"
            className="sakura-petal-sway"
            style={{
              animationDuration: petal.swayDuration,
              opacity: petal.opacity,
            }}
          >
            <path
              d="M12 2C9.2 5.4 6.5 9.2 6.5 13.4c0 3.4 2.4 6.2 5.5 7.1 3.1-.9 5.5-3.7 5.5-7.1C17.5 9.2 14.8 5.4 12 2zm0 2.6c.4.8.8 1.7 1.1 2.5-.4-.2-.7-.3-1.1-.3s-.7.1-1.1.3c.3-.8.7-1.7 1.1-2.5z"
              fill={petal.fill}
            />
          </svg>
        </div>
      ))}
    </div>
  );
};
