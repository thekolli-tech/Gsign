import React from 'react';
import { FileEdit } from 'lucide-react';
import { ModificationRequestsPanel } from '../dashboard/ModificationRequestsPanel';

export const ModificationRequestsView: React.FC = () => {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <FileEdit size={20} className="text-brand-600" />
          Client Modification Requests
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Review and act on modification requests submitted by recipients across your workspace agreements.
        </p>
      </div>

      <ModificationRequestsPanel />
    </div>
  );
};
