import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Loader2,
  FileDown,
  Save,
  Plus,
  Trash2,
  FolderKanban,
  Wrench,
  AlertCircle,
  Users,
  CheckCircle2,
  BookmarkCheck,
  Target,
  RefreshCw,
  ThumbsUp,
  Minus,
  ThumbsDown,
  ClipboardList,
  BarChart3,
} from 'lucide-react';
import {
  Candidate,
  JobVacancy,
  InterviewFocusMode,
  InterviewQuestionCategory,
  InterviewQuestionItem,
  InterviewQuestionsGuide,
  InterviewAnswerRating,
} from '../../types';
import { useLanguage } from '../../context/LanguageContext';
import {
  downloadInterviewGuidePdf,
  downloadInterviewAnalysisPdf,
} from '../../services/pdfService';

interface InterviewQuestionsSectionProps {
  candidate: Candidate;
  vacancies: JobVacancy[];
  canEdit: boolean;
  isHighlighted?: boolean;
  onSaveGuide: (guide: InterviewQuestionsGuide) => Promise<void>;
  onApplySuggestedRating?: (rating: number) => void;
}

const CATEGORY_META: Record<
  InterviewQuestionCategory,
  {
    ar: string;
    en: string;
    badgeBg: string;
    badgeText: string;
    border: string;
    headerBg: string;
    Icon: React.FC<{ className?: string }>;
  }
> = {
  projects: {
    ar: 'مشاريع المرشح والخبرة العملية',
    en: 'CV Projects Deep-Dive',
    badgeBg: 'bg-blue-50 border-blue-200 dark:bg-blue-500/15 dark:border-blue-500/30',
    badgeText: 'text-blue-800 dark:text-blue-300',
    border: 'border-blue-200/90 dark:border-blue-500/30',
    headerBg: 'bg-blue-50/70 dark:bg-blue-500/10',
    Icon: FolderKanban,
  },
  technical: {
    ar: 'المهارات الفنية والبرامج',
    en: 'Technical & Software',
    badgeBg: 'bg-teal-50 border-teal-200 dark:bg-teal-500/15 dark:border-teal-500/30',
    badgeText: 'text-teal-800 dark:text-teal-300',
    border: 'border-teal-200/90 dark:border-teal-500/30',
    headerBg: 'bg-teal-50/70 dark:bg-teal-500/10',
    Icon: Wrench,
  },
  gaps: {
    ar: 'استيضاح الفجوات والبيانات',
    en: 'CV Gaps & Clarifications',
    badgeBg: 'bg-amber-50 border-amber-200 dark:bg-amber-500/15 dark:border-amber-500/30',
    badgeText: 'text-amber-800 dark:text-amber-300',
    border: 'border-amber-200/90 dark:border-amber-500/30',
    headerBg: 'bg-amber-50/70 dark:bg-amber-500/10',
    Icon: AlertCircle,
  },
  behavioral: {
    ar: 'الأسئلة السلوكية والقيادية',
    en: 'Behavioral & Leadership',
    badgeBg: 'bg-purple-50 border-purple-200 dark:bg-purple-500/15 dark:border-purple-500/30',
    badgeText: 'text-purple-800 dark:text-purple-300',
    border: 'border-purple-200/90 dark:border-purple-500/30',
    headerBg: 'bg-purple-50/70 dark:bg-purple-500/10',
    Icon: Users,
  },
};

const FOCUS_OPTIONS: { value: InterviewFocusMode; ar: string; en: string }[] = [
  { value: 'comprehensive', ar: 'شاملة (فنية + مشاريع + سلوكية)', en: 'Comprehensive (All Areas)' },
  { value: 'technical_projects', ar: 'فنية ومشاريع متعمقة', en: 'Technical & Projects Deep-Dive' },
  { value: 'hr_behavioral', ar: 'موارد بشرية وسلوكية', en: 'HR & Behavioral Fit' },
  { value: 'leadership', ar: 'إدارية وقيادية', en: 'Leadership & Management' },
];

export const InterviewQuestionsSection: React.FC<InterviewQuestionsSectionProps> = ({
  candidate,
  vacancies,
  canEdit,
  isHighlighted = false,
  onSaveGuide,
  onApplySuggestedRating,
}) => {
  const { language, isRtl } = useLanguage();
  const isAr = language !== 'en';

  const [guide, setGuide] = useState<InterviewQuestionsGuide | null>(
    candidate.interviewQuestionsGuide || null
  );
  const [focusMode, setFocusMode] = useState<InterviewFocusMode>(
    candidate.interviewQuestionsGuide?.focus || 'comprehensive'
  );
  const [outputLang, setOutputLang] = useState<'ar' | 'en'>(
    candidate.interviewQuestionsGuide?.language || (isAr ? 'ar' : 'en')
  );
  const [selectedVacancyId, setSelectedVacancyId] = useState<string>(
    candidate.appliedJobId || ''
  );
  const [activeCategory, setActiveCategory] = useState<'all' | InterviewQuestionCategory>('all');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSavingGuide, setIsSavingGuide] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingAnalysisPdf, setIsExportingAnalysisPdf] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Add custom question state
  const [showAddCustom, setShowAddCustom] = useState(false);
  const [customCategory, setCustomCategory] = useState<InterviewQuestionCategory>('technical');
  const [customQuestionText, setCustomQuestionText] = useState('');
  const [customLookFor, setCustomLookFor] = useState('');

  useEffect(() => {
    setGuide(candidate.interviewQuestionsGuide || null);
    setFocusMode(candidate.interviewQuestionsGuide?.focus || 'comprehensive');
    setOutputLang(candidate.interviewQuestionsGuide?.language || (isAr ? 'ar' : 'en'));
    setSelectedVacancyId(candidate.appliedJobId || '');
    setHasUnsavedChanges(false);
    setErrorMessage(null);
    setStatusMessage(null);
  }, [candidate.id]);

  const activeVacancies = vacancies.filter(v => v.vacancyStatus !== 'closed');

  const handleGenerateQuestions = async () => {
    setIsGenerating(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const targetVacancy =
        activeVacancies.find(v => v.id === selectedVacancyId) || null;

      const response = await fetch('/api/generate-interview-questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidate,
          focus: focusMode,
          language: outputLang,
          targetVacancy,
        }),
      });

      const payload = await response.json();
      if (!response.ok || !payload.success || !payload.data) {
        throw new Error(
          payload.error ||
            (isAr ? 'تعذر توليد أسئلة المقابلة حالياً.' : 'Failed to generate interview questions.')
        );
      }

      const generatedGuide: InterviewQuestionsGuide = payload.data;
      setGuide(generatedGuide);
      setActiveCategory('all');

      if (canEdit) {
        setIsSavingGuide(true);
        try {
          await onSaveGuide(generatedGuide);
          setHasUnsavedChanges(false);
          setStatusMessage(
            isAr
              ? `تم توليد وحفظ ${generatedGuide.questions.length} سؤال مخصص من السيرة الذاتية للمرشح.`
              : `Generated and saved ${generatedGuide.questions.length} CV-tailored interview questions.`
          );
        } finally {
          setIsSavingGuide(false);
        }
      } else {
        setStatusMessage(
          isAr
            ? `تم توليد ${generatedGuide.questions.length} سؤال للمعاينة.`
            : `Generated ${generatedGuide.questions.length} interview questions for preview.`
        );
      }
      setTimeout(() => setStatusMessage(null), 4500);
    } catch (err: any) {
      console.error('Error generating interview questions:', err);
      setErrorMessage(
        err?.message ||
          (isAr
            ? 'حدث خطأ أثناء الاتصال بخدمة الذكاء الاصطناعي.'
            : 'Error connecting to AI service.')
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handlePersistGuide = async () => {
    if (!guide || !canEdit) return;
    setIsSavingGuide(true);
    setErrorMessage(null);
    try {
      const updated: InterviewQuestionsGuide = {
        ...guide,
        updatedAt: new Date().toISOString(),
      };
      await onSaveGuide(updated);
      setGuide(updated);
      setHasUnsavedChanges(false);
      setStatusMessage(
        isAr ? 'تم حفظ دليل أسئلة المقابلة والملاحظات في ملف المرشح.' : 'Interview guide and notes saved.'
      );
      setTimeout(() => setStatusMessage(null), 3500);
    } catch (err: any) {
      console.error('Failed to save interview questions guide:', err);
      setErrorMessage(
        err?.message || (isAr ? 'فشل حفظ دليل الأسئلة.' : 'Failed to save interview guide.')
      );
    } finally {
      setIsSavingGuide(false);
    }
  };

  const handleUpdateQuestion = (
    qId: string,
    patch: Partial<Pick<InterviewQuestionItem, 'interviewerNote' | 'answerRating'>>
  ) => {
    if (!guide) return;
    setGuide({
      ...guide,
      questions: guide.questions.map(q => (q.id === qId ? { ...q, ...patch } : q)),
      updatedAt: new Date().toISOString(),
    });
    setHasUnsavedChanges(true);
  };

  const handleDeleteQuestion = (qId: string) => {
    if (!guide) return;
    setGuide({
      ...guide,
      questions: guide.questions.filter(q => q.id !== qId),
      updatedAt: new Date().toISOString(),
    });
    setHasUnsavedChanges(true);
  };

  const handleAddCustomQuestion = () => {
    const trimmed = customQuestionText.trim();
    if (!trimmed) return;
    const now = new Date().toISOString();
    const newItem: InterviewQuestionItem = {
      id: `iq_custom_${Date.now()}`,
      category: customCategory,
      question: trimmed,
      cvAnchor: isAr ? 'سؤال مضاف يدوياً من لجنة المقابلة' : 'Custom question added by interviewer',
      whatToLookFor: customLookFor.trim(),
      interviewerNote: '',
      answerRating: 'pending',
      isCustom: true,
    };

    const nextGuide: InterviewQuestionsGuide = guide
      ? {
          ...guide,
          questions: [...guide.questions, newItem],
          updatedAt: now,
        }
      : {
          focus: focusMode,
          language: outputLang,
          targetRoleTitle: candidate.appliedJobTitle || candidate.currentJobTitle || null,
          candidateSnapshotNote: null,
          questions: [newItem],
          generatedAt: now,
          updatedAt: now,
        };

    setGuide(nextGuide);
    setCustomQuestionText('');
    setCustomLookFor('');
    setShowAddCustom(false);
    setHasUnsavedChanges(true);
  };

  const handleExportGuidePdf = async () => {
    if (!guide || guide.questions.length === 0) return;
    setIsExportingPdf(true);
    setErrorMessage(null);
    try {
      await downloadInterviewGuidePdf(candidate, guide, outputLang);
      setStatusMessage(
        isAr
          ? 'تم إصدار وتحميل دليل المقابلة الشخصية بصيغة PDF بنجاح.'
          : 'Interview guide PDF downloaded successfully.'
      );
      setTimeout(() => setStatusMessage(null), 3500);
    } catch (err) {
      console.error('Failed to export interview guide PDF:', err);
      setErrorMessage(
        isAr ? 'تعذر إصدار ملف PDF لدليل المقابلة.' : 'Failed to export interview guide PDF.'
      );
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleExportAnalysisPdf = async () => {
    if (!guide || guide.questions.length === 0) return;
    setIsExportingAnalysisPdf(true);
    setErrorMessage(null);
    try {
      await downloadInterviewAnalysisPdf(candidate, guide, outputLang);
      setStatusMessage(
        isAr
          ? 'تم إصدار وتحميل تقرير تحليل أسئلة المقابلة الشخصية بصيغة PDF بنجاح.'
          : 'Interview questions analysis PDF downloaded successfully.'
      );
      setTimeout(() => setStatusMessage(null), 3500);
    } catch (err) {
      console.error('Failed to export interview analysis PDF:', err);
      setErrorMessage(
        isAr
          ? 'تعذر إصدار ملف PDF لتحليل أسئلة المقابلة.'
          : 'Failed to export interview analysis PDF.'
      );
    } finally {
      setIsExportingAnalysisPdf(false);
    }
  };

  const filteredQuestions = guide
    ? activeCategory === 'all'
      ? guide.questions
      : guide.questions.filter(q => q.category === activeCategory)
    : [];

  // Calculate live suggested score & breakdown from rated answers
  const strongCount = guide ? guide.questions.filter(q => q.answerRating === 'strong').length : 0;
  const acceptableCount = guide
    ? guide.questions.filter(q => q.answerRating === 'acceptable').length
    : 0;
  const weakCount = guide ? guide.questions.filter(q => q.answerRating === 'weak').length : 0;
  const ratedQuestions = guide
    ? guide.questions.filter(q => q.answerRating && q.answerRating !== 'pending')
    : [];
  const computedInterviewScore =
    ratedQuestions.length > 0
      ? Math.round(
          ratedQuestions.reduce((acc, q) => {
            if (q.answerRating === 'strong') return acc + 95;
            if (q.answerRating === 'acceptable') return acc + 72;
            return acc + 38;
          }, 0) / ratedQuestions.length
        )
      : null;

  return (
    <div
      className={`rounded-2xl border transition-all duration-500 overflow-hidden bg-white dark:bg-[#111B2E] shadow-xs ${
        isHighlighted
          ? 'border-[#173B5E] dark:border-sky-400 ring-4 ring-[#8CCCF0]/40 dark:ring-sky-500/25'
          : 'border-slate-200 dark:border-slate-700/80'
      }`}
    >
      {/* Section Corporate Header */}
      <div className="bg-gradient-to-l from-[#0F2942] to-[#173B5E] dark:from-[#0C192C] dark:to-[#132946] text-white px-5 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#8CCCF0]/20 border border-[#8CCCF0]/40 flex items-center justify-center shrink-0">
            <ClipboardList className="w-5 h-5 text-[#8CCCF0]" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm sm:text-base font-extrabold tracking-tight">
                {isAr
                  ? 'تجهيز أسئلة المقابلة الشخصية من السيرة الذاتية (AI)'
                  : 'AI CV-Based Interview Questions Guide'}
              </h3>
              {guide && guide.questions.length > 0 && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#8CCCF0] text-[#173B5E]">
                  {guide.questions.length} {isAr ? 'سؤال محفوظ' : 'Questions'}
                </span>
              )}
            </div>
            <p className="text-[11px] text-sky-100/90 mt-0.5">
              {isAr
                ? 'أسئلة عملية مخصصة تستند مباشرة إلى مشاريع المرشح، مهاراته، برامجه، والفجوات في سيرته الذاتية.'
                : 'Targeted questions grounded strictly in the candidate’s CV projects, tools, and gaps.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {guide && guide.questions.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleExportAnalysisPdf}
                disabled={isExportingAnalysisPdf || isExportingPdf}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white border border-rose-400/40 text-xs font-extrabold shadow-xs transition-colors disabled:opacity-60"
                title={
                  isAr
                    ? 'إصدار تقرير تحليل نتائج أسئلة المقابلة والمحاور بصيغة PDF'
                    : 'Export Executive Interview Questions Analysis PDF'
                }
              >
                {isExportingAnalysisPdf ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <BarChart3 className="w-3.5 h-3.5 text-white" />
                )}
                <span>
                  {isAr ? 'تصدير تحليل أسئلة المقابلة PDF' : 'Interview Analysis PDF'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleExportGuidePdf}
                disabled={isExportingPdf || isExportingAnalysisPdf}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs font-bold transition-colors disabled:opacity-60"
                title={
                  isAr
                    ? 'طباعة ورقة أسئلة المقابلة (دليل المُحاور)'
                    : 'Print Interview Question Sheet PDF'
                }
              >
                {isExportingPdf ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileDown className="w-3.5 h-3.5 text-[#8CCCF0]" />
                )}
                <span>{isAr ? 'دليل الأسئلة PDF' : 'Question Sheet PDF'}</span>
              </button>
            </>
          )}
          {canEdit && guide && hasUnsavedChanges && (
            <button
              type="button"
              onClick={handlePersistGuide}
              disabled={isSavingGuide}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-extrabold shadow-xs transition-colors disabled:opacity-60"
            >
              {isSavingGuide ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{isAr ? 'حفظ التعديلات والملاحظات' : 'Save Notes & Changes'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Controls Bar */}
      <div className="p-4 bg-slate-50/90 dark:bg-[#0D1627] border-b border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
        <div className="md:col-span-4">
          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
            {isAr ? 'تركيز المقابلة' : 'Interview Focus'}
          </label>
          <select
            value={focusMode}
            onChange={e => setFocusMode(e.target.value as InterviewFocusMode)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
          >
            {FOCUS_OPTIONS.map(opt => (
              <option key={opt.value} value={opt.value}>
                {isAr ? opt.ar : opt.en}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-4">
          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
            {isAr ? 'ربط بوظيفة شاغرة (اختياري)' : 'Target Vacancy (Optional)'}
          </label>
          <select
            value={selectedVacancyId}
            onChange={e => setSelectedVacancyId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
          >
            <option value="">
              {isAr ? '— بناءً على السيرة الذاتية مباشرة —' : '— Directly from Candidate CV —'}
            </option>
            {activeVacancies.map(vac => (
              <option key={vac.id} value={vac.id}>
                {vac.jobTitle} ({vac.department})
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-1">
          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
            {isAr ? 'اللغة' : 'Lang'}
          </label>
          <select
            value={outputLang}
            onChange={e => setOutputLang(e.target.value as 'ar' | 'en')}
            className="w-full px-2 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-xs font-bold text-slate-800 dark:text-slate-100"
          >
            <option value="ar">العربية</option>
            <option value="en">EN</option>
          </select>
        </div>

        <div className="md:col-span-3">
          <button
            type="button"
            onClick={handleGenerateQuestions}
            disabled={isGenerating}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#0F2942] dark:bg-sky-600 hover:bg-[#173B5E] dark:hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-extrabold shadow-xs transition-all"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-[#8CCCF0]" />
                <span>{isAr ? 'جارٍ صياغة الأسئلة...' : 'Generating...'}</span>
              </>
            ) : guide && guide.questions.length > 0 ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 text-[#8CCCF0]" />
                <span>{isAr ? 'إعادة التوليد بالذكاء الاصطناعي' : 'Regenerate AI Questions'}</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-[#8CCCF0]" />
                <span>{isAr ? 'توليد أسئلة المقابلة' : 'Generate Questions'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Feedback Banners */}
      {statusMessage && (
        <div className="mx-4 mt-3 px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="mx-4 mt-3 px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Body Content */}
      <div className="p-4 space-y-4">
        {!guide || guide.questions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-[#0D1627] p-6 text-center space-y-2.5">
            <div className="w-11 h-11 rounded-2xl bg-[#173B5E]/10 dark:bg-sky-500/15 text-[#173B5E] dark:text-sky-300 flex items-center justify-center mx-auto">
              <Sparkles className="w-5 h-5" />
            </div>
            <p className="text-sm font-bold text-[#0F2942] dark:text-white">
              {isAr
                ? 'لم يتم تجهيز دليل أسئلة مقابلة لهذا المرشح بعد'
                : 'No Interview Questions Guide Prepared Yet'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-lg mx-auto leading-relaxed">
              {isAr
                ? 'اضغط على «توليد أسئلة المقابلة» أعلاه ليقوم الذكاء الاصطناعي بقراءة مشاريع المرشح الفعلية، وبرامجه، وشهاداته، وتجهيز أسئلة دقيقة مع مؤشر الإجابة القوية وخانات تقييم فورية أثناء المقابلة.'
                : 'Click "Generate Questions" above to let AI analyze this candidate’s real CV projects, tools, certifications, and gaps into a structured interview scorecard.'}
            </p>
          </div>
        ) : (
          <>
            {/* Live Interview Questions Analytics Summary Strip */}
            <div className="rounded-xl bg-slate-50 dark:bg-[#0D1627] border border-slate-200/90 dark:border-slate-800 p-3 grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
              <div className="bg-white dark:bg-[#131F35] rounded-lg p-2 border border-slate-200/70 dark:border-slate-700/80">
                <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                  {isAr ? 'الأسئلة المُقيّمة' : 'Rated'}
                </div>
                <div className="text-sm font-black text-[#0F2942] dark:text-white tabular-nums">
                  {ratedQuestions.length} / {guide.questions.length}
                </div>
              </div>
              <div className="bg-emerald-50/70 dark:bg-emerald-500/15 rounded-lg p-2 border border-emerald-200/70 dark:border-emerald-500/30">
                <div className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                  {isAr ? 'إجابات قوية' : 'Strong'}
                </div>
                <div className="text-sm font-black text-emerald-700 dark:text-emerald-300 tabular-nums">{strongCount}</div>
              </div>
              <div className="bg-amber-50/70 dark:bg-amber-500/15 rounded-lg p-2 border border-amber-200/70 dark:border-amber-500/30">
                <div className="text-[10px] font-bold text-amber-800 dark:text-amber-300">
                  {isAr ? 'إجابات مقبولة' : 'Acceptable'}
                </div>
                <div className="text-sm font-black text-amber-700 dark:text-amber-300 tabular-nums">{acceptableCount}</div>
              </div>
              <div className="bg-rose-50/70 dark:bg-rose-500/15 rounded-lg p-2 border border-rose-200/70 dark:border-rose-500/30">
                <div className="text-[10px] font-bold text-rose-800 dark:text-rose-300">
                  {isAr ? 'إجابات ضعيفة' : 'Weak'}
                </div>
                <div className="text-sm font-black text-rose-700 dark:text-rose-300 tabular-nums">{weakCount}</div>
              </div>
              <div className="bg-sky-50/70 dark:bg-sky-500/15 rounded-lg p-2 border border-sky-200/70 dark:border-sky-500/30 col-span-2 sm:col-span-1">
                <div className="text-[10px] font-bold text-sky-900 dark:text-sky-300">
                  {isAr ? 'نتيجة التحليل' : 'Analysis Score'}
                </div>
                <div className="text-sm font-black text-[#0F2942] dark:text-sky-200 tabular-nums">
                  {computedInterviewScore !== null ? `${computedInterviewScore}%` : '—'}
                </div>
              </div>
            </div>

            {/* Interviewer Snapshot Briefing */}
            {guide.candidateSnapshotNote && (
              <div className="rounded-xl bg-sky-50/80 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/30 p-3.5 flex items-start gap-2.5">
                <Target className="w-4 h-4 text-[#173B5E] dark:text-sky-300 shrink-0 mt-0.5" />
                <div className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                  <span className="font-extrabold text-[#0F2942] dark:text-sky-300 me-1.5">
                    {isAr ? 'ملخص توجيهي للمُحاور:' : 'Interviewer Briefing:'}
                  </span>
                  {guide.candidateSnapshotNote}
                </div>
              </div>
            )}

            {/* Category Filter Tabs + Live Score Summary */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveCategory('all')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                    activeCategory === 'all'
                      ? 'bg-[#0F2942] dark:bg-sky-600 text-white border-[#0F2942] dark:border-sky-500'
                      : 'bg-white dark:bg-[#131F35] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {isAr ? 'الكل' : 'All'} ({guide.questions.length})
                </button>
                {(Object.keys(CATEGORY_META) as InterviewQuestionCategory[]).map(cat => {
                  const count = guide.questions.filter(q => q.category === cat).length;
                  if (count === 0) return null;
                  const meta = CATEGORY_META[cat];
                  const Icon = meta.Icon;
                  const isActive = activeCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setActiveCategory(cat)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                        isActive
                          ? 'bg-[#0F2942] dark:bg-sky-600 text-white border-[#0F2942] dark:border-sky-500'
                          : `${meta.badgeBg} ${meta.badgeText} hover:opacity-90`
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{isAr ? meta.ar : meta.en}</span>
                      <span className="opacity-80 tabular-nums">({count})</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                {computedInterviewScore !== null && (
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-xs">
                    <span className="font-bold text-amber-900 dark:text-amber-300 tabular-nums">
                      {isAr
                        ? `متوسط إجابات الأسئلة: ${computedInterviewScore}%`
                        : `Rated Avg: ${computedInterviewScore}%`}
                    </span>
                    {canEdit && onApplySuggestedRating && (
                      <button
                        type="button"
                        onClick={() => onApplySuggestedRating(computedInterviewScore)}
                        className="px-2 py-0.5 rounded-lg bg-[#0F2942] dark:bg-sky-600 text-white text-[10px] font-bold hover:bg-[#173B5E] dark:hover:bg-sky-500"
                      >
                        {isAr ? 'تطبيق على تقييم المُحاور' : 'Apply to Rating'}
                      </button>
                    )}
                  </div>
                )}

                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setShowAddCustom(prev => !prev)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 text-xs font-bold transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isAr ? 'إضافة سؤال خاص' : 'Add Custom Question'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Add Custom Question Form */}
            {showAddCustom && canEdit && (
              <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1627] p-3.5 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      {isAr ? 'التصنيف' : 'Category'}
                    </label>
                    <select
                      value={customCategory}
                      onChange={e =>
                        setCustomCategory(e.target.value as InterviewQuestionCategory)
                      }
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-800 dark:text-slate-100 text-xs font-semibold"
                    >
                      {(Object.keys(CATEGORY_META) as InterviewQuestionCategory[]).map(cat => (
                        <option key={cat} value={cat}>
                          {isAr ? CATEGORY_META[cat].ar : CATEGORY_META[cat].en}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      {isAr ? 'نص السؤال' : 'Question Text'}
                    </label>
                    <input
                      type="text"
                      value={customQuestionText}
                      onChange={e => setCustomQuestionText(e.target.value)}
                      placeholder={
                        isAr
                          ? 'مثال: كيف تعاملت مع تأخر اعتماد المخططات التنفيذية في مشروعك الأخير؟'
                          : 'e.g. How did you handle shop drawing approval delays on your last project?'
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-800 dark:text-slate-100 placeholder-slate-400 text-xs"
                    />
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-end">
                  <div className="flex-1">
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      {isAr
                        ? 'مؤشر الإجابة القوية (اختياري)'
                        : 'What to Look For (Optional)'}
                    </label>
                    <input
                      type="text"
                      value={customLookFor}
                      onChange={e => setCustomLookFor(e.target.value)}
                      placeholder={
                        isAr
                          ? 'ما الذي يميز الإجابة الاحترافية لهذا السؤال؟'
                          : 'Key points expected in a strong answer...'
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-800 dark:text-slate-100 placeholder-slate-400 text-xs"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddCustom(false)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-700"
                    >
                      {isAr ? 'إلغاء' : 'Cancel'}
                    </button>
                    <button
                      type="button"
                      onClick={handleAddCustomQuestion}
                      disabled={!customQuestionText.trim()}
                      className="px-4 py-1.5 rounded-lg bg-[#0F2942] dark:bg-sky-600 hover:bg-[#173B5E] dark:hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-bold"
                    >
                      {isAr ? 'إضافة للقائمة' : 'Add to Guide'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Question Cards List */}
            <div className="space-y-3">
              {filteredQuestions.map((item, idx) => {
                const meta = CATEGORY_META[item.category] || CATEGORY_META.technical;
                const CatIcon = meta.Icon;

                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border ${meta.border} bg-white dark:bg-[#131F35] overflow-hidden shadow-2xs`}
                  >
                    {/* Question Card Top Strip */}
                    <div
                      className={`${meta.headerBg} px-3.5 py-2 border-b ${meta.border} flex flex-wrap items-center justify-between gap-2`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-md bg-[#0F2942] dark:bg-sky-500/25 text-white dark:text-sky-200 text-[11px] font-extrabold flex items-center justify-center shrink-0 tabular-nums">
                          {idx + 1}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-extrabold ${meta.badgeText}`}
                        >
                          <CatIcon className="w-3.5 h-3.5" />
                          <span>{isAr ? meta.ar : meta.en}</span>
                        </span>
                        {item.isCustom && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-bold">
                            {isAr ? 'مخصص' : 'Custom'}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {/* Quick Answer Rating Buttons */}
                        {(
                          [
                            {
                              val: 'strong' as InterviewAnswerRating,
                              ar: 'قوية',
                              en: 'Strong',
                              activeCls: 'bg-emerald-600 text-white border-emerald-600',
                              Icon: ThumbsUp,
                            },
                            {
                              val: 'acceptable' as InterviewAnswerRating,
                              ar: 'مقبولة',
                              en: 'Fair',
                              activeCls: 'bg-amber-500 text-white border-amber-500',
                              Icon: Minus,
                            },
                            {
                              val: 'weak' as InterviewAnswerRating,
                              ar: 'ضعيفة',
                              en: 'Weak',
                              activeCls: 'bg-rose-600 text-white border-rose-600',
                              Icon: ThumbsDown,
                            },
                          ] as const
                        ).map(btn => {
                          const selected = item.answerRating === btn.val;
                          const BtnIcon = btn.Icon;
                          return (
                            <button
                              key={btn.val}
                              type="button"
                              disabled={!canEdit}
                              onClick={() =>
                                handleUpdateQuestion(item.id, {
                                  answerRating: selected ? 'pending' : btn.val,
                                })
                              }
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold border transition-all disabled:opacity-60 ${
                                selected
                                  ? btn.activeCls
                                  : 'bg-white dark:bg-[#0D1627] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                              }`}
                            >
                              <BtnIcon className="w-2.5 h-2.5" />
                              <span>{isAr ? btn.ar : btn.en}</span>
                            </button>
                          );
                        })}

                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => handleDeleteQuestion(item.id)}
                            className="p-1 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-colors"
                            title={isAr ? 'حذف السؤال' : 'Delete question'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Question Content */}
                    <div className="p-3.5 space-y-2.5">
                      <p className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white leading-relaxed">
                        {item.question}
                      </p>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {item.cvAnchor && (
                          <div className="rounded-lg bg-slate-50 dark:bg-[#0D1627] border border-slate-200/80 dark:border-slate-700/80 px-3 py-2 text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
                            <span className="font-extrabold text-[#0F2942] dark:text-sky-300 inline-flex items-center gap-1 me-1">
                              <BookmarkCheck className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                              {isAr ? 'مرجع من السيرة الذاتية:' : 'CV Evidence:'}
                            </span>
                            {item.cvAnchor}
                          </div>
                        )}

                        {item.whatToLookFor && (
                          <div className="rounded-lg bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30 px-3 py-2 text-[11px] text-emerald-950 dark:text-emerald-200 leading-relaxed">
                            <span className="font-extrabold text-emerald-800 dark:text-emerald-300 me-1">
                              {isAr ? 'مؤشر الإجابة القوية:' : 'What to Look For:'}
                            </span>
                            {item.whatToLookFor}
                          </div>
                        )}
                      </div>

                      {/* Interviewer Live Note */}
                      <div>
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={item.interviewerNote || ''}
                          onChange={e =>
                            handleUpdateQuestion(item.id, {
                              interviewerNote: e.target.value,
                            })
                          }
                          placeholder={
                            isAr
                              ? 'دوّن ملاحظة سريعة على إجابة المرشح أثناء المقابلة...'
                              : 'Jot down interviewer note on candidate’s answer...'
                          }
                          className={`w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#0D1627] focus:bg-white dark:focus:bg-[#111B2E] focus:border-[#173B5E] dark:focus:border-sky-400 focus:outline-none text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 ${
                            isRtl ? 'text-right' : 'text-left'
                          }`}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
