import React, { useState, useEffect } from 'react';
import {
  Brain,
  Plus,
  Trash2,
  CheckCircle2,
  Shield,
  BookOpen,
  FileCode,
  HelpCircle,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';

interface KnowledgeItem {
  id: string;
  category: string;
  title: string;
  content: string;
  is_active: boolean;
  metadata?: {
    department?: string;
    targetDocumentType?: string;
    keywords?: string;
    enforcementLevel?: string;
    actionGuidance?: string;
  };
  created_at: string;
}

export const AITrainerView: React.FC = () => {
  const { addToast } = useApp();

  const [knowledgeList, setKnowledgeList] = useState<KnowledgeItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  // New item modal comprehensive fields
  const [showAddModal, setShowAddModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<string>('policy');
  const [newDepartment, setNewDepartment] = useState('All Departments (Global)');
  const [newTargetDoc, setNewTargetDoc] = useState('All Agreement Types');
  const [newKeywords, setNewKeywords] = useState('');
  const [newEnforcement, setNewEnforcement] = useState('Mandatory Rule (Strict)');
  const [newActionGuidance, setNewActionGuidance] = useState('');
  const [newContent, setNewContent] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void loadKnowledge();
  }, [selectedCategory]);

  const loadKnowledge = async () => {
    setLoading(true);
    try {
      const cat = selectedCategory === 'all' ? undefined : selectedCategory;
      const list = await api.getAiKnowledge(cat);
      setKnowledgeList(Array.isArray(list) ? list : []);
    } catch (err: any) {
      addToast('Knowledge Base', err.message || 'Failed to load entries.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateKnowledge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newContent.trim()) {
      addToast('Validation', 'Title and content are required.', 'error');
      return;
    }

    setSaving(true);
    try {
      await api.addAiKnowledge({
        title: newTitle.trim(),
        category: newCategory,
        content: newContent.trim(),
        department: newDepartment,
        targetDocumentType: newTargetDoc,
        keywords: newKeywords.trim(),
        enforcementLevel: newEnforcement,
        actionGuidance: newActionGuidance.trim(),
      });
      addToast('Knowledge Saved', 'Approved company knowledge and AI training rules saved successfully.', 'success');
      setNewTitle('');
      setNewContent('');
      setNewKeywords('');
      setNewActionGuidance('');
      setShowAddModal(false);
      void loadKnowledge();
    } catch (err: any) {
      addToast('Error', err.message || 'Failed to save knowledge.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (id: string, currentActive: boolean) => {
    try {
      await api.toggleAiKnowledge(id, !currentActive);
      setKnowledgeList((prev) =>
        prev.map((k) => (k.id === id ? { ...k, is_active: !currentActive } : k)),
      );
    } catch (err: any) {
      addToast('Error', err.message || 'Failed to toggle status.', 'error');
    }
  };

  const handleDeleteKnowledge = async (id: string) => {
    try {
      await api.deleteAiKnowledge(id);
      setKnowledgeList((prev) => prev.filter((k) => k.id !== id));
      addToast('Deleted', 'Knowledge entry removed.', 'info');
    } catch (err: any) {
      addToast('Error', err.message || 'Failed to delete entry.', 'error');
    }
  };

  const categories = [
    { id: 'all', label: 'All Knowledge' },
    { id: 'policy', label: 'Company Policies' },
    { id: 'clause', label: 'Standard Clauses' },
    { id: 'template', label: 'Templates Guidance' },
    { id: 'faq', label: 'FAQs & Rules' },
    { id: 'pricing', label: 'Pricing & Fees' },
    { id: 'company_profile', label: 'Company Profile' },
  ];

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Title & Privacy Guarantee Banner */}
      <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-card flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400 flex items-center justify-center font-bold">
              <Brain size={18} />
            </div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              GSIGN AI Trainer
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Train your company assistant with approved policies, standard clauses, and agreement rules.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold transition-colors flex items-center gap-1.5 shadow-subtle cursor-pointer"
        >
          <Plus size={14} />
          <span>Add Knowledge</span>
        </button>
      </div>

      {/* Strict Tenant Privacy & Retrieval Safety Card */}
      <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 flex items-start gap-3">
        <Shield size={18} className="text-brand-600 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <strong className="text-slate-900 dark:text-white font-semibold">
            Private Retrieval Architecture Guarantee
          </strong>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Your uploaded guidelines, policies, and agreement examples are stored in an encrypted, tenant-isolated private knowledge base. Customer data is strictly never used to train public or shared models. Only members of your workspace can query this knowledge.
          </p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setSelectedCategory(c.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              selectedCategory === c.id
                ? 'bg-brand-600 text-white shadow-subtle'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800 hover:bg-slate-50'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* Knowledge Items Grid */}
      {loading ? (
        <div className="p-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
          <RefreshCw size={14} className="animate-spin text-brand-600" />
          <span>Loading knowledge entries...</span>
        </div>
      ) : knowledgeList.length === 0 ? (
        <div className="p-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-3">
          <BookOpen size={24} className="mx-auto text-slate-300 dark:text-slate-600" />
          <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            No training knowledge added yet
          </h3>
          <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
            Add your company's approved NDA clauses, compensation guidelines, or standard terms so the AI Assistant knows your corporate policies.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {knowledgeList.map((item) => (
            <div
              key={item.id}
              className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-card flex flex-col justify-between space-y-3.5"
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300 border border-brand-200 dark:border-brand-800">
                      {item.category}
                    </span>
                    {item.metadata?.department && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                        {item.metadata.department}
                      </span>
                    )}
                    {item.metadata?.enforcementLevel && (
                      <span className={`px-2 py-0.5 rounded text-[10px] font-medium border ${
                        item.metadata.enforcementLevel.includes('Mandatory')
                          ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                          : 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                      }`}>
                        {item.metadata.enforcementLevel}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleActive(item.id, item.is_active)}
                    className={`px-2 py-0.5 rounded text-[10px] font-medium border ${
                      item.is_active
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40'
                        : 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800'
                    }`}
                  >
                    {item.is_active ? 'Active' : 'Disabled'}
                  </button>
                </div>

                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {item.title}
                </h3>

                {item.metadata?.targetDocumentType && (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Target: <span className="font-medium text-slate-700 dark:text-slate-300">{item.metadata.targetDocumentType}</span>
                  </div>
                )}

                {item.metadata?.actionGuidance && (
                  <div className="p-2 rounded bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-800/60 text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed">
                    <strong>AI Action:</strong> {item.metadata.actionGuidance}
                  </div>
                )}

                <p className="text-xs text-slate-600 dark:text-slate-400 whitespace-pre-wrap line-clamp-4 leading-relaxed bg-slate-50/50 dark:bg-slate-950/30 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800">
                  {item.content}
                </p>

                {item.metadata?.keywords && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {item.metadata.keywords.split(',').map((kw: string, i: number) => (
                      <span key={i} className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                        #{kw.trim()}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
                <span>Added {new Date(item.created_at).toLocaleDateString()}</span>
                <button
                  type="button"
                  onClick={() => handleDeleteKnowledge(item.id)}
                  className="p-1 rounded text-slate-400 hover:text-rose-600 transition-colors"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Knowledge Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 w-full max-w-2xl shadow-modal space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Add Approved Company Knowledge
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Train your company AI assistant with approved corporate policies, mandatory clauses, and custom instructions.
              </p>
            </div>

            <form onSubmit={handleCreateKnowledge} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-slate-700 dark:text-slate-300 font-medium block mb-1">
                    Category *
                  </label>
                  <select
                    value={newCategory}
                    onChange={(e: any) => setNewCategory(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none"
                  >
                    <option value="policy">Company Policy</option>
                    <option value="clause">Standard Clause</option>
                    <option value="template">Template Guidance</option>
                    <option value="faq">FAQ / Rules</option>
                    <option value="pricing">Pricing &amp; Fee Structure</option>
                    <option value="company_profile">Company Profile &amp; About Us</option>
                    <option value="guideline">General Guideline</option>
                  </select>
                </div>

                <div>
                  <label className="text-slate-700 dark:text-slate-300 font-medium block mb-1">
                    Department / Scope
                  </label>
                  <select
                    value={newDepartment}
                    onChange={(e) => setNewDepartment(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none"
                  >
                    <option value="All Departments (Global)">All Departments (Global)</option>
                    <option value="HR &amp; Talent Acquisition">HR &amp; Talent Acquisition</option>
                    <option value="Legal &amp; Compliance">Legal &amp; Compliance</option>
                    <option value="Finance &amp; Invoicing">Finance &amp; Invoicing</option>
                    <option value="Sales &amp; Procurement">Sales &amp; Procurement</option>
                    <option value="Engineering &amp; Technology">Engineering &amp; Technology</option>
                    <option value="Executive &amp; Management">Executive &amp; Management</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-slate-700 dark:text-slate-300 font-medium block mb-1">
                    Target Document / Agreement Type
                  </label>
                  <select
                    value={newTargetDoc}
                    onChange={(e) => setNewTargetDoc(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none"
                  >
                    <option value="All Agreement Types">All Agreement Types</option>
                    <option value="Offer Letter / Employment Contract">Offer Letter / Employment Contract</option>
                    <option value="Non-Disclosure Agreement (NDA)">Non-Disclosure Agreement (NDA)</option>
                    <option value="Vendor / Supplier Master Contract">Vendor / Supplier Master Contract</option>
                    <option value="Commercial Lease / Rental Contract">Commercial Lease / Rental Contract</option>
                    <option value="Consulting / Service Agreement">Consulting / Service Agreement</option>
                    <option value="Corporate Resolution / Board Certificate">Corporate Resolution / Board Certificate</option>
                  </select>
                </div>

                <div>
                  <label className="text-slate-700 dark:text-slate-300 font-medium block mb-1">
                    Enforcement Priority
                  </label>
                  <select
                    value={newEnforcement}
                    onChange={(e) => setNewEnforcement(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none"
                  >
                    <option value="Mandatory Rule (Strict)">Mandatory Rule (Strict — Always Enforce)</option>
                    <option value="Recommended Guideline">Recommended Guideline (Advisory)</option>
                    <option value="Reference Information Only">Reference Information Only</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-slate-700 dark:text-slate-300 font-medium block mb-1">
                  Knowledge Rule Title *
                </label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Standard 3-Month Probation Period and 20 Days Paid Leave"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none"
                  required
                />
              </div>

              <div>
                <label className="text-slate-700 dark:text-slate-300 font-medium block mb-1">
                  Trigger Keywords / Tags (comma-separated)
                </label>
                <input
                  type="text"
                  value={newKeywords}
                  onChange={(e) => setNewKeywords(e.target.value)}
                  placeholder="e.g. salary, probation, notice period, leaves, bengaluru, genemax"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none font-mono"
                />
              </div>

              <div>
                <label className="text-slate-700 dark:text-slate-300 font-medium block mb-1">
                  AI Action Instruction / How AI Should Respond
                </label>
                <input
                  type="text"
                  value={newActionGuidance}
                  onChange={(e) => setNewActionGuidance(e.target.value)}
                  placeholder="e.g. When a candidate asks about leave policy, explain our 20-day annual allowance and 3-month probation."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none"
                />
              </div>

              <div>
                <label className="text-slate-700 dark:text-slate-300 font-medium block mb-1">
                  Knowledge Content / Standard Wording *
                </label>
                <textarea
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  rows={5}
                  placeholder="Paste the verbatim policy rules, standard contract wording, or guidelines for the AI to follow..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none leading-relaxed"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  {saving && <RefreshCw size={12} className="animate-spin" />}
                  <span>Save Knowledge</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
