import React from 'react';
import { OfferDetails } from '../../types';

interface OfferDetailsCardProps {
  offerDetails?: OfferDetails | null;
  compact?: boolean;
}

const OFFER_FIELD_LABELS: Array<{ key: keyof OfferDetails; label: string }> = [
  { key: 'candidate_name', label: 'Candidate Name' },
  { key: 'designation', label: 'Designation' },
  { key: 'salary_compensation', label: 'Annual Compensation (CTC)' },
  { key: 'employment_type', label: 'Employment Type' },
  { key: 'joining_date', label: 'Joining Date' },
  { key: 'probation_period', label: 'Probation Period' },
  { key: 'work_location', label: 'Work Location' },
  { key: 'reporting_manager', label: 'Reporting Manager' },
  { key: 'offer_validity_date', label: 'Offer Validity Date' },
];

export const OfferDetailsCard: React.FC<OfferDetailsCardProps> = ({ offerDetails, compact = false }) => {
  if (!offerDetails) return null;
  const entries = OFFER_FIELD_LABELS.filter(({ key }) => {
    const val = offerDetails[key];
    return typeof val === 'string' && val.trim().length > 0;
  });
  if (entries.length === 0) return null;

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 p-3.5 space-y-2">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-400">
        Offer Letter Details
      </div>
      <div className={`grid gap-2.5 ${compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'}`}>
        {entries.map(({ key, label }) => (
          <div key={key} className="min-w-0">
            <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">{label}</div>
            <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
              {offerDetails[key]}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
