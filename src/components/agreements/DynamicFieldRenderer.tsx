import React from 'react';
import { Plus, Trash2 } from 'lucide-react';

export interface VisibilityCondition {
  fieldKey: string;
  operator: 'equals' | 'not_equals' | 'truthy' | 'in';
  value?: any;
}

export interface DynamicFieldSchema {
  key: string;
  label: string;
  type:
    | 'text'
    | 'textarea'
    | 'number'
    | 'currency'
    | 'date'
    | 'dropdown'
    | 'multi_select'
    | 'radio'
    | 'checkbox'
    | 'email'
    | 'phone'
    | 'address'
    | 'percentage'
    | 'repeatable'
    | 'party_block'
    | 'property_block'
    | 'document_upload'
    | 'signature_witness';
  required?: boolean;
  placeholder?: string;
  helpText?: string;
  defaultValue?: any;
  options?: string[];
  visibleWhen?: VisibilityCondition;
  itemFields?: DynamicFieldSchema[];
  minItems?: number;
  maxItems?: number;
}

export function isDynamicFieldVisible(
  condition: VisibilityCondition | undefined,
  scopeValues: Record<string, any>,
): boolean {
  if (!condition) return true;
  const actual = scopeValues?.[condition.fieldKey];
  switch (condition.operator) {
    case 'truthy':
      return Boolean(actual);
    case 'equals':
      return actual === condition.value;
    case 'not_equals':
      return actual !== condition.value;
    case 'in':
      return Array.isArray(condition.value) && condition.value.includes(actual);
    default:
      return true;
  }
}

interface DynamicFieldRendererProps {
  field: DynamicFieldSchema;
  value: any;
  scopeValues: Record<string, any>;
  onChange: (key: string, nextValue: any) => void;
  errorMsg?: string;
}

export const DynamicFieldRenderer: React.FC<DynamicFieldRendererProps> = ({
  field,
  value,
  scopeValues,
  onChange,
  errorMsg,
}) => {
  if (!isDynamicFieldVisible(field.visibleWhen, scopeValues)) {
    return null;
  }

  // Repeatable / Party Block / Property Block / Witness Signature Block
  if (
    field.type === 'repeatable' ||
    field.type === 'party_block' ||
    field.type === 'property_block' ||
    field.type === 'signature_witness'
  ) {
    const items: Record<string, any>[] = Array.isArray(value) ? value : [];
    const subFields = field.itemFields || [];
    const minItems = field.minItems ?? 0;
    const maxItems = field.maxItems ?? 20;

    const addItem = () => {
      if (items.length >= maxItems) return;
      const blank: Record<string, any> = {};
      for (const sf of subFields) {
        if (sf.defaultValue !== undefined) blank[sf.key] = sf.defaultValue;
        else if (sf.options && sf.options.length > 0 && sf.type === 'dropdown') blank[sf.key] = sf.options[0];
        else blank[sf.key] = '';
      }
      onChange(field.key, [...items, blank]);
    };

    const removeItem = (idx: number) => {
      if (items.length <= minItems) return;
      onChange(
        field.key,
        items.filter((_, i) => i !== idx),
      );
    };

    const updateItemField = (idx: number, subKey: string, subVal: any) => {
      const next = items.map((item, i) => (i === idx ? { ...item, [subKey]: subVal } : item));
      onChange(field.key, next);
    };

    return (
      <div className="col-span-full space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <label className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              {field.label} {field.required && <span className="text-rose-500">*</span>}
            </label>
            {field.helpText && <p className="text-[11px] text-slate-500 mt-0.5">{field.helpText}</p>}
          </div>
          <button
            type="button"
            onClick={addItem}
            disabled={items.length >= maxItems}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg glass-btn-secondary text-[11px] font-medium cursor-pointer disabled:opacity-40"
          >
            <Plus size={12} />
            <span>Add {field.type === 'party_block' ? 'Party' : field.type === 'property_block' ? 'Property' : field.type === 'signature_witness' ? 'Witness' : 'Item'}</span>
          </button>
        </div>

        <div className="space-y-3">
          {items.map((item, idx) => (
            <div
              key={idx}
              className="p-3.5 rounded-xl glass-surface-subtle space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-brand-700 dark:text-brand-300">
                  {field.type === 'party_block'
                    ? `Party #${idx + 1}`
                    : field.type === 'property_block'
                      ? `Property #${idx + 1}`
                      : field.type === 'signature_witness'
                        ? `Witness #${idx + 1}`
                        : `Entry #${idx + 1}`}
                </span>
                {items.length > minItems && (
                  <button
                    type="button"
                    onClick={() => removeItem(idx)}
                    className="inline-flex items-center gap-1 text-[11px] text-rose-600 hover:underline cursor-pointer"
                  >
                    <Trash2 size={11} />
                    <span>Remove</span>
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {subFields.map((sf) => (
                  <DynamicFieldRenderer
                    key={sf.key}
                    field={sf}
                    value={item?.[sf.key]}
                    scopeValues={item || {}}
                    onChange={(k, v) => updateItemField(idx, k, v)}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
        {errorMsg && <p className="text-[11px] text-rose-600">{errorMsg}</p>}
      </div>
    );
  }

  // Checkbox
  if (field.type === 'checkbox') {
    return (
      <div className="col-span-full">
        <label className="flex items-start gap-2.5 cursor-pointer text-xs text-slate-700 dark:text-slate-200">
          <input
            type="checkbox"
            checked={Boolean(value)}
            onChange={(e) => onChange(field.key, e.target.checked)}
            className="mt-0.5 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
          />
          <span>
            <span className="font-medium">{field.label}</span>
            {field.required && <span className="text-rose-500 ml-1">*</span>}
            {field.helpText && <span className="block text-[11px] text-slate-500 mt-0.5">{field.helpText}</span>}
          </span>
        </label>
        {errorMsg && <p className="text-[11px] text-rose-600 mt-1">{errorMsg}</p>}
      </div>
    );
  }

  // Radio buttons
  if (field.type === 'radio') {
    const opts = field.options || [];
    return (
      <div className="col-span-full space-y-1.5">
        <label className="block text-xs font-medium text-slate-700 dark:text-slate-200">
          {field.label} {field.required && <span className="text-rose-500">*</span>}
        </label>
        <div className="flex flex-wrap gap-2">
          {opts.map((opt) => (
            <label
              key={opt}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                value === opt
                  ? 'bg-brand-50/80 dark:bg-brand-950/45 border-brand-500 text-brand-700 dark:text-brand-300 font-medium backdrop-blur-md'
                  : 'glass-surface-subtle text-slate-700 dark:text-slate-300'
              }`}
            >
              <input
                type="radio"
                name={field.key}
                checked={value === opt}
                onChange={() => onChange(field.key, opt)}
                className="text-brand-600"
              />
              <span>{opt}</span>
            </label>
          ))}
        </div>
        {errorMsg && <p className="text-[11px] text-rose-600">{errorMsg}</p>}
      </div>
    );
  }

  // Multi-select checkboxes
  if (field.type === 'multi_select') {
    const selected: string[] = Array.isArray(value) ? value : [];
    const opts = field.options || [];
    const toggleOpt = (opt: string) => {
      onChange(
        field.key,
        selected.includes(opt) ? selected.filter((s) => s !== opt) : [...selected, opt],
      );
    };
    return (
      <div className="col-span-full space-y-1.5">
        <label className="block text-xs font-medium text-slate-700 dark:text-slate-200">
          {field.label} {field.required && <span className="text-rose-500">*</span>}
        </label>
        <div className="flex flex-wrap gap-2">
          {opts.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => toggleOpt(opt)}
              className={`px-2.5 py-1 rounded-lg border text-xs cursor-pointer ${
                selected.includes(opt)
                  ? 'bg-brand-600 text-white border-brand-600'
                  : 'glass-surface-subtle text-slate-700 dark:text-slate-300'
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
        {errorMsg && <p className="text-[11px] text-rose-600">{errorMsg}</p>}
      </div>
    );
  }

  // Dropdown
  if (field.type === 'dropdown') {
    return (
      <div className="space-y-1">
        <label className="block text-xs font-medium text-slate-700 dark:text-slate-200">
          {field.label} {field.required && <span className="text-rose-500">*</span>}
        </label>
        <select
          value={value ?? ''}
          onChange={(e) => onChange(field.key, e.target.value)}
          className="glass-input !py-2 !text-xs cursor-pointer"
        >
          <option value="">Select {field.label}...</option>
          {(field.options || []).map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
        {errorMsg && <p className="text-[11px] text-rose-600">{errorMsg}</p>}
      </div>
    );
  }

  // Textarea or Address
  if (field.type === 'textarea' || field.type === 'address') {
    return (
      <div className="col-span-full space-y-1">
        <label className="block text-xs font-medium text-slate-700 dark:text-slate-200">
          {field.label} {field.required && <span className="text-rose-500">*</span>}
        </label>
        <textarea
          rows={field.type === 'address' ? 2 : 3}
          value={value ?? ''}
          onChange={(e) => onChange(field.key, e.target.value)}
          placeholder={field.placeholder || `Enter ${field.label.toLowerCase()}...`}
          className="glass-input !py-2 !text-xs"
        />
        {field.helpText && <p className="text-[10px] text-slate-500">{field.helpText}</p>}
        {errorMsg && <p className="text-[11px] text-rose-600">{errorMsg}</p>}
      </div>
    );
  }

  // Scalar inputs: text, number, currency, date, email, phone, percentage
  const inputType =
    field.type === 'date'
      ? 'date'
      : field.type === 'email'
        ? 'email'
        : field.type === 'phone'
          ? 'tel'
          : field.type === 'number' || field.type === 'currency' || field.type === 'percentage'
            ? 'number'
            : 'text';

  return (
    <div className="space-y-1">
      <label className="block text-xs font-medium text-slate-700 dark:text-slate-200">
        {field.label}{' '}
        {field.type === 'currency' && <span className="text-[10px] text-slate-400">(INR)</span>}
        {field.type === 'percentage' && <span className="text-[10px] text-slate-400">(%)</span>}
        {field.required && <span className="text-rose-500 ml-0.5">*</span>}
      </label>
      <input
        type={inputType}
        step={field.type === 'percentage' || field.type === 'currency' ? '0.01' : undefined}
        value={value ?? ''}
        onChange={(e) => onChange(field.key, e.target.value)}
        placeholder={field.placeholder || `Enter ${field.label.toLowerCase()}...`}
        className="glass-input !py-2 !text-xs"
      />
      {field.helpText && <p className="text-[10px] text-slate-500">{field.helpText}</p>}
      {errorMsg && <p className="text-[11px] text-rose-600">{errorMsg}</p>}
    </div>
  );
};
