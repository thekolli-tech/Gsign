import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FilePlus2,
  FileText,
  FolderOpen,
  Paperclip,
  Save,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import { GlassBadge, GlassCard, GlassPageHeader } from '../ui/GlassPrimitives';
import {
  DynamicFieldRenderer,
  DynamicFieldSchema,
  isDynamicFieldVisible,
} from '../agreements/DynamicFieldRenderer';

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

const STEPS = [
  'Category',
  'Agreement Type',
  'Dynamic Details',
  'Supporting Docs',
  'Legal Review',
  'Draft Preview',
  'Create / Send',
];

function buildInitialFormData(schema: TypeSchema): Record<string, any> {
  const next: Record<string, any> = {};
  for (const section of schema.sections) {
    for (const field of section.fields) {
      if (field.defaultValue !== undefined) {
        next[field.key] = JSON.parse(JSON.stringify(field.defaultValue));
      } else if (field.key === 'effective_date') {
        next[field.key] = new Date().toISOString().slice(0, 10);
      } else if (field.type === 'checkbox') {
        next[field.key] = false;
      } else if (field.type === 'multi_select') {
        next[field.key] = [];
      } else {
        next[field.key] = '';
      }
    }
  }
  return next;
}

export const DynamicAgreementBuilderView: React.FC = () => {
  const { addToast, setActiveView, refreshEntitlements, refreshAgreements } = useApp();

  const [step, setStep] = useState<number>(1);
  const [categories, setCategories] = useState<CategoryMeta[]>([]);
  const [types, setTypes] = useState<TypeSummary[]>([]);
  const [savedDrafts, setSavedDrafts] = useState<any[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [categorySearch, setCategorySearch] = useState('');
  const [typeSearch, setTypeSearch] = useState('');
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
  }, []);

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

  const selectedCategory = useMemo(
    () => categories.find((c) => c.slug === selectedCategorySlug) || null,
    [categories, selectedCategorySlug],
  );

  // Cascading reset when Category changes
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

  // Load Agreement Type schema and rebuild dynamic form immediately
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
      setFormData(buildInitialFormData(schema));
      setFieldErrors({});
      setGeneratedContent('');
      setDraftId(undefined);
      setStep(3);
    } catch (err: any) {
      addToast('Schema Error', err?.message || 'Unable to load agreement fields.', 'error');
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
      setFormData(draft.form_data || buildInitialFormData(schema));
      setAttachments(Array.isArray(draft.supporting_attachments) ? draft.supporting_attachments : []);
      setGeneratedContent(draft.generated_content || '');
      setFieldErrors({});
      setStep(draft.generated_content ? 6 : 3);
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

  const validateVisibleFields = (): boolean => {
    if (!activeSchema) return false;
    const errs: Record<string, string> = {};
    for (const section of activeSchema.sections) {
      for (const field of section.fields) {
        if (!isDynamicFieldVisible(field.visibleWhen, formData)) continue;
        const val = formData[field.key];
        if (
          field.type === 'party_block' ||
          field.type === 'property_block' ||
          field.type === 'repeatable' ||
          field.type === 'signature_witness'
        ) {
          const items = Array.isArray(val) ? val : [];
          if (field.required && items.length < (field.minItems || 1)) {
            errs[field.key] = `${field.label} requires at least ${field.minItems || 1} entry.`;
          } else if (field.itemFields) {
            for (let i = 0; i < items.length; i++) {
              for (const sf of field.itemFields) {
                if (!isDynamicFieldVisible(sf.visibleWhen, items[i] || {})) continue;
                if (sf.required && (!items[i]?.[sf.key] || String(items[i][sf.key]).trim() === '')) {
                  errs[field.key] = `Entry #${i + 1}: ${sf.label} is required.`;
                  break;
                }
              }
            }
          }
        } else if (field.required) {
          if (field.type === 'checkbox') {
            if (val !== true) errs[field.key] = `${field.label} must be checked.`;
          } else if (val === undefined || val === null || String(val).trim() === '') {
            errs[field.key] = `${field.label} is required.`;
          }
        }
      }
    }
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      addToast('Missing Required Fields', Object.values(errs)[0], 'error');
      return false;
    }
    return true;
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

  const handleGenerateDraft = async () => {
    if (!activeSchema) return;
    if (!validateVisibleFields()) {
      setStep(3);
      return;
    }
    try {
      setGenerating(true);
      const res = await api.generateAgreementBuilderDraft({
        typeSlug: activeSchema.slug,
        formData,
        supportingAttachments: attachments,
      });
      setGeneratedContent(res.generatedContent);
      setStep(6);
    } catch (err: any) {
      addToast('Generation Error', err?.message || 'Unable to generate agreement draft.', 'error');
    } finally {
      setGenerating(false);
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
      addToast('Draft Saved', 'Builder draft saved for later restoration.', 'success');
    } catch (err: any) {
      addToast('Save Failed', err?.message || 'Failed to save draft.', 'error');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleFinalizeAgreement = async (initialStatus: 'Draft' | 'Awaiting signature') => {
    if (!activeSchema) return;
    if (!validateVisibleFields()) {
      setStep(3);
      return;
    }
    try {
      setFinalizing(true);
      await api.finalizeAgreementBuilderDraft({
        draftId,
        typeSlug: activeSchema.slug,
        formData,
        supportingAttachments: attachments,
        editedContent: generatedContent || undefined,
        initialStatus,
      });
      await refreshEntitlements?.();
      await refreshAgreements?.();
      addToast(
        initialStatus === 'Draft' ? 'Agreement Draft Created' : 'Agreement Created & Sent',
        `${formData.document_title || activeSchema.name} has been added to Agreements.`,
        'success',
      );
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
        title="Dynamic Agreement Builder"
        subtitle="15 Handbook Categories, 89 Document Types & Custom Agreement Builder with Conditional Logic & Legal Safeguards"
        icon={<FilePlus2 size={20} />}
        badge={<GlassBadge tone="brand">{types.length} Document Types</GlassBadge>}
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

      {/* Stepper Progress Bar */}
      <GlassCard className="p-3 overflow-x-auto">
        <div className="flex items-center justify-between min-w-[640px] gap-1">
          {STEPS.map((label, idx) => {
            const num = idx + 1;
            const active = step === num;
            const done = step > num;
            return (
              <button
                key={label}
                type="button"
                onClick={() => {
                  if (num <= 2 || activeSchema) setStep(num);
                }}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-brand-600 text-white shadow-xs'
                    : done
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                      : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                }`}
              >
                <span className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold border border-current">
                  {done ? '✓' : num}
                </span>
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </GlassCard>

      {/* Step 1: Select Agreement Category */}
      {step === 1 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <GlassCard className="p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    1. Select Agreement Category
                  </h2>
                  <p className="text-xs text-slate-500">
                    Choose from all 15 handbook categories or create a Custom Agreement.
                  </p>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={categorySearch}
                    onChange={(e) => setCategorySearch(e.target.value)}
                    placeholder="Search categories..."
                    className="glass-input !pl-8 !py-1.5 !text-xs"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                  Category Dropdown (15 Categories + Custom)
                </label>
                <select
                  aria-label="Agreement Category"
                  value={selectedCategorySlug}
                  onChange={(e) => handleSelectCategory(e.target.value)}
                  className="glass-input !py-2.5 !text-xs cursor-pointer"
                >
                  <option value="">Select an Agreement Category...</option>
                  {categories.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {loadingCatalog ? (
                <p className="text-xs text-slate-500">Loading handbook categories...</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  {filteredCategories.map((cat) => {
                    const count = types.filter((t) => t.categorySlug === cat.slug).length;
                    const isSelected = selectedCategorySlug === cat.slug;
                    return (
                      <button
                        key={cat.slug}
                        type="button"
                        onClick={() => handleSelectCategory(cat.slug)}
                        className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer space-y-1.5 ${
                          isSelected
                            ? 'border-brand-600 bg-brand-50/70 dark:bg-brand-950/30'
                            : cat.isCustomCategory
                              ? 'border-dashed border-brand-400 bg-brand-50/30 dark:bg-brand-950/15 hover:border-brand-500 backdrop-blur-md'
                              : 'glass-surface-subtle hover:border-brand-400'
                        }`}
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

          <div className="space-y-4">
            <GlassCard className="p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                <FolderOpen size={14} className="text-brand-600" />
                <span>Saved Builder Drafts ({savedDrafts.length})</span>
              </div>
              {savedDrafts.length === 0 ? (
                <p className="text-xs text-slate-500">No saved builder drafts yet.</p>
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

      {/* Step 2: Select Agreement Type / Subcategory */}
      {step === 2 && (
        <GlassCard className="p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1 text-[11px] text-brand-600 hover:underline mb-1 cursor-pointer"
              >
                <ArrowLeft size={12} /> Change Category ({selectedCategory?.name})
              </button>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                2. Select Agreement Type / Document
              </h2>
              <p className="text-xs text-slate-500">{selectedCategory?.description}</p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={typeSearch}
                onChange={(e) => setTypeSearch(e.target.value)}
                placeholder="Search agreement types..."
                className="glass-input !pl-8 !py-1.5 !text-xs"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-200">
              Agreement Type Dropdown ({categoryTypes.length} available)
            </label>
            <select
              aria-label="Agreement Type"
              value={selectedTypeSlug}
              onChange={(e) => void handleSelectType(e.target.value)}
              className="glass-input !py-2.5 !text-xs cursor-pointer"
            >
              <option value="">Select an Agreement Type...</option>
              {categoryTypes.map((t) => (
                <option key={t.slug} value={t.slug}>
                  {t.name}
                </option>
              ))}
              <option value="custom-agreement">Custom Agreement (Not Listed Above)</option>
            </select>
          </div>

          {loadingSchema ? (
            <p className="text-xs text-slate-500">Loading dynamic field schema...</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {categoryTypes.map((t) => (
                <button
                  key={t.slug}
                  type="button"
                  onClick={() => void handleSelectType(t.slug)}
                  className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer space-y-2 ${
                    selectedTypeSlug === t.slug
                      ? 'border-brand-600 bg-brand-50/70 dark:bg-brand-950/35 backdrop-blur-md'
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
          )}
        </GlassCard>
      )}

      {/* Step 3: Dynamic Agreement Form */}
      {step === 3 && activeSchema && (
        <div className="space-y-4">
          {activeSchema.eSignEligibility === 'excluded_by_it_act' && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200">
              <ShieldAlert size={16} className="shrink-0 mt-0.5" />
              <div>
                <strong>IT Act, 2000 First Schedule Notice:</strong> {activeSchema.name} may be excluded from electronic execution under Indian law. You can prepare the draft here, then obtain legal, stamp duty, and physical/Sub-Registrar execution review.
              </div>
            </div>
          )}

          <div className="p-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle size={15} className="shrink-0 mt-0.5" />
            <div>
              <strong>Handbook Drafting Caution ({activeSchema.name} · v{activeSchema.templateVersion}):</strong>{' '}
              {activeSchema.draftingNote}
            </div>
          </div>

          {activeSchema.sections.map((section) => (
            <GlassCard key={section.id} className="p-5 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">{section.title}</h3>
                {section.description && (
                  <p className="text-xs text-slate-500 mt-0.5">{section.description}</p>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {section.fields.map((field) => (
                  <DynamicFieldRenderer
                    key={field.key}
                    field={field}
                    value={formData[field.key]}
                    scopeValues={formData}
                    onChange={handleFieldChange}
                    errorMsg={fieldErrors[field.key]}
                  />
                ))}
              </div>
            </GlassCard>
          ))}

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="glass-btn-secondary px-4 py-2 rounded-xl text-xs"
            >
              <ArrowLeft size={13} /> Back to Types
            </button>
            <button
              type="button"
              onClick={() => {
                if (validateVisibleFields()) setStep(4);
              }}
              className="glass-btn-primary px-5 py-2 rounded-xl text-xs"
            >
              Next: Supporting Documents <ArrowRight size={13} />
            </button>
          </div>
        </div>
      )}

      {/* Step 4: Supporting Documents */}
      {step === 4 && activeSchema && (
        <GlassCard className="p-5 space-y-5">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              4. Supporting Documents Checklist ({activeSchema.name})
            </h2>
            <p className="text-xs text-slate-500">
              Attach applicable supporting records recommended by the GSIGN Handbook.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeSchema.supportingDocuments.map((docLabel, i) => (
              <div
                key={i}
                className="p-3 rounded-xl glass-surface-subtle flex items-center justify-between gap-3"
              >
                <span className="text-xs text-slate-700 dark:text-slate-200">{docLabel}</span>
                <label className="px-2.5 py-1.5 rounded-lg glass-btn-secondary text-[11px] cursor-pointer shrink-0 inline-flex items-center gap-1">
                  <Paperclip size={11} />
                  <span>Attach</span>
                  <input
                    type="file"
                    multiple
                    className="hidden"
                    onChange={(e) => void handleUploadSupportingFile(e, docLabel)}
                  />
                </label>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                Attached Files ({attachments.length})
              </span>
              <label className="px-3 py-1.5 rounded-lg glass-btn-secondary text-xs cursor-pointer inline-flex items-center gap-1.5">
                <Paperclip size={12} />
                <span>{uploadingAtt ? 'Uploading...' : 'Add General Annexure'}</span>
                <input
                  type="file"
                  multiple
                  disabled={uploadingAtt}
                  className="hidden"
                  onChange={(e) => void handleUploadSupportingFile(e)}
                />
              </label>
            </div>
            {attachments.map((att) => (
              <div
                key={att.id}
                className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs"
              >
                <div>
                  <span className="font-medium text-slate-800 dark:text-slate-100">{att.fileName}</span>
                  {att.checklistLabel && (
                    <span className="ml-2 text-[10px] text-brand-600">({att.checklistLabel})</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                  className="text-rose-600 hover:underline inline-flex items-center gap-1 text-[11px] cursor-pointer"
                >
                  <Trash2 size={11} /> Remove
                </button>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setStep(3)}
              className="glass-btn-secondary px-4 py-2 rounded-xl text-xs"
            >
              <ArrowLeft size={13} /> Back to Details
            </button>
            <button
              type="button"
              onClick={() => setStep(5)}
              className="glass-btn-primary px-5 py-2 rounded-xl text-xs"
            >
              Next: Legal Review <ArrowRight size={13} />
            </button>
          </div>
        </GlassCard>
      )}

      {/* Step 5: Review & Legal Safeguards */}
      {step === 5 && activeSchema && (
        <GlassCard className="p-5 space-y-4">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            5. Pre-Generation Review & Legal Safeguards
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-xl glass-surface-subtle space-y-1">
              <div className="font-bold text-slate-800 dark:text-slate-100">Document Summary</div>
              <div>Title: {formData.document_title || activeSchema.name}</div>
              <div>Type: {activeSchema.name} (v{activeSchema.templateVersion})</div>
              <div>Jurisdiction: {formData.jurisdiction || 'India'} — {formData.state_name}</div>
              <div>Parties: {Array.isArray(formData.parties) ? formData.parties.length : 0}</div>
              <div>Supporting Attachments: {attachments.length}</div>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-1.5 text-amber-900 dark:text-amber-200">
              <div className="font-bold">Mandatory Compliance & Legal Safeguards</div>
              <p><strong>Drafting Caution:</strong> {activeSchema.draftingNote}</p>
              <p><strong>Stamp Duty:</strong> {activeSchema.stampDutyNote}</p>
              <p><strong>Registration:</strong> {activeSchema.registrationNote}</p>
              <p>
                <strong>E-Sign Eligibility:</strong>{' '}
                {activeSchema.eSignEligibility === 'excluded_by_it_act'
                  ? 'EXCLUDED / RESTRICTED under IT Act First Schedule — save as Draft only and use physical/registered execution.'
                  : activeSchema.eSignEligibility === 'conditional_review'
                    ? 'Conditional — verify state stamp, registration, and witness rules before e-signing.'
                    : 'Generally eligible subject to state stamp duty and valid execution.'}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setStep(4)}
              className="glass-btn-secondary px-4 py-2 rounded-xl text-xs"
            >
              <ArrowLeft size={13} /> Back to Attachments
            </button>
            <button
              type="button"
              onClick={() => void handleGenerateDraft()}
              disabled={generating}
              className="glass-btn-primary px-5 py-2 rounded-xl text-xs"
            >
              <FileText size={13} /> {generating ? 'Generating Draft...' : 'Generate Editable Draft'}
            </button>
          </div>
        </GlassCard>
      )}

      {/* Step 6: Editable Draft Preview */}
      {step === 6 && activeSchema && (
        <GlassCard className="p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                6. Editable Draft Preview ({formData.document_title || activeSchema.name})
              </h2>
              <p className="text-xs text-slate-500">
                Review and modify generated clauses before saving or sending for signature.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleGenerateDraft()}
              className="glass-btn-secondary px-3 py-1.5 rounded-lg text-xs"
            >
              Regenerate from Form
            </button>
          </div>

          <textarea
            rows={18}
            value={generatedContent}
            onChange={(e) => setGeneratedContent(e.target.value)}
            className="glass-input !font-mono !text-xs leading-relaxed"
          />

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setStep(5)}
              className="glass-btn-secondary px-4 py-2 rounded-xl text-xs"
            >
              <ArrowLeft size={13} /> Back to Review
            </button>
            <button
              type="button"
              onClick={() => setStep(7)}
              className="glass-btn-primary px-5 py-2 rounded-xl text-xs"
            >
              Next: Create / Send <ArrowRight size={13} />
            </button>
          </div>
        </GlassCard>
      )}

      {/* Step 7: Create Draft or Send for Signature */}
      {step === 7 && activeSchema && (
        <GlassCard className="p-5 space-y-5">
          <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 size={18} />
            <h2 className="text-sm font-bold">7. Finalise & Integrate with GSIGN Workflow</h2>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300">
            Create this agreement inside your GSIGN workspace with full audit trail, PDF generation, and e-signature tracking, or save it as a Draft first.
          </p>

          {activeSchema.eSignEligibility === 'excluded_by_it_act' && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
              Electronic signature dispatch is disabled for <strong>{activeSchema.name}</strong> due to IT Act, 2000 First Schedule exclusions. Save as Draft for legal review and physical/registered execution.
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => setStep(6)}
              className="glass-btn-secondary px-4 py-2 rounded-xl text-xs"
            >
              <ArrowLeft size={13} /> Edit Draft Content
            </button>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleFinalizeAgreement('Draft')}
                disabled={finalizing}
                className="glass-btn-secondary px-4 py-2 rounded-xl text-xs"
              >
                <Save size={13} /> {finalizing ? 'Creating...' : 'Create as Draft in Agreements'}
              </button>
              <button
                type="button"
                onClick={() => void handleFinalizeAgreement('Awaiting signature')}
                disabled={finalizing || activeSchema.eSignEligibility === 'excluded_by_it_act'}
                className="glass-btn-primary px-5 py-2 rounded-xl text-xs disabled:opacity-40"
              >
                <Send size={13} /> {finalizing ? 'Sending...' : 'Create & Send for Signature'}
              </button>
            </div>
          </div>
        </GlassCard>
      )}
    </div>
  );
};
