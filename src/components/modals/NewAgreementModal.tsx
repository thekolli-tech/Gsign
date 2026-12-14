import React, { useState, useEffect, useRef } from 'react';
import { X, Send, ArrowRight, ArrowLeft, CheckCircle2, Plus, Trash2, AlertCircle, AlertTriangle, Coins, Sparkles, ChevronDown, ChevronUp } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import { Department, OfferDetails, TemplateField, TemplateType } from '../../types';
import { DocumentCreditsPanel } from '../credits/DocumentCreditsPanel';
import { DynamicFieldRenderer, DynamicFieldSchema } from '../agreements/DynamicFieldRenderer';

interface BuilderSectionSchema {
  id: string;
  title: string;
  fields: DynamicFieldSchema[];
}
import {
  normalizeFieldCoordinates,
  computeClickCoordinates,
  validateAgreementPreparation,
  buildAgreementPreviewModel,
  validateOriginalPdfFile,
} from '../../utils/documentPreparation';
import { getAgreementFinancialProfile } from '../../utils/agreementFinancialConfig';

const DEFAULT_PREPARED_FIELDS: TemplateField[] = [
  normalizeFieldCoordinates(
    {
      id: 'prep-sig-1',
      type: 'Signature',
      label: 'Recipient Signature',
      required: true,
      signingMethod: 'Basic electronic (drawn)',
      assignedRole: 'Recipient',
      x: 8,
      y: 74,
    },
    0,
  ),
  normalizeFieldCoordinates(
    {
      id: 'prep-date-1',
      type: 'Date',
      label: 'Signing Date',
      required: true,
      assignedRole: 'Recipient',
      x: 56,
      y: 76,
    },
    1,
  ),
];

export const NewAgreementModal: React.FC = () => {
  const {
    newAgreementModalOpen,
    setNewAgreementModalOpen,
    createAgreement,
    setActiveView,
    templates,
    branding,
    entitlements,
    refreshEntitlements,
    currentRole,
    currentUser,
    addToast,
  } = useApp();

  const isPlatformOwner = currentRole === 'platform_owner' || currentRole === 'super_admin';
  const creditsRemaining = entitlements?.credits_remaining ?? 0;
  const isPlanQuotaReached =
    !isPlatformOwner &&
    !entitlements?.exempt_from_quotas &&
    entitlements?.remaining_agreements !== null &&
    entitlements?.remaining_agreements !== undefined &&
    entitlements?.remaining_agreements <= 0;
  const isQuotaExhausted = isPlanQuotaReached && creditsRemaining <= 0;
  const [showCreditPackages, setShowCreditPackages] = useState(false);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('+91 ');
  const [primaryRecipientRole, setPrimaryRecipientRole] = useState<'SIGNER' | 'APPROVER'>('SIGNER');
  const [signingSequential, setSigningSequential] = useState(true);
  const [extraRecipients, setExtraRecipients] = useState<
    Array<{
      id: string;
      name: string;
      email: string;
      recipient_role: 'SIGNER' | 'APPROVER' | 'VIEWER' | 'CC';
      signing_order: number;
      is_required: boolean;
    }>
  >([]);
  const [templateType, setTemplateType] = useState<TemplateType>('Offer Letter');
  const [department, setDepartment] = useState<Department>('HR');
  const [feeAmount, setFeeAmount] = useState('50000');
  const [period, setPeriod] = useState('12 months');
  const [offerDetails, setOfferDetails] = useState<OfferDetails>({});
  const [rawContent, setRawContent] = useState(
    'This offer is made to {{recipient_name}} for an annual compensation (CTC) of {{fee_amount}} per annum (Probation / Effective term: {{period}}). The recipient agrees to the terms and clauses set out in Schedule A.',
  );
  const [signMethod, setSignMethod] = useState<'basic_drawn' | 'otp_verified' | 'aadhaar_esign'>('basic_drawn');
  const [preparedFields, setPreparedFields] = useState<TemplateField[]>(DEFAULT_PREPARED_FIELDS);
  const [activeFieldId, setActiveFieldId] = useState<string>('prep-sig-1');
  const [originalPdfFile, setOriginalPdfFile] = useState<File | null>(null);
  const [originalPdfUrl, setOriginalPdfUrl] = useState<string | null>(null);
  const [originalPdfError, setOriginalPdfError] = useState<string | null>(null);
  const [previewPage, setPreviewPage] = useState<number>(1);
  const [previewZoom, setPreviewZoom] = useState<number>(100);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [builderCategories, setBuilderCategories] = useState<Array<{ slug: string; name: string; isCustomCategory?: boolean }>>([]);
  const [builderTypes, setBuilderTypes] = useState<Array<{ slug: string; categorySlug: string; name: string; department: string }>>([]);
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string>('employment-hr');
  const [selectedTypeSlug, setSelectedTypeSlug] = useState<string>('offer-letter');
  const [builderSections, setBuilderSections] = useState<BuilderSectionSchema[]>([]);
  const [builderFormData, setBuilderFormData] = useState<Record<string, any>>({
    jurisdiction: 'India',
    state_name: 'Karnataka',
    language: 'English',
    effective_date: new Date().toISOString().slice(0, 10),
    dispute_resolution: 'Courts of competent jurisdiction',
    dispute_city: 'Bengaluru',
    legal_review_confirmed: true,
  });
  const [showBuilderFields, setShowBuilderFields] = useState(false);
  const [generatingStructured, setGeneratingStructured] = useState(false);

  const pageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!newAgreementModalOpen) return;
    let cancelled = false;
    api
      .getAgreementBuilderCatalog()
      .then((cat) => {
        if (cancelled) return;
        setBuilderCategories(cat.categories || []);
        setBuilderTypes(cat.types || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [newAgreementModalOpen]);

  useEffect(() => {
    if (!newAgreementModalOpen || !selectedTypeSlug) return;
    let cancelled = false;
    api
      .getAgreementBuilderSchema(selectedTypeSlug)
      .then((schema) => {
        if (cancelled) return;
        const sections: BuilderSectionSchema[] = Array.isArray(schema?.sections) ? schema.sections : [];
        setBuilderSections(sections);
        setBuilderFormData((prev) => {
          const next: Record<string, any> = {
            jurisdiction: prev.jurisdiction || 'India',
            state_name: prev.state_name || 'Karnataka',
            language: prev.language || 'English',
            effective_date: prev.effective_date || new Date().toISOString().slice(0, 10),
            dispute_resolution: prev.dispute_resolution || 'Courts of competent jurisdiction',
            dispute_city: prev.dispute_city || 'Bengaluru',
            legal_review_confirmed: true,
          };
          for (const sec of sections) {
            for (const f of sec.fields || []) {
              if (f.defaultValue !== undefined) {
                next[f.key] = JSON.parse(JSON.stringify(f.defaultValue));
              }
            }
          }
          return next;
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [newAgreementModalOpen, selectedTypeSlug]);

  useEffect(() => {
    if (!newAgreementModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        setNewAgreementModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [newAgreementModalOpen, submitting, setNewAgreementModalOpen]);

  if (!newAgreementModalOpen) return null;

  const handleSelectTemplate = (tplId: string) => {
    setSelectedTemplateId(tplId);
    const tpl = templates.find((t) => t.id === tplId);
    if (!tpl) return;
    const nextType = (tpl.category as TemplateType) || 'Offer Letter';
    const profile = getAgreementFinancialProfile(nextType);
    setTemplateType(nextType);
    setDepartment((tpl.department as Department) || 'HR');
    setFeeAmount(profile.defaultFee);
    setPeriod(profile.defaultPeriod);
    if (tpl.content) {
      setRawContent(tpl.content);
    } else {
      setRawContent(profile.defaultContent);
    }
    if (Array.isArray(tpl.fields) && tpl.fields.length > 0) {
      const normalized = tpl.fields.map((f, idx) => normalizeFieldCoordinates(f, idx));
      setPreparedFields(normalized);
      setActiveFieldId(normalized[0].id);
    }
  };

  const handleAddPreparedField = (type: TemplateField['type'], label: string) => {
    const newField = normalizeFieldCoordinates(
      {
        id: `prep-${Date.now()}`,
        type,
        label,
        page: previewPage,
        required: type === 'Signature' || type === 'Initials' || type === 'Date',
        assignedRole: type === 'Witness' ? 'Witness' : 'Recipient',
      },
      preparedFields.length,
    );
    setPreparedFields((prev) => [...prev, newField]);
    setActiveFieldId(newField.id);
  };

  const handleSelectBuilderType = (slug: string) => {
    setSelectedTypeSlug(slug);
    if (slug === 'custom-agreement') {
      setSelectedCategorySlug('custom');
      setShowBuilderFields(true);
    }
    const meta = builderTypes.find((t) => t.slug === slug);
    if (meta) {
      const nextType = meta.name as TemplateType;
      const profile = getAgreementFinancialProfile(nextType, slug);
      setTemplateType(nextType);
      setDepartment((meta.department as Department) || 'Legal');
      setFeeAmount(profile.defaultFee);
      setPeriod(profile.defaultPeriod);
      setRawContent(profile.defaultContent);
    }
  };

  const handleGenerateStructuredContent = async () => {
    if (!selectedTypeSlug) return;
    setGeneratingStructured(true);
    setValidationErrors([]);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const orgName =
        currentUser?.tenantName?.trim() ||
        (branding as any)?.companyName ||
        (branding as any)?.brandName ||
        branding?.logoText ||
        'Organization';
      const orgEmail = currentUser?.email?.trim() || 'legal@gsign.in';
      const existingParties = Array.isArray(builderFormData.parties) ? builderFormData.parties : [];
      const syncedParty1 = {
        role: existingParties[0]?.role || 'First Party / Employer / Provider',
        entity_type: existingParties[0]?.entity_type || 'Company',
        legal_name:
          existingParties[0]?.legal_name && existingParties[0].legal_name !== 'GSIGN Organisation'
            ? existingParties[0].legal_name
            : orgName,
        email:
          existingParties[0]?.email && existingParties[0].email !== 'legal@gsign.in'
            ? existingParties[0].email
            : orgEmail,
        address: existingParties[0]?.address || offerDetails.work_location || 'Registered Office Address',
      };
      const syncedParty2 = {
        role: existingParties[1]?.role || 'Second Party / Recipient',
        entity_type: existingParties[1]?.entity_type || 'Individual',
        legal_name: recipientName.trim() || offerDetails.candidate_name || existingParties[1]?.legal_name || 'Recipient Name',
        email: recipientEmail.trim() || existingParties[1]?.email || 'recipient@example.com',
        address: existingParties[1]?.address || offerDetails.work_location || 'Recipient Address',
      };

      const mergedData: Record<string, any> = {
        ...builderFormData,
        document_title: builderFormData.document_title || templateType || 'Agreement',
        jurisdiction: builderFormData.jurisdiction || 'India',
        state_name: builderFormData.state_name || 'Karnataka',
        language: builderFormData.language || 'English',
        effective_date: builderFormData.effective_date || today,
        dispute_resolution: builderFormData.dispute_resolution || 'Courts of competent jurisdiction',
        dispute_city: builderFormData.dispute_city || offerDetails.work_location || 'Bengaluru',
        legal_review_confirmed: true,
        parties: [syncedParty1, syncedParty2, ...existingParties.slice(2)],
      };

      // Map Offer Letter modal convenience fields if applicable
      if (selectedTypeSlug === 'offer-letter') {
        mergedData.offer_role_details =
          mergedData.offer_role_details ||
          [
            offerDetails.designation,
            offerDetails.work_location,
            offerDetails.reporting_manager ? `Reporting to ${offerDetails.reporting_manager}` : '',
            offerDetails.joining_date ? `Start Date: ${offerDetails.joining_date}` : '',
          ]
            .filter(Boolean)
            .join(' | ');
        mergedData.offer_compensation_summary =
          mergedData.offer_compensation_summary ||
          (offerDetails.salary_compensation
            ? `${offerDetails.salary_compensation} (Annual CTC)`
            : feeAmount
              ? `INR ${feeAmount} per annum (Annual CTC)`
              : '');
        if (offerDetails.offer_validity_date) {
          mergedData.offer_acceptance_deadline = offerDetails.offer_validity_date;
        }
      }

      // Fill any still-empty required handbook_terms fields with explicit placeholders so generation succeeds cleanly
      for (const sec of builderSections) {
        if (sec.id === 'handbook_terms') {
          for (const f of sec.fields) {
            if (f.required && !mergedData[f.key]) {
              mergedData[f.key] = `[TO BE COMPLETED: ${f.label}]`;
            }
          }
        }
        if (sec.id === 'rental_financial_property') {
          mergedData.monthly_rent = mergedData.monthly_rent ?? (feeAmount || 0);
          mergedData.rent_due_date = mergedData.rent_due_date ?? 5;
          mergedData.notice_period_days = mergedData.notice_period_days ?? 30;
          if (!Array.isArray(mergedData.properties) || mergedData.properties.length === 0) {
            mergedData.properties = [{ property_address: '[TO BE COMPLETED: Property Address]' }];
          }
        }
        if (sec.id === 'loan_terms' || sec.id === 'loan_terms_conditional') {
          mergedData.principal_amount = mergedData.principal_amount ?? (feeAmount || 0);
          mergedData.disbursement_date = mergedData.disbursement_date || today;
        }
      }

      if (selectedTypeSlug === 'custom-agreement') {
        mergedData.custom_category_label = mergedData.custom_category_label || 'Custom Agreement';
        mergedData.custom_purpose = mergedData.custom_purpose || '[TO BE COMPLETED: Purpose and Scope of Custom Agreement]';
        if (!Array.isArray(mergedData.custom_clauses) || mergedData.custom_clauses.length === 0) {
          mergedData.custom_clauses = [
            {
              clause_title: 'Primary Obligations',
              clause_body: '[TO BE COMPLETED: Describe party rights, deliverables, and obligations]',
            },
          ];
        }
      }

      const res = await api.generateAgreementBuilderDraft({
        typeSlug: selectedTypeSlug,
        formData: mergedData,
      });
      if (res?.generatedContent) {
        setRawContent(res.generatedContent);
      }
    } catch (err: any) {
      setValidationErrors([err?.message || 'Unable to generate structured draft content.']);
    } finally {
      setGeneratingStructured(false);
    }
  };

  const handleOriginalPdfSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const err = validateOriginalPdfFile(file);
    if (err) {
      setOriginalPdfError(err);
      e.target.value = '';
      return;
    }
    setOriginalPdfError(null);
    if (originalPdfUrl) URL.revokeObjectURL(originalPdfUrl);
    setOriginalPdfFile(file);
    setOriginalPdfUrl(URL.createObjectURL(file));
    setPreviewPage(1);
    e.target.value = '';
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!pageRef.current || !activeFieldId) return;
    const rect = pageRef.current.getBoundingClientRect();
    const active = preparedFields.find((f) => f.id === activeFieldId);
    if (!active) return;
    const coords = computeClickCoordinates({
      clientX: e.clientX,
      clientY: e.clientY,
      rectLeft: rect.left,
      rectTop: rect.top,
      rectWidth: rect.width,
      rectHeight: rect.height,
      fieldWidthPct: active.width,
      fieldHeightPct: active.height,
    });
    setPreparedFields((prev) =>
      prev.map((f) => (f.id === activeFieldId ? { ...f, x: coords.x, y: coords.y } : f)),
    );
  };

  const previewModel = buildAgreementPreviewModel({
    recipientName,
    recipientEmail,
    recipientPhone,
    templateType,
    department,
    feeAmount: parseInt(feeAmount, 10) || 0,
    period,
    signMethod,
    rawContent,
    fields: preparedFields,
  });

  const handleNextStep = () => {
    setValidationErrors([]);
    if (step === 2) {
      const errs: string[] = [];
      if (!recipientName.trim()) errs.push('Recipient name is required.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail.trim())) {
        errs.push('A valid recipient email address is required.');
      }
      if (recipientPhone.trim() && recipientPhone.trim() !== '+91' && recipientPhone.trim().length < 6) {
        errs.push('Please enter a valid phone number or leave blank.');
      }
      if (errs.length > 0) {
        setValidationErrors(errs);
        return;
      }
    }
    if (step === 3) {
      const errs = validateAgreementPreparation({
        recipientName,
        recipientEmail,
        recipientPhone,
        templateType,
        content: rawContent,
        fields: preparedFields,
      });
      if (errs.length > 0) {
        setValidationErrors(errs);
        return;
      }
    }
    setStep((s) => (s < 4 ? ((s + 1) as 1 | 2 | 3 | 4) : s));
  };

  const handleSubmit = async (e: React.FormEvent, asDraft = false) => {
    e.preventDefault();
    if (submitting) return;
    const effectivePhone = recipientPhone.trim() && recipientPhone.trim() !== '+91'
      ? recipientPhone.trim()
      : '+91 0000000000';

    const errs = validateAgreementPreparation({
      recipientName,
      recipientEmail,
      recipientPhone: effectivePhone,
      templateType,
      content: rawContent,
      fields: preparedFields,
    });
    if (errs.length > 0) {
      setValidationErrors(errs);
      return;
    }

    setSubmitting(true);
    try {
      const cleanedOfferDetails = templateType.toLowerCase().includes('offer')
        ? (Object.fromEntries(
            Object.entries(offerDetails).filter(([, v]) => typeof v === 'string' && v.trim().length > 0),
          ) as OfferDetails)
        : undefined;
      const created = await createAgreement({
        recipientName: recipientName.trim(),
        recipientEmail: recipientEmail.trim(),
        recipientPhone: effectivePhone,
        templateType,
        department,
        feeAmount: parseInt(feeAmount, 10) || 0,
        period,
        signMethod,
        initialStatus: asDraft ? 'Draft' : signMethod === 'otp_verified' ? 'Awaiting OTP' : 'Awaiting signature',
        content: previewModel.renderedContent,
        fields: preparedFields,
        offerDetails: cleanedOfferDetails && Object.keys(cleanedOfferDetails).length > 0 ? cleanedOfferDetails : undefined,
        defer_signing_request: !asDraft,
      } as any);
      if (created) {
        const agreementUuid = (created as any).uuid;
        if (originalPdfFile && agreementUuid) {
          await api.uploadDocument(originalPdfFile, {
            agreement_id: agreementUuid,
            title: `${created.id} — ${originalPdfFile.name}`,
            doc_kind: 'original',
          });
        }
        if (!asDraft && agreementUuid) {
          const validExtras = extraRecipients.filter(
            (r) => r.name.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email.trim()),
          );
          try {
            const signingRes = await api.createSigningRequest({
              agreement_id: agreementUuid,
              sequential: signingSequential,
              recipients: [
                {
                  name: recipientName.trim(),
                  email: recipientEmail.trim(),
                  signing_order: 1,
                  is_required: true,
                  sign_method: signMethod,
                  recipient_role: primaryRecipientRole,
                },
                ...validExtras.map((r, idx) => ({
                  name: r.name.trim(),
                  email: r.email.trim(),
                  signing_order: r.signing_order || idx + 2,
                  is_required: r.recipient_role === 'VIEWER' || r.recipient_role === 'CC' ? false : r.is_required,
                  sign_method: signMethod,
                  recipient_role: r.recipient_role,
                })),
              ],
            });
            const failedDeliveries = (signingRes?.email_delivery || []).filter(
              (d: any) => d.status === 'failed' || (d.status === 'disabled' && !d.delivered),
            );
            if (failedDeliveries.length > 0) {
              addToast(
                'Email Delivery Warning',
                `Agreement created, but signing email could not be delivered to ${failedDeliveries.map((d: any) => d.recipient_email).join(', ')}.`,
                'warning',
              );
            }
          } catch (signingErr: any) {
            addToast(
              'Signing Dispatch Warning',
              signingErr?.message || 'Agreement was saved, but the signing request could not be dispatched.',
              'warning',
            );
          }
        }
        if (originalPdfUrl) URL.revokeObjectURL(originalPdfUrl);
        setOriginalPdfFile(null);
        setOriginalPdfUrl(null);
        setOriginalPdfError(null);
        setPreviewPage(1);
        setStep(1);
        setSelectedTemplateId('');
        setRecipientName('');
        setRecipientEmail('');
        setRecipientPhone('+91 ');
        setExtraRecipients([]);
        setPrimaryRecipientRole('SIGNER');
        setSigningSequential(true);
        setValidationErrors([]);
        setNewAgreementModalOpen(false);
        setActiveView('agreement_detail');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const activeField = preparedFields.find((f) => f.id === activeFieldId) || preparedFields[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-agreement-modal-title"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !submitting) {
          setNewAgreementModalOpen(false);
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/45 backdrop-blur-sm outline-none"
    >
      <div className="glass-panel-elevated rounded-3xl p-5 sm:p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 id="new-agreement-modal-title" className="text-base font-semibold text-slate-900 dark:text-white">
              Create & Prepare Agreement
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Step {step} of 4 ·{' '}
              {step === 1
                ? 'Template & Details'
                : step === 2
                  ? 'Recipient Assignment'
                  : step === 3
                    ? 'Prepare Document & Fields'
                    : 'Pre-Send Preview & Send'}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close new agreement dialog"
            onClick={() => setNewAgreementModalOpen(false)}
            className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-white"
          >
            <X size={16} />
          </button>
        </div>

        {/* 4-Step Progress Bar */}
        <div className="grid grid-cols-4 gap-2 text-[11px]">
          {[
            { num: 1, label: '1. Template' },
            { num: 2, label: '2. Recipient' },
            { num: 3, label: '3. Fields' },
            { num: 4, label: '4. Preview' },
          ].map((item) => (
            <button
              key={item.num}
              type="button"
              onClick={() => {
                if (item.num < step) setStep(item.num as 1 | 2 | 3 | 4);
              }}
              className={`py-1.5 px-2 rounded-lg font-medium border text-left transition-colors ${
                step === item.num
                  ? 'glass-nav-active'
                  : item.num < step
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 cursor-pointer backdrop-blur-md'
                    : 'glass-surface-subtle text-slate-500 dark:text-slate-400 cursor-default'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {isPlanQuotaReached && creditsRemaining > 0 && (
          <div
            role="status"
            className="p-3 rounded-xl bg-violet-50/90 dark:bg-violet-950/40 border border-violet-200 dark:border-violet-800 text-xs flex items-center justify-between gap-2.5 text-violet-800 dark:text-violet-200"
          >
            <div className="flex items-center gap-2">
              <Coins size={15} className="shrink-0 text-violet-600 dark:text-violet-400" />
              <span>
                Monthly plan quota reached — 1 purchased document credit will be used ({creditsRemaining} remaining).
              </span>
            </div>
          </div>
        )}

        {isQuotaExhausted && (
          <div className="space-y-3">
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-amber-50/95 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5"
            >
              <div className="flex items-start gap-2 text-amber-900 dark:text-amber-200">
                <AlertTriangle size={15} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span>
                  You've used all documents included in your current plan. Continue creating documents by purchasing additional document credits. Your existing subscription remains unchanged.
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowCreditPackages((prev) => !prev)}
                  className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-violet-600 text-white font-semibold hover:from-violet-700 hover:to-violet-700 transition-colors shadow-subtle flex items-center gap-1.5"
                >
                  <Coins size={13} />
                  <span>{showCreditPackages ? 'Hide Packs' : 'Buy Document Credits'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewAgreementModalOpen(false);
                    setActiveView('subscription');
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 font-medium hover:bg-amber-100/60 dark:hover:bg-amber-900/40 transition-colors"
                >
                  View Plan
                </button>
              </div>
            </div>

            {showCreditPackages && (
              <div className="p-3.5 rounded-2xl bg-white/70 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-700/70 backdrop-blur-md">
                <DocumentCreditsPanel
                  compact
                  onPurchased={async () => {
                    await refreshEntitlements();
                    setShowCreditPackages(false);
                  }}
                />
              </div>
            )}
          </div>
        )}

        {validationErrors.length > 0 && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 space-y-1"
          >
            <div className="font-semibold flex items-center gap-1.5">
              <AlertCircle size={13} />
              <span>Please resolve before continuing:</span>
            </div>
            <ul className="list-disc pl-4 space-y-0.5">
              {validationErrors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        <form onSubmit={(e) => handleSubmit(e, false)} className="space-y-4 text-xs">
          {/* STEP 1: Template & Details */}
          {step === 1 && (
            <div className="space-y-3.5">
              <div className="p-3 rounded-xl glass-surface-subtle space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-200">
                      Upload Original PDF Agreement (Optional)
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Preserve original PDF formatting and overlay signatures directly on target pages (max 15 MB).
                    </div>
                  </div>
                  <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white font-medium shrink-0">
                    <span>{originalPdfFile ? 'Replace PDF' : 'Upload PDF'}</span>
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      className="hidden"
                      onChange={handleOriginalPdfSelect}
                    />
                  </label>
                </div>
                {originalPdfError && (
                  <p className="text-[11px] text-rose-600 dark:text-rose-400">{originalPdfError}</p>
                )}
                {originalPdfFile && (
                  <div className="flex items-center justify-between text-[11px] px-2.5 py-1.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                    <span className="font-medium text-emerald-700 dark:text-emerald-400 truncate">
                      Attached: {originalPdfFile.name} ({Math.max(1, Math.round(originalPdfFile.size / 1024))} KB)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (originalPdfUrl) URL.revokeObjectURL(originalPdfUrl);
                        setOriginalPdfFile(null);
                        setOriginalPdfUrl(null);
                      }}
                      className="text-rose-600 hover:underline ml-2 shrink-0"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>

              {templates.length > 0 && (
                <div>
                  <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                    Load Saved Template (Optional)
                  </label>
                  <select
                    value={selectedTemplateId}
                    onChange={(e) => handleSelectTemplate(e.target.value)}
                    className="glass-input !py-2 !text-xs"
                  >
                    <option value="">Custom Agreement / Preset</option>
                    {templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.category} · v{t.currentVersion})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {builderCategories.length > 0 && (
                <div className="p-3.5 rounded-xl glass-surface-subtle space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                        Dynamic Agreement Builder Templates (94 Types)
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Choose a category & document type or create a Custom Agreement to generate structured clauses.
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleSelectBuilderType('custom-agreement')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer inline-flex items-center gap-1 ${
                          selectedTypeSlug === 'custom-agreement'
                            ? 'glass-nav-active'
                            : 'glass-btn-secondary'
                        }`}
                      >
                        <Plus size={12} />
                        <span>Custom Agreement</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setNewAgreementModalOpen(false);
                          setActiveView('agreement_builder');
                        }}
                        className="text-[11px] font-medium text-brand-600 dark:text-brand-400 hover:underline cursor-pointer"
                      >
                        Full 5-Step Builder →
                      </button>
                    </div>
                  </div>

                  {selectedTypeSlug === 'custom-agreement' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      <div>
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block mb-1">
                          Custom Agreement Title *
                        </label>
                        <input
                          type="text"
                          value={builderFormData.document_title || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setBuilderFormData((prev) => ({ ...prev, document_title: val }));
                            if (val.trim()) setTemplateType(val.trim() as TemplateType);
                          }}
                          placeholder="e.g. Strategic Referral & Co-Marketing Agreement"
                          className="glass-input !py-2 !text-xs"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block mb-1">
                          Custom Category Label
                        </label>
                        <input
                          type="text"
                          value={builderFormData.custom_category_label || ''}
                          onChange={(e) =>
                            setBuilderFormData((prev) => ({ ...prev, custom_category_label: e.target.value }))
                          }
                          placeholder="e.g. Commercial Alliance / Custom"
                          className="glass-input !py-2 !text-xs"
                        />
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block mb-1">
                        1. Agreement Category
                      </label>
                      <select
                        value={selectedCategorySlug}
                        onChange={(e) => {
                          const cat = e.target.value;
                          setSelectedCategorySlug(cat);
                          const firstType = builderTypes.find((t) => t.categorySlug === cat);
                          if (firstType) handleSelectBuilderType(firstType.slug);
                        }}
                        className="glass-input !py-2 !text-xs"
                      >
                        {builderCategories.map((c) => (
                          <option key={c.slug} value={c.slug}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block mb-1">
                        2. Agreement Type
                      </label>
                      <select
                        value={selectedTypeSlug}
                        onChange={(e) => handleSelectBuilderType(e.target.value)}
                        className="glass-input !py-2 !text-xs"
                      >
                        {builderTypes
                          .filter((t) => t.categorySlug === selectedCategorySlug)
                          .map((t) => (
                            <option key={t.slug} value={t.slug}>
                              {t.name}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowBuilderFields((prev) => !prev)}
                      className="glass-btn-secondary px-3 py-1.5 rounded-lg text-[11px]"
                    >
                      {showBuilderFields ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                      <span>{showBuilderFields ? 'Hide Structured Clause Fields' : 'Configure Structured Clause Fields'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={generatingStructured}
                      onClick={() => void handleGenerateStructuredContent()}
                      className="glass-btn-primary px-3.5 py-1.5 rounded-lg text-[11px]"
                    >
                      <Sparkles size={13} />
                      <span>{generatingStructured ? 'Generating Draft...' : 'Generate Structured Draft into Content'}</span>
                    </button>
                  </div>

                  {showBuilderFields && builderSections.length > 0 && (
                    <div className="pt-2 border-t border-white/15 dark:border-white/10 space-y-3 max-h-64 overflow-y-auto pr-1">
                      {builderSections
                        .filter((s) => s.id !== 'document_control' && s.id !== 'parties' && s.id !== 'execution_safeguards')
                        .map((sec) => (
                          <div key={sec.id} className="space-y-2">
                            <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                              {sec.title}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              {sec.fields.map((f) => (
                                <DynamicFieldRenderer
                                  key={f.key}
                                  field={f}
                                  value={builderFormData[f.key] ?? f.defaultValue}
                                  scopeValues={builderFormData}
                                  onChange={(k, v) =>
                                    setBuilderFormData((prev) => ({ ...prev, [k]: v }))
                                  }
                                />
                              ))}
                            </div>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              )}

              {(() => {
                const financialProfile = getAgreementFinancialProfile(templateType, selectedTypeSlug);
                return (
                  <div className="p-3.5 rounded-xl glass-surface-subtle space-y-2.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                      {financialProfile.sectionTitle}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                          {financialProfile.feeLabel}
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={feeAmount}
                          onChange={(e) => {
                            const val = e.target.value;
                            setFeeAmount(val);
                            if (financialProfile.key === 'offer') {
                              setOfferDetails((prev) => ({
                                ...prev,
                                salary_compensation: val ? `₹${Number(val).toLocaleString('en-IN')} per annum (Annual CTC)` : '',
                              }));
                            }
                          }}
                          placeholder={financialProfile.feePlaceholder}
                          className="glass-input !py-1.5 !px-2.5 !text-xs !rounded-lg"
                        />
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                          {financialProfile.feeHelper}
                        </p>
                      </div>
                      <div>
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                          {financialProfile.periodLabel}
                        </label>
                        <input
                          type="text"
                          value={period}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPeriod(val);
                            if (financialProfile.key === 'offer') {
                              setOfferDetails((prev) => ({ ...prev, probation_period: val }));
                            }
                          }}
                          placeholder={financialProfile.periodPlaceholder}
                          className="glass-input !py-1.5 !px-2.5 !text-xs !rounded-lg"
                        />
                      </div>
                    </div>
                  </div>
                );
              })()}

              {templateType.toLowerCase().includes('offer') && (
                <div className="p-3.5 rounded-xl glass-surface-subtle space-y-2.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                    Structured Offer Letter Fields
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {(
                      [
                        ['candidate_name', 'Candidate Name', 'text', 'e.g. Aarav Sharma'],
                        ['designation', 'Designation', 'text', 'e.g. Senior Engineer'],
                        ['salary_compensation', 'Annual Compensation (CTC)', 'text', 'e.g. ₹6,00,000 per annum (Annual CTC)'],
                        ['employment_type', 'Employment Type', 'text', 'Full-time / Contract'],
                        ['joining_date', 'Joining Date', 'date', ''],
                        ['probation_period', 'Probation Period', 'text', 'e.g. 6 months'],
                        ['work_location', 'Work Location', 'text', 'e.g. Bengaluru / Hybrid'],
                        ['reporting_manager', 'Reporting Manager', 'text', 'e.g. VP Engineering'],
                        ['offer_validity_date', 'Offer Validity Date', 'date', ''],
                      ] as Array<[keyof OfferDetails, string, string, string]>
                    ).map(([fieldKey, label, inputType, placeholder]) => (
                      <div key={fieldKey}>
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                          {label}
                        </label>
                        <input
                          type={inputType}
                          value={offerDetails[fieldKey] || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setOfferDetails((prev) => ({ ...prev, [fieldKey]: val }));
                            if (fieldKey === 'salary_compensation') {
                              const digits = val.replace(/[^0-9]/g, '');
                              if (digits) setFeeAmount(digits);
                            }
                            if (fieldKey === 'probation_period') {
                              setPeriod(val.trim() || '12 months');
                            }
                          }}
                          placeholder={placeholder}
                          className="glass-input !py-1.5 !px-2.5 !text-xs !rounded-lg"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                  Agreement Content (supports {'{{recipient_name}}'}, {'{{fee_amount}}'}, {'{{period}}'})
                </label>
                <textarea
                  rows={5}
                  value={rawContent}
                  onChange={(e) => setRawContent(e.target.value)}
                  className="glass-input !py-2.5 !text-xs leading-relaxed"
                />
              </div>
            </div>
          )}

          {/* STEP 2: Recipients & Signing Method */}
          {step === 2 && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                    Recipient Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Alok Verma"
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    className="glass-input !py-2 !text-xs"
                  />
                </div>
                <div>
                  <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                    Recipient Email Address (for Email OTP Verification) *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="alok@example.com"
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    className="glass-input !py-2 !text-xs"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">Signing link and 6-digit verification code will be sent to this email.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                    Phone Number (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="+91 (Optional)"
                    value={recipientPhone}
                    onChange={(e) => setRecipientPhone(e.target.value)}
                    className="glass-input !py-2 !text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                    Signing Verification Method
                  </label>
                  <select
                    value={signMethod}
                    onChange={(e) => setSignMethod(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-100 outline-none cursor-pointer"
                  >
                    <option value="basic_drawn">Basic electronic (drawn signature)</option>
                    <option value="otp_verified">Email OTP Verified (Code sent to Email)</option>
                    <option value="aadhaar_esign" disabled>
                      Aadhaar eSign (Unavailable — Not Integrated)
                    </option>
                  </select>
                </div>
              </div>

              {/* Multi-Recipient Workflow & Additional Recipients */}
              <div className="p-3.5 rounded-xl glass-surface-subtle space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-200">
                      Multi-Recipient & Signing Order
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Add Signers, Approvers, Viewers, or CC recipients and choose sequential or parallel routing.
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSigningSequential(true)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border ${
                        signingSequential
                          ? 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Sequential
                    </button>
                    <button
                      type="button"
                      onClick={() => setSigningSequential(false)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border ${
                        !signingSequential
                          ? 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Parallel
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] px-2.5 py-2 rounded-lg glass-surface-subtle">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    #1 Primary Recipient ({recipientName || 'Recipient 1'})
                  </span>
                  <select
                    value={primaryRecipientRole}
                    onChange={(e) => setPrimaryRecipientRole(e.target.value as 'SIGNER' | 'APPROVER')}
                    className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                  >
                    <option value="SIGNER">Signer</option>
                    <option value="APPROVER">Approver</option>
                  </select>
                </div>

                {extraRecipients.map((rec, idx) => (
                  <div
                    key={rec.id}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2 rounded-lg glass-surface-subtle"
                  >
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={rec.signing_order}
                      onChange={(e) => {
                        const val = Math.max(1, Number(e.target.value) || idx + 2);
                        setExtraRecipients((prev) =>
                          prev.map((r) => (r.id === rec.id ? { ...r, signing_order: val } : r)),
                        );
                      }}
                      title="Signing order"
                      className="sm:col-span-2 px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-mono"
                    />
                    <input
                      type="text"
                      placeholder="Full name"
                      value={rec.name}
                      onChange={(e) =>
                        setExtraRecipients((prev) =>
                          prev.map((r) => (r.id === rec.id ? { ...r, name: e.target.value } : r)),
                        )
                      }
                      className="sm:col-span-3 px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                    />
                    <input
                      type="email"
                      placeholder="email@company.com"
                      value={rec.email}
                      onChange={(e) =>
                        setExtraRecipients((prev) =>
                          prev.map((r) => (r.id === rec.id ? { ...r, email: e.target.value } : r)),
                        )
                      }
                      className="sm:col-span-4 px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                    />
                    <select
                      value={rec.recipient_role}
                      onChange={(e) => {
                        const role = e.target.value as 'SIGNER' | 'APPROVER' | 'VIEWER' | 'CC';
                        setExtraRecipients((prev) =>
                          prev.map((r) =>
                            r.id === rec.id
                              ? {
                                  ...r,
                                  recipient_role: role,
                                  is_required: role === 'SIGNER' || role === 'APPROVER',
                                }
                              : r,
                          ),
                        );
                      }}
                      className="sm:col-span-2 px-1.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                    >
                      <option value="SIGNER">Signer</option>
                      <option value="APPROVER">Approver</option>
                      <option value="VIEWER">Viewer</option>
                      <option value="CC">CC</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setExtraRecipients((prev) => prev.filter((r) => r.id !== rec.id))}
                      aria-label="Remove recipient"
                      className="sm:col-span-1 p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded justify-self-end"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() =>
                    setExtraRecipients((prev) => [
                      ...prev,
                      {
                        id: `rec-${Date.now()}-${prev.length + 2}`,
                        name: '',
                        email: '',
                        recipient_role: 'SIGNER',
                        signing_order: prev.length + 2,
                        is_required: true,
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50"
                >
                  <Plus size={12} />
                  <span>Add Recipient</span>
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: Prepare Document & Field Placement */}
          {step === 3 && (
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-500 mr-1">Add field:</span>
                {(['Signature', 'Initials', 'Full Name', 'Date', 'Text Input', 'Checkbox', 'Company Name'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => handleAddPreparedField(t, `${t}`)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-brand-50 dark:hover:bg-brand-950/40 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-[11px] font-medium"
                  >
                    <Plus size={11} />
                    {t}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-500 font-medium">Page:</span>
                  <button
                    type="button"
                    onClick={() => setPreviewPage((p) => Math.max(1, p - 1))}
                    disabled={previewPage <= 1}
                    className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                  >
                    Prev
                  </button>
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                    Page {previewPage}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreviewPage((p) => p + 1)}
                    className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700"
                  >
                    Next
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-500 font-medium">Zoom:</span>
                  <button
                    type="button"
                    onClick={() => setPreviewZoom((z) => Math.max(75, z - 25))}
                    className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700"
                  >
                    -
                  </button>
                  <span className="font-mono">{previewZoom}%</span>
                  <button
                    type="button"
                    onClick={() => setPreviewZoom((z) => Math.min(150, z + 25))}
                    className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                {/* Click-to-place normalized A4 canvas */}
                <div className="md:col-span-7 overflow-auto">
                  <div
                    ref={pageRef}
                    onClick={handleCanvasClick}
                    style={{ transform: `scale(${previewZoom / 100})`, transformOrigin: 'top left' }}
                    title="Click anywhere on the page to move the selected field"
                    className="relative w-full aspect-[210/297] max-h-[320px] bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg p-4 overflow-hidden cursor-crosshair select-none"
                  >
                    {originalPdfUrl ? (
                      <iframe
                        title="Original PDF Preview"
                        src={`${originalPdfUrl}#page=${previewPage}&toolbar=0&navpanes=0`}
                        className="absolute inset-0 w-full h-full border-0 pointer-events-none"
                      />
                    ) : (
                      <>
                        <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
                          {branding.logoText} · Page {previewPage} (Click to position selected field)
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-6 leading-relaxed pointer-events-none">
                          {previewModel.renderedContent}
                        </p>
                      </>
                    )}

                    {previewModel.normalizedFields
                      .filter((f) => (f.page || 1) === previewPage)
                      .map((f) => {
                      const isSelected = f.id === activeFieldId;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={(ev) => {
                            ev.stopPropagation();
                            setActiveFieldId(f.id);
                          }}
                          style={{
                            left: `${f.x}%`,
                            top: `${f.y}%`,
                            width: `${f.width}%`,
                          }}
                          className={`absolute px-2 py-1 rounded border text-left text-[10px] transition-colors ${
                            isSelected
                              ? 'bg-brand-600 text-white border-brand-700 shadow-sm z-10'
                              : 'bg-white/95 dark:bg-slate-900/95 text-slate-800 dark:text-slate-200 border-brand-400 border-dashed'
                          }`}
                        >
                          <div className="font-semibold truncate">
                            {f.label} {f.required ? '*' : ''}
                          </div>
                          <div className="text-[9px] opacity-80 truncate">
                            {f.assignedRole} · {f.x}%, {f.y}%
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Selected Field Inspector */}
                <div className="md:col-span-5 space-y-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    Field Properties ({preparedFields.length})
                  </div>
                  {activeField ? (
                    <div className="space-y-2.5">
                      <div>
                        <label className="text-[11px] text-slate-600 dark:text-slate-400 block mb-0.5">Label</label>
                        <input
                          type="text"
                          value={activeField.label}
                          onChange={(e) =>
                            setPreparedFields((prev) =>
                              prev.map((f) => (f.id === activeField.id ? { ...f, label: e.target.value } : f)),
                            )
                          }
                          className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-600 dark:text-slate-400 block mb-0.5">Assigned To</label>
                        <select
                          value={activeField.assignedRole || 'Recipient'}
                          onChange={(e) =>
                            setPreparedFields((prev) =>
                              prev.map((f) =>
                                f.id === activeField.id ? { ...f, assignedRole: e.target.value as any } : f,
                              ),
                            )
                          }
                          className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        >
                          <option value="Recipient">Recipient</option>
                          <option value="Witness">Witness</option>
                          <option value="Sender">Sender</option>
                        </select>
                      </div>
                      {extraRecipients.length > 0 && (
                        <div>
                          <label className="text-[11px] text-slate-600 dark:text-slate-400 block mb-0.5">
                            Assigned Recipient Email
                          </label>
                          <select
                            value={activeField.assignedRecipientEmail || ''}
                            onChange={(e) =>
                              setPreparedFields((prev) =>
                                prev.map((f) =>
                                  f.id === activeField.id
                                    ? { ...f, assignedRecipientEmail: e.target.value || undefined }
                                    : f,
                                ),
                              )
                            }
                            className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                          >
                            <option value="">Any Recipient</option>
                            {recipientEmail.trim() && (
                              <option value={recipientEmail.trim()}>
                                #1 {recipientName || recipientEmail} ({primaryRecipientRole})
                              </option>
                            )}
                            {extraRecipients
                              .filter((r) => r.email.trim())
                              .map((r) => (
                                <option key={r.id} value={r.email.trim()}>
                                  #{r.signing_order} {r.name || r.email} ({r.recipient_role})
                                </option>
                              ))}
                          </select>
                        </div>
                      )}
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[11px] text-slate-600 dark:text-slate-400 block mb-0.5">Width (%)</label>
                          <input
                            type="number"
                            min={12}
                            max={80}
                            value={activeField.width ?? 26}
                            onChange={(e) =>
                              setPreparedFields((prev) =>
                                prev.map((f) =>
                                  f.id === activeField.id
                                    ? { ...f, width: Math.min(80, Math.max(12, Number(e.target.value) || 12)) }
                                    : f,
                                ),
                              )
                            }
                            className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-slate-600 dark:text-slate-400 block mb-0.5">Height (%)</label>
                          <input
                            type="number"
                            min={5}
                            max={30}
                            value={activeField.height ?? 8}
                            onChange={(e) =>
                              setPreparedFields((prev) =>
                                prev.map((f) =>
                                  f.id === activeField.id
                                    ? { ...f, height: Math.min(30, Math.max(5, Number(e.target.value) || 5)) }
                                    : f,
                                ),
                              )
                            }
                            className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                          />
                        </div>
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={activeField.required}
                            onChange={(e) =>
                              setPreparedFields((prev) =>
                                prev.map((f) => (f.id === activeField.id ? { ...f, required: e.target.checked } : f)),
                              )
                            }
                          />
                          <span>Required</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            const next = preparedFields.filter((f) => f.id !== activeField.id);
                            setPreparedFields(next);
                            setActiveFieldId(next[0]?.id || '');
                          }}
                          className="inline-flex items-center gap-1 text-[11px] text-rose-600 hover:underline"
                        >
                          <Trash2 size={11} />
                          Delete
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400">Select or add a field to configure it.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: Pre-Send Preview */}
          {step === 4 && (
            <div className="space-y-3">
              <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[11px] font-medium text-amber-900 dark:text-amber-200 flex items-center justify-between">
                <span>{previewModel.previewBanner}</span>
                <span className="font-mono">{previewModel.requiredFieldsCount} required fields</span>
              </div>

              <div className="p-4 rounded-xl glass-surface-subtle space-y-3">
                <div className="grid grid-cols-2 gap-2 text-[11px] border-b border-slate-200 dark:border-slate-800 pb-2">
                  <div>
                    <span className="text-slate-400 block">Recipient</span>
                    <strong className="text-slate-900 dark:text-white">
                      {previewModel.recipientSummary.name} ({previewModel.recipientSummary.email})
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Agreement & Department</span>
                    <strong className="text-slate-900 dark:text-white">
                      {previewModel.metadata.templateType} · {previewModel.metadata.department}
                    </strong>
                  </div>
                </div>

                <div className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap max-h-32 overflow-y-auto">
                  {previewModel.renderedContent}
                </div>

                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Prepared Fields ({previewModel.normalizedFields.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {previewModel.normalizedFields.map((f) => (
                      <span
                        key={f.id}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded glass-surface-subtle text-[10px] text-slate-700 dark:text-slate-300"
                      >
                        <CheckCircle2 size={10} className="text-brand-600" />
                        {f.label} ({f.assignedRole} · {f.x}%, {f.y}%)
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Footer Navigation */}
          <div className="pt-3 flex items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800">
            <div>
              {step > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setValidationErrors([]);
                    setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : s));
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
                >
                  <ArrowLeft size={13} />
                  Back
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setNewAgreementModalOpen(false)}
                className="px-3.5 py-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
              >
                Cancel
              </button>

              {step < 4 ? (
                <button
                  type="button"
                  onClick={handleNextStep}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg font-medium text-white bg-brand-600 hover:bg-brand-700 transition-colors shadow-subtle"
                >
                  <span>Next</span>
                  <ArrowRight size={13} />
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={submitting || isQuotaExhausted}
                    onClick={(e) => handleSubmit(e, true)}
                    className="px-3.5 py-1.5 rounded-lg font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Save as Draft
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || isQuotaExhausted}
                    className="px-4 py-1.5 rounded-lg font-medium text-white bg-brand-600 hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-subtle flex items-center gap-1.5"
                  >
                    <Send size={13} />
                    <span>{submitting ? 'Sending...' : 'Send Agreement'}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
