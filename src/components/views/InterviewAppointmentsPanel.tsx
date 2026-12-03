import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  Clock,
  Users,
  Video,
  MapPin,
  Phone,
  Bell,
  XCircle,
  CheckCircle2,
  RefreshCw,
  History,
  Plus,
} from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';

interface InterviewAppointmentsPanelProps {
  submissions: any[];
  preselectedSubmissionId?: string | null;
  onClearPreselect?: () => void;
}

const TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Asia/Singapore',
  'Asia/Dubai',
];

export const InterviewAppointmentsPanel: React.FC<InterviewAppointmentsPanelProps> = ({
  submissions,
  preselectedSubmissionId,
  onClearPreselect,
}) => {
  const { addToast, currentUser } = useApp();
  const [appointments, setAppointments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [rescheduleTarget, setRescheduleTarget] = useState<any | null>(null);
  const [rescheduleStart, setRescheduleStart] = useState('');
  const [rescheduleDuration, setRescheduleDuration] = useState(45);
  const [historyModal, setHistoryModal] = useState<{ title: string; events: any[] } | null>(null);

  const [form, setForm] = useState({
    submission_id: preselectedSubmissionId || '',
    title: '',
    scheduled_start: '',
    duration_minutes: 45,
    timezone: 'Asia/Kolkata',
    interview_mode: 'Video' as 'Video' | 'In-Person' | 'Phone',
    location_or_link: '',
    interviewer_name: currentUser?.fullName || '',
    interviewer_email: currentUser?.email || '',
    notes: '',
    reminder_hours: '24,1',
  });

  useEffect(() => {
    if (preselectedSubmissionId) {
      setForm((prev) => ({ ...prev, submission_id: preselectedSubmissionId }));
      setShowForm(true);
    }
  }, [preselectedSubmissionId]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await api.listInterviewAppointments({
        status: statusFilter === 'all' ? undefined : statusFilter,
      });
      setAppointments(Array.isArray(rows) ? rows : []);
    } catch (err: any) {
      addToast('Error', err.message || 'Failed to load interview appointments.', 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, addToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.submission_id || !form.scheduled_start) {
      addToast('Missing Details', 'Select a candidate and interview date/time.', 'warning');
      return;
    }
    if (!form.interviewer_name.trim() || !form.interviewer_email.trim()) {
      addToast('Missing Interviewer', 'Enter interviewer name and email.', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      const reminderMinutes = form.reminder_hours
        .split(',')
        .map((h) => Math.round(Number(h.trim()) * 60))
        .filter((m) => Number.isFinite(m) && m > 0);

      await api.scheduleInterviewAppointment({
        submission_id: form.submission_id,
        title: form.title.trim() || undefined,
        scheduled_start: new Date(form.scheduled_start).toISOString(),
        duration_minutes: Number(form.duration_minutes),
        timezone: form.timezone,
        interview_mode: form.interview_mode,
        location_or_link: form.location_or_link.trim() || undefined,
        interviewers: [
          {
            name: form.interviewer_name.trim(),
            email: form.interviewer_email.trim(),
            role: 'Interviewer',
          },
        ],
        reminder_minutes_before: reminderMinutes.length > 0 ? reminderMinutes : [1440, 60],
        notes: form.notes.trim(),
      });
      addToast('Interview Scheduled', 'Invitation emails sent to candidate and interviewer.', 'success');
      setShowForm(false);
      onClearPreselect?.();
      setForm((prev) => ({ ...prev, title: '', scheduled_start: '', location_or_link: '', notes: '' }));
      await load();
    } catch (err: any) {
      addToast('Scheduling Conflict / Error', err.message || 'Could not schedule interview.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget || !rescheduleStart) return;
    try {
      await api.rescheduleInterviewAppointment(rescheduleTarget.id, {
        scheduled_start: new Date(rescheduleStart).toISOString(),
        duration_minutes: rescheduleDuration,
      });
      addToast('Rescheduled', 'Updated interview time and notified participants.', 'success');
      setRescheduleTarget(null);
      await load();
    } catch (err: any) {
      addToast('Reschedule Failed', err.message, 'error');
    }
  };

  const openHistory = async (appt: any) => {
    try {
      const events = await api.getInterviewAppointmentHistory(appt.id);
      setHistoryModal({ title: appt.title, events: Array.isArray(events) ? events : [] });
    } catch (err: any) {
      addToast('Error', err.message, 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(['all', 'Scheduled', 'Rescheduled', 'Completed', 'Cancelled'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl font-semibold transition cursor-pointer ${
                statusFilter === st
                  ? 'bg-brand-600 text-white'
                  : 'glass-panel text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {st === 'all' ? 'All Interviews' : st}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="glass-btn-primary px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus size={14} /> Schedule Interview
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSchedule} className="glass-panel rounded-2xl p-5 space-y-3 text-xs">
          <div className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <Calendar size={15} className="text-brand-600" /> Schedule Recruitment Interview
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1">
              <span className="block text-[11px] font-medium text-slate-500">Candidate Submission *</span>
              <select
                required
                value={form.submission_id}
                onChange={(e) => setForm({ ...form, submission_id: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
              >
                <option value="">Select candidate…</option>
                {submissions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.candidate_name} ({s.position_applied || s.submission_reference})
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="block text-[11px] font-medium text-slate-500">Start Date &amp; Time *</span>
              <input
                type="datetime-local"
                required
                value={form.scheduled_start}
                onChange={(e) => setForm({ ...form, scheduled_start: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="block text-[11px] font-medium text-slate-500">Duration (min)</span>
                <input
                  type="number"
                  min={10}
                  max={480}
                  value={form.duration_minutes}
                  onChange={(e) => setForm({ ...form, duration_minutes: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[11px] font-medium text-slate-500">Time Zone</span>
                <select
                  value={form.timezone}
                  onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                >
                  {TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>{tz}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="space-y-1">
              <span className="block text-[11px] font-medium text-slate-500">Mode</span>
              <select
                value={form.interview_mode}
                onChange={(e) => setForm({ ...form, interview_mode: e.target.value as any })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
              >
                <option value="Video">Video Call</option>
                <option value="In-Person">In-Person</option>
                <option value="Phone">Phone</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="block text-[11px] font-medium text-slate-500">Meeting Link / Location</span>
              <input
                placeholder="https://meet.google.com/... or Office Room"
                value={form.location_or_link}
                onChange={(e) => setForm({ ...form, location_or_link: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[11px] font-medium text-slate-500">Reminders (hours before)</span>
              <input
                placeholder="24,1"
                value={form.reminder_hours}
                onChange={(e) => setForm({ ...form, reminder_hours: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[11px] font-medium text-slate-500">Interviewer Name *</span>
              <input
                required
                value={form.interviewer_name}
                onChange={(e) => setForm({ ...form, interviewer_name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[11px] font-medium text-slate-500">Interviewer Email *</span>
              <input
                type="email"
                required
                value={form.interviewer_email}
                onChange={(e) => setForm({ ...form, interviewer_email: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[11px] font-medium text-slate-500">Interview Title (Optional)</span>
              <input
                placeholder="Technical Round 1"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="glass-btn-primary px-5 py-2 rounded-xl font-semibold cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Scheduling…' : 'Confirm & Send Invites'}
            </button>
          </div>
        </form>
      )}

      <div className="glass-panel rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading appointments…</div>
        ) : appointments.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            No recruitment interview appointments found for this filter.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {appointments.map((appt) => (
              <div key={appt.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-slate-900 dark:text-white">
                      {appt.title}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        appt.status === 'Completed'
                          ? 'bg-emerald-50 text-emerald-700'
                          : appt.status === 'Cancelled'
                            ? 'bg-rose-50 text-rose-700'
                            : appt.status === 'Rescheduled'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-brand-50 text-brand-700'
                      }`}
                    >
                      {appt.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Users size={12} /> {appt.candidate_name} ({appt.submission_reference})
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock size={12} /> {new Date(appt.scheduled_start).toLocaleString()} · {appt.duration_minutes}m ({appt.timezone})
                    </span>
                    <span className="inline-flex items-center gap-1">
                      {appt.interview_mode === 'Video' ? <Video size={12} /> : appt.interview_mode === 'Phone' ? <Phone size={12} /> : <MapPin size={12} />}
                      {appt.location_or_link || appt.interview_mode}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {['Scheduled', 'Rescheduled'].includes(appt.status) && (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await api.sendInterviewReminder(appt.id);
                            addToast('Reminder Sent', 'Reminder emailed to candidate & interviewers.', 'success');
                          } catch (err: any) {
                            addToast('Error', err.message, 'error');
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Bell size={12} /> Remind
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRescheduleTarget(appt);
                          setRescheduleDuration(appt.duration_minutes || 45);
                          setRescheduleStart('');
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw size={12} /> Reschedule
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.completeInterviewAppointment(appt.id);
                          addToast('Completed', 'Interview marked completed.', 'success');
                          await load();
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-emerald-200 text-emerald-700 hover:bg-emerald-50 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 size={12} /> Complete
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const reason = window.prompt('Cancellation reason (optional):') ?? undefined;
                          await api.cancelInterviewAppointment(appt.id, reason);
                          addToast('Cancelled', 'Interview cancelled and participants notified.', 'info');
                          await load();
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle size={12} /> Cancel
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => openHistory(appt)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <History size={12} /> History
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleReschedule} className="glass-panel rounded-2xl p-5 max-w-md w-full space-y-3 text-xs bg-white dark:bg-slate-900">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">Reschedule: {rescheduleTarget.title}</h3>
            <label className="block space-y-1">
              <span className="text-[11px] text-slate-500">New Date &amp; Time *</span>
              <input
                type="datetime-local"
                required
                value={rescheduleStart}
                onChange={(e) => setRescheduleStart(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-slate-500">Duration (minutes)</span>
              <input
                type="number"
                min={10}
                max={480}
                value={rescheduleDuration}
                onChange={(e) => setRescheduleDuration(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setRescheduleTarget(null)} className="px-3 py-1.5 rounded-lg border border-slate-200 cursor-pointer">
                Close
              </button>
              <button type="submit" className="glass-btn-primary px-4 py-1.5 rounded-lg font-semibold cursor-pointer">
                Save &amp; Notify
              </button>
            </div>
          </form>
        </div>
      )}

      {historyModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-panel rounded-2xl p-5 max-w-lg w-full space-y-3 text-xs bg-white dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">History: {historyModal.title}</h3>
              <button type="button" onClick={() => setHistoryModal(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">Close</button>
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {historyModal.events.map((ev) => (
                <div key={ev.id} className="py-2">
                  <div className="font-semibold capitalize">{ev.event_type.replace('_', ' ')}</div>
                  <div className="text-[11px] text-slate-500">
                    {new Date(ev.created_at).toLocaleString()} · {ev.actor_email || 'System'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
