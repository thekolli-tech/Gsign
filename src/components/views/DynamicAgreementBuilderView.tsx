import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  FilePlus2,
  FolderOpen,
  Save,
  Search,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import { GlassBadge, GlassCard, GlassPageHeader } from '../ui/GlassPrimitives';
import {
  DynamicFieldSchema,
  isDynamicFieldVisible,
} from '../agreements/DynamicFieldRenderer';
import {
  LegalPaperSchema,
  LegalPaperTemplateBuilder,
} from '../agreements/LegalPaperTemplateBuilder';

interface CategoryMeta {
  slug: string;
  order: number;
  name: string;
  description: string;
  isCustomCategory?: boolean;
}

interface TypeSummary {
  slug: string;
  categorySlug: string;
  name: string;
  purpose: string;
  templateVersion: string;
  department: string;
  requiresLegalReview: boolean;
  eSignEligibility: 'eligible' | 'conditional_review' | 'excluded_by_it_act';
  isCustom?: boolean;
}

interface TypeSchema extends TypeSummary {
  draftingNote: string;
  stampDutyNote: string;
  registrationNote: string;
  supportingDocuments: string[];
  informationToCollect: string[];
  sections: Array<{
    id: string;
    title: string;
    description?: string;
    fields: DynamicFieldSchema[];
  }>;
}

function buildInitialFormData(
  schema: TypeSchema,
  orgName: string,
  orgEmail: string,
): Record<string, any> {
  const next: Record<string, any> = {};
  for (const section of schema.sections) {
    for (const field of section.fields) {
      if (field.defaultValue !== undefined) {
        next[field.key] = JSON.parse(JSON.stringify(field.defaultValue));
      } else if (field.key === 'effective_date') {
        next[field.key] = new Date().toISOString().slice(0, 10);
      } else if (field.type === 'checkbox') {
        next[field.key] = field.key === 'legal_review_confirmed';
      } else if (field.type === 'multi_select') {
        next[field.key] = [];
      } else {
        next[field.key] = '';
      }
    }
  }
  next.document_title = next.document_title || schema.name;
  next.jurisdiction = next.jurisdiction || 'India';
  next.language = next.language || 'English';
  next.legal_review_confirmed = true;
  if (Array.isArray(next.parties) && next.parties.length >= 1) {
    next.parties[0] = {
      ...next.parties[0],
      entity_type: next.parties[0].entity_type || 'Company',
      legal_name: next.parties[0].legal_name || orgName || '',
      email: next.parties[0].email || orgEmail || '',
    };
  }
  return next;
}

function enrichFormDataForGeneration(
  schema: TypeSchema,
  raw: Record<string, any>,
  allowPlaceholders: boolean,
): Record<string, any> {
  const data = { ...raw };
  if (!allowPlaceholders) return data;
  const today = new Date().toISOString().slice(0, 10);

  const parties: any[] = Array.isArray(data.parties) ? [...data.parties] : [];
  if (parties[0] && !String(parties[0].address || '').trim()) {
    parties[0] = { ...parties[0], address: 'Registered Office Address' };
  }
  if (parties[1] && !String(parties[1].address || '').trim()) {
    parties[1] = { ...parties[1], address: 'Recipient Address' };
  }
  data.parties = parties;

  for (const section of schema.sections) {
    for (const field of section.fields) {
      if (!isDynamicFieldVisible(field.visibleWhen, data)) continue;
      if (field.required) {
        const val = data[field.key];
        if (field.type === 'checkbox' && val !== true) {
          data[field.key] = true;
        } else if (
          field.type !== 'party_block' &&
          field.type !== 'property_block' &&
          field.type !== 'repeatable' &&
          field.type !== 'signature_witness' &&
          (val === undefined || val === null || String(val).trim() === '')
        ) {
          if (field.type === 'date') data[field.key] = today;
          else if (field.type === 'number' || field.type === 'currency' || field.type === 'percentage') {
            data[field.key] = Number(data.fee_amount || 0);
          } else {
            data[field.key] = `[TO BE SPECIFIED: ${field.label}]`;
          }
        }
      }
    }
  }

  if (schema.slug === 'custom-agreement') {
    data.custom_category_label = data.custom_category_label || 'Custom Agreement';
    data.custom_purpose = data.custom_purpose || schema.purpose;
    if (!Array.isArray(data.custom_clauses) || data.custom_clauses.length === 0) {
      data.custom_clauses = [
        { clause_title: 'Primary Obligations', clause_body: '[TO BE SPECIFIED: Scope & Obligations]' },
      ];
    }
  }

  return data;
}

export const DynamicAgreementBuilderView: React.FC = () => {
  const {
    addToast,
    setActiveView,
    refreshEntitlements,
    refreshAgreements,
    currentUser,
    branding,
  } = useApp();

  const orgName = currentUser?.tenantName?.trim() || branding?.logoText || 'Organization';
  const orgEmail = currentUser?.email || '';

  const [step, setStep] = useState<number>(1);
  const [paperStep, setPaperStep] = useState<number>(1);
  const [categories, setCategories] = useState<CategoryMeta[]>([]);
  const [types, setTypes] = useState<TypeSummary[]>([]);
  const [savedDrafts, setSavedDrafts] = useState<any[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [categorySearch, setCategorySearch] = useState('');
  const [typeSearch, setTypeSearch] = useState('');
  const [globalTemplateSearch, setGlobalTemplateSearch] = useState('');
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string>('');
  const [selectedTypeSlug, setSelectedTypeSlug] = useState<string>('');
  const [activeSchema, setActiveSchema] = useState<TypeSchema | null>(null);
  const [loadingSchema, setLoadingSchema] = useState(false);

  const [draftId, setDraftId] = useState<string | undefined>();
  const [formData, setFormData] = useState<Record<string, any>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [attachments, setAttachments] = useState<any[]>([]);
  const [uploadingAtt, setUploadingAtt] = useState(false);

  const [generatedContent, setGeneratedContent] = useState('');
  const [generating, setGenerating] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [finalizing, setFinalizing] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        setLoadingCatalog(true);
        const [catData, draftsData] = await Promise.all([
          api.getAgreementBuilderCatalog(),
          api.listAgreementBuilderDrafts().catch(() => []),
        ]);
        setCategories(Array.isArray(catData?.categories) ? catData.categories : []);
        setTypes(Array.isArray(catData?.types) ? catData.types : []);
        setSavedDrafts(Array.isArray(draftsData) ? draftsData : []);
      } catch (err: any) {
        addToast('Builder Error', err?.message || 'Failed to load agreement catalog.', 'error');
      } finally {
        setLoadingCatalog(false);
      }
    };
    void load();
  }, [addToast]);

  const filteredCategories = useMemo(() => {
    const q = categorySearch.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter(
      (c) => c.name.toLowerCase().includes(q) || c.description.toLowerCase().includes(q),
    );
  }, [categories, categorySearch]);

  const categoryTypes = useMemo(() => {
    const list = types.filter((t) => t.categorySlug === selectedCategorySlug);
    const q = typeSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (t) => t.name.toLowerCase().includes(q) || t.purpose.toLowerCase().includes(q),
    );
  }, [types, selectedCategorySlug, typeSearch]);

  const quickSearchTypes = useMemo(() => {
    const q = globalTemplateSearch.trim().toLowerCase();
    if (!q) {
      const prioritySlugs = [
        'offer-letter',
        'franchise-agreement',
        'mutual-nda',
        'service-agreement',
        'residential-lease-agreement',
        'employment-contract',
        'business-loan-agreement',
        'custom-agreement',
      ];
      return prioritySlugs
        .map((s) => types.find((t) => t.slug === s))
        .filter((t): t is TypeSummary => Boolean(t));
    }
    return types
      .filter((t) => t.name.toLowerCase().includes(q) || t.purpose.toLowerCase().includes(q))
      .slice(0, 12);
  }, [types, globalTemplateSearch]);

  const selectedCategory = useMemo(
    () => categories.find((c) => c.slug === selectedCategorySlug) || null,
    [categories, selectedCategorySlug],
  );

  const handleSelectCategory = (slug: string) => {
    setSelectedCategorySlug(slug);
    setSelectedTypeSlug('');
    setTypeSearch('');
    setActiveSchema(null);
    setFormData({});
    setFieldErrors({});
    setGeneratedContent('');
    setDraftId(undefined);
    setAttachments([]);
    if (slug === 'custom') {
      void handleSelectType('custom-agreement', slug);
    } else if (slug) {
      setStep(2);
    }
  };

  const handleSelectType = async (typeSlug: string, explicitCategory?: string) => {
    if (!typeSlug) {
      setSelectedTypeSlug('');
      setActiveSchema(null);
      setFormData({});
      return;
    }
    try {
      setLoadingSchema(true);
      setSelectedTypeSlug(typeSlug);
      if (explicitCategory) setSelectedCategorySlug(explicitCategory);
      const schema: TypeSchema = await api.getAgreementBuilderSchema(typeSlug);
      setActiveSchema(schema);
      setFormData(buildInitialFormData(schema, orgName, orgEmail));
      setFieldErrors({});
      setGeneratedContent('');
      setDraftId(undefined);
      setPaperStep(1);
    } catch (err: any) {
      addToast('Schema Error', err?.message || 'Unable to load agreement template.', 'error');
    } finally {
      setLoadingSchema(false);
    }
  };

  const handleRestoreDraft = async (id: string) => {
    try {
      setLoadingSchema(true);
      const draft = await api.getAgreementBuilderDraft(id);
      const schema: TypeSchema = await api.getAgreementBuilderSchema(draft.type_slug);
      setSelectedCategorySlug(draft.category_slug);
      setSelectedTypeSlug(draft.type_slug);
      setActiveSchema(schema);
      setDraftId(draft.id);
      setFormData(draft.form_data || buildInitialFormData(schema, orgName, orgEmail));
      setAttachments(Array.isArray(draft.supporting_attachments) ? draft.supporting_attachments : []);
      setGeneratedContent(draft.generated_content || '');
      setFieldErrors({});
      setPaperStep(draft.generated_content ? 5 : 1);
      addToast('Draft Restored', `Loaded "${draft.custom_title || schema.name}".`, 'success');
    } catch (err: any) {
      addToast('Restore Error', err?.message || 'Failed to restore saved draft.', 'error');
    } finally {
      setLoadingSchema(false);
    }
  };

  const handleFieldChange = (key: string, nextValue: any) => {
    setFormData((prev) => ({ ...prev, [key]: nextValue }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
    }
  };

  const validateParties = (): boolean => {
    const parties: any[] = Array.isArray(formData.parties) ? formData.parties : [];
    const p1 = parties[0] || {};
    const p2 = parties[1] || {};
    if (!String(p1.legal_name || '').trim()) {
      addToast('Missing First Party', 'Please enter the First Party / Organization legal name.', 'error');
      return false;
    }
    if (!String(p2.legal_name || '').trim()) {
      addToast('Missing Recipient Name', 'Please enter the Second Party / Recipient full legal name.', 'error');
      return false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(p2.email || '').trim())) {
      addToast('Valid Email Required', 'Please enter a valid recipient email address for OTP & signing link.', 'error');
      return false;
    }
    return true;
  };

  const handleGenerateClauses = async (allowPlaceholders = true): Promise<boolean> => {
    if (!activeSchema) return false;
    if (!validateParties()) return false;
    try {
      setGenerating(true);
      const payloadData = enrichFormDataForGeneration(activeSchema, formData, allowPlaceholders);
      const res = await api.generateAgreementBuilderDraft({
        typeSlug: activeSchema.slug,
        formData: payloadData,
        supportingAttachments: attachments,
      });
      setGeneratedContent(res.generatedContent);
      return true;
    } catch (err: any) {
      addToast('Generation Error', err?.message || 'Unable to generate agreement clauses.', 'error');
      return false;
    } finally {
      setGenerating(false);
    }
  };

  const handleUploadSupportingFile = async (e: React.ChangeEvent<HTMLInputElement>, checklistLabel?: string) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    try {
      setUploadingAtt(true);
      for (const file of Array.from(files)) {
        const uploaded = await api.uploadAgreementBuilderAttachment(file, checklistLabel);
        setAttachments((prev) => [...prev, uploaded]);
      }
      addToast('Document Attached', 'Supporting document attached securely.', 'success');
    } catch (err: any) {
      addToast('Upload Failed', err?.message || 'Unable to attach file.', 'error');
    } finally {
      setUploadingAtt(false);
      e.target.value = '';
    }
  };

  const handleSaveBuilderDraft = async () => {
    if (!activeSchema) return;
    try {
      setSavingDraft(true);
      const saved = await api.saveAgreementBuilderDraft({
        draftId,
        categorySlug: activeSchema.categorySlug,
        typeSlug: activeSchema.slug,
        isCustom: Boolean(activeSchema.isCustom),
        customTitle: formData.document_title || activeSchema.name,
        templateVersion: activeSchema.templateVersion,
        jurisdiction: formData.jurisdiction || 'India',
        stateName: formData.state_name || '',
        language: formData.language || 'English',
        legalReviewAcknowledged: Boolean(formData.legal_review_confirmed),
        formData,
        supportingAttachments: attachments,
        generatedContent: generatedContent || undefined,
      });
      setDraftId(saved.id);
      setSavedDrafts((prev) => [saved, ...prev.filter((d) => d.id !== saved.id)]);
      addToast('Draft Saved', 'Template draft saved for later restoration.', 'success');
    } catch (err: any) {
      addToast('Save Failed', err?.message || 'Failed to save draft.', 'error');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleFinalizeAgreement = async (initialStatus: 'Draft' | 'Awaiting OTP') => {
    if (!activeSchema) return;
    if (!validateParties()) {
      setPaperStep(1);
      return;
    }
    try {
      setFinalizing(true);
      const payloadData = enrichFormDataForGeneration(activeSchema, formData, true);
      const finalized: any = await api.finalizeAgreementBuilderDraft({
        draftId,
        typeSlug: activeSchema.slug,
        formData: payloadData,
        supportingAttachments: attachments,
        editedContent: generatedContent || undefined,
        initialStatus,
      });
      await refreshEntitlements?.();
      await refreshAgreements?.();
      const failedDeliveries = (finalized?.email_delivery || []).filter(
        (d: any) => d.status === 'failed' || (d.status === 'disabled' && !d.delivered),
      );
      if (finalized?.signing_dispatch_warning || failedDeliveries.length > 0) {
        addToast(
          'Email Delivery Warning',
          finalized?.signing_dispatch_warning ||
            `Agreement created, but signing email could not be delivered to ${failedDeliveries.map((d: any) => d.recipient_email).join(', ')}.`,
          'warning',
        );
      } else {
        addToast(
          initialStatus === 'Draft' ? 'Agreement Draft Created' : 'Agreement Sent for Signing',
          `${formData.document_title || activeSchema.name} has been created and dispatched.`,
          'success',
        );
      }
      setActiveView('agreements');
    } catch (err: any) {
      addToast('Creation Failed', err?.message || 'Failed to create agreement.', 'error');
    } finally {
      setFinalizing(false);
    }
  };

  return (
    <div className="space-y-6">
      <GlassPageHeader
        title="Agreement Templates & Builder"
        subtitle="Select any agreement template, fill in the inline legal-paper blanks, and dispatch directly for signing"
        icon={<FilePlus2 size={20} />}
        badge={<GlassBadge tone="brand">{types.length} Templates</GlassBadge>}
        actions={
          <div className="flex items-center gap-2">
            {activeSchema && (
              <button
                type="button"
                onClick={() => void handleSaveBuilderDraft()}
                disabled={savingDraft}
                className="glass-btn-secondary px-3.5 py-2 rounded-xl text-xs"
              >
                <Save size={13} />
                <span>{savingDraft ? 'Saving...' : 'Save Draft'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveView('ai_assistant')}
              className="glass-btn-secondary px-3.5 py-2 rounded-xl text-xs"
            >
              <Sparkles size={13} className="text-brand-600" />
              <span>Ask INK AI</span>
            </button>
          </div>
        }
      />

      {/* When a template is selected, render the 5-step Legal-Paper Template Builder */}
      {activeSchema ? (
        <LegalPaperTemplateBuilder
          schema={activeSchema as LegalPaperSchema}
          step={paperStep}
          setStep={setPaperStep}
          formData={formData}
          onFieldChange={handleFieldChange}
          fieldErrors={fieldErrors}
          companyName={orgName}
          companyLogoUrl={branding?.logoUrl}
          generatedContent={generatedContent}
          onChangeGeneratedContent={setGeneratedContent}
          generating={generating}
          onGenerateClauses={handleGenerateClauses}
          attachments={attachments}
          uploadingAtt={uploadingAtt}
          onUploadSupportingFile={handleUploadSupportingFile}
          onRemoveAttachment={(id) => setAttachments((prev) => prev.filter((a) => a.id !== id))}
          savingDraft={savingDraft}
          finalizing={finalizing}
          onSaveDraft={() => void handleSaveBuilderDraft()}
          onFinalize={(status) => void handleFinalizeAgreement(status)}
          onChangeTemplate={() => {
            setActiveSchema(null);
            setSelectedTypeSlug('');
            setStep(1);
          }}
        />
      ) : (
        <div className="space-y-5">
          {/* Quick Search & Popular Templates Bar */}
          <GlassCard className="p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Quick-Start Legal-Paper Templates
                </h2>
                <p className="text-xs text-slate-500">
                  Pick any agreement template below or browse all 15 categories to open the 5-step legal-paper template.
                </p>
              </div>
              <div className="relative w-full sm:w-72">
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={globalTemplateSearch}
                  onChange={(e) => setGlobalTemplateSearch(e.target.value)}
                  placeholder="Search all 94 templates (e.g. Franchise, NDA, Offer)..."
                  className="glass-input !pl-8 !py-1.5 !text-xs"
                />
              </div>
            </div>

            {loadingSchema && (
              <p className="text-xs text-brand-600">Opening legal-paper template...</p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {quickSearchTypes.map((t) => (
                <button
                  key={t.slug}
                  type="button"
                  onClick={() => void handleSelectType(t.slug, t.categorySlug)}
                  className="text-left p-3.5 rounded-xl glass-surface-subtle hover:border-brand-500 transition-all cursor-pointer space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">{t.name}</span>
                    <GlassBadge tone="neutral">{t.department}</GlassBadge>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">{t.purpose}</p>
                </button>
              ))}
            </div>
          </GlassCard>

          {/* Browse by Category or Subtype */}
          {step === 1 && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2">
                <GlassCard className="p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                        Browse All 15 Agreement Categories
                      </h2>
                      <p className="text-xs text-slate-500">
                        Select a category to view its legal-paper templates or create a Custom Agreement.
                      </p>
                    </div>
                    <div className="relative w-full sm:w-56">
                      <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={categorySearch}
                        onChange={(e) => setCategorySearch(e.target.value)}
                        placeholder="Filter categories..."
                        className="glass-input !pl-8 !py-1.5 !text-xs"
                      />
                    </div>
                  </div>

                  {loadingCatalog ? (
                    <p className="text-xs text-slate-500">Loading agreement categories...</p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {filteredCategories.map((cat) => {
                        const count = types.filter((t) => t.categorySlug === cat.slug).length;
                        return (
                          <button
                            key={cat.slug}
                            type="button"
                            onClick={() => handleSelectCategory(cat.slug)}
                            className="text-left p-3.5 rounded-xl glass-surface-subtle hover:border-brand-400 transition-all cursor-pointer space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-900 dark:text-white">
                                {cat.name}
                              </span>
                              <GlassBadge tone={cat.isCustomCategory ? 'brand' : 'neutral'}>
                                {cat.isCustomCategory ? 'Custom' : `${count} types`}
                              </GlassBadge>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                              {cat.description}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </GlassCard>
              </div>

              <div>
                <GlassCard className="p-5 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                    <FolderOpen size={14} className="text-brand-600" />
                    <span>Saved Template Drafts ({savedDrafts.length})</span>
                  </div>
                  {savedDrafts.length === 0 ? (
                    <p className="text-xs text-slate-500">No saved template drafts yet.</p>
                  ) : (
                    <div className="space-y-2 max-h-96 overflow-y-auto">
                      {savedDrafts.map((d) => (
                        <div
                          key={d.id}
                          className="p-2.5 rounded-xl glass-surface-subtle flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                              {d.custom_title || d.type_slug}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {d.status} · {d.state_name || d.jurisdiction}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleRestoreDraft(d.id)}
                            className="px-2.5 py-1 rounded-lg glass-btn-secondary text-[11px] shrink-0 cursor-pointer"
                          >
                            Restore
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </GlassCard>
              </div>
            </div>
          )}

          {step === 2 && (
            <GlassCard className="p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex items-center gap-1 text-[11px] text-brand-600 hover:underline mb-1 cursor-pointer"
                  >
                    <ArrowLeft size={12} /> All Categories ({selectedCategory?.name})
                  </button>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Select Agreement Template
                  </h2>
                  <p className="text-xs text-slate-500">{selectedCategory?.description}</p>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={typeSearch}
                    onChange={(e) => setTypeSearch(e.target.value)}
                    placeholder="Filter templates..."
                    className="glass-input !pl-8 !py-1.5 !text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {categoryTypes.map((t) => (
                  <button
                    key={t.slug}
                    type="button"
                    onClick={() => void handleSelectType(t.slug)}
                    className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer space-y-2 ${
                      selectedTypeSlug === t.slug
                        ? 'border-brand-600 bg-brand-50/70 dark:bg-brand-950/35'
                        : 'glass-surface-subtle hover:border-brand-400'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">{t.name}</span>
                      {t.eSignEligibility === 'excluded_by_it_act' ? (
                        <GlassBadge tone="danger">IT Act Check</GlassBadge>
                      ) : t.requiresLegalReview ? (
                        <GlassBadge tone="warning">Legal Review</GlassBadge>
                      ) : null}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{t.purpose}</p>
                  </button>
                ))}
              </div>
            </GlassCard>
          )}
        </div>
      )}
    </div>
  );
};
