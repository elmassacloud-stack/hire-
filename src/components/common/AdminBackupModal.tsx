import React, { useMemo, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  FileSpreadsheet,
  FileJson,
  Loader2,
  ShieldCheck,
  AlertCircle,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useRecruitment } from '../../context/RecruitmentContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  BackupProgress,
  BackupZipResult,
  exportCandidatesBackupExcel,
  exportCandidatesBackupJson,
  exportFullBackupZip,
} from '../../services/backupService';

interface AdminBackupPanelProps {
  onClose?: () => void;
  variant?: 'modal' | 'card';
}

export const AdminBackupPanel: React.FC<AdminBackupPanelProps> = ({
  onClose,
  variant = 'card',
}) => {
  const { isAdmin, currentUser } = useAuth();
  const { allCandidateRecords } = useRecruitment();
  const { isRtl } = useLanguage();

  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [isExportingJson, setIsExportingJson] = useState(false);
  const [isExportingZip, setIsExportingZip] = useState(false);
  const [zipProgress, setZipProgress] = useState<BackupProgress | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastZipResult, setLastZipResult] = useState<BackupZipResult | null>(null);

  const stats = useMemo(() => {
    const r2Keys = new Set<string>();
    for (const c of allCandidateRecords) {
      const key = (c.r2Key || '').trim().replace(/^\/+/, '');
      if (key.startsWith('hr/cvs/') && key.length > 'hr/cvs/'.length && !key.includes('..')) {
        r2Keys.add(key);
      }
    }
    return {
      totalCandidates: allCandidateRecords.length,
      r2FilesCount: r2Keys.size,
      missingR2Count: Math.max(0, allCandidateRecords.length - r2Keys.size),
    };
  }, [allCandidateRecords]);

  // Strictly Admin-only
  if (!isAdmin) return null;

  const exportedBy = currentUser?.email || 'admin';
  const busy = isExportingExcel || isExportingJson || isExportingZip;

  const handleExportExcel = () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setIsExportingExcel(true);
    try {
      const result = exportCandidatesBackupExcel(allCandidateRecords, exportedBy);
      setStatusMessage(
        isRtl
          ? `تم تصدير النسخة الاحتياطية بنجاح (${result.fileName}) لعدد ${result.count} مرشح بدون قراءات إضافية من Firestore.`
          : `Exported ${result.fileName} (${result.count} candidates) with 0 extra Firestore reads.`
      );
    } catch (err: any) {
      console.error('Excel backup failed:', err);
      setErrorMessage(
        err?.message || (isRtl ? 'تعذر إنشاء ملف Excel للنسخة الاحتياطية.' : 'Failed to export Excel backup.')
      );
    } finally {
      setIsExportingExcel(false);
    }
  };

  const handleExportJson = () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setIsExportingJson(true);
    try {
      const result = exportCandidatesBackupJson(allCandidateRecords, exportedBy);
      setStatusMessage(
        isRtl
          ? `تم تصدير نسخة JSON الاحتياطية (${result.fileName}) لعدد ${result.count} مرشح.`
          : `Exported ${result.fileName} (${result.count} candidates).`
      );
    } catch (err: any) {
      console.error('JSON backup failed:', err);
      setErrorMessage(
        err?.message || (isRtl ? 'تعذر إنشاء ملف JSON للنسخة الاحتياطية.' : 'Failed to export JSON backup.')
      );
    } finally {
      setIsExportingJson(false);
    }
  };

  const handleExportZip = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setLastZipResult(null);
    setIsExportingZip(true);
    setZipProgress({ phase: 'preparing', completed: 0, total: stats.r2FilesCount });

    try {
      const result = await exportFullBackupZip(allCandidateRecords, exportedBy, progress => {
        setZipProgress(progress);
      });
      setLastZipResult(result);
      setStatusMessage(
        isRtl
          ? `تم تنزيل النسخة الكاملة (${result.fileName}) — تم تجميع ${result.downloadedCount} من ${result.totalR2Files} ملف سيرة ذاتية + ملفات Excel وJSON.`
          : `Downloaded ${result.fileName} — packaged ${result.downloadedCount}/${result.totalR2Files} CV files plus Excel and JSON metadata.`
      );
    } catch (err: any) {
      console.error('ZIP backup failed:', err);
      setErrorMessage(
        err?.message ||
          (isRtl ? 'تعذر إنشاء ملف ZIP للنسخة الاحتياطية.' : 'Failed to generate ZIP backup.')
      );
    } finally {
      setIsExportingZip(false);
    }
  };

  const progressPct =
    zipProgress && zipProgress.total > 0
      ? Math.round((zipProgress.completed / zipProgress.total) * 100)
      : 0;

  const content = (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-amber-100 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/30 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-[#0F2942] dark:text-white">
              {isRtl ? 'تصدير نسخة احتياطية كاملة (Admin فقط)' : 'Full Company Backup (Admin Only)'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isRtl
                ? 'حفظ جميع بيانات المرشحين (Excel / JSON) من الذاكرة الحالية وجميع السير الذاتية من Cloudflare R2 داخل ملف ZIP واحد منظم بالأقسام.'
                : 'Export all in-memory candidate metadata (Excel / JSON) and Cloudflare R2 CV files organized by department into a single ZIP archive.'}
            </p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            disabled={isExportingZip}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
            aria-label={isRtl ? 'إغلاق' : 'Close'}
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-3 gap-2.5 text-center">
        <div className="rounded-xl bg-slate-50 dark:bg-[#0D1627] border border-slate-200/80 dark:border-slate-800 p-3">
          <div className="text-lg font-extrabold text-[#0F2942] dark:text-white tabular-nums">
            {stats.totalCandidates}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {isRtl ? 'إجمالي المرشحين' : 'Total Candidates'}
          </div>
        </div>
        <div className="rounded-xl bg-sky-50/70 dark:bg-sky-500/10 border border-sky-200/80 dark:border-sky-500/25 p-3">
          <div className="text-lg font-extrabold text-sky-800 dark:text-sky-300 tabular-nums">
            {stats.r2FilesCount}
          </div>
          <div className="text-[11px] text-sky-700 dark:text-sky-300/80">
            {isRtl ? 'ملفات R2 (hr/cvs/)' : 'R2 Files (hr/cvs/)'}
          </div>
        </div>
        <div className="rounded-xl bg-slate-50 dark:bg-[#0D1627] border border-slate-200/80 dark:border-slate-800 p-3">
          <div className="text-lg font-extrabold text-slate-700 dark:text-slate-200 tabular-nums">
            0
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {isRtl ? 'قراءات Firestore إضافية' : 'Extra Firestore Reads'}
          </div>
        </div>
      </div>

      {/* Progress indicator during ZIP creation */}
      {isExportingZip && zipProgress && (
        <div className="rounded-xl bg-sky-50 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/30 p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-sky-900 dark:text-sky-200">
            <span className="flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              {zipProgress.phase === 'preparing'
                ? isRtl
                  ? 'جارٍ تجهيز قائمة الملفات والبيانات...'
                  : 'Preparing backup manifest...'
                : zipProgress.phase === 'packing'
                ? isRtl
                  ? 'جارٍ ضغط ملف ZIP...'
                  : 'Compressing ZIP archive...'
                : isRtl
                ? `جارٍ تحميل ملفات السير الذاتية من R2 (${zipProgress.completed} / ${zipProgress.total})`
                : `Downloading CV files from R2 (${zipProgress.completed} / ${zipProgress.total})`}
            </span>
            {zipProgress.total > 0 && <span className="tabular-nums">{progressPct}%</span>}
          </div>
          <div className="w-full h-2 rounded-full bg-sky-200/70 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-[#0F2942] dark:bg-sky-400 transition-all duration-200"
              style={{ width: `${zipProgress.phase === 'packing' ? 100 : progressPct}%` }}
            />
          </div>
          {zipProgress.currentFileName && zipProgress.phase === 'downloading' && (
            <p className="text-[11px] text-sky-700 dark:text-sky-300/80 truncate">
              {zipProgress.currentFileName}
            </p>
          )}
        </div>
      )}

      {errorMessage && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {statusMessage && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-900 dark:text-emerald-200 text-xs space-y-1">
          <div className="flex items-center gap-2 font-bold">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{statusMessage}</span>
          </div>
          {lastZipResult && lastZipResult.failedFiles.length > 0 && (
            <p className="text-[11px] text-amber-800 dark:text-amber-200">
              {isRtl
                ? `تنبيه: تعذر تنزيل ${lastZipResult.failedFiles.length} ملف (تم تسجيل تفاصيلها داخل README_BACKUP.txt).`
                : `Note: ${lastZipResult.failedFiles.length} file(s) failed to download (listed in README_BACKUP.txt).`}
            </p>
          )}
        </div>
      )}

      {/* Action buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={handleExportExcel}
          disabled={busy || stats.totalCandidates === 0}
          className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors shadow-xs"
        >
          {isExportingExcel ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <FileSpreadsheet className="w-4 h-4" />
          )}
          <span>{isRtl ? 'بيانات Excel (مع r2Key)' : 'Excel Metadata'}</span>
        </button>

        <button
          type="button"
          onClick={handleExportJson}
          disabled={busy || stats.totalCandidates === 0}
          className="py-2.5 px-3 rounded-xl bg-slate-700 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors shadow-xs"
        >
          {isExportingJson ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <FileJson className="w-4 h-4" />
          )}
          <span>{isRtl ? 'بيانات JSON' : 'JSON Metadata'}</span>
        </button>

        <button
          type="button"
          onClick={() => void handleExportZip()}
          disabled={busy || stats.totalCandidates === 0}
          className="py-2.5 px-3 rounded-xl bg-[#0F2942] hover:bg-[#173B5E] dark:bg-sky-600 dark:hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors shadow-xs"
        >
          {isExportingZip ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Archive className="w-4 h-4 text-[#8CCCF0] dark:text-white" />
          )}
          <span>
            {isRtl
              ? 'تنزيل جميع ملفات السير الذاتية من R2 (ملف ZIP)'
              : 'Download All R2 CVs (ZIP)'}
          </span>
        </button>
      </div>

      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
        {isRtl
          ? 'يشمل ملف ZIP (ALMASA_HR_Backup_YYYY-MM-DD.zip) فولدرات منظمة حسب القسم لجميع الملفات تحت hr/cvs/ بالإضافة إلى نسخ Excel وJSON وتقرير README_BACKUP.txt لسهولة الحفظ على جهاز الإدارة أو Google Drive الشركة.'
          : 'The ZIP archive (ALMASA_HR_Backup_YYYY-MM-DD.zip) organizes all hr/cvs/ files into department folders along with Excel, JSON metadata, and README_BACKUP.txt.'}
      </p>
    </div>
  );

  if (variant === 'modal') {
    return (
      <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-2xl p-5 sm:p-6 animate-in fade-in zoom-in-95">
          {content}
        </div>
      </div>
    );
  }

  return (
    <div className="almasa-card rounded-2xl p-5 sm:p-6 border-amber-200/80 dark:border-amber-500/25">
      {content}
    </div>
  );
};
