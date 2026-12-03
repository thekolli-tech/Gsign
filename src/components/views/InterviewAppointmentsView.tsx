import React, { useEffect, useState } from 'react';
import { Calendar } from 'lucide-react';
import { api } from '../../services/api';
import { InterviewAppointmentsPanel } from './InterviewAppointmentsPanel';

export const InterviewAppointmentsView: React.FC = () => {
  const [submissions, setSubmissions] = useState<any[]>([]);

  useEffect(() => {
    let mounted = true;
    api
      .getInterviewSubmissions()
      .then((rows: any) => {
        if (mounted) {
          setSubmissions(Array.isArray(rows) ? rows : []);
        }
      })
      .catch(() => {
        if (mounted) setSubmissions([]);
      });
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Calendar size={20} className="text-brand-600" />
          Interview Appointments
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Schedule, reschedule, cancel, send reminders, and track recruitment interviews linked to candidate submissions.
        </p>
      </div>

      <InterviewAppointmentsPanel submissions={submissions} />
    </div>
  );
};
