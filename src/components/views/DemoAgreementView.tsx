import React, { useState } from 'react';
import {
  ShieldAlert,
  FileCheck2,
  CheckCircle2,
  PenTool,
  RotateCcw,
  Sparkles,
  Download,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const DemoAgreementView: React.FC = () => {
  const { addToast } = useApp();

  const [selectedDemo, setSelectedDemo] = useState<'offer' | 'nda' | 'lease'>('offer');
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [drawnSignature, setDrawnSignature] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpVerified, setOtpVerified] = useState(false);

  const demoAgreements = {
    offer: {
      title: 'Practice Offer Letter (Simulated)',
      recipient: 'Priya Sharma (Sample Candidate)',
      role: 'Staff Software Architect',
      fee: '₹1,50,000 / month',
      period: 'Full-time / 24 months',
      clauses: [
        '1. Position and Primary Duties: The Employee shall serve in the capacity of Staff Software Architect.',
        '2. Compensation & Benefits: Gross compensation of ₹1,50,000 per month with standard health coverage.',
        '3. Intellectual Property Assignment: All innovations during working hours belong to the Company.',
        '4. At-Will Termination: 30 days notice required by either party.',
      ],
    },
    nda: {
      title: 'Practice Non-Disclosure Agreement (Simulated)',
      recipient: 'Apex Innovations LLP (Sample Partner)',
      role: 'Technology Evaluator',
      fee: 'Mutual Non-Monetary',
      period: '36 months from Disclosure Date',
      clauses: [
        '1. Confidential Information: Technical schematics, API structures, and financial projections.',
        '2. Standard of Care: The Receiving Party shall protect information with reasonable care.',
        '3. Exclusions: Public domain information or independent development without reference.',
        '4. Injunctive Relief: Breach entitles the Disclosing Party to seek immediate court relief.',
      ],
    },
    lease: {
      title: 'Practice Commercial Lease Agreement (Simulated)',
      recipient: 'Nexus Retailers Private Limited (Sample Tenant)',
      role: 'Commercial Tenant',
      fee: '₹85,000 / month + Security Deposit',
      period: '11 months renewable',
      clauses: [
        '1. Leased Premises: Unit 402, 4th Floor, Tech Hub Tower, Bengaluru, Karnataka.',
        '2. Monthly Rent: ₹85,000 due on or before the 5th calendar day of each month.',
        '3. Security Deposit: Refundable interest-free security deposit of 6 months rent.',
        '4. Permitted Use: Commercial office operations only.',
      ],
    },
  };

  const currentDoc = demoAgreements[selectedDemo];

  const handleSimulateSign = () => {
    if (!drawnSignature) {
      addToast('Signature Required', 'Please draw or apply your sample signature.', 'info');
      return;
    }
    if (selectedDemo === 'offer' && !otpVerified) {
      if (otpCode !== '123456') {
        addToast('Invalid OTP', 'For practice mode, use demo OTP code: 123456', 'error');
        return;
      }
      setOtpVerified(true);
    }
    setStep(3);
    addToast('Simulated Signing Completed', 'Practice workflow finished safely. Zero real legal agreements created.', 'success');
  };

  const handleResetDemo = () => {
    setStep(1);
    setDrawnSignature(false);
    setOtpCode('');
    setOtpVerified(false);
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Demo Sandbox Alert Banner */}
      <div className="p-4 sm:p-5 rounded-xl bg-amber-500/10 border-2 border-amber-500/30 text-amber-900 dark:text-amber-200 flex items-start gap-3">
        <ShieldAlert size={22} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <strong className="text-sm font-bold flex items-center gap-2">
            <span>SAFE PRACTICE AREA · SIMULATED DEMO MODE</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-200 dark:bg-amber-900/60 text-amber-900 dark:text-amber-100">
              NO REAL EMAILS · NO CHARGES
            </span>
          </strong>
          <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
            Practice executing agreements, testing electronic signatures, and reviewing audit trails safely without contacting real recipients or altering production database agreements.
          </p>
        </div>
      </div>

      {/* Select Demo Agreement Type */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-card">
        <div className="flex items-center gap-2">
          {(['offer', 'nda', 'lease'] as const).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => {
                setSelectedDemo(type);
                handleResetDemo();
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                selectedDemo === type
                  ? 'bg-brand-600 text-white shadow-subtle'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              {type === 'offer' ? 'Offer Letter' : type === 'nda' ? 'Non-Disclosure (NDA)' : 'Commercial Lease'}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleResetDemo}
          className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white transition-colors"
        >
          <RotateCcw size={13} />
          <span>Reset Practice</span>
        </button>
      </div>

      {/* Simulated Document Canvas */}
      <div className="p-6 sm:p-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-card space-y-6 relative overflow-hidden">
        {/* Practice Watermark */}
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center opacity-5 select-none text-slate-900 dark:text-white font-extrabold text-7xl rotate-[-25deg]">
          DEMO PRACTICE ONLY
        </div>

        {/* Step Indicator */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 text-xs">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {currentDoc.title}
            </h2>
            <span className="text-slate-500">Prepared for: {currentDoc.recipient}</span>
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px] text-slate-400">
            <span>Step {step} of 3</span>
          </div>
        </div>

        {step === 1 && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-2 gap-4 p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div>Terms: <strong>{currentDoc.period}</strong></div>
              <div>Value: <strong>{currentDoc.fee}</strong></div>
            </div>

            <div className="space-y-3">
              <h3 className="font-semibold text-slate-800 dark:text-slate-200">
                Key Standard Clauses:
              </h3>
              <div className="space-y-2 p-4 rounded-lg bg-slate-50/70 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 leading-relaxed font-serif">
                {currentDoc.clauses.map((c, i) => (
                  <p key={i} className="text-slate-700 dark:text-slate-300">{c}</p>
                ))}
              </div>
            </div>

            <div className="pt-3 flex justify-end">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white font-semibold transition-colors flex items-center gap-1.5 shadow-subtle cursor-pointer"
              >
                <span>Proceed to Simulated Signing</span>
                <PenTool size={13} />
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5 text-xs">
            <div className="space-y-2">
              <label className="font-semibold text-slate-800 dark:text-slate-200 block">
                Practice Electronic Signature:
              </label>
              <div
                onClick={() => setDrawnSignature(true)}
                className={`h-28 rounded-xl border-2 border-dashed flex items-center justify-center cursor-pointer transition-all ${
                  drawnSignature
                    ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-200 font-serif text-2xl italic'
                    : 'border-slate-300 dark:border-slate-700 hover:border-brand-500 text-slate-400 bg-slate-50 dark:bg-slate-800/50'
                }`}
              >
                {drawnSignature ? 'Priya Sharma (Signed)' : 'Click to apply sample signature'}
              </div>
            </div>

            {selectedDemo === 'offer' && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                  Simulated Email OTP Verification:
                </span>
                <p className="text-[11px] text-slate-500">
                  Enter practice verification code: <code className="font-bold text-brand-600">123456</code>
                </p>
                <input
                  type="text"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="123456"
                  className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg outline-none font-mono text-center tracking-widest text-base w-36"
                />
              </div>
            )}

            <div className="pt-3 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleSimulateSign}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold transition-colors flex items-center gap-1.5 shadow-subtle cursor-pointer"
              >
                <CheckCircle2 size={14} />
                <span>Complete Practice Signing</span>
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="text-center py-8 space-y-4 text-xs">
            <div className="h-14 w-14 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
              <FileCheck2 size={32} />
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Practice Signing Successfully Completed!
            </h3>
            <p className="text-slate-500 max-w-md mx-auto text-[11px] leading-relaxed">
              You have completed the entire simulated signing experience. In real agreements, GSIGN appends a cryptographically verified SHA-256 audit trail with tamper-evident certificate evidence.
            </p>

            <div className="pt-4 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleResetDemo}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium hover:bg-slate-50"
              >
                Try Another Agreement
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
