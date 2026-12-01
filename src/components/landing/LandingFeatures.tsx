import React from 'react';
import {
  CheckCircle2,
  FileCheck2,
  FileText,
  History,
  Layers,
  LayoutTemplate,
  PenTool,
  ShieldCheck,
  Users,
} from 'lucide-react';

const FEATURE_ITEMS = [
  {
    title: 'Agreement Creation & PDF Upload',
    description:
      'Prepare new agreements from scratch or upload existing multi-page PDF documents while preserving original formatting.',
    icon: FileText,
    badge: 'Core',
  },
  {
    title: 'Reusable Document Templates',
    description:
      'Build standardized agreement templates with pre-configured fields and recipient roles for faster repeat workflows.',
    icon: LayoutTemplate,
  },
  {
    title: '7 Signing Field Types',
    description:
      'Place Signature, Initials, Full Name, Date, Text Input, Checkbox, and Company Name fields directly on document pages.',
    icon: Layers,
  },
  {
    title: 'Recipient & Signing Order Control',
    description:
      'Assign specific fields to individual recipients and enforce sequential signing order across multiple parties.',
    icon: Users,
  },
  {
    title: 'Electronic Signature Collection',
    description:
      'Capture drawn signatures and recipient field responses cleanly inside the dedicated recipient signing portal.',
    icon: PenTool,
  },
  {
    title: 'Biometric & Verified Signing',
    description:
      'Support drawn signatures, email OTP verification, digital thumb impressions, and WebAuthn device biometric/passkey checks.',
    icon: ShieldCheck,
    badge: 'Biometric',
  },
  {
    title: 'Real-Time Agreement Tracking',
    description:
      'Monitor every agreement across Draft, Sent, Partially signed, and Completed states from your workspace.',
    icon: CheckCircle2,
  },
  {
    title: 'Document History & Audit Trail',
    description:
      'Maintain timestamped signing records, verification metadata, and downloadable completion certificates.',
    icon: History,
  },
  {
    title: 'Final Signed PDFs & Branding',
    description:
      'Download completed signed PDFs with overlaid signatures, integrity hashes, team roles, and custom workspace branding.',
    icon: FileCheck2,
  },
];

export const LandingFeatures: React.FC = () => {
  return (
    <section id="features" className="py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <span className="inline-flex items-center rounded-full glass-panel px-3.5 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
            Capabilities
          </span>
          <h2 className="mt-4 text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white">
            Everything You Need to Manage &amp; Sign Agreements
          </h2>
          <p className="mt-3 text-base text-slate-600 dark:text-slate-300">
            Built for teams that need structured templates, accurate field placement, verified signing, and reliable audit records.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURE_ITEMS.map((feature) => {
            const Icon = feature.icon;
            return (
              <div
                key={feature.title}
                className="rounded-3xl glass-panel p-6 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-glass-lg"
              >
                <div className="mb-4 flex items-center justify-between gap-2">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500/15 to-sky-400/15 border border-indigo-400/20 text-indigo-600 dark:text-indigo-400">
                    <Icon size={20} />
                  </div>
                  {feature.badge && (
                    <span className="glass-ai-pill px-2.5 py-0.5 text-[10px]">
                      {feature.badge}
                    </span>
                  )}
                </div>
                <h3 className="text-base font-semibold text-slate-950">{feature.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-500">
                  {feature.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
