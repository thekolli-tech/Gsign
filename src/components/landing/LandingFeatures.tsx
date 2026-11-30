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
    <section id="features" className="border-t border-slate-200/80 bg-[#FBFBFC] py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <span className="inline-flex items-center rounded-full border border-slate-200/80 bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
            Features
          </span>
          <h2 className="mt-4 text-3xl font-bold tracking-tight text-slate-950">
            Everything You Need to Manage &amp; Sign Agreements
          </h2>
          <p className="mt-3 text-base text-slate-500">
            Built for teams that need structured templates, accurate field placement, verified signing, and reliable audit records.
          </p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURE_ITEMS.map((feature) => {
            const Icon = feature.icon;
            return (
              <div
                key={feature.title}
                className="rounded-xl border border-slate-200/80 bg-white p-6 transition-all hover:border-brand-600/25 hover:shadow-md"
              >
                <div className="mb-4 flex items-center justify-between gap-2">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                    <Icon size={20} />
                  </div>
                  {feature.badge && (
                    <span className="rounded-full bg-brand-600 px-2 py-0.5 text-[10px] font-medium text-white">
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
