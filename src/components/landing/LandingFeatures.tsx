import React from 'react';
import {
  Sparkles,
  PenTool,
  ScanText,
  FolderLock,
  Mic,
  MessageCircle,
  ArrowRight,
  FileText,
} from 'lucide-react';
import { useScrollReveal } from './useScrollReveal';
import { SpotlightTiltCard } from './MotionPrimitives';

const FEATURES = [
  {
    icon: Sparkles,
    title: 'AI Agreement Creator',
    description: 'Generate agreements with simple prompts.',
    tone: 'bg-violet-50 text-violet-700',
  },
  {
    icon: PenTool,
    title: 'E-Signature',
    description: 'Sign documents electronically.',
    tone: 'bg-violet-50 text-violet-700',
  },
  {
    icon: ScanText,
    title: 'Smart Document Scan',
    description: 'Upload and extract information.',
    tone: 'bg-purple-50 text-purple-700',
  },
  {
    icon: FolderLock,
    title: 'Document Vault',
    description: 'Store and manage important files.',
    tone: 'bg-violet-50 text-violet-700',
  },
  {
    icon: Mic,
    title: 'AI Voice Assistant',
    description: 'Speak and get results.',
    tone: 'bg-fuchsia-50 text-fuchsia-700',
  },
  {
    icon: MessageCircle,
    title: 'WhatsApp Integration',
    description: 'Share and track easily.',
    tone: 'bg-emerald-50 text-emerald-600',
  },
];

export const LandingFeatures: React.FC = () => {
  const { ref, visible } = useScrollReveal<HTMLElement>(0.12);

  return (
    <section ref={ref} id="features" className="py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className={`mx-auto max-w-2xl text-center landing-reveal ${visible ? 'is-visible' : ''}`}>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-violet-700 dark:text-rose-300">
            POWERFUL FEATURES
          </p>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950 dark:text-rose-50 sm:text-4xl">
            Everything You Need in One Platform
          </h2>
        </div>

        {/* Mobile quick 3-pill summary matching reference */}
        <div className="mt-8 grid grid-cols-3 gap-2.5 sm:hidden">
          {[
            { icon: FileText, label: 'Create Agreements' },
            { icon: PenTool, label: 'Sign Documents' },
            { icon: FolderLock, label: 'Manage Files' },
          ].map(({ icon: Icon, label }, idx) => (
            <div
              key={label}
              style={{ transitionDelay: `${idx * 70}ms` }}
              className={`rounded-2xl border border-violet-100 dark:border-rose-300/20 bg-white dark:bg-[#2D1926] p-3 text-center shadow-xs landing-reveal ${visible ? 'is-visible' : ''}`}
            >
              <span className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 dark:bg-rose-950/70 text-violet-700 dark:text-rose-300">
                <Icon size={17} />
              </span>
              <div className="mt-2 text-[11px] font-semibold leading-tight text-slate-800 dark:text-rose-100">{label}</div>
            </div>
          ))}
        </div>

        <div className="mt-8 grid gap-4 sm:mt-10 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((item, idx) => {
            const Icon = item.icon;
            return (
              <SpotlightTiltCard
                key={item.title}
                maxTilt={7}
                style={{ transitionDelay: `${idx * 75}ms` }}
                className={`group flex items-center justify-between gap-4 rounded-2xl liquid-glass p-5 transition-all duration-300 hover:shadow-xl hover:border-violet-300 dark:hover:border-rose-300/45 landing-reveal ${visible ? 'is-visible' : ''}`}
              >
                <div className="relative z-10 flex items-center gap-3.5 min-w-0">
                  <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${item.tone} dark:bg-rose-950/70 dark:text-rose-300 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3`}>
                    <Icon size={20} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-950 dark:text-rose-50">{item.title}</h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-rose-200/75">{item.description}</p>
                  </div>
                </div>
                <ArrowRight size={15} className="relative z-10 shrink-0 text-slate-400 dark:text-rose-300/60 transition-transform duration-300 group-hover:translate-x-1 group-hover:text-violet-700 dark:group-hover:text-rose-200" />
              </SpotlightTiltCard>
            );
          })}
        </div>
      </div>
    </section>
  );
};
