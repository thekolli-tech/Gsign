import React from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Edit3,
  Paperclip,
  Plus,
  RefreshCw,
  Save,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { getAgreementFinancialProfile } from '../../utils/agreementFinancialConfig';
import { DynamicFieldRenderer, DynamicFieldSchema } from './DynamicFieldRenderer';

export interface LegalPaperSection {
  id: string;
  title: string;
  description?: string;
  fields: DynamicFieldSchema[];
}

export interface LegalPaperSchema {
  slug: string;
  categorySlug: string;
  name: string;
  purpose: string;
  templateVersion: string;
  department: string;
  requiresLegalReview: boolean;
  eSignEligibility: 'eligible' | 'conditional_review' | 'excluded_by_it_act';
  isCustom?: boolean;
  draftingNote: string;
  stampDutyNote: string;
  registrationNote: string;
  supportingDocuments: string[];
  sections: LegalPaperSection[];
}

interface LegalPaperTemplateBuilderProps {
  schema: LegalPaperSchema;
  step: number;
  setStep: (step: number) => void;
  formData: Record<string, any>;
  onFieldChange: (key: string, value: any) => void;
  fieldErrors: Record<string, string>;
  companyName: string;
  companyLogoUrl?: string;
  generatedContent: string;
  onChangeGeneratedContent: (val: string) => void;
  generating: boolean;
  onGenerateClauses: (allowPlaceholders?: boolean) => Promise<boolean>;
  attachments: any[];
  uploadingAtt: boolean;
  onUploadSupportingFile: (e: React.ChangeEvent<HTMLInputElement>, label?: string) => void;
  onRemoveAttachment: (id: string) => void;
  savingDraft: boolean;
  finalizing: boolean;
  onSaveDraft: () => void;
  onFinalize: (status: 'Draft' | 'Awaiting OTP') => void;
  onChangeTemplate: () => void;
}

const PAPER_STEPS = [
  'Parties & Terms',
  'Agreement Clauses',
  'Schedules & Fees',
  'Execution & Witnesses',
  'Preview & Send',
];

export const LegalPaperTemplateBuilder: React.FC<LegalPaperTemplateBuilderProps> = ({
  schema,
  step,
  setStep,
  formData,
  onFieldChange,
  fieldErrors,
  companyName,
  companyLogoUrl,
  generatedContent,
  onChangeGeneratedContent,
  generating,
  onGenerateClauses,
  attachments,
  uploadingAtt,
  onUploadSupportingFile,
  onRemoveAttachment,
  savingDraft,
  finalizing,
  onSaveDraft,
  onFinalize,
  onChangeTemplate,
}) => {
  const [editingClauses, setEditingClauses] = React.useState(false);

  const parties: any[] = Array.isArray(formData.parties) && formData.parties.length >= 2
    ? formData.parties
    : [
        { role: 'First Party', entity_type: 'Company', legal_name: companyName || '', email: '', phone: '', address: '' },
        { role: 'Second Party', entity_type: 'Individual', legal_name: '', email: '', phone: '', address: '' },
      ];

  const party1 = parties[0] || {};
  const party2 = parties[1] || {};
  const profile = getAgreementFinancialProfile(schema.name, schema.slug);

  const updateParty = (index: number, key: string, val: string) => {
    const next = [...parties];
    next[index] = { ...(next[index] || {}), [key]: val };
    onFieldChange('parties', next);
  };

  const addExtraParty = () => {
    const next = [
      ...parties,
      { role: `Party #${parties.length + 1}`, entity_type: 'Individual', legal_name: '', email: '', phone: '', address: '' },
    ];
    onFieldChange('parties', next);
  };

  const removeExtraParty = (idx: number) => {
    if (idx < 2) return;
    onFieldChange(
      'parties',
      parties.filter((_, i) => i !== idx),
    );
  };

  const scheduleSections = schema.sections.filter(
    (s) => s.id !== 'document_control' && s.id !== 'parties' && s.id !== 'execution_safeguards',
  );
  const executionSection = schema.sections.find((s) => s.id === 'execution_safeguards');

  const handleNextFromStep = async () => {
    if (step === 1) {
      if (!String(party1.legal_name || '').trim() || !String(party2.legal_name || '').trim() || !String(party2.email || '').trim()) {
        return onGenerateClauses(true);
      }
      if (!generatedContent) {
        await onGenerateClauses(true);
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      setStep(3);
      return;
    }
    if (step === 3) {
      const ok = await onGenerateClauses(true);
      if (ok) setStep(4);
      return;
    }
    if (step === 4) {
      setStep(5);
    }
  };

  const estimatedFeeValue = Number(
    formData.monthly_rent ||
      formData.principal_amount ||
      formData.total_contract_value ||
      formData.sale_consideration ||
      formData.fee_amount ||
      0,
  );

  return (
    <div className="space-y-4">
      {/* Top 5-Step Legal Stepper */}
      <div className="glass-surface-subtle rounded-2xl p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {PAPER_STEPS.map((label, idx) => {
            const num = idx + 1;
            const active = step === num;
            const done = step > num;
            return (
              <button
                key={label}
                type="button"
                onClick={() => setStep(num)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-brand-600 text-white shadow-sm'
                    : done
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                      : 'bg-white/60 dark:bg-slate-900/50 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-800'
                }`}
              >
                <span className="font-mono font-bold">{num}.</span>
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onChangeTemplate}
          className="glass-btn-secondary px-3 py-1.5 rounded-lg text-[11px] shrink-0"
        >
          <ArrowLeft size={12} />
          <span>All Templates</span>
        </button>
      </div>

      {/* Centered Formal Legal-Paper Document Container */}
      <div className="max-w-4xl mx-auto bg-white text-slate-900 rounded-xl border border-slate-200 shadow-xl overflow-hidden">
        <div className="border-l-4 border-rose-200 p-5 sm:p-8 space-y-6">
          {/* Repeated Double-Bordered Organization Letterhead */}
          <div className="border-b-2 border-double border-slate-300 pb-4 text-center space-y-1">
            <div className="flex items-center justify-center gap-2.5">
              {companyLogoUrl && (
                <img src={companyLogoUrl} alt={companyName} className="h-7 max-w-[120px] object-contain" />
              )}
              <h2 className="font-serif text-base sm:text-lg font-bold tracking-wide uppercase text-slate-900">
                {companyName || 'Organization'}
              </h2>
            </div>
            <div className="text-[11px] font-sans text-slate-500">
              {schema.department} Department · Template v{schema.templateVersion} · {formData.jurisdiction || 'India'}
            </div>
          </div>

          {/* Centered Underlined Agreement Title */}
          <div className="text-center">
            <h3 className="inline-block font-serif text-sm sm:text-base font-bold uppercase tracking-widest text-slate-900 border-b-2 border-slate-800 pb-1">
              {formData.document_title || schema.name}
            </h3>
          </div>

          {schema.eSignEligibility === 'excluded_by_it_act' && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 flex items-start gap-2 text-xs font-sans text-rose-800">
              <ShieldAlert size={15} className="shrink-0 mt-0.5" />
              <div>
                <strong>IT Act First Schedule Notice:</strong> {schema.name} may require physical/registered execution. You may prepare and save as Draft here.
              </div>
            </div>
          )}

          {/* STEP 1: PARTIES DETAILS & PREAMBLE (Inline Underlined Inputs) */}
          {step === 1 && (
            <div className="space-y-6 font-serif text-[13.5px] leading-relaxed text-slate-800">
              <p>
                THIS{' '}
                <strong className="uppercase">{formData.document_title || schema.name}</strong> is made and entered into at{' '}
                <input
                  type="text"
                  value={formData.dispute_city || ''}
                  onChange={(e) => onFieldChange('dispute_city', e.target.value)}
                  placeholder="City (e.g. Bengaluru)"
                  className="inline-block w-40 px-1.5 py-0.5 bg-transparent border-b border-slate-400 focus:border-brand-600 outline-none font-sans text-xs text-slate-900"
                />{' '}
                on this date{' '}
                <input
                  type="date"
                  value={formData.effective_date || ''}
                  onChange={(e) => onFieldChange('effective_date', e.target.value)}
                  className="inline-block px-1.5 py-0.5 bg-transparent border-b border-slate-400 focus:border-brand-600 outline-none font-sans text-xs text-slate-900"
                />
                , <strong>BY AND BETWEEN:</strong>
              </p>

              {/* First Party Block */}
              <div className="pl-3 sm:pl-5 space-y-2 border-l-2 border-slate-200">
                <p>
                  <strong>{party1.role || 'FIRST PARTY'}:</strong>{' '}
                  <input
                    type="text"
                    value={party1.legal_name || ''}
                    onChange={(e) => updateParty(0, 'legal_name', e.target.value)}
                    placeholder="Organization / First Party Legal Name *"
                    className="inline-block w-64 max-w-full px-1.5 py-0.5 bg-transparent border-b border-slate-400 focus:border-brand-600 outline-none font-sans text-xs font-semibold text-slate-900"
                  />{' '}
                  (
                  <select
                    value={party1.entity_type || 'Company'}
                    onChange={(e) => updateParty(0, 'entity_type', e.target.value)}
                    className="inline-block px-1 py-0.5 bg-transparent border-b border-slate-400 outline-none font-sans text-xs text-slate-700"
                  >
                    <option value="Company">Company</option>
                    <option value="LLP">LLP</option>
                    <option value="Partnership">Partnership</option>
                    <option value="Proprietorship">Proprietorship</option>
                    <option value="Individual">Individual</option>
                  </select>
                  ), Email:{' '}
                  <input
                    type="email"
                    value={party1.email || ''}
                    onChange={(e) => updateParty(0, 'email', e.target.value)}
                    placeholder="issuer@company.com *"
                    className="inline-block w-52 max-w-full px-1.5 py-0.5 bg-transparent border-b border-slate-400 focus:border-brand-600 outline-none font-sans text-xs text-slate-900"
                  />
                  , having its registered/business address at{' '}
                  <input
                    type="text"
                    value={party1.address || ''}
                    onChange={(e) => updateParty(0, 'address', e.target.value)}
                    placeholder="Registered / Office Address *"
                    className="inline-block w-80 max-w-full px-1.5 py-0.5 bg-transparent border-b border-slate-400 focus:border-brand-600 outline-none font-sans text-xs text-slate-900"
                  />
                  .
                </p>
              </div>

              <p className="font-bold">AND</p>

              {/* Second Party (Recipient) Block */}
              <div className="pl-3 sm:pl-5 space-y-2 border-l-2 border-brand-200">
                <p>
                  <strong>{party2.role || 'SECOND PARTY / RECIPIENT'}:</strong>{' '}
                  <input
                    type="text"
                    value={party2.legal_name || ''}
                    onChange={(e) => updateParty(1, 'legal_name', e.target.value)}
                    placeholder="Full Legal Name *"
                    className="inline-block w-56 max-w-full px-1.5 py-0.5 bg-transparent border-b border-slate-400 focus:border-brand-600 outline-none font-sans text-xs font-semibold text-slate-900"
                  />
                  , Capacity:{' '}
                  <select
                    value={party2.entity_type || 'Individual'}
                    onChange={(e) => updateParty(1, 'entity_type', e.target.value)}
                    className="inline-block px-1 py-0.5 bg-transparent border-b border-slate-400 outline-none font-sans text-xs text-slate-700"
                  >
                    <option value="Individual">Individual</option>
                    <option value="Company">Company</option>
                    <option value="LLP">LLP</option>
                    <option value="Partnership">Partnership</option>
                    <option value="Proprietorship">Proprietorship</option>
                  </select>
                  , Email (for OTP &amp; Signing Link):{' '}
                  <input
                    type="email"
                    value={party2.email || ''}
                    onChange={(e) => updateParty(1, 'email', e.target.value)}
                    placeholder="recipient@email.com *"
                    className="inline-block w-52 max-w-full px-1.5 py-0.5 bg-transparent border-b border-slate-400 focus:border-brand-600 outline-none font-sans text-xs text-slate-900"
                  />
                  , Phone:{' '}
                  <input
                    type="tel"
                    value={party2.phone || ''}
                    onChange={(e) => updateParty(1, 'phone', e.target.value)}
                    placeholder="+91 ..."
                    className="inline-block w-36 max-w-full px-1.5 py-0.5 bg-transparent border-b border-slate-400 focus:border-brand-600 outline-none font-sans text-xs text-slate-900"
                  />
                  , residing/located at{' '}
                  <input
                    type="text"
                    value={party2.address || ''}
                    onChange={(e) => updateParty(1, 'address', e.target.value)}
                    placeholder="Complete Residential / Registered Address *"
                    className="inline-block w-80 max-w-full px-1.5 py-0.5 bg-transparent border-b border-slate-400 focus:border-brand-600 outline-none font-sans text-xs text-slate-900"
                  />
                  .
                </p>

                {parties.slice(2).map((ep, idx) => (
                  <div key={idx + 2} className="pt-2 border-t border-slate-200 flex flex-wrap items-center gap-2 font-sans text-xs">
                    <span className="font-semibold text-slate-700">Additional Party #{idx + 3}:</span>
                    <input
                      type="text"
                      value={ep.legal_name || ''}
                      onChange={(e) => updateParty(idx + 2, 'legal_name', e.target.value)}
                      placeholder="Full Name"
                      className="px-2 py-1 border-b border-slate-300 outline-none"
                    />
                    <input
                      type="email"
                      value={ep.email || ''}
                      onChange={(e) => updateParty(idx + 2, 'email', e.target.value)}
                      placeholder="Email"
                      className="px-2 py-1 border-b border-slate-300 outline-none"
                    />
                    <input
                      type="text"
                      value={ep.address || ''}
                      onChange={(e) => updateParty(idx + 2, 'address', e.target.value)}
                      placeholder="Address"
                      className="px-2 py-1 border-b border-slate-300 outline-none flex-1 min-w-[160px]"
                    />
                    <button
                      type="button"
                      onClick={() => removeExtraParty(idx + 2)}
                      className="text-rose-600 hover:underline inline-flex items-center gap-1"
                    >
                      <Trash2 size={12} /> Remove
                    </button>
                  </div>
                ))}

                <div>
                  <button
                    type="button"
                    onClick={addExtraParty}
                    className="inline-flex items-center gap-1 text-[11px] font-sans font-medium text-brand-700 hover:underline cursor-pointer"
                  >
                    <Plus size={12} /> Add Co-Signatory / Additional Party
                  </button>
                </div>
              </div>

              {/* WHEREAS Recitals */}
              <div className="space-y-1.5">
                <div className="text-center font-bold tracking-wider">WHEREAS:</div>
                <ol className="list-[lower-alpha] pl-6 space-y-1 text-[13px]">
                  <li>{schema.purpose}</li>
                  <li>
                    The Parties wish to record their mutual covenants, commercial consideration, and execution terms under{' '}
                    {formData.document_title || schema.name}.
                  </li>
                  <li>{schema.draftingNote}</li>
                </ol>
              </div>

              {/* 2x2 Underlined Summary Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 font-sans">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                    Agreement Title
                  </label>
                  <input
                    type="text"
                    value={formData.document_title ?? schema.name}
                    onChange={(e) => onFieldChange('document_title', e.target.value)}
                    className="w-full px-1 py-1.5 bg-transparent border-b border-slate-400 focus:border-brand-600 outline-none text-xs font-medium text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                    {profile.periodLabel}
                  </label>
                  <input
                    type="text"
                    value={formData.term_duration ?? profile.defaultPeriod}
                    onChange={(e) => onFieldChange('term_duration', e.target.value)}
                    placeholder={profile.periodPlaceholder}
                    className="w-full px-1 py-1.5 bg-transparent border-b border-slate-400 focus:border-brand-600 outline-none text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                    Governing State
                  </label>
                  <input
                    type="text"
                    value={formData.state_name || ''}
                    onChange={(e) => onFieldChange('state_name', e.target.value)}
                    placeholder="e.g. Maharashtra / Karnataka"
                    className="w-full px-1 py-1.5 bg-transparent border-b border-slate-400 focus:border-brand-600 outline-none text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                    Dispute Resolution Mode
                  </label>
                  <select
                    value={formData.dispute_resolution || 'Courts of competent jurisdiction'}
                    onChange={(e) => onFieldChange('dispute_resolution', e.target.value)}
                    className="w-full px-1 py-1.5 bg-transparent border-b border-slate-400 focus:border-brand-600 outline-none text-xs text-slate-900"
                  >
                    <option value="Courts of competent jurisdiction">Courts of competent jurisdiction</option>
                    <option value="Arbitration under Arbitration & Conciliation Act, 1996">
                      Arbitration (Arbitration &amp; Conciliation Act, 1996)
                    </option>
                    <option value="Mediation followed by Arbitration">Mediation followed by Arbitration</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: AGREEMENT CLAUSES */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-serif text-xs sm:text-sm font-bold uppercase tracking-wide text-slate-800">
                  IT IS HEREBY AGREED AND RECORDED AS FOLLOWS:
                </div>
                <div className="flex items-center gap-2 font-sans">
                  <button
                    type="button"
                    onClick={() => void onGenerateClauses(true)}
                    disabled={generating}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <RefreshCw size={11} className={generating ? 'animate-spin' : ''} />
                    <span>{generating ? 'Generating...' : 'Regenerate Clauses'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingClauses((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Edit3 size={11} />
                    <span>{editingClauses ? 'Done Editing' : 'Edit Clauses'}</span>
                  </button>
                </div>
              </div>

              {editingClauses ? (
                <textarea
                  rows={16}
                  value={generatedContent}
                  onChange={(e) => onChangeGeneratedContent(e.target.value)}
                  className="w-full p-4 rounded-lg border border-slate-300 bg-slate-50 font-serif text-xs leading-relaxed text-slate-900 outline-none focus:border-brand-600"
                />
              ) : (
                <div className="p-4 sm:p-5 rounded-lg border border-slate-200 bg-slate-50/50 max-h-[440px] overflow-y-auto font-serif text-[13px] leading-relaxed text-slate-800 whitespace-pre-wrap">
                  {generatedContent || (generating ? 'Generating structured legal clauses...' : 'Click "Regenerate Clauses" to populate clauses for this agreement.')}
                </div>
              )}
            </div>
          )}

          {/* STEP 3: SCHEDULES & FEES */}
          {step === 3 && (
            <div className="space-y-5">
              <div className="text-center font-serif text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-2">
                SCHEDULE &apos;A&apos;: COMMERCIAL, FINANCIAL &amp; SPECIFIC TERMS
              </div>

              <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/70 grid grid-cols-1 sm:grid-cols-2 gap-4 font-sans">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    {profile.feeLabel}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={formData.fee_amount ?? estimatedFeeValue}
                    onChange={(e) => onFieldChange('fee_amount', e.target.value)}
                    placeholder={profile.feePlaceholder}
                    className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-md text-xs text-slate-900"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">{profile.feeHelper}</p>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    {profile.periodLabel}
                  </label>
                  <input
                    type="text"
                    value={formData.term_duration ?? profile.defaultPeriod}
                    onChange={(e) => onFieldChange('term_duration', e.target.value)}
                    placeholder={profile.periodPlaceholder}
                    className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-md text-xs text-slate-900"
                  />
                </div>
              </div>

              {scheduleSections.map((section) => (
                <div key={section.id} className="space-y-3 pt-2 border-t border-slate-200">
                  <div>
                    <h4 className="font-sans text-xs font-bold uppercase tracking-wider text-slate-800">
                      {section.title}
                    </h4>
                    {section.description && (
                      <p className="font-sans text-[11px] text-slate-500">{section.description}</p>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 font-sans">
                    {section.fields.map((field) => (
                      <DynamicFieldRenderer
                        key={field.key}
                        field={field}
                        value={formData[field.key]}
                        scopeValues={formData}
                        onChange={onFieldChange}
                        errorMsg={fieldErrors[field.key]}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* STEP 4: EXECUTION & WITNESSES */}
          {step === 4 && (
            <div className="space-y-5 font-sans">
              <div className="text-center font-serif text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-2">
                EXECUTION, WITNESSES &amp; SUPPORTING RECORDS
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    FIRST PARTY — ISSUER
                  </div>
                  <div className="text-xs font-bold text-slate-900">{party1.legal_name || companyName}</div>
                  <div className="text-[11px] text-slate-500">{party1.email || 'Authorized Digital Execution'}</div>
                </div>
                <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    SECOND PARTY — SIGNATORY
                  </div>
                  <div className="text-xs font-bold text-slate-900">{party2.legal_name || 'Counterparty'}</div>
                  <div className="text-[11px] text-slate-500">
                    {party2.email || 'Email required for OTP & Signing Link'}
                  </div>
                </div>
              </div>

              {executionSection && (
                <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/50 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {executionSection.fields.map((field) => (
                    <DynamicFieldRenderer
                      key={field.key}
                      field={field}
                      value={formData[field.key]}
                      scopeValues={formData}
                      onChange={onFieldChange}
                      errorMsg={fieldErrors[field.key]}
                    />
                  ))}
                </div>
              )}

              <div className="space-y-2.5">
                <div className="text-xs font-bold text-slate-800">Supporting Documents (Optional)</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {schema.supportingDocuments.map((docLabel, i) => (
                    <div key={i} className="p-2.5 rounded-lg border border-slate-200 flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-700 truncate">{docLabel}</span>
                      <label className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 text-[11px] cursor-pointer hover:bg-slate-50 shrink-0">
                        <Paperclip size={11} />
                        <span>Attach</span>
                        <input
                          type="file"
                          multiple
                          className="hidden"
                          onChange={(e) => void onUploadSupportingFile(e, docLabel)}
                        />
                      </label>
                    </div>
                  ))}
                </div>
                {uploadingAtt && <p className="text-[11px] text-brand-600">Uploading attachment...</p>}
                {attachments.length > 0 && (
                  <div className="space-y-1">
                    {attachments.map((att) => (
                      <div key={att.id} className="flex items-center justify-between text-xs px-3 py-1.5 rounded bg-slate-50 border border-slate-200">
                        <span className="truncate">{att.fileName}</span>
                        <button
                          type="button"
                          onClick={() => onRemoveAttachment(att.id)}
                          className="text-rose-600 hover:underline text-[11px]"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 5: OFFICIAL RECEIPT & SEND */}
          {step === 5 && (
            <div className="space-y-5 font-sans">
              <div className="border-2 border-slate-300 rounded-lg p-4 sm:p-5 bg-slate-50/70 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <div className="flex items-center gap-2 text-emerald-700 font-bold text-xs uppercase tracking-wider">
                    <CheckCircle2 size={15} />
                    <span>Ready for Execution &amp; Dispatch</span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-500">v{schema.templateVersion}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-[10px] uppercase text-slate-500 block">Agreement Type</span>
                    <span className="font-semibold text-slate-900">{formData.document_title || schema.name}</span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase text-slate-500 block">Primary Recipient</span>
                    <span className="font-semibold text-slate-900">
                      {party2.legal_name || 'Counterparty'} ({party2.email || 'No email'})
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase text-slate-500 block">{profile.feeLabel}</span>
                    <span className="font-semibold text-slate-900">
                      ₹{Number(formData.fee_amount ?? estimatedFeeValue ?? 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase text-slate-500 block">{profile.periodLabel}</span>
                    <span className="font-semibold text-slate-900">{formData.term_duration || profile.defaultPeriod}</span>
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-lg border border-slate-200 bg-white max-h-60 overflow-y-auto font-serif text-xs leading-relaxed text-slate-700 whitespace-pre-wrap">
                {generatedContent || 'Draft clauses will be generated upon dispatch.'}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onSaveDraft}
                  disabled={savingDraft || finalizing}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  <Save size={13} />
                  <span>{savingDraft ? 'Saving...' : 'Save as Draft'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onFinalize('Awaiting OTP')}
                  disabled={finalizing || schema.eSignEligibility === 'excluded_by_it_act'}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold shadow-sm disabled:opacity-45 cursor-pointer"
                >
                  <Send size={13} />
                  <span>{finalizing ? 'Dispatching...' : 'Send for Signing (Email OTP) ✓'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Bottom Legal-Paper Navigation Bar (← Back | Page X of 5 | Next →) */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-between text-xs font-sans text-slate-600">
            <button
              type="button"
              disabled={step <= 1}
              onClick={() => setStep(Math.max(1, step - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              <ArrowLeft size={13} />
              <span>Back</span>
            </button>
            <span className="font-serif italic text-slate-500">
              Page {step} of {PAPER_STEPS.length}
            </span>
            {step < 5 ? (
              <button
                type="button"
                disabled={generating}
                onClick={() => void handleNextFromStep()}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium disabled:opacity-50 cursor-pointer"
              >
                <Sparkles size={12} />
                <span>Next: {PAPER_STEPS[step]}</span>
                <ArrowRight size={13} />
              </button>
            ) : (
              <span className="text-[11px] font-medium text-emerald-700">Final Step</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
