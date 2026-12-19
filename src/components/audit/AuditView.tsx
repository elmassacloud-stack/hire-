import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useRecruitment } from '../../context/RecruitmentContext';
import { useAuth } from '../../context/AuthContext';
import { ShieldAlert, Filter, Clock, User, FileText, CheckCircle2 } from 'lucide-react';
import { AuditLog } from '../../types';

export const AuditView: React.FC = () => {
  const { t } = useLanguage();
  const { isAdmin } = useAuth();
  const { auditLogs } = useRecruitment();
  const [filterAction, setFilterAction] = useState<string>('ALL');

  if (!isAdmin) return null;

  const filteredLogs = auditLogs.filter(log => {
    if (filterAction === 'ALL') return true;
    return log.action === filterAction;
  });

  const actionColors: Record<string, string> = {
    UPLOAD_CV: 'bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-300',
    EXTRACT_CV: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-500/20 dark:text-cyan-300',
    EDIT_CANDIDATE: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
    CHANGE_STATUS: 'bg-purple-100 text-purple-800 dark:bg-purple-500/20 dark:text-purple-300',
    MATCH_VACANCY: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-300',
    DOWNLOAD_CV: 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300',
    EXPORT_EXCEL: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300',
    CREATE_VACANCY: 'bg-teal-100 text-teal-800 dark:bg-teal-500/20 dark:text-teal-300',
    DELETE_CANDIDATE: 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300',
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header Banner */}
      <div className="almasa-card rounded-2xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-purple-100 dark:bg-purple-500/15 text-purple-800 dark:text-purple-300 border border-purple-200/80 dark:border-purple-500/25 flex items-center justify-center font-bold shrink-0">
            <ShieldAlert className="w-6 h-6 text-purple-700 dark:text-purple-400" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F2942] dark:text-white tracking-tight">
              {t.audit.title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {t.audit.subtitle}
            </p>
          </div>
        </div>

        {/* Filter dropdown */}
        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-500 dark:text-slate-400 font-semibold">Filter Action:</span>
          <select
            value={filterAction}
            onChange={e => setFilterAction(e.target.value)}
            className="px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-[#131F35] text-slate-800 dark:text-slate-100 text-xs font-semibold outline-none focus:border-[#0F2942] dark:focus:border-sky-400"
          >
            <option value="ALL">All Recorded Actions</option>
            <option value="UPLOAD_CV">Upload CV</option>
            <option value="CHANGE_STATUS">Change Recruitment Status</option>
            <option value="EDIT_CANDIDATE">Edit Candidate</option>
            <option value="MATCH_VACANCY">AI Job Matching</option>
            <option value="EXPORT_EXCEL">Export to Excel</option>
            <option value="CREATE_VACANCY">Create Vacancy</option>
            <option value="DELETE_CANDIDATE">Delete Candidate</option>
          </select>
        </div>
      </div>

      {/* Audit Log Table */}
      <div className="almasa-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left rtl:text-right border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-[#0D1627] border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-bold uppercase text-[11px]">
                <th className="py-3.5 px-4">{t.audit.timestamp}</th>
                <th className="py-3.5 px-4">{t.audit.action}</th>
                <th className="py-3.5 px-4">{t.audit.actor}</th>
                <th className="py-3.5 px-4">{t.audit.entity}</th>
                <th className="py-3.5 px-4">{t.audit.details}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-400 dark:text-slate-500">
                    {t.audit.empty}
                  </td>
                </tr>
              ) : (
                filteredLogs.map(log => (
                  <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400 font-mono text-[11px] whitespace-nowrap tabular-nums">
                      {new Date(log.timestamp).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          actionColors[log.action] || 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {log.action}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 dark:text-slate-200 font-medium">
                      {log.actorEmail}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400 font-mono text-[11px]">
                      {log.entityType} ({log.entityId.slice(0, 10)})
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">
                      {log.relevantMetadata ? (
                        <span className="text-[11px] font-mono bg-slate-50 dark:bg-[#0D1627] px-2 py-1 rounded border border-slate-100 dark:border-slate-800 block max-w-sm truncate">
                          {JSON.stringify(log.relevantMetadata)}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
