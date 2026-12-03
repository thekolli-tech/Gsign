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
    tone: 'bg-indigo-50 text-indigo-700',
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
  return (
    <section id="features" className="bg-[#faf8ff] py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-violet-700">
            POWERFUL FEATURES
          </p>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
            Everything You Need in One Platform
          </h2>
        </div>

        {/* Mobile quick 3-pill summary matching reference */}
        <div className="mt-8 grid grid-cols-3 gap-2.5 sm:hidden">
          {[
            { icon: FileText, label: 'Create Agreements' },
            { icon: PenTool, label: 'Sign Documents' },
            { icon: FolderLock, label: 'Manage Files' },
          ].map(({ icon: Icon, label }) => (
            <div key={label} className="rounded-2xl border border-violet-100 bg-white p-3 text-center shadow-xs">
              <span className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
                <Icon size={17} />
              </span>
              <div className="mt-2 text-[11px] font-semibold leading-tight text-slate-800">{label}</div>
            </div>
          ))}
        </div>

        <div className="mt-8 grid gap-4 sm:mt-10 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="group flex items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-all hover:border-violet-200 hover:shadow-md"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${item.tone}`}>
                    <Icon size={20} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-950">{item.title}</h3>
                    <p className="mt-0.5 text-xs text-slate-500">{item.description}</p>
                  </div>
                </div>
                <ArrowRight size={15} className="shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-violet-700" />
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
