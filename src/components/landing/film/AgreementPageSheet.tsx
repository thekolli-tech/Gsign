import React from 'react';
import { ShieldCheck } from 'lucide-react';

interface AgreementPageSheetProps {
  pageNumber: string;
  totalPages?: string;
  articleLabel: string;
  headerNote?: string;
  children: React.ReactNode;
  className?: string;
}

/**
 * Physical Liquid Glass Agreement Page wrapper with running legal header,
 * page-stack depth shadow beneath, and formal page-turn footer stamp.
 */
export const AgreementPageSheet: React.FC<AgreementPageSheetProps> = ({
  pageNumber,
  totalPages = '06',
  articleLabel,
  headerNote = 'GSIGN MASTER STORY AGREEMENT · REF: GS-2026',
  children,
  className = '',
}) => {
  return (
    <div className={`relative mx-auto w-full max-w-6xl px-3 sm:px-6 ${className}`}>
      {/* Stacked paper sheets underneath for physical document depth */}
      <div className="pointer-events-none mx-4 -mb-3 h-4 rounded-t-3xl border border-b-0 border-[#E8A8B8]/40 dark:border-[#C86B82]/20 bg-white/40 dark:bg-[#3B2429]/40 backdrop-blur-sm" />

      <article className="relative overflow-hidden rounded-3xl border border-[#C86B82]/45 dark:border-[#E8A8B8]/25 bg-white/88 dark:bg-[#2F1D21]/90 backdrop-blur-2xl shadow-[0_24px_64px_-16px_rgba(122,30,51,0.22)] dark:shadow-[0_28px_72px_-16px_rgba(0,0,0,0.65)]">
        {/* Top Legal Page Running Header */}
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8A8B8]/55 dark:border-[#C86B82]/25 bg-[#FDF5F7]/85 dark:bg-[#26161A]/85 px-5 py-3 sm:px-8">
          <div className="flex items-center gap-2.5">
            <span className="h-2 w-2 rounded-full bg-[#9E3F55] dark:bg-[#E8A8B8]" />
            <span className="font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.18em] text-[#7A1E33] dark:text-[#E8A8B8]">
              {articleLabel}
            </span>
          </div>
          <div className="flex items-center gap-3 font-mono text-[10px] font-semibold text-[#2B1B1E]/65 dark:text-[#F6D5DC]/65">
            <span className="hidden sm:inline">{headerNote}</span>
            <span className="rounded-full border border-[#C86B82]/40 bg-white/80 dark:bg-[#3B2429] px-2.5 py-0.5 text-[#7A1E33] dark:text-[#F6D5DC]">
              PAGE {pageNumber} / {totalPages}
            </span>
          </div>
        </header>

        {/* Subtle Left Margin Legal Redline */}
        <div className="relative">
          <div className="pointer-events-none absolute top-0 bottom-0 left-5 sm:left-8 hidden md:block w-[1px] bg-[#E8A8B8]/35 dark:bg-[#C86B82]/20" />
          <div className="relative px-5 py-7 sm:px-10 sm:py-9 md:pl-14">
            {children}
          </div>
        </div>

        {/* Bottom Legal Page Running Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E8A8B8]/45 dark:border-[#C86B82]/20 bg-[#FDF5F7]/65 dark:bg-[#26161A]/70 px-5 py-2.5 sm:px-8 text-[10px] font-mono text-[#2B1B1E]/65 dark:text-[#F6D5DC]/65">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck size={12} className="text-[#9E3F55] dark:text-[#E8A8B8]" />
            <span>GSIGN ELECTRONIC AGREEMENT RECORD · SHA-256 PROTECTED</span>
          </span>
          <span>INITIALS: [ GSIGN ] · PAGE {pageNumber}</span>
        </footer>
      </article>
    </div>
  );
};
