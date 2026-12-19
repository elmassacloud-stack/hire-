import React from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useRecruitment } from '../../context/RecruitmentContext';
import { useUpload } from '../../context/UploadContext';
import {
  FileText,
  CheckCircle2,
  Users,
  Briefcase,
  UserCheck,
  Trophy,
  ArrowRight,
  TrendingUp,
  Award,
  UploadCloud,
  RefreshCw,
  Zap,
  AlertCircle,
} from 'lucide-react';
import { Candidate, RecruitmentStatus } from '../../types';
import { StatCard } from '../common/StatCard';

interface DashboardViewProps {
  onNavigate: (tab: any) => void;
  onSelectCandidate: (candidate: Candidate) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigate,
  onSelectCandidate,
}) => {
  const { t, isRtl, language } = useLanguage();
  const { candidates, vacancies, getMatchScoreForCandidate } = useRecruitment();
  const {
    queue,
    isSavingToCloud,
    isProcessingQueue,
    savingToCloudCount,
    savedInCloudPendingCount,
    queuedCount,
    processingCount,
    completedInQueueCount,
    failedCount,
    unextractedInQueueCount,
    currentlyProcessingItems,
    startBatchProcessing,
    retryFailedItems,
  } = useUpload();
  const isAr = language === 'ar';

  const totalCandidates = candidates.length;
  const completedExtractions = candidates.filter(c => c.extractionStatus === 'completed').length;
  const totalUploadedCVs = totalCandidates + unextractedInQueueCount;
  const extractionDenominator = Math.max(totalUploadedCVs, totalCandidates);
  const extractionRate =
    extractionDenominator > 0
      ? Math.round((completedExtractions / extractionDenominator) * 100)
      : 0;

  const uploadedBreakdownParts: string[] = [];
  if (savingToCloudCount > 0) {
    uploadedBreakdownParts.push(
      isAr ? `جارٍ حفظ ${savingToCloudCount}` : `Saving ${savingToCloudCount}`
    );
  }
  if (processingCount > 0) {
    uploadedBreakdownParts.push(
      isAr ? `جارٍ استخراج ${processingCount}` : `${processingCount} extracting`
    );
  }
  if (queuedCount > 0) {
    uploadedBreakdownParts.push(isAr ? `${queuedCount} بالانتظار` : `${queuedCount} queued`);
  }
  if (failedCount > 0) {
    uploadedBreakdownParts.push(isAr ? `${failedCount} فشل` : `${failedCount} failed`);
  }

  const uploadedSubtitle =
    uploadedBreakdownParts.length > 0
      ? uploadedBreakdownParts.join(' · ')
      : isAr
      ? 'إجمالي الملفات المحفوظة في Cloudflare R2'
      : 'Total CVs saved in Cloudflare R2';

  const countByStatus: Record<RecruitmentStatus, number> = {
    'New Application': candidates.filter(c => c.recruitmentStatus === 'New Application').length,
    'Under Review': candidates.filter(c => c.recruitmentStatus === 'Under Review').length,
    'Shortlisted': candidates.filter(c => c.recruitmentStatus === 'Shortlisted').length,
    'Interview Scheduled': candidates.filter(c => c.recruitmentStatus === 'Interview Scheduled').length,
    'Interviewed': candidates.filter(c => c.recruitmentStatus === 'Interviewed').length,
    'Offer Sent': candidates.filter(c => c.recruitmentStatus === 'Offer Sent').length,
    'Hired': candidates.filter(c => c.recruitmentStatus === 'Hired').length,
    'Rejected': candidates.filter(c => c.recruitmentStatus === 'Rejected').length,
  };

  const pipelineStages = [
    {
      label: t.pipeline.stages['New Application'],
      count: countByStatus['New Application'],
      dot: 'bg-blue-500',
      surface:
        'bg-slate-50/90 dark:bg-[#152238] border-slate-200/90 dark:border-slate-700/80 hover:border-blue-300 dark:hover:border-blue-500/50',
      valueColor: 'text-blue-700 dark:text-blue-300',
    },
    {
      label: t.pipeline.stages['Under Review'],
      count: countByStatus['Under Review'],
      dot: 'bg-amber-500',
      surface:
        'bg-slate-50/90 dark:bg-[#152238] border-slate-200/90 dark:border-slate-700/80 hover:border-amber-300 dark:hover:border-amber-500/50',
      valueColor: 'text-amber-700 dark:text-amber-300',
    },
    {
      label: t.pipeline.stages['Shortlisted'],
      count: countByStatus['Shortlisted'],
      dot: 'bg-purple-500',
      surface:
        'bg-slate-50/90 dark:bg-[#152238] border-slate-200/90 dark:border-slate-700/80 hover:border-purple-300 dark:hover:border-purple-500/50',
      valueColor: 'text-purple-700 dark:text-purple-300',
    },
    {
      label: t.pipeline.stages['Interview Scheduled'],
      count: countByStatus['Interview Scheduled'],
      dot: 'bg-cyan-500',
      surface:
        'bg-slate-50/90 dark:bg-[#152238] border-slate-200/90 dark:border-slate-700/80 hover:border-cyan-300 dark:hover:border-cyan-500/50',
      valueColor: 'text-cyan-700 dark:text-cyan-300',
    },
    {
      label: t.pipeline.stages['Interviewed'],
      count: countByStatus['Interviewed'],
      dot: 'bg-indigo-500',
      surface:
        'bg-slate-50/90 dark:bg-[#152238] border-slate-200/90 dark:border-slate-700/80 hover:border-indigo-300 dark:hover:border-indigo-500/50',
      valueColor: 'text-indigo-700 dark:text-indigo-300',
    },
    {
      label: t.pipeline.stages['Offer Sent'],
      count: countByStatus['Offer Sent'],
      dot: 'bg-teal-500',
      surface:
        'bg-slate-50/90 dark:bg-[#152238] border-slate-200/90 dark:border-slate-700/80 hover:border-teal-300 dark:hover:border-teal-500/50',
      valueColor: 'text-teal-700 dark:text-teal-300',
    },
    {
      label: t.pipeline.stages['Hired'],
      count: countByStatus['Hired'],
      dot: 'bg-emerald-500',
      surface:
        'bg-slate-50/90 dark:bg-[#152238] border-slate-200/90 dark:border-slate-700/80 hover:border-emerald-300 dark:hover:border-emerald-500/50',
      valueColor: 'text-emerald-700 dark:text-emerald-300',
    },
    {
      label: t.pipeline.stages['Rejected'],
      count: countByStatus['Rejected'],
      dot: 'bg-rose-500',
      surface:
        'bg-slate-50/90 dark:bg-[#152238] border-slate-200/90 dark:border-slate-700/80 hover:border-rose-300 dark:hover:border-rose-500/50',
      valueColor: 'text-rose-700 dark:text-rose-300',
    },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Executive KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4">
        <StatCard
          tone="teal"
          icon={UploadCloud}
          label={t.dashboard.uploadedCVs}
          value={totalUploadedCVs}
          valueSuffix={
            isSavingToCloud ? (
              <span className="inline-flex items-center gap-1 text-teal-100 tabular-nums">
                <RefreshCw className="w-3 h-3 animate-spin" />
                {isAr ? 'جارٍ الحفظ' : 'Saving'}
              </span>
            ) : isProcessingQueue ? (
              <span className="inline-flex items-center gap-1 text-teal-100 tabular-nums">
                <RefreshCw className="w-3 h-3 animate-spin" />
                {isAr ? 'جارٍ الاستخراج' : 'Extracting'}
              </span>
            ) : unextractedInQueueCount > 0 ? (
              <span className="text-teal-100/90 tabular-nums">
                {isAr ? `(+${unextractedInQueueCount} بالانتظار)` : `(+${unextractedInQueueCount} pending)`}
              </span>
            ) : undefined
          }
          progressPercent={unextractedInQueueCount > 0 ? extractionRate : undefined}
          subtitle={uploadedSubtitle}
          onClick={() => onNavigate('upload')}
        />
        <StatCard
          tone="navy"
          icon={Users}
          label={t.dashboard.totalCandidates}
          value={totalCandidates}
          subtitle={isAr ? 'إجمالي السير الذاتية المسجلة' : 'Total registered profiles'}
          onClick={() => onNavigate('candidates')}
        />
        <StatCard
          tone="emerald"
          icon={CheckCircle2}
          label={t.dashboard.successfulCVs}
          value={completedExtractions}
          valueSuffix={
            <span className="text-emerald-100 bg-white/15 ring-1 ring-white/20 px-1.5 py-0.5 rounded-md tabular-nums">
              {extractionRate}%
            </span>
          }
          progressPercent={extractionRate}
          subtitle={
            unextractedInQueueCount > 0
              ? isAr
                ? `${completedExtractions} من ${totalUploadedCVs} سيرة محمّلة`
                : `${completedExtractions} of ${totalUploadedCVs} uploaded`
              : isAr
              ? 'تحليل آلي مكتمل'
              : 'AI extraction verified'
          }
          onClick={() => onNavigate('candidates')}
        />
        <StatCard
          tone="sky"
          icon={Briefcase}
          label={t.dashboard.activeVacancies}
          value={vacancies.length}
          subtitle={isAr ? 'الوظائف الهندسية والإدارية' : 'Open engineering roles'}
          onClick={() => onNavigate('vacancies')}
        />
        <StatCard
          tone="indigo"
          icon={UserCheck}
          label={t.dashboard.shortlisted}
          value={countByStatus['Shortlisted']}
          subtitle={isAr ? 'القائمة المختصرة للمقابلات' : 'Top tier shortlist'}
          onClick={() => onNavigate('pipeline')}
        />
        <StatCard
          tone="amber"
          icon={Trophy}
          label={t.dashboard.hired}
          value={countByStatus['Hired']}
          subtitle={isAr ? 'تم التعيين والانضمام' : 'Onboarded hires'}
          onClick={() => onNavigate('pipeline')}
        />
      </div>

      {/* Live Upload & Background Extraction Status Strip */}
      {(unextractedInQueueCount > 0 || isProcessingQueue || isSavingToCloud) && (
        <div className="almasa-card rounded-2xl p-4 sm:p-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  isProcessingQueue || isSavingToCloud
                    ? 'bg-teal-50 dark:bg-teal-500/15 text-teal-700 dark:text-teal-300 ring-1 ring-teal-200/80 dark:ring-teal-500/30'
                    : failedCount > 0 && queuedCount === 0
                    ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 ring-1 ring-rose-200/80 dark:ring-rose-500/30'
                    : 'bg-sky-50 dark:bg-sky-500/15 text-[#173B5E] dark:text-sky-300 ring-1 ring-sky-200/80 dark:ring-sky-500/30'
                }`}
              >
                {isProcessingQueue || isSavingToCloud ? (
                  <RefreshCw className="w-5 h-5 animate-spin" />
                ) : failedCount > 0 && queuedCount === 0 ? (
                  <AlertCircle className="w-5 h-5" />
                ) : (
                  <UploadCloud className="w-5 h-5" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <h2 className="font-extrabold text-sm sm:text-base text-[#0F2942] dark:text-white tracking-tight">
                  {isProcessingQueue
                    ? isAr
                      ? 'جارٍ استخراج السير الذاتية في الخلفية (ملف واحد تلو الآخر)'
                      : 'Extracting uploaded CVs in background (1 file at a time)'
                    : isSavingToCloud
                    ? isAr
                      ? `جارٍ حفظ السير الذاتية في Cloudflare R2 (${savedInCloudPendingCount}/${unextractedInQueueCount})`
                      : `Saving uploaded CVs to Cloudflare R2 (${savedInCloudPendingCount}/${unextractedInQueueCount})`
                    : isAr
                    ? 'سير ذاتية محفوظة في Cloudflare R2 بانتظار استكمال الاستخراج'
                    : 'Uploaded CVs saved in Cloudflare R2 awaiting extraction'}
                </h2>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                  <span>
                    {isAr ? `إجمالي القائمة: ${queue.length}` : `Queue total: ${queue.length}`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                    {isAr ? `مكتمل: ${completedInQueueCount}` : `Completed: ${completedInQueueCount}`}
                  </span>
                  {queuedCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-sky-700 dark:text-sky-300 font-semibold">
                        {isAr ? `بالانتظار: ${queuedCount}` : `Queued: ${queuedCount}`}
                      </span>
                    </>
                  )}
                  {failedCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-rose-600 dark:text-rose-400 font-semibold">
                        {isAr ? `فشل: ${failedCount}` : `Failed: ${failedCount}`}
                      </span>
                    </>
                  )}
                </div>
                {currentlyProcessingItems.length > 0 && (
                  <p className="text-xs text-teal-700 dark:text-teal-300 font-semibold mt-1.5 truncate">
                    {isAr ? 'جاري استخراج: ' : 'Processing: '}
                    {currentlyProcessingItems.map(item => item.fileName).join(' · ')}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {queuedCount > 0 && !isProcessingQueue && (
                <button
                  type="button"
                  onClick={() => void startBatchProcessing()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F2942] dark:bg-teal-600 hover:bg-[#173B5E] dark:hover:bg-teal-500 text-white text-xs font-bold transition-colors whitespace-nowrap"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>{isAr ? 'بدء الاستخراج الآن' : 'Start Extraction'}</span>
                </button>
              )}
              {failedCount > 0 && !isProcessingQueue && (
                <button
                  type="button"
                  onClick={() => void retryFailedItems()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 text-xs font-bold transition-colors whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{isAr ? 'إعادة محاولة الفاشلة' : 'Retry Failed'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('upload')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-[#0F2942] dark:text-sky-300 text-xs font-bold transition-colors whitespace-nowrap"
              >
                <span>{isAr ? 'فتح مركز الرفع' : 'Open Upload Center'}</span>
                <ArrowRight className={`w-3.5 h-3.5 ${isRtl ? 'rotate-180' : ''}`} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pipeline Breakdown Card */}
      <div className="almasa-card rounded-2xl p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-[#173B5E] dark:text-sky-300 ring-1 ring-sky-200/70 dark:ring-sky-500/30 flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-extrabold text-base text-[#0F2942] dark:text-white tracking-tight">
                {t.dashboard.pipelineOverview}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isAr ? 'توزيع المرشحين عبر جميع مراحل التوظيف' : 'Candidate distribution across recruitment stages'}
              </p>
            </div>
          </div>

          <button
            onClick={() => onNavigate('pipeline')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-[#0F2942] dark:text-sky-300 text-xs font-bold transition-colors"
          >
            <span>{t.nav.pipeline}</span>
            <ArrowRight className={`w-3.5 h-3.5 ${isRtl ? 'rotate-180' : ''}`} />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {pipelineStages.map(stage => (
            <button
              type="button"
              key={stage.label}
              onClick={() => onNavigate('pipeline')}
              className={`text-start p-3.5 rounded-xl border transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm ${stage.surface}`}
            >
              <div className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full shrink-0 ${stage.dot}`} />
                <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300 truncate">
                  {stage.label}
                </p>
              </div>
              <p className={`text-2xl font-extrabold mt-2 tabular-nums leading-none ${stage.valueColor}`}>
                {stage.count}
              </p>
            </button>
          ))}
        </div>
      </div>

      {/* Recent Candidate Submissions Table Card */}
      <div className="almasa-card rounded-2xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#173B5E] dark:text-sky-300 ring-1 ring-slate-200/80 dark:ring-slate-700 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-extrabold text-base text-[#0F2942] dark:text-white tracking-tight">
                {t.dashboard.recentCandidates}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isAr ? 'أحدث الملفات المضافة إلى قاعدة البيانات' : 'Latest candidate profiles added to the system'}
              </p>
            </div>
          </div>

          <button
            onClick={() => onNavigate('candidates')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-[#0F2942] dark:text-sky-300 text-xs font-bold transition-colors"
          >
            <span>{t.candidates.title}</span>
            <ArrowRight className={`w-3.5 h-3.5 ${isRtl ? 'rotate-180' : ''}`} />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left rtl:text-right border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/90 dark:bg-[#0D1626] border-b border-slate-200/80 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider text-[11px]">
                <th className="py-3.5 px-5">{t.candidates.table.name}</th>
                <th className="py-3.5 px-4">{t.candidates.table.appliedJob}</th>
                <th className="py-3.5 px-4">{t.candidates.table.totalExp}</th>
                <th className="py-3.5 px-4">{t.candidates.table.score}</th>
                <th className="py-3.5 px-4">{t.candidates.table.status}</th>
                <th className="py-3.5 px-5 text-right rtl:text-left">{t.candidates.table.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {candidates.slice(0, 5).map(c => {
                const score = getMatchScoreForCandidate(c.id) ?? c.extractionConfidence;
                return (
                  <tr
                    key={c.id}
                    className="hover:bg-slate-50/90 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-5">
                      <div className="font-bold text-slate-900 dark:text-white">{c.fullName}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                        {c.email || c.phone}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-800 dark:text-slate-200">
                        {c.appliedJobTitle || c.currentJobTitle || 'General'}
                      </div>
                      <div className="text-[10px] text-slate-400 dark:text-slate-500">
                        {c.currentCompany || 'N/A'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                      {c.totalExperienceYears !== null
                        ? `${c.totalExperienceYears} ${t.candidates.years}`
                        : '—'}
                    </td>
                    <td className="py-3.5 px-4">
                      {score !== null ? (
                        <span
                          className={`inline-flex items-center gap-1 font-bold px-2.5 py-0.5 rounded-lg text-[11px] tabular-nums border ${
                            score >= 85
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                              : score >= 70
                              ? 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30'
                              : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                          }`}
                        >
                          <Award className="w-3 h-3" />
                          {score}%
                        </span>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-600">—</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border ${
                          c.recruitmentStatus === 'Hired'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                            : c.recruitmentStatus === 'Offer Sent'
                            ? 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30'
                            : c.recruitmentStatus === 'Interview Scheduled'
                            ? 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/30'
                            : c.recruitmentStatus === 'Shortlisted'
                            ? 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30'
                            : c.recruitmentStatus === 'Rejected'
                            ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30'
                            : 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {t.pipeline.stages[c.recruitmentStatus] || c.recruitmentStatus}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-right rtl:text-left">
                      <button
                        onClick={() => onSelectCandidate(c)}
                        className="px-3 py-1.5 rounded-lg bg-[#0F2942] dark:bg-sky-500/20 text-white dark:text-sky-200 border border-transparent dark:border-sky-400/30 hover:bg-[#173B5E] dark:hover:bg-sky-500/30 transition-colors text-[11px] font-bold"
                      >
                        {t.candidates.viewProfile}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
