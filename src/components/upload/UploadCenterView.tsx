import React, { useState, useRef } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useRecruitment } from '../../context/RecruitmentContext';
import { useDepartments } from '../../context/DepartmentsContext';
import { useUpload } from '../../context/UploadContext';
import {
  UploadCloud,
  FileText,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Trash2,
  FileCode,
  Zap,
  FolderKanban,
  ArrowRight,
  SlidersHorizontal,
  X,
  Cloud,
  AlertTriangle,
  UserCheck,
  UserPlus,
  Loader2,
} from 'lucide-react';
import { CandidateCategory, JobVacancy } from '../../types';
import { getDuplicateReasonLabel } from '../../utils/duplicateDetector';

export function mapVacancyToCategory(v: JobVacancy): CandidateCategory {
  const text = `${v.jobTitle} ${v.department} ${v.jobDescription}`.toLowerCase();
  if (
    text.includes('structural') ||
    text.includes('technical office') ||
    text.includes('مكتب فني') ||
    text.includes('إنشائ') ||
    text.includes('انشائ')
  ) {
    return 'technical_office';
  }
  if (text.includes('site') || text.includes('موقع') || text.includes('تنفيذ')) {
    return 'site_engineer';
  }
  if (
    text.includes('document') ||
    text.includes('وثائق') ||
    text.includes('مستندات') ||
    text.includes('controller') ||
    text.includes('dc')
  ) {
    return 'document_controller';
  }
  if (
    text.includes('quantity') ||
    text.includes('حصر') ||
    text.includes('كميات') ||
    text.includes('qs') ||
    text.includes('cost')
  ) {
    return 'technical_office';
  }
  if (text.includes('account') || text.includes('محاسب') || text.includes('مالي')) {
    return 'accountant';
  }
  if (text.includes('store') || text.includes('مستودع') || text.includes('مخازن')) {
    return 'storekeeper';
  }
  if (text.includes('survey') || text.includes('مساح') || text.includes('مساحة')) {
    return 'surveyor';
  }
  if (text.includes('safety') || text.includes('hse') || text.includes('سلامة') || text.includes('أمن')) {
    return 'security_hse';
  }
  if (text.includes('hr') || text.includes('موارد بشرية') || text.includes('توظيف')) {
    return 'HR';
  }
  if (
    text.includes('manager') ||
    text.includes('director') ||
    text.includes('مدير') ||
    text.includes('قياد')
  ) {
    return 'management';
  }
  return 'technical_office';
}

export const UploadCenterView: React.FC = () => {
  const { t, language } = useLanguage();
  const { candidates, vacancies } = useRecruitment();
  const { allDepartments, getSubDepartments } = useDepartments();
  const {
    queue,
    isSavingToCloud,
    isProcessingQueue,
    isSyncingFromR2,
    selectedCategory,
    setSelectedCategory,
    selectedSubSpecialization,
    setSelectedSubSpecialization,
    selectedVacancyId,
    setSelectedVacancyId,
    uploadNotice,
    clearUploadNotice,
    savingToCloudCount,
    savedInCloudPendingCount,
    queuedCount,
    processingCount,
    completedInQueueCount,
    duplicateCount,
    failedCount,
    unextractedInQueueCount,
    addFilesToQueue,
    syncUnextractedFromR2,
    applyCurrentTargetToAllPending,
    updateItemTarget,
    processQueueItem,
    startBatchProcessing,
    retryCloudUpload,
    ignoreDuplicateItem,
    updateExistingFromDuplicate,
    saveDuplicateAsSeparate,
    removeFromQueue,
    clearCompletedFromQueue,
    deleteAllPendingFromCloud,
  } = useUpload();

  const isAr = language === 'ar';
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [confirmClearPending, setConfirmClearPending] = useState<boolean>(false);
  const [expandedSubCategory, setExpandedSubCategory] = useState<CandidateCategory | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeCustomVacancies = vacancies.filter(v => v.vacancyStatus === 'active');
  const selectedVacancy = selectedVacancyId
    ? vacancies.find(v => v.id === selectedVacancyId || v.jobId === selectedVacancyId) || null
    : null;

  const activeSubOptions = expandedSubCategory ? getSubDepartments(expandedSubCategory) : [];
  const currentDeptObj = allDepartments.find(d => d.id === selectedCategory);
  const currentDeptSubs = getSubDepartments(selectedCategory);
  const activeSubObj =
    !selectedVacancy && selectedSubSpecialization
      ? currentDeptSubs.find(s => s.id === selectedSubSpecialization)
      : undefined;
  const activeSubLabel = activeSubObj
    ? isAr
      ? activeSubObj.titleAr
      : activeSubObj.titleEn || activeSubObj.titleAr
    : null;
  const activeTargetDisplay = selectedVacancy
    ? selectedVacancy.jobTitle
    : (() => {
        const baseLabel = currentDeptObj
          ? isAr
            ? currentDeptObj.titleAr
            : currentDeptObj.titleEn
          : selectedCategory;
        return activeSubLabel ? `${baseLabel} · ${activeSubLabel}` : baseLabel;
      })();

  const totalUploadedCount = candidates.length + unextractedInQueueCount;
  const hasActionableItems = queue.some(q => q.status === 'queued' || q.status === 'failed');

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header Banner */}
      <div className="almasa-card rounded-2xl p-6">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F2942] dark:text-white tracking-tight">
              {t.upload.title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              {t.upload.subtitle}
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300 mt-3 tabular-nums">
              <span className="font-bold text-teal-700 dark:text-teal-300">
                {isAr
                  ? `إجمالي السير المحمّلة: ${totalUploadedCount}`
                  : `Total Uploaded CVs: ${totalUploadedCount}`}
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                ·
              </span>
              <span>
                {isAr
                  ? `في قاعدة المرشحين (مكتملة): ${candidates.length}`
                  : `In Candidate Database (Extracted): ${candidates.length}`}
              </span>
              {unextractedInQueueCount > 0 && (
                <>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                    ·
                  </span>
                  <span className="font-semibold text-sky-700 dark:text-sky-300">
                    {isAr
                      ? `محفوظة بانتظار الاستخراج: ${unextractedInQueueCount}`
                      : `Saved Awaiting Extraction: ${unextractedInQueueCount}`}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-col items-start md:items-end gap-2.5 shrink-0">
            <button
              type="button"
              disabled={isSyncingFromR2 || isProcessingQueue}
              onClick={() => void syncUnextractedFromR2()}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-sky-200 dark:border-sky-500/40 bg-sky-50/90 dark:bg-sky-500/15 hover:bg-sky-100 dark:hover:bg-sky-500/25 disabled:opacity-60 disabled:cursor-not-allowed text-[#0F2942] dark:text-sky-200 text-xs font-bold transition-all shadow-2xs whitespace-nowrap"
              title={
                isAr
                  ? 'يفحص مسار hr/cvs/ في Cloudflare R2 ويعيد أي ملف غير مسجل في قاعدة المرشحين إلى قائمة الانتظار'
                  : 'Scans hr/cvs/ in Cloudflare R2 and restores any unregistered CV back to the queue'
              }
            >
              {isSyncingFromR2 ? (
                <Loader2 className="w-4 h-4 animate-spin text-sky-600 dark:text-sky-300" />
              ) : (
                <Cloud className="w-4 h-4 text-sky-600 dark:text-sky-300" />
              )}
              <span>
                {isSyncingFromR2
                  ? isAr
                    ? 'جارٍ فحص Cloudflare R2...'
                    : 'Scanning Cloudflare R2...'
                  : isAr
                  ? 'فحص واسترجاع الملفات غير المستخرجة من R2'
                  : 'Scan & Recover Unextracted CVs from R2'}
              </span>
            </button>
            <div className="text-xs text-slate-500 dark:text-slate-400 max-w-sm md:text-end leading-relaxed">
              {isAr
                ? 'يُحفظ كل ملف فوراً في Cloudflare R2 عند اختياره'
                : 'Every file is saved immediately to Cloudflare R2 upon selection.'}
            </div>
          </div>
        </div>
      </div>

      {/* Inline Validation Notice */}
      {uploadNotice && (
        <div className="almasa-card rounded-2xl p-4 border-amber-300 dark:border-amber-500/40 bg-amber-50/80 dark:bg-amber-500/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm text-amber-800 dark:text-amber-200 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{uploadNotice}</span>
          </div>
          <button
            type="button"
            onClick={clearUploadNotice}
            className="p-1 rounded-lg text-amber-700 dark:text-amber-300 hover:bg-amber-200/50 dark:hover:bg-amber-500/20"
            aria-label={isAr ? 'إغلاق التنبيه' : 'Dismiss notice'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Target Department Assignment Control Card */}
      <div className="almasa-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#0F2942]/10 dark:bg-sky-500/15 text-[#0F2942] dark:text-sky-400 flex items-center justify-center">
              <SlidersHorizontal className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-[#0F2942] dark:text-white">
                توجيه وتخصيص السير الذاتية المرفوعة (القسم والتخصص)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                حدد القسم أو التخصص الهندسي لربط السير الذاتية المرفوعة به مباشرة
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 dark:bg-[#0D1627] border border-slate-200/80 dark:border-slate-700 rounded-xl text-xs font-bold text-[#0F2942] dark:text-sky-300 self-start sm:self-center">
            <FolderKanban className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span className="truncate max-w-[200px]">
              {activeSubLabel
                ? activeTargetDisplay
                : selectedVacancy
                ? selectedVacancy.jobTitle
                : isAr
                ? 'قسم / تخصص محدد'
                : 'Selected Dept'}
            </span>
          </div>
        </div>

        {/* Select Category/Department Directly */}
        <div className="space-y-3 animate-in fade-in">
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
            {isAr
              ? 'اختر القسم والتخصص الهندسي المطلوب توجيه السير الذاتية إليه:'
              : 'Choose the department or specialization to route uploaded CVs:'}
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
            {allDepartments.map(cat => {
              const isSelected = !selectedVacancyId && selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setSelectedVacancyId(null);
                    setSelectedCategory(cat.id);
                    if (selectedCategory !== cat.id) {
                      setSelectedSubSpecialization(null);
                    }
                    if (cat.subDepartments.length > 0) {
                      setExpandedSubCategory(cat.id);
                    } else {
                      setExpandedSubCategory(null);
                      setSelectedSubSpecialization(null);
                    }
                  }}
                  className={`p-3 rounded-xl border text-xs text-right font-medium transition-all flex flex-col justify-between ${
                    isSelected
                      ? 'border-[#0F2942] dark:border-sky-400 bg-[#0F2942]/5 dark:bg-sky-500/15 text-[#0F2942] dark:text-white font-bold ring-1 ring-[#0F2942] dark:ring-sky-400/50 shadow-2xs'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131F35]/60 hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <span className="truncate block font-bold">{cat.titleAr}</span>
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 truncate block mt-0.5">
                    {cat.titleEn}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Sub-Specializations Chips/Pills (shown ONLY when clicking a main department with sub-departments) */}
          {expandedSubCategory &&
            !selectedVacancyId &&
            selectedCategory === expandedSubCategory &&
            activeSubOptions.length > 0 && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center gap-2 animate-in fade-in duration-200">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 me-1">
                  {isAr ? 'التخصص الفرعي:' : 'Specialization:'}
                </span>

                <button
                  type="button"
                  onClick={() => setSelectedSubSpecialization(null)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold border transition-all ${
                    selectedSubSpecialization === null
                      ? 'bg-[#0F2942] dark:bg-sky-500 text-white border-[#0F2942] dark:border-sky-500 shadow-2xs'
                      : 'bg-white dark:bg-[#0D1627] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#0F2942]/50 dark:hover:border-sky-400/50 hover:text-[#0F2942] dark:hover:text-white'
                  }`}
                >
                  {isAr ? 'عام / بدون تحديد' : 'General / Unspecified'}
                </button>

                {activeSubOptions.map(sub => {
                  const isSubSelected = selectedSubSpecialization === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setSelectedSubSpecialization(sub.id)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold border transition-all ${
                        isSubSelected
                          ? 'bg-[#0F2942] dark:bg-sky-500 text-white border-[#0F2942] dark:border-sky-500 shadow-2xs'
                          : 'bg-white dark:bg-[#0D1627] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#0F2942]/50 dark:hover:border-sky-400/50 hover:text-[#0F2942] dark:hover:text-white'
                      }`}
                    >
                      {isAr ? sub.titleAr : sub.titleEn || sub.titleAr}
                    </button>
                  );
                })}
              </div>
            )}

          {queuedCount > 0 && (
            <button
              type="button"
              onClick={() => void applyCurrentTargetToAllPending()}
              className="text-xs text-blue-600 dark:text-sky-400 font-semibold hover:underline flex items-center gap-1"
            >
              <ArrowRight className="w-3 h-3" />
              <span>
                {isAr
                  ? `تطبيق «${activeTargetDisplay}» على جميع الملفات بالانتظار (${queuedCount} ملف)`
                  : `Apply "${activeTargetDisplay}" to all queued files (${queuedCount})`}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Drag & Drop Upload Zone */}
      <div
        onDragOver={e => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={e => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files) {
            addFilesToQueue(e.dataTransfer.files);
          }
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-2xl p-8 sm:p-12 text-center cursor-pointer transition-all ${
          isDragging
            ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-500/15 scale-[0.99]'
            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111B2E] hover:border-[#0F2942] dark:hover:border-sky-400 hover:bg-slate-50/50 dark:hover:bg-[#131F35]'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,.docx,.doc,.png,.jpg,.jpeg,.webp,.txt"
          onChange={e => {
            if (e.target.files) {
              addFilesToQueue(e.target.files);
              e.target.value = '';
            }
          }}
          className="hidden"
        />

        <div className="w-16 h-16 rounded-2xl bg-sky-50 dark:bg-sky-500/15 text-[#0F2942] dark:text-sky-400 border border-sky-200/70 dark:border-sky-500/30 flex items-center justify-center mx-auto mb-4 shadow-xs">
          <UploadCloud className="w-8 h-8" />
        </div>

        <h3 className="text-base sm:text-lg font-bold text-slate-800 dark:text-white">
          {t.upload.dragDropTitle}
        </h3>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
          <span className="text-amber-800 dark:text-amber-300 font-semibold">
            {isAr
              ? `سيتم حفظ الملفات فوراً في Cloudflare R2 تحت: «${activeTargetDisplay}»`
              : `Files will be saved immediately to Cloudflare R2 under: "${activeTargetDisplay}"`}
          </span>
        </p>

        <div className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0F2942] dark:bg-sky-600 text-white text-xs sm:text-sm font-semibold shadow-xs hover:bg-[#173B5E] dark:hover:bg-sky-500 transition-colors">
          <FileText className="w-4 h-4 text-[#8CCCF0] dark:text-white" />
          <span>{t.upload.browseFiles}</span>
        </div>
      </div>

      {/* Processing Queue Table */}
      {queue.length > 0 && (
        <div className="almasa-card rounded-2xl p-6">
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-[#0F2942] dark:text-white tabular-nums">
                {t.upload.queueTitle} ({queue.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                {completedInQueueCount} مكتمل · {processingCount} جارٍ الاستخراج · {queuedCount} في
                الانتظار
                {duplicateCount > 0 ? ` · ${duplicateCount} مكرر بانتظار القرار` : ''}
                {failedCount > 0 ? ` · ${failedCount} فشل` : ''}
                {isSavingToCloud && savingToCloudCount > 0
                  ? ` · جارٍ حفظ ${savingToCloudCount} في Cloudflare R2`
                  : savedInCloudPendingCount > 0
                  ? ` · ${savedInCloudPendingCount} محفوظ في Cloudflare R2`
                  : ''}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isProcessingQueue || !hasActionableItems}
                onClick={() => void startBatchProcessing()}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0F2942] dark:bg-sky-600 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white text-xs sm:text-sm font-bold shadow-xs hover:bg-[#173B5E] dark:hover:bg-sky-500 transition-all whitespace-nowrap"
              >
                {isProcessingQueue ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-[#8CCCF0] dark:text-white" />
                    <span>
                      {isAr
                        ? 'جارٍ الاستخراج (ملف واحد تلو الآخر)...'
                        : 'Extracting (1 file at a time)...'}
                    </span>
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4 text-[#8CCCF0] dark:text-white" />
                    <span>{t.upload.processQueue}</span>
                  </>
                )}
              </button>

              {completedInQueueCount > 0 && (
                <button
                  type="button"
                  onClick={clearCompletedFromQueue}
                  className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
                >
                  {isAr ? 'إخفاء المكتملة' : 'Hide Completed'}
                </button>
              )}

              {unextractedInQueueCount > 0 && !isProcessingQueue && !isSavingToCloud && (
                confirmClearPending ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmClearPending(false);
                        void deleteAllPendingFromCloud();
                      }}
                      className="px-3 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 transition-colors whitespace-nowrap"
                    >
                      {isAr ? `تأكيد حذف (${unextractedInQueueCount})` : `Confirm Delete (${unextractedInQueueCount})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearPending(false)}
                      className="px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
                    >
                      {t.common.cancel}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClearPending(true)}
                    className="p-2 rounded-xl text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-colors"
                    title={isAr ? 'حذف الملفات غير المستخرجة من Cloudflare R2 وقاعدة البيانات' : 'Delete unextracted files from Cloudflare R2 and database'}
                  >
                    <Trash2 className="w-5 h-5" />
                  </button>
                )
              )}
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
            {queue.map(item => {
              const currentItemKey = item.targetJobId
                ? `vac_${item.targetJobId}`
                : `cat_${item.targetCategory || selectedCategory}`;
              const isDuplicate = item.status === 'duplicate_pending' && Boolean(item.duplicateInfo);
              const dup = item.duplicateInfo;
              const isHighConfDup = dup?.confidence === 'high';
              const savedName =
                item.status === 'completed'
                  ? item.extractedCandidate?.fullName || item.extractedCandidateName
                  : undefined;
              const savedJob =
                item.status === 'completed'
                  ? item.extractedCandidate?.appliedJobTitle || item.extractedAppliedJobTitle
                  : undefined;

              return (
                <div
                  key={item.id}
                  className="py-3.5 space-y-3"
                >
                  <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        item.status === 'completed'
                          ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : isDuplicate
                          ? isHighConfDup
                            ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400'
                            : 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400'
                          : item.status === 'failed'
                          ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400'
                          : item.status === 'processing'
                          ? 'bg-blue-50 dark:bg-sky-500/15 text-blue-600 dark:text-sky-400'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {item.status === 'completed' ? (
                        <CheckCircle2 className="w-5 h-5" />
                      ) : isDuplicate ? (
                        <AlertTriangle className="w-5 h-5" />
                      ) : item.status === 'failed' ? (
                        <AlertCircle className="w-5 h-5" />
                      ) : item.status === 'processing' ? (
                        <RefreshCw className="w-5 h-5 animate-spin" />
                      ) : (
                        <FileCode className="w-5 h-5" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 truncate max-w-xs sm:max-w-md">
                        {item.fileName}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400 mt-0.5 tabular-nums">
                        {item.fileSize > 0 && (
                          <>
                            <span>{(item.fileSize / 1024).toFixed(1)} KB</span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span className="uppercase">{item.mimeType.split('/').pop()}</span>
                        <span aria-hidden="true">·</span>
                        {item.cloudStatus === 'saving' ? (
                          <span className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 font-semibold">
                            <RefreshCw className="w-3 h-3 animate-spin" />
                            {isAr ? 'جارٍ الحفظ في Cloudflare R2...' : 'Saving to Cloudflare R2...'}
                          </span>
                        ) : item.cloudStatus === 'saved' ? (
                          <span className="inline-flex items-center gap-1 text-teal-600 dark:text-teal-400 font-semibold">
                            <Cloud className="w-3 h-3" />
                            {isAr ? 'محفوظ في Cloudflare R2' : 'Saved in Cloudflare R2'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-semibold">
                            <AlertCircle className="w-3 h-3" />
                            {isAr ? 'فشل الرفع إلى Cloudflare R2' : 'Cloudflare R2 upload failed'}
                          </span>
                        )}
                        {savedName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                              تم النقل لقاعدة المرشحين: {savedName}
                              {savedJob ? ` (${savedJob})` : ''}
                            </span>
                          </>
                        )}
                      </div>
                      {item.errorMessage && (
                        <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1 font-medium">
                          خطأ: {item.errorMessage}
                        </p>
                      )}
                      {!item.errorMessage && item.cloudErrorMessage && (
                        <div className="flex flex-wrap items-center gap-2 mt-1">
                          <p className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                            خطأ الرفع: {item.cloudErrorMessage}
                          </p>
                          {item.cloudStatus === 'save_failed' && (
                            <button
                              type="button"
                              onClick={() => retryCloudUpload(item.candidateId)}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-500/15 hover:bg-sky-100 dark:hover:bg-sky-500/25 px-2 py-0.5 rounded-md transition-colors"
                            >
                              <RefreshCw className="w-3 h-3" />
                              <span>{isAr ? 'إعادة الرفع إلى R2' : 'Retry R2 Upload'}</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Per-item Target Assignment Dropdown & Status */}
                  <div className="flex items-center gap-2 self-stretch md:self-auto justify-between md:justify-end">
                    {item.status === 'queued' && (
                      <div className="flex items-center gap-1.5">
                        <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          القسم:
                        </label>
                        <select
                          value={currentItemKey}
                          onChange={e => void updateItemTarget(item.id, e.target.value)}
                          className="text-xs p-1.5 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-[#131F35] text-slate-800 dark:text-slate-200 font-semibold focus:outline-none focus:ring-1 focus:ring-[#0F2942] dark:focus:ring-sky-400 max-w-[200px] truncate"
                        >
                          <optgroup label={isAr ? 'الأقسام الرئيسية' : 'Departments'}>
                            {allDepartments.map(cat => (
                              <option key={cat.id} value={`cat_${cat.id}`}>
                                {cat.titleAr}
                              </option>
                            ))}
                          </optgroup>
                          {activeCustomVacancies.length > 0 && (
                            <optgroup label={isAr ? 'الوظائف المضافة' : 'Custom Jobs'}>
                              {activeCustomVacancies.map(vac => (
                                <option key={vac.id} value={`vac_${vac.id}`}>
                                  {vac.jobTitle}
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </select>
                      </div>
                    )}

                    {item.status === 'queued' && (
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-md shrink-0">
                        في الانتظار
                      </span>
                    )}
                    {item.status === 'processing' && (
                      <span className="text-[11px] font-semibold text-blue-700 dark:text-sky-300 bg-blue-50 dark:bg-sky-500/15 px-2.5 py-1 rounded-md flex items-center gap-1.5 shrink-0">
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        جارٍ الاستخراج...
                      </span>
                    )}
                    {item.status === 'completed' && (
                      <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-1 rounded-md flex items-center gap-1 shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        تم بنجاح
                      </span>
                    )}
                    {isDuplicate && dup && (
                      <span
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-md flex items-center gap-1 shrink-0 ${
                          isHighConfDup
                            ? 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 border border-rose-200/80 dark:border-rose-500/30'
                            : 'text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15 border border-amber-200/80 dark:border-amber-500/30'
                        }`}
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        {getDuplicateReasonLabel(dup, isAr)}
                      </span>
                    )}
                    {item.status === 'failed' && (
                      <button
                        type="button"
                        onClick={() => void processQueueItem(item)}
                        disabled={isProcessingQueue}
                        className="text-[11px] font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 px-2.5 py-1 rounded-md flex items-center gap-1 shrink-0 disabled:opacity-50"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        إعادة المحاولة
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={item.status === 'processing' || item.isResolvingDuplicate}
                      onClick={() => void removeFromQueue(item.id)}
                      className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 shrink-0 disabled:opacity-30"
                      title={
                        item.status === 'completed'
                          ? isAr
                            ? 'إخفاء من القائمة (المرشح محفوظ بقاعدة البيانات)'
                            : 'Hide from queue (candidate stays saved)'
                          : isAr
                          ? 'حذف الملف غير المستخرج من Cloudflare R2'
                          : 'Delete unextracted file from Cloudflare R2'
                      }
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  </div>

                  {/* Inline Duplicate Decision Panel (0 auto-writes until user chooses) */}
                  {isDuplicate && dup && (
                    <div
                      className={`rounded-xl p-3.5 border flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                        isHighConfDup
                          ? 'bg-rose-50/70 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30'
                          : 'bg-amber-50/70 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                          <span
                            className={`font-bold ${
                              isHighConfDup
                                ? 'text-rose-800 dark:text-rose-200'
                                : 'text-amber-900 dark:text-amber-200'
                            }`}
                          >
                            {isAr
                              ? 'لم يتم الحفظ تلقائياً في Firestore — يتطابق مع:'
                              : 'Not auto-saved to Firestore — matches:'}
                          </span>
                          <span className="font-extrabold text-slate-900 dark:text-white">
                            {isAr
                              ? dup.matchedCandidateNameAr || dup.matchedCandidateName
                              : dup.matchedCandidateNameEn || dup.matchedCandidateName}
                          </span>
                          {dup.matchedCandidateNameAr &&
                            dup.matchedCandidateNameEn &&
                            dup.matchedCandidateNameAr !== dup.matchedCandidateNameEn && (
                              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                ({isAr ? dup.matchedCandidateNameEn : dup.matchedCandidateNameAr})
                              </span>
                            )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                          <span className="font-semibold text-[#0F2942] dark:text-sky-300">
                            {isAr ? 'القسم:' : 'Department:'}{' '}
                            {isAr ? dup.matchedDepartmentLabelAr : dup.matchedDepartmentLabelEn}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span>
                            {dup.source === 'database'
                              ? isAr
                                ? 'موجود في قاعدة المرشحين'
                                : 'Exists in database'
                              : isAr
                              ? 'موجود في نفس الدفعة الحالية'
                              : 'Exists in current batch'}
                          </span>
                          {dup.matchedPhone && (
                            <>
                              <span className="text-slate-400">·</span>
                              <span dir="ltr" className="font-mono">
                                {dup.matchedPhone}
                              </span>
                            </>
                          )}
                          {dup.matchedEmail && (
                            <>
                              <span className="text-slate-400">·</span>
                              <span dir="ltr" className="font-mono truncate max-w-[200px]">
                                {dup.matchedEmail}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={item.isResolvingDuplicate}
                          onClick={() => void ignoreDuplicateItem(item.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 transition-colors disabled:opacity-50"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>{isAr ? 'تجاهل / عدم الحفظ' : 'Ignore / Do Not Save'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={item.isResolvingDuplicate}
                          onClick={() => void updateExistingFromDuplicate(item.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-[#0F2942] hover:bg-[#173B5E] dark:bg-sky-600 dark:hover:bg-sky-500 text-white transition-colors disabled:opacity-50"
                        >
                          {item.isResolvingDuplicate ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <UserCheck className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {isAr ? 'تحديث بيانات المرشح الحالي' : 'Update Existing Candidate'}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={item.isResolvingDuplicate}
                          onClick={() => void saveDuplicateAsSeparate(item.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-amber-600 hover:bg-amber-700 text-white transition-colors disabled:opacity-50"
                        >
                          {item.isResolvingDuplicate ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <UserPlus className="w-3.5 h-3.5" />
                          )}
                          <span>{isAr ? 'حفظ كمرشح منفصل' : 'Save as Separate'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
