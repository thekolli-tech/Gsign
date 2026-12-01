import React from 'react';

export const ViewSkeleton: React.FC = () => {
  return (
    <div className="w-full space-y-6 animate-pulse p-4">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-6 w-48 bg-slate-200 dark:bg-slate-800 rounded-md" />
          <div className="h-3.5 w-72 bg-slate-100 dark:bg-slate-800/60 rounded" />
        </div>
        <div className="h-9 w-28 bg-slate-200 dark:bg-slate-800 rounded-lg" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="p-5 rounded-2xl glass-panel space-y-3"
          >
            <div className="h-3.5 w-24 bg-slate-200/70 dark:bg-slate-800 rounded" />
            <div className="h-7 w-20 bg-slate-300/70 dark:bg-slate-700 rounded" />
          </div>
        ))}
      </div>

      <div className="p-6 rounded-2xl glass-panel space-y-4">
        <div className="h-4 w-36 bg-slate-200/70 dark:bg-slate-800 rounded" />
        <div className="space-y-2.5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-10 w-full bg-slate-100/80 dark:bg-slate-800/50 rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  );
};
