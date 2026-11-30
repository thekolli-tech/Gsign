import React from 'react';

const COMPARISON_ROWS = [
  {
    capability: 'Agreement Preparation',
    gsign: 'Reusable templates + original PDF upload',
    manual: 'Manual formatting & email attachments',
    legacy: 'Templates often gated behind higher tiers',
  },
  {
    capability: 'Signing & Biometric Methods',
    gsign: 'Drawn + Email OTP + Digital Thumb + WebAuthn Passkey',
    manual: 'Wet ink only',
    legacy: 'Biometric / advanced verification often requires add-ons',
  },
  {
    capability: 'Field Placement',
    gsign: '7 structured field types per recipient',
    manual: 'Unstructured print & scan markups',
    legacy: 'Supported, often with per-seat restrictions',
  },
  {
    capability: 'Original PDF Fidelity',
    gsign: 'Direct coordinate overlay preserving layout',
    manual: 'Quality loss from repeated scanning',
    legacy: 'Varies; some tools re-render or flatten PDFs',
  },
  {
    capability: 'Signing Order & Isolation',
    gsign: 'Sequential order + strict per-recipient field locking',
    manual: 'Manual follow-ups and version conflicts',
    legacy: 'Routing rules frequently locked to business plans',
  },
  {
    capability: 'Progress & History',
    gsign: 'Live Draft, Sent, Partial & Completed states + audit log',
    manual: 'Lost in inbox threads',
    legacy: 'Detailed audit trails often gated by tier',
  },
  {
    capability: 'Completion & Branding',
    gsign: 'Completion certificate, SHA-256 integrity & custom branding',
    manual: 'No tamper-evident activity record',
    legacy: 'Custom branding typically requires enterprise plans',
  },
];

export const LandingComparison: React.FC = () => {
  return (
    <section id="compare" className="border-t border-slate-200/80 bg-slate-100/60 py-20">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <span className="inline-flex items-center rounded-full border border-slate-200/80 bg-white px-3 py-1 text-xs font-medium text-slate-700">
            Comparison
          </span>
          <h2 className="mt-4 text-3xl font-bold tracking-tight text-slate-950">
            How GSIGN Differs from Paper &amp; Legacy Tools
          </h2>
          <p className="mt-3 text-base text-slate-500">
            Replace fragmented manual signing and rigid legacy workflows with one structured agreement lifecycle.
          </p>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90">
                  <th className="px-5 py-3.5 font-semibold text-slate-700">Capability</th>
                  <th className="px-5 py-3.5 font-bold text-brand-600">GSIGN</th>
                  <th className="px-5 py-3.5 font-medium text-slate-500">Manual / Paper</th>
                  <th className="px-5 py-3.5 font-medium text-slate-500">Typical Legacy Tools</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {COMPARISON_ROWS.map((row, idx) => (
                  <tr
                    key={row.capability}
                    className={idx % 2 === 1 ? 'bg-slate-50/50' : 'bg-white'}
                  >
                    <td className="px-5 py-3.5 font-medium text-slate-900">{row.capability}</td>
                    <td className="px-5 py-3.5 font-medium text-emerald-600">{row.gsign}</td>
                    <td className="px-5 py-3.5 text-slate-500">{row.manual}</td>
                    <td className="px-5 py-3.5 text-slate-500">{row.legacy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
};
