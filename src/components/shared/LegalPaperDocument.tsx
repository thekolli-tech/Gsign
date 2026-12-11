import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, ShieldCheck } from 'lucide-react';
import { OfferDetails } from '../../types';
import { getAgreementFinancialProfile } from '../../utils/agreementFinancialConfig';
import { paginateDocumentContent } from '../../utils/recipientSigning';
import { OfferDetailsCard } from './OfferDetailsCard';

interface LegalPaperDocumentProps {
  companyName: string;
  logoUrl?: string;
  agreementNumber?: string;
  templateType: string;
  department?: string;
  status?: string;
  recipientName?: string;
  recipientEmail?: string;
  feeAmount?: number;
  period?: string;
  content: string;
  offerDetails?: OfferDetails | null;
  documentHash?: string;
  signatureDataUrl?: string;
  signedAt?: string;
  zoomLevel?: number;
  compact?: boolean;
}

export const LegalPaperDocument: React.FC<LegalPaperDocumentProps> = ({
  companyName,
  logoUrl,
  agreementNumber,
  templateType,
  department,
  status,
  recipientName,
  recipientEmail,
  feeAmount = 0,
  period,
  content,
  offerDetails,
  documentHash,
  signatureDataUrl,
  signedAt,
  zoomLevel = 100,
  compact = false,
}) => {
  const [page, setPage] = useState(1);
  const pages = paginateDocumentContent(content || 'Agreement terms and conditions.');
  const totalPages = Math.max(1, pages.length);
  const safePage = Math.min(page, totalPages);
  const profile = getAgreementFinancialProfile(templateType);
  const showFeeRow = feeAmount > 0 || profile.key === 'offer';

  return (
    <div className="bg-white text-slate-900 rounded-xl border border-slate-200 shadow-md overflow-hidden">
      {/* Subtle left legal-paper margin rule */}
      <div className={`border-l-4 border-rose-200 ${compact ? 'p-4 sm:p-5' : 'p-6 sm:p-8'} space-y-5`}>
        {/* Formal Double-Bordered Letterhead */}
        <div className="border-b-2 border-double border-slate-300 pb-4 text-center space-y-1">
          <div className="flex items-center justify-center gap-2.5">
            {logoUrl && (
              <img
                src={logoUrl}
                alt={companyName}
                className="h-7 max-w-[120px] object-contain"
              />
            )}
            <h2 className="font-serif text-base sm:text-lg font-bold tracking-wide uppercase text-slate-900">
              {companyName || 'Organization'}
            </h2>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-sans text-slate-500">
            {agreementNumber && <span className="font-mono font-semibold text-slate-700">{agreementNumber}</span>}
            {department && <span>· {department}</span>}
            {status && <span>· {status}</span>}
          </div>
        </div>

        {/* Centered Underlined Agreement Title */}
        <div className="text-center">
          <h3 className="inline-block font-serif text-sm sm:text-base font-bold uppercase tracking-widest text-slate-900 border-b-2 border-slate-800 pb-1">
            {templateType || 'LEGAL AGREEMENT'}
          </h3>
        </div>

        {/* Parties & Commercial Schedule Summary */}
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs font-sans grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {recipientName && (
            <div>
              <span className="text-[10px] uppercase tracking-wider text-slate-500 block">Counterparty / Recipient</span>
              <span className="font-semibold text-slate-900">{recipientName}</span>
              {recipientEmail && (
                <span className="block text-[11px] text-slate-500">{recipientEmail}</span>
              )}
            </div>
          )}
          <div>
            <span className="text-[10px] uppercase tracking-wider text-slate-500 block">{profile.periodLabel}</span>
            <span className="font-semibold text-slate-900">{period || profile.defaultPeriod}</span>
          </div>
          {showFeeRow && (
            <div>
              <span className="text-[10px] uppercase tracking-wider text-slate-500 block">{profile.feeLabel}</span>
              <span className="font-semibold text-slate-900">
                ₹{Number(feeAmount || 0).toLocaleString('en-IN')}
              </span>
            </div>
          )}
          {documentHash && (
            <div className="sm:col-span-2 pt-1 border-t border-slate-200/80 flex items-center gap-1.5 text-[10px] font-mono text-slate-500 truncate">
              <ShieldCheck size={12} className="text-emerald-600 shrink-0" />
              <span className="truncate">SHA-256: {documentHash}</span>
            </div>
          )}
        </div>

        {/* Structured Offer Letter Details if applicable */}
        <OfferDetailsCard compact={compact} offerDetails={offerDetails} />

        {/* Paginated Legal Clauses Body */}
        <div
          style={{ fontSize: `${Math.round((13 * zoomLevel) / 100)}px` }}
          className={`font-serif text-slate-800 leading-relaxed whitespace-pre-wrap ${
            compact ? 'min-h-[160px] max-h-[320px] overflow-y-auto pr-1' : 'min-h-[240px]'
          }`}
        >
          {pages[safePage - 1]}
        </div>

        {/* Execution / Signature Block on Last Page */}
        {safePage === totalPages && (
          <div className="pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-sans">
            <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                First Party / Issuer
              </div>
              <div className="font-semibold text-slate-900">{companyName || 'Organization'}</div>
              <div className="text-[11px] text-slate-500">Authorised Digital Execution</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Second Party / Signatory
              </div>
              <div className="font-semibold text-slate-900">{recipientName || 'Recipient'}</div>
              {signatureDataUrl?.startsWith('data:image') ? (
                <img src={signatureDataUrl} alt="Recipient Signature" className="h-9 object-contain pt-1" />
              ) : (
                <div className="text-[11px] text-slate-400 italic pt-1">
                  {status === 'Completed' ? `Signed${signedAt ? ` (${signedAt})` : ''}` : 'Awaiting verified signature'}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Legal-Paper Bottom Stepper Bar (← Back | Page X of Y | Next →) */}
        <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-xs font-sans text-slate-600">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft size={13} />
            <span>Back</span>
          </button>
          <span className="font-serif italic text-slate-500">
            Page {safePage} of {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            <span>Next</span>
            <ChevronRight size={13} />
          </button>
        </div>
      </div>
    </div>
  );
};
