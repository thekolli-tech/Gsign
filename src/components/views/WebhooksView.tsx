import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  KeyRound,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Trash2,
  Webhook,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import {
  GlassBadge,
  GlassCard,
  GlassEmptyState,
  GlassPageHeader,
} from '../ui/GlassPrimitives';

type WebhookTab = 'endpoints' | 'deliveries' | 'docs';

export const WebhooksView: React.FC = () => {
  const { addToast } = useApp();
  const [activeTab, setActiveTab] = useState<WebhookTab>('endpoints');
  const [loading, setLoading] = useState(true);
  const [endpoints, setEndpoints] = useState<any[]>([]);
  const [deliveries, setDeliveries] = useState<any[]>([]);
  const [catalog, setCatalog] = useState<any>(null);

  // Filters for deliveries
  const [filterEndpointId, setFilterEndpointId] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  // Create / Edit modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [url, setUrl] = useState('');
  const [description, setDescription] = useState('');
  const [selectedEvents, setSelectedEvents] = useState<string[]>([
    'agreement.created',
    'agreement.sent',
    'agreement.signed',
    'agreement.completed',
  ]);
  const [isEnabled, setIsEnabled] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // One-time secret reveal
  const [revealedSecret, setRevealedSecret] = useState<{
    endpointUrl: string;
    secret: string;
  } | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  // Inline delete confirm & action busy ids
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Delivery inspector modal
  const [inspectedDelivery, setInspectedDelivery] = useState<any | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [epList, delList, docs] = await Promise.all([
        api.getWebhookEndpoints(),
        api.getWebhookDeliveries({
          endpoint_id: filterEndpointId || undefined,
          status: filterStatus || undefined,
        }),
        api.getWebhookEventsAndDocs(),
      ]);
      setEndpoints(epList);
      setDeliveries(delList);
      setCatalog(docs);
    } catch (err: any) {
      addToast('Webhooks Error', err.message || 'Failed to load webhooks.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [filterEndpointId, filterStatus]);

  const openCreateForm = () => {
    setEditingId(null);
    setUrl('');
    setDescription('');
    setSelectedEvents(['agreement.created', 'agreement.sent', 'agreement.signed', 'agreement.completed']);
    setIsEnabled(true);
    setFormOpen(true);
  };

  const openEditForm = (ep: any) => {
    setEditingId(ep.id);
    setUrl(ep.url || '');
    setDescription(ep.description || '');
    setSelectedEvents(Array.isArray(ep.subscribed_events) ? ep.subscribed_events : []);
    setIsEnabled(Boolean(ep.is_enabled));
    setFormOpen(true);
  };

  const toggleEvent = (eventName: string) => {
    setSelectedEvents((prev) =>
      prev.includes(eventName) ? prev.filter((e) => e !== eventName) : [...prev, eventName],
    );
  };

  const handleSaveEndpoint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim().startsWith('https://')) {
      addToast('Invalid URL', 'Webhook endpoints must use HTTPS (https://...).', 'error');
      return;
    }
    if (selectedEvents.length === 0) {
      addToast('Select Events', 'Choose at least one event type.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      if (editingId) {
        await api.updateWebhookEndpoint(editingId, {
          url: url.trim(),
          description: description.trim(),
          subscribed_events: selectedEvents,
          is_enabled: isEnabled,
        });
        addToast('Endpoint Updated', 'Webhook endpoint configuration saved.', 'success');
      } else {
        const created = await api.createWebhookEndpoint({
          url: url.trim(),
          description: description.trim(),
          subscribed_events: selectedEvents,
          is_enabled: isEnabled,
        });
        if (created.signing_secret) {
          setRevealedSecret({ endpointUrl: created.url, secret: created.signing_secret });
        }
        addToast('Endpoint Registered', 'Webhook endpoint created with encrypted signing secret.', 'success');
      }
      setFormOpen(false);
      await loadAll();
    } catch (err: any) {
      addToast('Save Failed', err.message || 'Could not save webhook endpoint.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleEnabled = async (ep: any) => {
    setBusyId(ep.id);
    try {
      await api.updateWebhookEndpoint(ep.id, { is_enabled: !ep.is_enabled });
      addToast(
        ep.is_enabled ? 'Endpoint Disabled' : 'Endpoint Enabled',
        `${ep.url} is now ${ep.is_enabled ? 'disabled' : 'active'}.`,
        'info',
      );
      await loadAll();
    } catch (err: any) {
      addToast('Update Failed', err.message || 'Could not update endpoint status.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRotateSecret = async (ep: any) => {
    setBusyId(ep.id);
    try {
      const rotated = await api.rotateWebhookSecret(ep.id);
      if (rotated.signing_secret) {
        setRevealedSecret({ endpointUrl: rotated.url, secret: rotated.signing_secret });
      }
      addToast('Secret Rotated', 'New HMAC-SHA256 signing secret generated.', 'success');
      await loadAll();
    } catch (err: any) {
      addToast('Rotation Failed', err.message || 'Could not rotate secret.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleSendTest = async (ep: any) => {
    setBusyId(ep.id);
    try {
      const delivery = await api.testWebhookEndpoint(ep.id);
      setInspectedDelivery(delivery);
      addToast(
        delivery.status === 'delivered' ? 'Test Webhook Delivered' : 'Test Webhook Failed',
        delivery.status === 'delivered'
          ? `HTTP ${delivery.http_status} in ${delivery.response_duration_ms}ms`
          : delivery.failure_reason || `HTTP ${delivery.http_status || 'error'}`,
        delivery.status === 'delivered' ? 'success' : 'warning',
      );
      await loadAll();
    } catch (err: any) {
      addToast('Test Failed', err.message || 'Could not send test webhook.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteEndpoint = async (id: string) => {
    setBusyId(id);
    try {
      await api.deleteWebhookEndpoint(id);
      setConfirmDeleteId(null);
      addToast('Endpoint Deleted', 'Webhook endpoint removed.', 'info');
      await loadAll();
    } catch (err: any) {
      addToast('Delete Failed', err.message || 'Could not delete endpoint.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRetryDelivery = async (id: string) => {
    setBusyId(id);
    try {
      const updated = await api.retryWebhookDelivery(id);
      setInspectedDelivery(updated);
      addToast(
        updated.status === 'delivered' ? 'Delivery Succeeded' : 'Retry Attempted',
        updated.status === 'delivered'
          ? `Delivered with HTTP ${updated.http_status}`
          : updated.failure_reason || 'Retry failed.',
        updated.status === 'delivered' ? 'success' : 'warning',
      );
      await loadAll();
    } catch (err: any) {
      addToast('Retry Failed', err.message || 'Could not retry delivery.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleInspectDelivery = async (id: string) => {
    try {
      const detail = await api.getWebhookDelivery(id);
      setInspectedDelivery(detail);
    } catch (err: any) {
      addToast('Load Failed', err.message || 'Could not inspect delivery.', 'error');
    }
  };

  const copyText = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedSecret(true);
    setTimeout(() => setCopiedSecret(false), 2000);
  };

  const deliveryStatusBadge = (status: string) => {
    switch (status) {
      case 'delivered':
        return <GlassBadge tone="success">Delivered</GlassBadge>;
      case 'failed':
        return <GlassBadge tone="danger">Failed</GlassBadge>;
      case 'processing':
      case 'pending':
        return <GlassBadge tone="warning">{status}</GlassBadge>;
      default:
        return <GlassBadge tone="neutral">{status}</GlassBadge>;
    }
  };

  const eventsList: Array<{ event: string; category: string; description: string }> =
    catalog?.events || [];

  return (
    <div className="space-y-5">
      <GlassPageHeader
        title="Outbound Webhooks"
        subtitle="Real-time HTTPS event notifications signed with HMAC-SHA256 and SSRF protection"
        icon={<Webhook size={20} />}
        badge={<GlassBadge tone="brand">{endpoints.length} endpoints</GlassBadge>}
        actions={
          <>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="glass-btn-secondary px-3 py-2 rounded-full text-xs"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={openCreateForm}
              className="glass-btn-primary px-4 py-2 rounded-full text-xs"
            >
              <Plus size={14} />
              <span>Add Endpoint</span>
            </button>
          </>
        }
      />

      {/* One-Time Signing Secret Reveal Banner */}
      {revealedSecret && (
        <GlassCard elevated className="p-4 border-violet-400/50 space-y-2">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-violet-700 dark:text-violet-300">
              <KeyRound size={15} />
              <span>Signing Secret for {revealedSecret.endpointUrl}</span>
            </div>
            <button
              type="button"
              onClick={() => setRevealedSecret(null)}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            >
              <X size={15} />
            </button>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-300">
            Copy this secret now. For security, GSIGN encrypts it at rest and will not display it again.
          </p>
          <div className="flex items-center gap-2">
            <code className="flex-1 rounded-xl glass-surface-subtle px-3 py-2 text-xs font-mono text-slate-900 dark:text-white break-all">
              {revealedSecret.secret}
            </code>
            <button
              type="button"
              onClick={() => copyText(revealedSecret.secret)}
              className="glass-btn-primary px-3.5 py-2 rounded-xl text-xs shrink-0"
            >
              {copiedSecret ? <Check size={13} /> : <Copy size={13} />}
              <span>{copiedSecret ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </GlassCard>
      )}

      {/* Navigation Tabs */}
      <div className="inline-flex items-center gap-1 rounded-full glass-panel p-1 text-xs">
        {(
          [
            { id: 'endpoints', label: `Endpoints (${endpoints.length})`, icon: <Webhook size={13} /> },
            { id: 'deliveries', label: `Delivery History (${deliveries.length})`, icon: <Activity size={13} /> },
            { id: 'docs', label: 'Signature Docs', icon: <BookOpen size={13} /> },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full font-medium transition-all cursor-pointer ${
              activeTab === tab.id
                ? 'glass-nav-active text-slate-900 dark:text-white'
                : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Tab 1: Endpoints */}
      {activeTab === 'endpoints' && (
        <>
          {loading && endpoints.length === 0 ? (
            <GlassCard className="p-8 text-center text-xs text-slate-500">
              Loading webhook endpoints...
            </GlassCard>
          ) : endpoints.length === 0 ? (
            <GlassEmptyState
              icon={<Webhook size={22} />}
              title="No webhook endpoints configured"
              description="Register an HTTPS endpoint to receive real-time HMAC-signed events for agreements, recipients, documents, and subscriptions."
              action={
                <button
                  type="button"
                  onClick={openCreateForm}
                  className="glass-btn-primary px-4 py-2 rounded-full text-xs"
                >
                  <Plus size={14} />
                  <span>Register First Endpoint</span>
                </button>
              }
            />
          ) : (
            <div className="grid gap-4">
              {endpoints.map((ep) => (
                <GlassCard key={ep.id} className="p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white font-mono truncate">
                          {ep.url}
                        </span>
                        <GlassBadge tone={ep.is_enabled ? 'success' : 'neutral'}>
                          {ep.is_enabled ? 'Active' : 'Disabled'}
                        </GlassBadge>
                        {ep.consecutive_failures > 0 && (
                          <GlassBadge tone="warning">
                            {ep.consecutive_failures} consecutive fail
                          </GlassBadge>
                        )}
                      </div>
                      {ep.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">{ep.description}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>Secret: <code className="font-mono">{ep.secret_prefix}</code></span>
                        {ep.last_delivery_at && (
                          <span>
                            Last delivery: {new Date(ep.last_delivery_at).toLocaleString()} ({ep.last_delivery_status})
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === ep.id}
                        onClick={() => void handleSendTest(ep)}
                        className="glass-btn-secondary px-2.5 py-1.5 rounded-xl text-[11px]"
                      >
                        <Send size={12} />
                        <span>Test</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === ep.id}
                        onClick={() => void handleRotateSecret(ep)}
                        className="glass-btn-secondary px-2.5 py-1.5 rounded-xl text-[11px]"
                      >
                        <KeyRound size={12} />
                        <span>Rotate Secret</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === ep.id}
                        onClick={() => void handleToggleEnabled(ep)}
                        className="glass-btn-secondary px-2.5 py-1.5 rounded-xl text-[11px]"
                      >
                        <span>{ep.is_enabled ? 'Disable' : 'Enable'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditForm(ep)}
                        className="glass-btn-secondary p-1.5 rounded-xl"
                        title="Edit endpoint"
                      >
                        <Edit3 size={13} />
                      </button>
                      {confirmDeleteId === ep.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleDeleteEndpoint(ep.id)}
                            className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-[11px] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(ep.id)}
                          className="glass-btn-secondary p-1.5 rounded-xl hover:!text-rose-600"
                          title="Delete endpoint"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(ep.subscribed_events || []).map((ev: string) => (
                      <span
                        key={ev}
                        className="px-2 py-0.5 rounded-full text-[10px] font-medium glass-surface-subtle text-slate-700 dark:text-slate-300 font-mono"
                      >
                        {ev}
                      </span>
                    ))}
                  </div>
                </GlassCard>
              ))}
            </div>
          )}
        </>
      )}

      {/* Tab 2: Delivery History */}
      {activeTab === 'deliveries' && (
        <div className="space-y-4">
          <GlassCard className="p-3 flex flex-wrap items-center gap-2.5">
            <select
              value={filterEndpointId}
              onChange={(e) => setFilterEndpointId(e.target.value)}
              aria-label="Filter deliveries by endpoint"
              className="glass-input !w-auto !py-2 !text-xs cursor-pointer"
            >
              <option value="">All Endpoints</option>
              {endpoints.map((ep) => (
                <option key={ep.id} value={ep.id}>
                  {ep.url}
                </option>
              ))}
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              aria-label="Filter deliveries by status"
              className="glass-input !w-auto !py-2 !text-xs cursor-pointer"
            >
              <option value="">All Statuses</option>
              <option value="delivered">Delivered</option>
              <option value="failed">Failed</option>
              <option value="pending">Pending</option>
              <option value="processing">Processing</option>
            </select>
          </GlassCard>

          <GlassCard className="overflow-hidden">
            {deliveries.length === 0 ? (
              <div className="p-6">
                <GlassEmptyState
                  icon={<Activity size={20} />}
                  title="No webhook deliveries yet"
                  description="Trigger a test webhook on any endpoint or perform agreement actions to see delivery logs."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200/60 dark:border-white/10 text-slate-500 dark:text-slate-400 text-[11px] font-semibold bg-slate-50/50 dark:bg-white/[0.02]">
                      <th className="py-3 px-4">Event</th>
                      <th className="py-3 px-4">Endpoint</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">HTTP</th>
                      <th className="py-3 px-4">Attempts</th>
                      <th className="py-3 px-4">Duration</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/50 dark:divide-white/5">
                    {deliveries.map((d) => (
                      <tr key={d.id} className="hover:bg-white/50 dark:hover:bg-white/[0.03]">
                        <td className="py-3 px-4">
                          <div className="font-mono font-semibold text-slate-900 dark:text-white">
                            {d.event_type}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono">{d.event_id}</div>
                        </td>
                        <td className="py-3 px-4 max-w-[200px] truncate font-mono text-[11px] text-slate-600 dark:text-slate-300">
                          {d.endpoint_url}
                        </td>
                        <td className="py-3 px-4">{deliveryStatusBadge(d.status)}</td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {d.http_status ?? '—'}
                        </td>
                        <td className="py-3 px-4 tabular-nums text-slate-600 dark:text-slate-300">
                          {d.attempt_count}/{d.max_attempts}
                        </td>
                        <td className="py-3 px-4 tabular-nums text-slate-600 dark:text-slate-300">
                          {d.response_duration_ms !== null && d.response_duration_ms !== undefined
                            ? `${d.response_duration_ms}ms`
                            : '—'}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {d.status === 'failed' && (
                              <button
                                type="button"
                                disabled={busyId === d.id}
                                onClick={() => void handleRetryDelivery(d.id)}
                                className="px-2 py-1 rounded-lg bg-violet-500/10 text-violet-700 dark:text-violet-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw size={11} />
                                <span>Retry</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleInspectDelivery(d.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                              title="Inspect Delivery"
                            >
                              <Eye size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </GlassCard>
        </div>
      )}

      {/* Tab 3: Signature Verification Docs */}
      {activeTab === 'docs' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <GlassCard className="p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <ShieldCheck size={16} className="text-emerald-600" />
              <span>HMAC-SHA256 Verification &amp; Replay Protection</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Every outbound webhook request is signed using your endpoint&apos;s secret key. Verify the{' '}
              <code className="font-mono text-violet-600 dark:text-violet-400">X-GSIGN-Signature</code>{' '}
              header against the raw JSON body and reject timestamps older than 5 minutes to prevent replay attacks.
            </p>
            <div className="space-y-1.5 text-xs">
              <div className="rounded-xl glass-surface-subtle p-2.5 font-mono text-[11px]">
                <strong>X-GSIGN-Signature:</strong> t=1764579000,v1=&lt;hmac_sha256_hex&gt;
              </div>
              <div className="rounded-xl glass-surface-subtle p-2.5 font-mono text-[11px]">
                <strong>Signed payload:</strong> {`{timestamp}.{raw_request_body}`}
              </div>
              <div className="rounded-xl glass-surface-subtle p-2.5 font-mono text-[11px]">
                <strong>Idempotency:</strong> Deduplicate by <code>X-GSIGN-Delivery</code> (event ID)
              </div>
            </div>
          </GlassCard>

          <GlassCard className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900 dark:text-white">Node.js Verification Example</span>
              {catalog?.verification_guide?.nodejs_example && (
                <button
                  type="button"
                  onClick={() => copyText(catalog.verification_guide.nodejs_example)}
                  className="glass-btn-secondary px-2.5 py-1 rounded-lg text-[11px]"
                >
                  <Copy size={12} />
                  <span>Copy</span>
                </button>
              )}
            </div>
            <pre className="rounded-2xl bg-slate-950/90 text-slate-100 p-4 text-[11px] font-mono overflow-x-auto leading-relaxed">
              {catalog?.verification_guide?.nodejs_example || '// Loading verification example...'}
            </pre>
          </GlassCard>
        </div>
      )}

      {/* Create / Edit Endpoint Modal */}
      {formOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-sm"
        >
          <form
            onSubmit={handleSaveEndpoint}
            className="w-full max-w-lg rounded-3xl glass-panel-elevated p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-200/60 dark:border-white/10">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingId ? 'Edit Webhook Endpoint' : 'Register Webhook Endpoint'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                HTTPS Endpoint URL <span className="text-rose-500">*</span>
              </label>
              <input
                type="url"
                required
                placeholder="https://api.yourcompany.com/webhooks/gsign"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                className="glass-input !text-xs font-mono"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Must use HTTPS. Localhost, private IPs, and metadata endpoints are blocked.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Description (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Production CRM Agreement Sync"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="glass-input !text-xs"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Subscribed Events ({selectedEvents.length})
                </label>
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setSelectedEvents(eventsList.map((e) => e.event))}
                    className="text-violet-600 dark:text-violet-400 hover:underline cursor-pointer"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedEvents([])}
                    className="text-slate-500 hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-52 overflow-y-auto p-1">
                {eventsList.map((ev) => {
                  const checked = selectedEvents.includes(ev.event);
                  return (
                    <label
                      key={ev.event}
                      className={`flex items-start gap-2 p-2 rounded-xl border text-[11px] cursor-pointer transition-colors ${
                        checked
                          ? 'glass-nav-active'
                          : 'glass-surface-subtle text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleEvent(ev.event)}
                        className="mt-0.5 accent-violet-600"
                      />
                      <span className="min-w-0">
                        <span className="block font-mono font-semibold truncate">{ev.event}</span>
                        <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                          {ev.category}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={isEnabled}
                onChange={(e) => setIsEnabled(e.target.checked)}
                className="accent-violet-600"
              />
              <span>Enable endpoint immediately</span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="glass-btn-secondary px-4 py-2 rounded-xl text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="glass-btn-primary px-5 py-2 rounded-xl text-xs"
              >
                {submitting ? 'Saving...' : editingId ? 'Save Changes' : 'Create Endpoint'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delivery Detail Modal */}
      {inspectedDelivery && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-sm"
        >
          <div className="w-full max-w-xl rounded-3xl glass-panel-elevated p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200/60 dark:border-white/10">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white font-mono">
                  {inspectedDelivery.event_type}
                </h3>
                <p className="text-[11px] text-slate-500 font-mono">{inspectedDelivery.event_id}</p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedDelivery(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="rounded-xl glass-surface-subtle p-2.5">
                <div className="text-[10px] text-slate-400">Status</div>
                <div className="mt-1">{deliveryStatusBadge(inspectedDelivery.status)}</div>
              </div>
              <div className="rounded-xl glass-surface-subtle p-2.5">
                <div className="text-[10px] text-slate-400">HTTP Status</div>
                <div className="mt-1 font-mono font-bold">{inspectedDelivery.http_status ?? '—'}</div>
              </div>
              <div className="rounded-xl glass-surface-subtle p-2.5">
                <div className="text-[10px] text-slate-400">Duration</div>
                <div className="mt-1 font-mono font-bold">
                  {inspectedDelivery.response_duration_ms !== null
                    ? `${inspectedDelivery.response_duration_ms}ms`
                    : '—'}
                </div>
              </div>
              <div className="rounded-xl glass-surface-subtle p-2.5">
                <div className="text-[10px] text-slate-400">Attempts</div>
                <div className="mt-1 font-mono font-bold">
                  {inspectedDelivery.attempt_count}/{inspectedDelivery.max_attempts}
                </div>
              </div>
            </div>

            {inspectedDelivery.failure_reason && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/20 p-3 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                <span>{inspectedDelivery.failure_reason}</span>
              </div>
            )}

            {inspectedDelivery.next_retry_at && (
              <div className="text-[11px] text-slate-500">
                Next automatic retry: <strong>{new Date(inspectedDelivery.next_retry_at).toLocaleString()}</strong>
              </div>
            )}

            <div className="space-y-1">
              <div className="text-[11px] font-semibold text-slate-500">Event Payload</div>
              <pre className="rounded-2xl bg-slate-950/90 text-slate-100 p-3.5 text-[11px] font-mono overflow-x-auto">
                {JSON.stringify(inspectedDelivery.payload_json, null, 2)}
              </pre>
            </div>

            {inspectedDelivery.response_excerpt && (
              <div className="space-y-1">
                <div className="text-[11px] font-semibold text-slate-500">Response Excerpt</div>
                <pre className="rounded-2xl glass-surface-subtle p-3 text-[11px] font-mono overflow-x-auto">
                  {inspectedDelivery.response_excerpt}
                </pre>
              </div>
            )}

            <div className="flex items-center justify-end gap-2">
              {inspectedDelivery.status === 'failed' && (
                <button
                  type="button"
                  onClick={() => void handleRetryDelivery(inspectedDelivery.id)}
                  className="glass-btn-primary px-4 py-2 rounded-xl text-xs"
                >
                  <RotateCcw size={13} />
                  <span>Retry Now</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setInspectedDelivery(null)}
                className="glass-btn-secondary px-4 py-2 rounded-xl text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
