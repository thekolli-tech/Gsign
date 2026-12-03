import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FilePlus2,
  Inbox,
  LifeBuoy,
  Lightbulb,
  Lock,
  MessageCircle,
  Paperclip,
  RefreshCw,
  Search,
  Send,
  Ticket,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';

type SupportTab =
  | 'dashboard'
  | 'all_tickets'
  | 'my_tickets'
  | 'create_ticket'
  | 'ticket_detail'
  | 'knowledge_base'
  | 'feature_requests'
  | 'reports';

const STATUS_BADGE: Record<string, string> = {
  open: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-800',
  in_progress: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
  waiting_for_response: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800',
  resolved: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
  closed: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

const PRIORITY_BADGE: Record<string, string> = {
  urgent: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
  high: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800',
  medium: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-800',
  low: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

const GSIGN_WHATSAPP_NUMBER = '+91 88844 30619';
const GSIGN_WHATSAPP_MESSAGE =
  'Hello GSIGN Support Team, I need assistance with GSIGN. Please help me.';
const GSIGN_WHATSAPP_URL = `https://wa.me/918884430619?text=${encodeURIComponent(GSIGN_WHATSAPP_MESSAGE)}`;

const WhatsAppSupportBanner: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <div
    className={`glass-panel rounded-2xl border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
      compact ? 'p-4' : 'p-5'
    }`}
  >
    <div className="flex items-start sm:items-center gap-3">
      <div className="h-10 w-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
        <MessageCircle size={20} />
      </div>
      <div className="space-y-0.5">
        <div className="text-sm font-semibold text-slate-900 dark:text-white">
          Direct WhatsApp Support
        </div>
        <div className="text-xs text-slate-600 dark:text-slate-300">
          Official GSIGN Support Number:{' '}
          <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">
            {GSIGN_WHATSAPP_NUMBER}
          </span>
        </div>
      </div>
    </div>
    <a
      href={GSIGN_WHATSAPP_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors shadow-sm whitespace-nowrap shrink-0"
    >
      <MessageCircle size={15} />
      <span>Contact GSIGN Team on WhatsApp</span>
      <ExternalLink size={13} />
    </a>
  </div>
);

export const SupportDeskView: React.FC = () => {
  const { addToast, currentRole, currentUser } = useApp();
  const [activeTab, setActiveTab] = useState<SupportTab>('dashboard');
  const [loading, setLoading] = useState(false);

  const [dashboard, setDashboard] = useState<any | null>(null);
  const [myTickets, setMyTickets] = useState<any[]>([]);
  const [allTickets, setAllTickets] = useState<any[]>([]);
  const [staffList, setStaffList] = useState<any[]>([]);
  const [reports, setReports] = useState<any | null>(null);
  const [kbArticles, setKbArticles] = useState<any[]>([]);
  const [featureRequests, setFeatureRequests] = useState<any[]>([]);

  const isStaff =
    Boolean(dashboard?.is_support_staff) ||
    Boolean(currentUser?.isPlatformOwner || currentUser?.isSuperAdmin) ||
    currentRole === 'company_admin' ||
    (currentUser?.role || '').toLowerCase() === 'hr manager' ||
    currentRole === 'platform_owner' ||
    currentRole === 'super_admin';

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [kbSearch, setKbSearch] = useState('');
  const [kbCategory, setKbCategory] = useState('All');

  // Create Ticket state
  const [newSubject, setNewSubject] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newCategory, setNewCategory] = useState('Agreements & Signing');
  const [newPriority, setNewPriority] = useState('medium');
  const [newFiles, setNewFiles] = useState<File[]>([]);

  // Ticket Detail state
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [ticketDetail, setTicketDetail] = useState<any | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [replyFiles, setReplyFiles] = useState<File[]>([]);

  // Knowledge Base create state
  const [kbTitle, setKbTitle] = useState('');
  const [kbNewCategory, setKbNewCategory] = useState('Getting Started');
  const [kbSummary, setKbSummary] = useState('');
  const [kbContent, setKbContent] = useState('');

  // Feature Request state
  const [frTitle, setFrTitle] = useState('');
  const [frCategory, setFrCategory] = useState('Workflow');
  const [frDescription, setFrDescription] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getSupportDashboard();
      setDashboard(data);
    } catch (err: any) {
      addToast('Support Desk Error', err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  const loadMyTickets = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await api.getMySupportTickets({ search: searchQuery, status: statusFilter });
      setMyTickets(rows);
    } catch (err: any) {
      addToast('Load Failed', err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast, searchQuery, statusFilter]);

  const loadAllTickets = useCallback(async () => {
    if (!isStaff) return;
    setLoading(true);
    try {
      const [rows, staff] = await Promise.all([
        api.getAllSupportTickets({
          search: searchQuery,
          status: statusFilter,
          priority: priorityFilter,
          overdue: overdueOnly,
        }),
        api.getSupportStaff().catch(() => []),
      ]);
      setAllTickets(rows);
      setStaffList(staff);
    } catch (err: any) {
      addToast('Load Failed', err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast, isStaff, overdueOnly, priorityFilter, searchQuery, statusFilter]);

  const loadKb = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await api.getSupportKbArticles({ search: kbSearch, category: kbCategory });
      setKbArticles(rows);
    } catch (err: any) {
      addToast('Knowledge Base Error', err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast, kbCategory, kbSearch]);

  const loadFeatureRequests = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await api.getSupportFeatureRequests();
      setFeatureRequests(rows);
    } catch (err: any) {
      addToast('Feature Requests Error', err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  const loadReports = useCallback(async () => {
    if (!isStaff) return;
    setLoading(true);
    try {
      const data = await api.getSupportReports();
      setReports(data);
    } catch (err: any) {
      addToast('Reports Error', err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast, isStaff]);

  const openTicket = async (ticketId: string) => {
    setSelectedTicketId(ticketId);
    setActiveTab('ticket_detail');
    setLoading(true);
    try {
      const detail = await api.getSupportTicketDetail(ticketId);
      setTicketDetail(detail);
      if (isStaff && staffList.length === 0) {
        api.getSupportStaff().then(setStaffList).catch(() => {});
      }
    } catch (err: any) {
      addToast('Ticket Load Failed', err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'dashboard') void loadDashboard();
    if (activeTab === 'my_tickets') void loadMyTickets();
    if (activeTab === 'all_tickets') void loadAllTickets();
    if (activeTab === 'knowledge_base') void loadKb();
    if (activeTab === 'feature_requests') void loadFeatureRequests();
    if (activeTab === 'reports') void loadReports();
  }, [activeTab, loadAllTickets, loadDashboard, loadFeatureRequests, loadKb, loadMyTickets, loadReports]);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const created = await api.createSupportTicket({
        subject: newSubject,
        description: newDescription,
        category: newCategory,
        priority: newPriority,
        attachments: newFiles,
      });
      addToast('Ticket Created', `${created.ticket_number} has been logged.`, 'success');
      setNewSubject('');
      setNewDescription('');
      setNewFiles([]);
      await openTicket(created.id);
    } catch (err: any) {
      addToast('Create Failed', err.message, 'error');
      setLoading(false);
    }
  };

  const handlePostReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicketId || !replyBody.trim()) return;
    setLoading(true);
    try {
      await api.addSupportTicketMessage(selectedTicketId, {
        body: replyBody,
        is_internal_note: isInternalNote,
        attachments: replyFiles,
      });
      setReplyBody('');
      setReplyFiles([]);
      setIsInternalNote(false);
      await openTicket(selectedTicketId);
      addToast('Posted', isInternalNote ? 'Internal note saved.' : 'Reply sent.', 'success');
    } catch (err: any) {
      addToast('Reply Failed', err.message, 'error');
      setLoading(false);
    }
  };

  const handleUpdateTicket = async (patch: {
    status?: string;
    priority?: string;
    assigned_to_user_id?: string | null;
  }) => {
    if (!selectedTicketId) return;
    try {
      await api.updateSupportTicket(selectedTicketId, patch);
      await openTicket(selectedTicketId);
      addToast('Ticket Updated', 'Changes saved.', 'success');
    } catch (err: any) {
      addToast('Update Failed', err.message, 'error');
    }
  };

  const handleCreateKbArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createSupportKbArticle({
        title: kbTitle,
        category: kbNewCategory,
        summary: kbSummary,
        content: kbContent,
      });
      setKbTitle('');
      setKbSummary('');
      setKbContent('');
      addToast('Article Published', 'Knowledge Base updated.', 'success');
      await loadKb();
    } catch (err: any) {
      addToast('Publish Failed', err.message, 'error');
    }
  };

  const handleCreateFeatureRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createSupportFeatureRequest({
        title: frTitle,
        category: frCategory,
        description: frDescription,
      });
      setFrTitle('');
      setFrDescription('');
      addToast('Submitted', 'Feature request logged for review.', 'success');
      await loadFeatureRequests();
    } catch (err: any) {
      addToast('Submit Failed', err.message, 'error');
    }
  };

  const tabs: Array<{ id: SupportTab; label: string; icon: React.ReactNode; staffOnly?: boolean }> = [
    { id: 'dashboard', label: 'Dashboard', icon: <LifeBuoy size={15} /> },
    { id: 'all_tickets', label: 'All Tickets', icon: <Inbox size={15} />, staffOnly: true },
    { id: 'my_tickets', label: 'My Tickets', icon: <Ticket size={15} /> },
    { id: 'create_ticket', label: 'Create Ticket', icon: <FilePlus2 size={15} /> },
    { id: 'knowledge_base', label: 'Knowledge Base', icon: <BookOpen size={15} /> },
    { id: 'feature_requests', label: 'Feature Requests', icon: <Lightbulb size={15} /> },
    { id: 'reports', label: 'Reports', icon: <BarChart3 size={15} />, staffOnly: true },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <LifeBuoy className="text-brand-600" size={22} />
            GSIGN Support Desk
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Ticket management, SLA tracking, internal support notes, knowledge base & feature requests.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActiveTab('create_ticket')}
          className="glass-btn-primary px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-2 self-start sm:self-auto"
        >
          <FilePlus2 size={15} />
          <span>New Support Ticket</span>
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs
          .filter((t) => !t.staffOnly || isStaff)
          .map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition-all ${
                activeTab === tab.id
                  ? 'glass-nav-active text-slate-900 dark:text-white'
                  : 'glass-panel text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
      </div>

      {/* 1. DASHBOARD */}
      {activeTab === 'dashboard' && (
        <div className="space-y-5">
          <WhatsAppSupportBanner />
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Total Tickets', value: dashboard?.total_tickets ?? 0, icon: <Ticket size={16} /> },
              { label: 'Open', value: dashboard?.open_tickets ?? 0, icon: <Inbox size={16} /> },
              { label: 'In Progress', value: dashboard?.in_progress_tickets ?? 0, icon: <RefreshCw size={16} /> },
              { label: 'Waiting Response', value: dashboard?.waiting_for_response_tickets ?? 0, icon: <Clock size={16} /> },
              { label: 'Resolved', value: dashboard?.resolved_tickets ?? 0, icon: <CheckCircle2 size={16} /> },
              { label: 'Overdue', value: dashboard?.overdue_tickets ?? 0, icon: <AlertTriangle size={16} className="text-rose-500" /> },
            ].map((card) => (
              <div key={card.label} className="glass-panel rounded-2xl p-4 space-y-1">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>{card.label}</span>
                  {card.icon}
                </div>
                <div className="text-2xl font-bold text-slate-900 dark:text-white">{card.value}</div>
              </div>
            ))}
          </div>

          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Recent Ticket Activity</h2>
            {(dashboard?.recent_activity || []).length === 0 ? (
              <p className="text-xs text-slate-500">No support tickets logged yet.</p>
            ) : (
              <div className="divide-y divide-slate-200/60 dark:divide-slate-800">
                {dashboard.recent_activity.map((t: any) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => void openTicket(t.id)}
                    className="w-full py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-left hover:bg-slate-50/60 dark:hover:bg-slate-800/40 px-2 rounded-lg transition-colors"
                  >
                    <div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">
                        {t.ticket_number} · {t.subject}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Requester: {t.requester_name} · Assignee: {t.assigned_to_name || 'Unassigned'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 text-[10px] font-medium rounded-full border ${PRIORITY_BADGE[t.priority] || ''}`}>
                        {t.priority}
                      </span>
                      <span className={`px-2 py-0.5 text-[10px] font-medium rounded-full border ${STATUS_BADGE[t.status] || ''}`}>
                        {t.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2 & 3. MY TICKETS / ALL TICKETS */}
      {(activeTab === 'my_tickets' || activeTab === 'all_tickets') && (
        <div className="space-y-4">
          {activeTab === 'my_tickets' && <WhatsAppSupportBanner compact />}
          <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by ticket ID, subject, requester..."
                className="w-full pl-8 pr-3 py-2 text-xs rounded-xl glass-input"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl glass-input"
            >
              <option value="all">All Statuses</option>
              <option value="open">Open</option>
              <option value="in_progress">In Progress</option>
              <option value="waiting_for_response">Waiting for Response</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
            {activeTab === 'all_tickets' && (
              <>
                <select
                  value={priorityFilter}
                  onChange={(e) => setPriorityFilter(e.target.value)}
                  className="px-3 py-2 text-xs rounded-xl glass-input"
                >
                  <option value="all">All Priorities</option>
                  <option value="urgent">Urgent</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 px-2">
                  <input
                    type="checkbox"
                    checked={overdueOnly}
                    onChange={(e) => setOverdueOnly(e.target.checked)}
                  />
                  Overdue only
                </label>
              </>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 pr-3">Ticket ID</th>
                  <th className="py-2 pr-3">Subject</th>
                  <th className="py-2 pr-3">Requester</th>
                  <th className="py-2 pr-3">Priority</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Assignee</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800">
                {(activeTab === 'all_tickets' ? allTickets : myTickets).map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => void openTicket(t.id)}
                    className="cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-2.5 pr-3 font-mono font-semibold text-brand-600">{t.ticket_number}</td>
                    <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-white">{t.subject}</td>
                    <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300">{t.requester_name}</td>
                    <td className="py-2.5 pr-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] border ${PRIORITY_BADGE[t.priority] || ''}`}>
                        {t.priority}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] border ${STATUS_BADGE[t.status] || ''}`}>
                        {t.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300">{t.assigned_to_name || 'Unassigned'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </div>
        </div>
      )}

      {/* 4. CREATE TICKET */}
      {activeTab === 'create_ticket' && (
        <div className="space-y-4 max-w-2xl">
          <WhatsAppSupportBanner compact />
          <form onSubmit={handleCreateTicket} className="glass-panel rounded-2xl p-6 space-y-4 text-xs">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Create Support Ticket</h2>
          <div>
            <label className="block font-medium mb-1">Subject *</label>
            <input
              type="text"
              required
              minLength={3}
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              placeholder="Brief summary of the issue"
              className="w-full px-3 py-2 rounded-xl glass-input"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Category</label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl glass-input"
              >
                <option value="Agreements & Signing">Agreements & Signing</option>
                <option value="Billing & Subscriptions">Billing & Subscriptions</option>
                <option value="Security & Access">Security & Access</option>
                <option value="Technical Issue">Technical Issue</option>
                <option value="General">General</option>
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Priority</label>
              <select
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value)}
                className="w-full px-3 py-2 rounded-xl glass-input"
              >
                <option value="low">Low (72h SLA)</option>
                <option value="medium">Medium (48h SLA)</option>
                <option value="high">High (24h SLA)</option>
                <option value="urgent">Urgent (4h SLA)</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">Description *</label>
            <textarea
              required
              rows={5}
              minLength={5}
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Describe the steps, error messages, or agreement reference..."
              className="w-full px-3 py-2 rounded-xl glass-input"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Attachments (PDF, PNG, JPG, TXT, CSV, DOCX — max 10 MB)</label>
            <input
              type="file"
              multiple
              onChange={(e) => setNewFiles(Array.from(e.target.files || []))}
              className="text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="glass-btn-primary px-5 py-2.5 rounded-xl font-medium"
          >
            {loading ? 'Submitting...' : 'Submit Ticket'}
          </button>
          </form>
        </div>
      )}

      {/* 5. TICKET DETAIL & CONVERSATION */}
      {activeTab === 'ticket_detail' && ticketDetail?.ticket && (
        <div className="space-y-4">
          <div className="glass-panel rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-mono font-semibold text-brand-600">
                {ticketDetail.ticket.ticket_number}
              </div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {ticketDetail.ticket.subject}
              </h2>
              <p className="text-xs text-slate-500">
                Requester: {ticketDetail.ticket.requester_name} ({ticketDetail.ticket.requester_email}) · Category: {ticketDetail.ticket.category}
              </p>
            </div>
            {ticketDetail.can_manage && (
              <div className="flex flex-wrap gap-2 text-xs">
                <select
                  value={ticketDetail.ticket.status}
                  onChange={(e) => void handleUpdateTicket({ status: e.target.value })}
                  className="px-2.5 py-1.5 rounded-xl glass-input"
                >
                  <option value="open">Open</option>
                  <option value="in_progress">In Progress</option>
                  <option value="waiting_for_response">Waiting for Response</option>
                  <option value="resolved">Resolved</option>
                  <option value="closed">Closed</option>
                </select>
                <select
                  value={ticketDetail.ticket.priority}
                  onChange={(e) => void handleUpdateTicket({ priority: e.target.value })}
                  className="px-2.5 py-1.5 rounded-xl glass-input"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
                <select
                  value={ticketDetail.ticket.assigned_to_user_id || ''}
                  onChange={(e) =>
                    void handleUpdateTicket({ assigned_to_user_id: e.target.value || null })
                  }
                  className="px-2.5 py-1.5 rounded-xl glass-input"
                >
                  <option value="">Unassigned</option>
                  {staffList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.full_name || s.email}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Conversation Thread */}
          <div className="glass-panel rounded-2xl p-5 space-y-3">
            {ticketDetail.messages.map((msg: any) => {
              const msgAttachments = (ticketDetail.attachments || []).filter(
                (a: any) => a.message_id === msg.id,
              );
              return (
                <div
                  key={msg.id}
                  className={`p-3.5 rounded-xl border text-xs space-y-2 ${
                    msg.is_internal_note
                      ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'
                      : 'bg-white/60 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      {msg.is_internal_note && <Lock size={12} className="text-amber-600" />}
                      {msg.author_name} ({msg.author_role})
                      {msg.is_internal_note && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-200/70 text-amber-900">
                          Internal Note
                        </span>
                      )}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {new Date(msg.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap text-slate-700 dark:text-slate-200">{msg.body}</p>
                  {msgAttachments.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {msgAttachments.map((att: any) => (
                        <button
                          key={att.id}
                          type="button"
                          onClick={() =>
                            void api.downloadSupportAttachment(
                              ticketDetail.ticket.id,
                              att.id,
                              att.file_name,
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] hover:bg-slate-200"
                        >
                          <Paperclip size={11} />
                          <span>{att.file_name}</span>
                          <Download size={11} />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            <form onSubmit={handlePostReply} className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3 text-xs">
              <textarea
                rows={3}
                required
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                placeholder={isInternalNote ? 'Write a private internal support note...' : 'Write a reply...'}
                className="w-full px-3 py-2 rounded-xl glass-input"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="file"
                    multiple
                    onChange={(e) => setReplyFiles(Array.from(e.target.files || []))}
                  />
                  {ticketDetail.can_manage && (
                    <label className="inline-flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-300">
                      <input
                        type="checkbox"
                        checked={isInternalNote}
                        onChange={(e) => setIsInternalNote(e.target.checked)}
                      />
                      Private internal note
                    </label>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="glass-btn-primary px-4 py-2 rounded-xl inline-flex items-center gap-1.5"
                >
                  <Send size={13} />
                  <span>{isInternalNote ? 'Save Note' : 'Send Reply'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. KNOWLEDGE BASE */}
      {activeTab === 'knowledge_base' && (
        <div className="space-y-4">
          <div className="glass-panel rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={kbSearch}
                  onChange={(e) => setKbSearch(e.target.value)}
                  placeholder="Search help articles & FAQs..."
                  className="w-full pl-8 pr-3 py-2 text-xs rounded-xl glass-input"
                />
              </div>
              <select
                value={kbCategory}
                onChange={(e) => setKbCategory(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl glass-input"
              >
                <option value="All">All Categories</option>
                <option value="Getting Started">Getting Started</option>
                <option value="Agreements & Signing">Agreements & Signing</option>
                <option value="Security & Access">Security & Access</option>
                <option value="Billing & Subscriptions">Billing & Subscriptions</option>
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {kbArticles.map((art) => (
                <div key={art.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-brand-600">
                    {art.category}
                  </span>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">{art.title}</h3>
                  {art.summary && <p className="text-xs text-slate-500">{art.summary}</p>}
                  <p className="text-xs whitespace-pre-wrap text-slate-700 dark:text-slate-300 pt-1">
                    {art.content}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {isStaff && (
            <form onSubmit={handleCreateKbArticle} className="glass-panel rounded-2xl p-5 space-y-3 max-w-2xl text-xs">
              <h3 className="text-sm font-semibold">Publish Knowledge Base Article</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  value={kbTitle}
                  onChange={(e) => setKbTitle(e.target.value)}
                  placeholder="Article title"
                  className="px-3 py-2 rounded-xl glass-input"
                />
                <input
                  type="text"
                  value={kbNewCategory}
                  onChange={(e) => setKbNewCategory(e.target.value)}
                  placeholder="Category"
                  className="px-3 py-2 rounded-xl glass-input"
                />
              </div>
              <input
                type="text"
                value={kbSummary}
                onChange={(e) => setKbSummary(e.target.value)}
                placeholder="Short summary"
                className="w-full px-3 py-2 rounded-xl glass-input"
              />
              <textarea
                rows={4}
                required
                value={kbContent}
                onChange={(e) => setKbContent(e.target.value)}
                placeholder="Article body..."
                className="w-full px-3 py-2 rounded-xl glass-input"
              />
              <button type="submit" className="glass-btn-primary px-4 py-2 rounded-xl">
                Publish Article
              </button>
            </form>
          )}
        </div>
      )}

      {/* 7. FEATURE REQUESTS */}
      {activeTab === 'feature_requests' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <form onSubmit={handleCreateFeatureRequest} className="glass-panel rounded-2xl p-5 space-y-3 text-xs h-fit">
            <h2 className="text-sm font-semibold">Submit Feature Request</h2>
            <input
              type="text"
              required
              value={frTitle}
              onChange={(e) => setFrTitle(e.target.value)}
              placeholder="Feature title"
              className="w-full px-3 py-2 rounded-xl glass-input"
            />
            <select
              value={frCategory}
              onChange={(e) => setFrCategory(e.target.value)}
              className="w-full px-3 py-2 rounded-xl glass-input"
            >
              <option value="Workflow">Workflow</option>
              <option value="Signing Experience">Signing Experience</option>
              <option value="Integrations">Integrations</option>
              <option value="Reporting">Reporting</option>
            </select>
            <textarea
              rows={4}
              required
              value={frDescription}
              onChange={(e) => setFrDescription(e.target.value)}
              placeholder="Describe how this capability helps your team..."
              className="w-full px-3 py-2 rounded-xl glass-input"
            />
            <button type="submit" className="glass-btn-primary w-full py-2 rounded-xl">
              Submit Request
            </button>
          </form>

          <div className="lg:col-span-2 glass-panel rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-semibold">Tracked Feature Requests</h2>
            {featureRequests.length === 0 ? (
              <p className="text-xs text-slate-500">No feature requests submitted yet.</p>
            ) : (
              featureRequests.map((fr) => (
                <div key={fr.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-slate-900 dark:text-white">{fr.title}</div>
                    {isStaff ? (
                      <select
                        value={fr.status}
                        onChange={(e) =>
                          void api
                            .reviewSupportFeatureRequest(fr.id, { status: e.target.value })
                            .then(() => loadFeatureRequests())
                        }
                        className="px-2 py-1 rounded-lg glass-input text-[11px]"
                      >
                        <option value="submitted">Submitted</option>
                        <option value="under_review">Under Review</option>
                        <option value="planned">Planned</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Completed</option>
                        <option value="declined">Declined</option>
                      </select>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px]">
                        {fr.status.replace(/_/g, ' ')}
                      </span>
                    )}
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{fr.description}</p>
                  <div className="text-[11px] text-slate-400">
                    {fr.category} · Submitted by {fr.requester_name}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 8. REPORTS */}
      {activeTab === 'reports' && isStaff && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="glass-panel rounded-2xl p-4">
              <div className="text-xs text-slate-500">Average Resolution Time</div>
              <div className="text-2xl font-bold mt-1">
                {reports?.average_resolution_hours ?? 0} hrs
              </div>
            </div>
            <div className="glass-panel rounded-2xl p-4">
              <div className="text-xs text-slate-500">Overdue Tickets</div>
              <div className="text-2xl font-bold mt-1 text-rose-600">
                {(reports?.overdue_tickets || []).length}
              </div>
            </div>
            <div className="glass-panel rounded-2xl p-4">
              <div className="text-xs text-slate-500">Active Assignees</div>
              <div className="text-2xl font-bold mt-1">
                {(reports?.staff_workload || []).length}
              </div>
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-5 space-y-3 text-xs">
            <h2 className="text-sm font-semibold">Support Staff Workload</h2>
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2">Staff Member</th>
                  <th className="py-2">Active</th>
                  <th className="py-2">Resolved</th>
                  <th className="py-2">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800">
                {(reports?.staff_workload || []).map((row: any) => (
                  <tr key={row.assignee_id}>
                    <td className="py-2 font-medium">{row.assignee_name}</td>
                    <td className="py-2">{row.active_count}</td>
                    <td className="py-2">{row.resolved_count}</td>
                    <td className="py-2">{row.total_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
