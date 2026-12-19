import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useRecruitment } from '../../context/RecruitmentContext';
import { useAuth } from '../../context/AuthContext';
import {
  Kanban,
  Table,
  Calendar,
  Star,
  ClipboardList,
  FileDown,
  Loader2,
  BarChart3,
} from 'lucide-react';
import { Candidate, RecruitmentStatus } from '../../types';
import { getInterviewerRatingGradeAr } from '../../services/excelService';
import {
  downloadPipelineReportPdf,
  downloadInterviewGuidePdf,
  downloadInterviewAnalysisPdf,
} from '../../services/pdfService';

interface PipelineViewProps {
  onSelectCandidate: (candidate: Candidate) => void;
  onOpenInterviewQuestions?: (candidate: Candidate) => void;
}

export const PipelineView: React.FC<PipelineViewProps> = ({
  onSelectCandidate,
  onOpenInterviewQuestions,
}) => {
  const { t, isRtl, language } = useLanguage();
  const { candidates, updateCandidateStatus, getMatchScoreForCandidate } = useRecruitment();
  const { canEditCandidates } = useAuth();

  const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban');
  const [pipelineNotice, setPipelineNotice] = useState<string | null>(null);
  const [isExportingPipelinePdf, setIsExportingPipelinePdf] = useState(false);
  const [exportingGuideCandId, setExportingGuideCandId] = useState<string | null>(null);
  const [exportingAnalysisCandId, setExportingAnalysisCandId] = useState<string | null>(null);
  const [selectedCandidateForInterview, setSelectedCandidateForInterview] = useState<Candidate | null>(null);
  const [interviewDateInput, setInterviewDateInput] = useState<string>('');
  const [interviewerInput, setInterviewerInput] = useState<string>('');
  const [feedbackInput, setFeedbackInput] = useState<string>('');
  const [ratingInput, setRatingInput] = useState<number | null>(null);
  const [recommendationInput, setRecommendationInput] =
    useState<Candidate['interviewerRecommendation']>(null);

  const stages: { key: RecruitmentStatus; title: string; dot: string; accentBar: string }[] = [
    { key: 'New Application', title: t.pipeline.stages['New Application'], dot: 'bg-blue-500', accentBar: 'bg-blue-500' },
    { key: 'Under Review', title: t.pipeline.stages['Under Review'], dot: 'bg-amber-500', accentBar: 'bg-amber-500' },
    { key: 'Shortlisted', title: t.pipeline.stages['Shortlisted'], dot: 'bg-purple-500', accentBar: 'bg-purple-500' },
    { key: 'Interview Scheduled', title: t.pipeline.stages['Interview Scheduled'], dot: 'bg-cyan-500', accentBar: 'bg-cyan-500' },
    { key: 'Interviewed', title: t.pipeline.stages['Interviewed'], dot: 'bg-indigo-500', accentBar: 'bg-indigo-500' },
    { key: 'Offer Sent', title: t.pipeline.stages['Offer Sent'], dot: 'bg-teal-500', accentBar: 'bg-teal-500' },
    { key: 'Hired', title: t.pipeline.stages['Hired'], dot: 'bg-emerald-500', accentBar: 'bg-emerald-500' },
    { key: 'Rejected', title: t.pipeline.stages['Rejected'], dot: 'bg-rose-500', accentBar: 'bg-rose-500' },
  ];

  const handleMoveStage = async (candidateId: string, nextStatus: RecruitmentStatus) => {
    if (!canEditCandidates) {
      setPipelineNotice(t.auth.unauthorized);
      setTimeout(() => setPipelineNotice(null), 3500);
      return;
    }
    await updateCandidateStatus(candidateId, nextStatus);
  };

  const handleExportPipelinePdf = async () => {
    if (candidates.length === 0) return;
    setIsExportingPipelinePdf(true);
    try {
      const scoreMap: Record<string, number | null> = {};
      candidates.forEach(c => {
        scoreMap[c.id] = getMatchScoreForCandidate(c.id);
      });
      await downloadPipelineReportPdf(candidates, scoreMap, language);
      setPipelineNotice(
        isRtl
          ? `تم إصدار وتحميل تقرير مراحل التوظيف (PDF) لعدد ${candidates.length} مرشح.`
          : `Pipeline PDF report exported for ${candidates.length} candidates.`
      );
      setTimeout(() => setPipelineNotice(null), 4000);
    } catch (err) {
      console.error('Failed to export pipeline PDF:', err);
      setPipelineNotice(
        isRtl ? 'تعذر إصدار ملف PDF لمراحل التوظيف.' : 'Failed to export Pipeline PDF.'
      );
      setTimeout(() => setPipelineNotice(null), 4000);
    } finally {
      setIsExportingPipelinePdf(false);
    }
  };

  const handleQuickDownloadInterviewGuidePdf = async (cand: Candidate) => {
    if (!cand.interviewQuestionsGuide || cand.interviewQuestionsGuide.questions.length === 0) return;
    setExportingGuideCandId(cand.id);
    try {
      await downloadInterviewGuidePdf(cand, cand.interviewQuestionsGuide, language);
      setPipelineNotice(
        isRtl
          ? `تم تحميل دليل أسئلة المقابلة (PDF) للمرشح ${cand.fullName}.`
          : `Downloaded Interview Guide PDF for ${cand.fullName}.`
      );
      setTimeout(() => setPipelineNotice(null), 4000);
    } catch (err) {
      console.error('Failed to export interview guide PDF:', err);
    } finally {
      setExportingGuideCandId(null);
    }
  };

  const handleQuickDownloadInterviewAnalysisPdf = async (cand: Candidate) => {
    if (!cand.interviewQuestionsGuide || cand.interviewQuestionsGuide.questions.length === 0) return;
    setExportingAnalysisCandId(cand.id);
    try {
      await downloadInterviewAnalysisPdf(cand, cand.interviewQuestionsGuide, language);
      setPipelineNotice(
        isRtl
          ? `تم تحميل تقرير تحليل أسئلة المقابلة (PDF) للمرشح ${cand.fullName}.`
          : `Downloaded Interview Analysis PDF for ${cand.fullName}.`
      );
      setTimeout(() => setPipelineNotice(null), 4000);
    } catch (err) {
      console.error('Failed to export interview analysis PDF:', err);
    } finally {
      setExportingAnalysisCandId(null);
    }
  };

  const handleSaveInterviewSchedule = async () => {
    if (!selectedCandidateForInterview) return;
    await updateCandidateStatus(
      selectedCandidateForInterview.id,
      'Interview Scheduled',
      undefined,
      {
        date: interviewDateInput,
        interviewer: interviewerInput,
        feedback: feedbackInput,
        rating: ratingInput,
        recommendation: recommendationInput,
      }
    );
    setSelectedCandidateForInterview(null);
    setRatingInput(null);
    setRecommendationInput(null);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Top Header & View Toggle */}
      <div className="almasa-card rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F2942] dark:text-white tracking-tight">
            {t.pipeline.title}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {t.pipeline.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={isExportingPipelinePdf || candidates.length === 0}
            onClick={handleExportPipelinePdf}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs transition-colors"
          >
            {isExportingPipelinePdf ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileDown className="w-3.5 h-3.5" />
            )}
            <span>{isRtl ? 'تصدير التقرير PDF' : 'Export Pipeline PDF'}</span>
          </button>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700">
            <button
              onClick={() => setViewMode('kanban')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'kanban'
                  ? 'bg-[#0F2942] dark:bg-sky-500/25 text-white dark:text-sky-200 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Kanban className="w-3.5 h-3.5" />
              <span>{t.pipeline.viewKanban}</span>
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'table'
                  ? 'bg-[#0F2942] dark:bg-sky-500/25 text-white dark:text-sky-200 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Table className="w-3.5 h-3.5" />
              <span>{t.pipeline.viewTable}</span>
            </button>
          </div>
        </div>
      </div>

      {pipelineNotice && (
        <div className="px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-bold">
          {pipelineNotice}
        </div>
      )}

      {/* Kanban Board View */}
      {viewMode === 'kanban' ? (
        <div className="overflow-x-auto pb-4">
          <div className="flex gap-4 min-w-[1400px]">
            {stages.map((stage, idx) => {
              const stageCandidates = candidates.filter(c => c.recruitmentStatus === stage.key);

              return (
                <div
                  key={stage.key}
                  className="w-72 bg-slate-100/85 dark:bg-[#0D1627] rounded-2xl border border-slate-200/90 dark:border-slate-800 flex flex-col h-[calc(100vh-230px)] overflow-hidden"
                >
                  {/* Stage Top Hairline */}
                  <div className={`h-[3px] w-full ${stage.accentBar}`} />

                  {/* Column Header */}
                  <div className="flex items-center justify-between px-3.5 py-3 border-b border-slate-200/80 dark:border-slate-800">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${stage.dot}`} />
                      <span className="font-bold text-xs text-slate-800 dark:text-slate-100 truncate">
                        {stage.title}
                      </span>
                    </div>
                    <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-lg bg-white dark:bg-slate-800 text-[#0F2942] dark:text-sky-300 border border-slate-200/80 dark:border-slate-700 tabular-nums shrink-0">
                      {stageCandidates.length}
                    </span>
                  </div>

                  {/* Cards Container */}
                  <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                    {stageCandidates.map(cand => {
                      const score = getMatchScoreForCandidate(cand.id) ?? cand.extractionConfidence;

                      return (
                        <div
                          key={cand.id}
                          className="bg-white dark:bg-[#131F35] rounded-xl p-3.5 border border-slate-200/90 dark:border-slate-700/80 shadow-xs hover:border-[#173B5E]/45 dark:hover:border-sky-400/45 hover:shadow-md transition-all space-y-2.5 group"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              onClick={() => onSelectCandidate(cand)}
                              className="text-left rtl:text-right font-bold text-xs text-slate-900 dark:text-white hover:text-sky-700 dark:hover:text-sky-300 hover:underline line-clamp-1"
                            >
                              {cand.fullName}
                            </button>
                            {score !== null && (
                              <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-200/80 dark:border-sky-500/30 tabular-nums shrink-0">
                                {score}%
                              </span>
                            )}
                          </div>

                          <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                            {cand.appliedJobTitle || cand.currentJobTitle || 'Engineering Applicant'}
                          </div>

                          <div className="flex items-center justify-between text-[10px] text-slate-400 dark:text-slate-500 pt-1.5 border-t border-slate-100 dark:border-slate-800">
                            <span className="tabular-nums font-medium">
                              {cand.totalExperienceYears !== null ? `${cand.totalExperienceYears} yrs exp` : ''}
                            </span>
                            {typeof cand.interviewerRating === 'number' ? (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 font-bold tabular-nums">
                                <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-500" />
                                {cand.interviewerRating}%
                              </span>
                            ) : (
                              <span className="truncate max-w-[110px]">{cand.currentLocation?.split(',')[0] || ''}</span>
                            )}
                          </div>

                          {/* Quick Interview Questions Shortcut on Interview-Ready Stages */}
                          {(stage.key === 'Shortlisted' ||
                            stage.key === 'Interview Scheduled' ||
                            stage.key === 'Interviewed' ||
                            (cand.interviewQuestionsGuide?.questions?.length ?? 0) > 0) && (
                            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenInterviewQuestions
                                    ? onOpenInterviewQuestions(cand)
                                    : onSelectCandidate(cand)
                                }
                                className={`flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-[10px] font-bold transition-colors border ${
                                  (cand.interviewQuestionsGuide?.questions?.length ?? 0) > 0
                                    ? 'bg-[#0F2942] dark:bg-sky-500/20 text-white dark:text-sky-200 border-[#0F2942] dark:border-sky-400/40 hover:bg-[#173B5E] dark:hover:bg-sky-500/30'
                                    : 'bg-sky-50 dark:bg-sky-500/10 text-[#173B5E] dark:text-sky-300 border-sky-200 dark:border-sky-500/30 hover:bg-sky-100 dark:hover:bg-sky-500/20'
                                }`}
                                title={
                                  isRtl
                                    ? 'تجهيز أو عرض أسئلة المقابلة الشخصية من السيرة الذاتية'
                                    : 'Prepare or view CV-based interview questions'
                                }
                              >
                                <ClipboardList className="w-3 h-3 shrink-0" />
                                <span>{isRtl ? 'أسئلة المقابلة' : 'Interview Qs'}</span>
                                {(cand.interviewQuestionsGuide?.questions?.length ?? 0) > 0 && (
                                  <span className="px-1.5 py-0.2 rounded-md bg-[#8CCCF0] text-[#0F2942] text-[9px] font-extrabold tabular-nums">
                                    {cand.interviewQuestionsGuide!.questions.length}
                                  </span>
                                )}
                              </button>

                              {(cand.interviewQuestionsGuide?.questions?.length ?? 0) > 0 && (
                                <>
                                  <button
                                    type="button"
                                    disabled={exportingAnalysisCandId === cand.id}
                                    onClick={() => handleQuickDownloadInterviewAnalysisPdf(cand)}
                                    className="inline-flex items-center justify-center p-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white shrink-0 transition-colors"
                                    title={
                                      isRtl
                                        ? 'تحميل تقرير تحليل أسئلة المقابلة PDF'
                                        : 'Download Interview Questions Analysis PDF'
                                    }
                                  >
                                    {exportingAnalysisCandId === cand.id ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <BarChart3 className="w-3 h-3" />
                                    )}
                                  </button>

                                  <button
                                    type="button"
                                    disabled={exportingGuideCandId === cand.id}
                                    onClick={() => handleQuickDownloadInterviewGuidePdf(cand)}
                                    className="inline-flex items-center justify-center p-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white shrink-0 transition-colors"
                                    title={
                                      isRtl
                                        ? 'تحميل دليل أسئلة المقابلة PDF'
                                        : 'Download Interview Guide PDF'
                                    }
                                  >
                                    {exportingGuideCandId === cand.id ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <FileDown className="w-3 h-3" />
                                    )}
                                  </button>
                                </>
                              )}

                              {canEditCandidates && stage.key === 'Shortlisted' && (
                                <button
                                  type="button"
                                  onClick={() => setSelectedCandidateForInterview(cand)}
                                  className="text-[10px] font-bold text-cyan-800 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-500/30 px-2 py-1.5 rounded-lg hover:bg-cyan-100 dark:hover:bg-cyan-500/25 shrink-0"
                                >
                                  {isRtl ? 'جدولة' : 'Schedule'}
                                </button>
                              )}
                            </div>
                          )}

                          {/* Quick stage transition buttons */}
                          {canEditCandidates && (
                            <div className="pt-2 flex items-center justify-between border-t border-slate-100 dark:border-slate-800">
                              {idx > 0 ? (
                                <button
                                  onClick={() => handleMoveStage(cand.id, stages[idx - 1].key)}
                                  className="text-[10px] font-bold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white px-1.5 py-0.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
                                  title={`Move to ${stages[idx - 1].title}`}
                                >
                                  {isRtl ? '→' : '←'}
                                </button>
                              ) : (
                                <span />
                              )}

                              {cand.interviewDate && stage.key === 'Interview Scheduled' ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-cyan-700 dark:text-cyan-300 tabular-nums">
                                  <Calendar className="w-3 h-3" />
                                  {new Date(cand.interviewDate).toLocaleDateString()}
                                </span>
                              ) : (
                                <span />
                              )}

                              {idx < stages.length - 1 ? (
                                <button
                                  onClick={() => handleMoveStage(cand.id, stages[idx + 1].key)}
                                  className="text-[10px] font-bold text-sky-600 dark:text-sky-400 hover:text-sky-800 dark:hover:text-sky-200 px-1.5 py-0.5 rounded-md hover:bg-sky-50 dark:hover:bg-sky-500/15"
                                  title={`Move to ${stages[idx + 1].title}`}
                                >
                                  {isRtl ? '←' : '→'}
                                </button>
                              ) : (
                                <span />
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Pipeline Table View */
        <div className="almasa-card rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left rtl:text-right border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-[#0D1626] border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-bold uppercase text-[11px]">
                  <th className="py-3.5 px-4">{t.candidates.table.name}</th>
                  <th className="py-3.5 px-4">{t.candidates.table.appliedJob}</th>
                  <th className="py-3.5 px-4">{t.candidates.table.status}</th>
                  <th className="py-3.5 px-4">{t.pipeline.interviewDate}</th>
                  <th className="py-3.5 px-4">{t.pipeline.interviewer}</th>
                  <th className="py-3.5 px-4">{t.pipeline.interviewerRating}</th>
                  <th className="py-3.5 px-4 text-right rtl:text-left">{t.candidates.table.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {candidates.map(cand => (
                  <tr key={cand.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3.5 px-4 font-bold text-slate-900 dark:text-white">
                      <button
                        onClick={() => onSelectCandidate(cand)}
                        className="hover:underline hover:text-sky-600 dark:hover:text-sky-300"
                      >
                        {cand.fullName}
                      </button>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300">
                      {cand.appliedJobTitle || 'General'}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-sky-50 dark:bg-sky-500/15 text-sky-800 dark:text-sky-300 border border-sky-200/80 dark:border-sky-500/30">
                        {t.pipeline.stages[cand.recruitmentStatus] || cand.recruitmentStatus}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400 tabular-nums">
                      {cand.interviewDate ? new Date(cand.interviewDate).toLocaleDateString() : '—'}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">
                      {cand.interviewerName || '—'}
                    </td>
                    <td className="py-3.5 px-4">
                      {typeof cand.interviewerRating === 'number' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 font-bold text-[11px] tabular-nums">
                          <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                          <span>{cand.interviewerRating}%</span>
                          {isRtl && (
                            <span className="text-[10px] text-amber-700 dark:text-amber-300/90">
                              ({getInterviewerRatingGradeAr(cand.interviewerRating)})
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-600">—</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right rtl:text-left">
                      <div className="inline-flex items-center gap-2 justify-end">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenInterviewQuestions
                              ? onOpenInterviewQuestions(cand)
                              : onSelectCandidate(cand)
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                            (cand.interviewQuestionsGuide?.questions?.length ?? 0) > 0
                              ? 'bg-[#0F2942] dark:bg-sky-500/20 text-white dark:text-sky-200 border-[#0F2942] dark:border-sky-400/40 hover:bg-[#173B5E]'
                              : 'bg-sky-50 dark:bg-sky-500/10 text-[#173B5E] dark:text-sky-300 border-sky-200 dark:border-sky-500/30 hover:bg-sky-100'
                          }`}
                        >
                          <ClipboardList className="w-3.5 h-3.5" />
                          <span>{isRtl ? 'أسئلة المقابلة' : 'Questions'}</span>
                          {(cand.interviewQuestionsGuide?.questions?.length ?? 0) > 0 && (
                            <span className="px-1 rounded bg-[#8CCCF0] text-[#0F2942] text-[10px] font-extrabold tabular-nums">
                              {cand.interviewQuestionsGuide!.questions.length}
                            </span>
                          )}
                        </button>

                        {(cand.interviewQuestionsGuide?.questions?.length ?? 0) > 0 && (
                          <>
                            <button
                              type="button"
                              disabled={exportingAnalysisCandId === cand.id}
                              onClick={() => handleQuickDownloadInterviewAnalysisPdf(cand)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white text-[11px] font-bold transition-colors"
                              title={
                                isRtl
                                  ? 'تصدير تقرير تحليل أسئلة المقابلة PDF'
                                  : 'Export Interview Questions Analysis PDF'
                              }
                            >
                              {exportingAnalysisCandId === cand.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <BarChart3 className="w-3 h-3" />
                              )}
                              <span>{isRtl ? 'تحليل PDF' : 'Analysis PDF'}</span>
                            </button>

                            <button
                              type="button"
                              disabled={exportingGuideCandId === cand.id}
                              onClick={() => handleQuickDownloadInterviewGuidePdf(cand)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-[11px] font-bold transition-colors"
                              title={
                                isRtl
                                  ? 'تصدير دليل أسئلة المقابلة PDF'
                                  : 'Export Interview Guide PDF'
                              }
                            >
                              {exportingGuideCandId === cand.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <FileDown className="w-3 h-3" />
                              )}
                              <span>{isRtl ? 'دليل PDF' : 'Sheet PDF'}</span>
                            </button>
                          </>
                        )}

                        <select
                          disabled={!canEditCandidates}
                          value={cand.recruitmentStatus}
                          onChange={e => handleMoveStage(cand.id, e.target.value as RecruitmentStatus)}
                          className="p-1.5 border border-slate-200 dark:border-slate-700 rounded-lg text-xs bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                        >
                          {stages.map(s => (
                            <option key={s.key} value={s.key}>
                              {s.title}
                            </option>
                          ))}
                        </select>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Schedule Interview Modal Dialog */}
      {selectedCandidateForInterview && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#111B2E] rounded-2xl w-full max-w-md p-6 shadow-2xl border border-slate-200 dark:border-slate-700 space-y-4">
            <h3 className="text-base font-extrabold text-[#0F2942] dark:text-white">
              {isRtl ? `جدولة مقابلة لـ ${selectedCandidateForInterview.fullName}` : `Schedule Interview for ${selectedCandidateForInterview.fullName}`}
            </h3>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 dark:text-slate-300 font-bold mb-1">
                  {t.pipeline.interviewDate}
                </label>
                <input
                  type="date"
                  value={interviewDateInput}
                  onChange={e => setInterviewDateInput(e.target.value)}
                  className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-[#0D1627] text-slate-900 dark:text-white outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-300 font-bold mb-1">
                  {t.pipeline.interviewer}
                </label>
                <input
                  type="text"
                  placeholder="e.g. Eng. Khalid Al-Ghamdi"
                  value={interviewerInput}
                  onChange={e => setInterviewerInput(e.target.value)}
                  className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-[#0D1627] text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-300 font-bold mb-1">
                  {t.pipeline.interviewerRating} (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  placeholder="0 - 100"
                  value={ratingInput ?? ''}
                  onChange={e => {
                    const val = e.target.value;
                    if (val === '') setRatingInput(null);
                    else {
                      const num = Number(val);
                      if (!Number.isNaN(num)) setRatingInput(Math.max(0, Math.min(100, num)));
                    }
                  }}
                  className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-[#0D1627] text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-sky-500 tabular-nums"
                />
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-300 font-bold mb-1">
                  {t.pipeline.feedback}
                </label>
                <textarea
                  rows={2}
                  value={feedbackInput}
                  onChange={e => setFeedbackInput(e.target.value)}
                  placeholder="e.g. Assess ETABS modeling skills and leadership on high-rise concrete..."
                  className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-[#0D1627] text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-sky-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                onClick={() => setSelectedCandidateForInterview(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {t.common.cancel}
              </button>
              <button
                onClick={handleSaveInterviewSchedule}
                className="px-4 py-2 rounded-xl bg-[#0F2942] dark:bg-sky-600 text-white text-xs font-bold hover:bg-[#173B5E] dark:hover:bg-sky-500"
              >
                {isRtl ? 'تأكيد وتحديث المرحلة' : 'Confirm & Update Stage'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
