import React, { useState, useEffect, useRef } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useRecruitment } from '../../context/RecruitmentContext';
import { useAuth } from '../../context/AuthContext';
import { useEvaluation } from '../../context/EvaluationContext';
import {
  X,
  User,
  UserCheck,
  Briefcase,
  GraduationCap,
  Award,
  Phone,
  Mail,
  MapPin,
  Calendar,
  DollarSign,
  Clock,
  Building,
  FileText,
  CheckCircle2,
  AlertCircle,
  Edit3,
  Save,
  Download,
  Eye,
  ExternalLink,
  Sparkles,
  MessageSquare,
  FolderKanban,
  Trash2,
  AlertTriangle,
  Loader2,
  FileSpreadsheet,
  FileDown,
  Table2,
  LayoutGrid,
  Star,
  ClipboardList,
  BarChart3,
} from 'lucide-react';
import { Candidate, RecruitmentStatus, CandidateCategory, InterviewQuestionsGuide } from '../../types';
import { InterviewQuestionsSection } from './InterviewQuestionsSection';
import { fetchCandidateCvBase64, base64ToBlob } from '../../services/firestoreService';
import { fetchCvBlobFromR2 } from '../../services/r2Service';
import { detectCandidateCategory, getCategoryTitle, CATEGORIES_CONFIG } from '../../utils/categoryClassifier';
import {
  EXECUTIVE_RESUME_ANALYSIS_COLUMNS,
  formatArabicQualificationAndUniversity,
  formatArabicCurrentJobAndCompany,
  formatArabicCoursesAndCertifications,
  formatArabicCareerHistoryWithPeriods,
  formatArabicProjectsWithPeriods,
  formatArabicCandidateName,
  formatArabicTotalExperience,
  formatArabicGraduationYearAndGrade,
  formatArabicInterviewerEvaluation,
  getInterviewerRatingGradeAr,
  downloadCandidatesExcel,
} from '../../services/excelService';
import {
  downloadCandidateProfilePdf,
  downloadCandidateArabicTablePdf,
  downloadInterviewAnalysisPdf,
} from '../../services/pdfService';
import {
  translateArabicRole,
  translateArabicCompany,
  formatArabicLocation,
  translateArabicSalary,
  translateArabicNotice,
  translateArabicGrade,
  translateArabicDegree,
  translateArabicUniversity,
} from '../../utils/arabicTranslationUtils';

interface CandidateDetailModalProps {
  candidate: Candidate | null;
  onClose: () => void;
  onOpenMatchModal?: (candidate: Candidate) => void;
  initialFocusSection?: 'interview_questions' | 'cv_preview' | null;
}

export const CandidateDetailModal: React.FC<CandidateDetailModalProps> = ({
  candidate,
  onClose,
  onOpenMatchModal,
  initialFocusSection = null,
}) => {
  const { t, isRtl, language } = useLanguage();
  const {
    saveCandidate,
    deleteCandidate,
    updateCandidateStatus,
    getMatchScoreForCandidate,
    vacancies,
  } = useRecruitment();
  const { canEditCandidates, isAdmin } = useAuth();
  const { employees, convertCandidateToEmployee } = useEvaluation();

  const [isEditing, setIsEditing] = useState(false);
  const [isConvertingEmployee, setIsConvertingEmployee] = useState(false);
  const [convertedEmployeeBanner, setConvertedEmployeeBanner] = useState<string | null>(null);
  const [formData, setFormData] = useState<Candidate | null>(candidate);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [newStatus, setNewStatus] = useState<RecruitmentStatus>(
    candidate?.recruitmentStatus || 'New Application'
  );
  const [hrNotes, setHrNotes] = useState<string>(candidate?.hrNotes || '');
  const [interviewDate, setInterviewDate] = useState<string>(candidate?.interviewDate || '');
  const [interviewerName, setInterviewerName] = useState<string>(candidate?.interviewerName || '');
  const [interviewFeedback, setInterviewFeedback] = useState<string>(candidate?.interviewFeedback || '');
  const [interviewerRating, setInterviewerRating] = useState<number | null>(
    typeof candidate?.interviewerRating === 'number' ? candidate.interviewerRating : null
  );
  const [interviewerRecommendation, setInterviewerRecommendation] = useState<
    Candidate['interviewerRecommendation']
  >(candidate?.interviewerRecommendation || null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [exportExcelSuccess, setExportExcelSuccess] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingArabicTablePdf, setIsExportingArabicTablePdf] = useState(false);
  const [isExportingInterviewAnalysisPdf, setIsExportingInterviewAnalysisPdf] = useState(false);
  const [exportPdfSuccess, setExportPdfSuccess] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [arabicReportViewMode, setArabicReportViewMode] = useState<'cards' | 'table'>('table');

  // On-demand CV fetching (Cloudflare R2 primary, legacy Firestore chunks fallback)
  const [cachedCvBlob, setCachedCvBlob] = useState<Blob | null>(null);
  const [isLoadingViewCv, setIsLoadingViewCv] = useState(false);
  const [isLoadingDownloadCv, setIsLoadingDownloadCv] = useState(false);
  const [cvPreviewUrl, setCvPreviewUrl] = useState<string | null>(null);
  const [cvPreviewMime, setCvPreviewMime] = useState<string>('application/pdf');
  const activePreviewUrlRef = useRef<string | null>(null);
  const interviewQuestionsRef = useRef<HTMLDivElement | null>(null);
  const [highlightQuestionsSection, setHighlightQuestionsSection] = useState(false);

  const scrollToInterviewQuestions = () => {
    setHighlightQuestionsSection(true);
    setTimeout(() => {
      interviewQuestionsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
    setTimeout(() => setHighlightQuestionsSection(false), 2600);
  };

  const revokeActivePreviewUrl = () => {
    if (activePreviewUrlRef.current) {
      URL.revokeObjectURL(activePreviewUrlRef.current);
      activePreviewUrlRef.current = null;
    }
  };

  useEffect(() => {
    setCachedCvBlob(null);
    revokeActivePreviewUrl();
    setCvPreviewUrl(null);
    setFormData(candidate);
    setNewStatus(candidate?.recruitmentStatus || 'New Application');
    setHrNotes(candidate?.hrNotes || '');
    setInterviewDate(candidate?.interviewDate || '');
    setInterviewerName(candidate?.interviewerName || '');
    setInterviewFeedback(candidate?.interviewFeedback || '');
    setInterviewerRating(
      typeof candidate?.interviewerRating === 'number' ? candidate.interviewerRating : null
    );
    setInterviewerRecommendation(candidate?.interviewerRecommendation || null);
  }, [candidate?.id]);

  useEffect(() => {
    if (initialFocusSection === 'interview_questions' && candidate?.id) {
      const timer = setTimeout(() => {
        scrollToInterviewQuestions();
      }, 140);
      return () => clearTimeout(timer);
    }
    if (initialFocusSection === 'cv_preview' && candidate?.id) {
      const timer = setTimeout(() => {
        void handleViewOriginalCV();
      }, 80);
      return () => clearTimeout(timer);
    }
  }, [initialFocusSection, candidate?.id]);

  // Revoke preview Blob URL only when the modal unmounts
  useEffect(() => {
    return () => {
      revokeActivePreviewUrl();
    };
  }, []);

  if (!candidate || !formData) return null;

  const existingConvertedEmployee = employees.find(
    e => e.sourceCandidateId === candidate.id
  );

  const handleQuickConvertToEmployee = async () => {
    if (!candidate || existingConvertedEmployee) return;
    setIsConvertingEmployee(true);
    setExportError(null);
    try {
      const emp = await convertCandidateToEmployee(candidate);
      setConvertedEmployeeBanner(
        language === 'ar'
          ? `تم ترحيل المرشح إلى سجل الموظفين بنجاح بكود (${emp.employeeCode})!`
          : `Converted candidate to employee (${emp.employeeCode})!`
      );
    } catch (err: any) {
      console.error('Failed to convert candidate to employee:', err);
      setExportError(
        err?.message ||
          (language === 'ar'
            ? 'فشل ترحيل المرشح إلى سجل الموظفين.'
            : 'Failed to convert candidate to employee.')
      );
    } finally {
      setIsConvertingEmployee(false);
    }
  };

  const buildLiveCandidate = (): Candidate => {
    const clampedRating =
      interviewerRating !== null && !Number.isNaN(interviewerRating)
        ? Math.max(0, Math.min(100, Math.round(interviewerRating)))
        : null;
    return {
      ...formData,
      recruitmentStatus: newStatus,
      hrNotes: hrNotes ? hrNotes.slice(0, 4000) : '',
      interviewDate: interviewDate ? interviewDate.slice(0, 50) : null,
      interviewerName: interviewerName ? interviewerName.trim().slice(0, 150) : null,
      interviewFeedback: interviewFeedback ? interviewFeedback.trim().slice(0, 2000) : null,
      interviewerRating: clampedRating,
      interviewerRecommendation: interviewerRecommendation || null,
      interviewQuestionsGuide:
        formData.interviewQuestionsGuide ?? candidate?.interviewQuestionsGuide ?? null,
    };
  };

  const handleSaveInterviewGuide = async (guide: InterviewQuestionsGuide) => {
    const updatedCand: Candidate = {
      ...buildLiveCandidate(),
      interviewQuestionsGuide: guide,
      updatedAt: new Date().toISOString(),
    };
    await saveCandidate(updatedCand);
    setFormData(updatedCand);
  };

  const liveCandidate = buildLiveCandidate();

  const handleExportCandidateExcel = () => {
    if (!candidate) return;
    try {
      setExportError(null);
      setIsExportingExcel(true);
      const exportTarget = buildLiveCandidate();
      const dateStr = new Date().toISOString().slice(0, 10);
      const sanitizedName = (exportTarget.fullName || 'مرشح').replace(/\s+/g, '_');
      const filename = `تقرير_${sanitizedName}_${dateStr}.xlsx`;
      downloadCandidatesExcel(
        {
          candidates: [exportTarget],
          language: 'ar',
          includeVacancySummarySheet: false,
        },
        filename
      );
      setExportExcelSuccess(true);
      setTimeout(() => setExportExcelSuccess(false), 3500);
    } catch (err) {
      console.error('Failed to export candidate to Excel:', err);
      setExportError(language === 'ar' ? 'فشل تصدير ملف الإكسيل' : 'Failed to export Excel');
    } finally {
      setIsExportingExcel(false);
    }
  };

  const handleExportCandidatePdf = async () => {
    if (!candidate) return;
    try {
      setExportError(null);
      setIsExportingPdf(true);
      const exportTarget = buildLiveCandidate();
      await downloadCandidateProfilePdf(exportTarget, {
        language: language === 'en' ? 'en' : 'ar',
        matchScore,
      });
      setExportPdfSuccess(
        language === 'ar'
          ? `تم إصدار وتحميل بطاقة المرشح بصيغة PDF (صفحة A4 واحدة) للمرشح (${formatArabicCandidateName(exportTarget)})!`
          : `Successfully exported single-page A4 PDF card for (${exportTarget.fullName})!`
      );
      setTimeout(() => setExportPdfSuccess(null), 3500);
    } catch (err) {
      console.error('Failed to export candidate to PDF:', err);
      setExportError(language === 'ar' ? 'فشل إصدار ملف PDF. يرجى المحاولة مرة أخرى.' : 'Failed to export PDF file.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleExportCandidateArabicTablePdf = async () => {
    if (!candidate) return;
    try {
      setExportError(null);
      setIsExportingArabicTablePdf(true);
      const exportTarget = buildLiveCandidate();
      await downloadCandidateArabicTablePdf(exportTarget, {
        language: 'ar',
        matchScore,
      });
      setExportPdfSuccess(
        language === 'ar'
          ? `تم إصدار وتحميل جدول تحليل السيرة الذاتية بالعربية (PDF — صفحة A4 أفقية) للمرشح (${formatArabicCandidateName(exportTarget)})!`
          : `Successfully exported Arabic Table Analysis PDF for (${exportTarget.fullName})!`
      );
      setTimeout(() => setExportPdfSuccess(null), 3500);
    } catch (err) {
      console.error('Failed to export Arabic table PDF:', err);
      setExportError(
        language === 'ar'
          ? 'فشل إصدار ملف التحليل الجدولي بالعربية PDF. يرجى المحاولة مرة أخرى.'
          : 'Failed to export Arabic Table PDF.'
      );
    } finally {
      setIsExportingArabicTablePdf(false);
    }
  };

  const handleExportInterviewAnalysisPdf = async () => {
    const exportTarget = buildLiveCandidate();
    if (!exportTarget.interviewQuestionsGuide?.questions?.length) return;
    try {
      setExportError(null);
      setIsExportingInterviewAnalysisPdf(true);
      await downloadInterviewAnalysisPdf(
        exportTarget,
        exportTarget.interviewQuestionsGuide,
        language === 'en' ? 'en' : 'ar'
      );
      setExportPdfSuccess(
        language === 'ar'
          ? `تم إصدار وتحميل تقرير تحليل أسئلة المقابلة (PDF) للمرشح (${formatArabicCandidateName(exportTarget)})!`
          : `Successfully exported Interview Questions Analysis PDF for (${exportTarget.fullName})!`
      );
      setTimeout(() => setExportPdfSuccess(null), 3500);
    } catch (err) {
      console.error('Failed to export interview analysis PDF:', err);
      setExportError(
        language === 'ar'
          ? 'فشل إصدار تقرير تحليل أسئلة المقابلة PDF.'
          : 'Failed to export Interview Analysis PDF.'
      );
    } finally {
      setIsExportingInterviewAnalysisPdf(false);
    }
  };

  const handleDeleteCandidate = async () => {
    if (!candidate) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteCandidate(candidate.id);
      setShowDeleteConfirm(false);
      setDeleteError(null);
      onClose();
    } catch (err: any) {
      console.error('Failed to delete candidate:', err);
      setDeleteError(
        err?.message ||
          (language === 'ar'
            ? 'تعذر حذف المرشح. يرجى المحاولة مرة أخرى.'
            : 'Failed to delete candidate. Please try again.')
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const matchScore = getMatchScoreForCandidate(candidate.id) ?? candidate.extractionConfidence;

  const handleSave = async () => {
    if (!formData || isSaving) return;
    setIsSaving(true);
    setExportError(null);
    try {
      const updatedCand: Candidate = {
        ...buildLiveCandidate(),
        updatedAt: new Date().toISOString(),
      };
      await saveCandidate(updatedCand);
      setFormData(updatedCand);
      setIsEditing(false);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3500);
    } catch (err) {
      console.error('Failed to save candidate updates:', err);
      setExportError(
        language === 'ar'
          ? 'فشل حفظ التعديلات في قاعدة البيانات. يرجى المحاولة مرة أخرى.'
          : 'Failed to save updates to Firestore.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const resolvedFileName =
    candidate.fileName || candidate.cvOriginalFileName || `${candidate.fullName}_CV.pdf`;
  const resolvedMimeType =
    candidate.fileType || candidate.mimeType || candidate.cvMimeType || 'application/pdf';

  const resolveCvBlob = async (): Promise<Blob | null> => {
    if (cachedCvBlob) return cachedCvBlob;

    if (candidate.r2Key) {
      const { blob } = await fetchCvBlobFromR2(candidate.r2Key, resolvedMimeType);
      setCachedCvBlob(blob);
      return blob;
    }

    // Legacy fallback for older candidates stored in Firestore chunks
    const assembled = await fetchCandidateCvBase64(candidate);
    if (assembled) {
      const blob = base64ToBlob(assembled, resolvedMimeType);
      setCachedCvBlob(blob);
      return blob;
    }
    return null;
  };

  const buildFallbackSummaryBlob = () => {
    const content = `ALMASA CONTRACTING CV ARCHIVE\n============================\nCandidate: ${candidate.fullName}\nEmail: ${candidate.email || '-'}\nPhone: ${candidate.phone || '-'}\nCurrent Position: ${candidate.currentJobTitle || '-'}\nExperience: ${candidate.totalExperienceYears ?? '-'} years\n\nSummary Excerpt:\n${candidate.cvTextExcerpt || 'No original binary CV file was uploaded for this record.'}`;
    return new Blob([content], { type: 'text/plain;charset=utf-8' });
  };

  const handleViewOriginalCV = async () => {
    setExportError(null);
    setIsLoadingViewCv(true);
    try {
      const loadedBlob = await resolveCvBlob();
      const blob = loadedBlob || buildFallbackSummaryBlob();
      const blobUrl = URL.createObjectURL(blob);

      revokeActivePreviewUrl();
      activePreviewUrlRef.current = blobUrl;
      setCvPreviewMime(blob.type || resolvedMimeType);
      setCvPreviewUrl(blobUrl);
    } catch (err: any) {
      console.error('Failed to load CV file:', err);
      const specificMsg = err instanceof Error && err.message ? err.message : null;
      setExportError(
        specificMsg ||
          (language === 'ar'
            ? 'فشل تحميل السيرة الذاتية من Cloudflare R2. يرجى المحاولة مرة أخرى.'
            : 'Failed to load CV file from Cloudflare R2. Please try again.')
      );
    } finally {
      setIsLoadingViewCv(false);
    }
  };

  const handleClosePreview = () => {
    revokeActivePreviewUrl();
    setCvPreviewUrl(null);
  };

  const handleDownloadOriginalCV = async () => {
    setExportError(null);
    setIsLoadingDownloadCv(true);
    try {
      const loadedBlob = await resolveCvBlob();
      if (loadedBlob) {
        const blobUrl = URL.createObjectURL(loadedBlob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = resolvedFileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
      } else {
        const blob = buildFallbackSummaryBlob();
        const blobUrl = URL.createObjectURL(blob);
        const baseName = (resolvedFileName || candidate.fullName || 'Candidate_CV').replace(
          /\.[^.]+$/,
          ''
        );
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = `${baseName}_Summary.txt`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
      }
    } catch (err: any) {
      console.error('Failed to download CV file:', err);
      const specificMsg = err instanceof Error && err.message ? err.message : null;
      setExportError(
        specificMsg ||
          (language === 'ar'
            ? 'فشل تنزيل السيرة الذاتية من Cloudflare R2. يرجى المحاولة مرة أخرى.'
            : 'Failed to download CV file from Cloudflare R2. Please try again.')
      );
    } finally {
      setIsLoadingDownloadCv(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="relative bg-white dark:bg-[#111B2E] rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-in fade-in zoom-in-95">
        {/* Modal Top Header */}
        <div className="bg-[#0F2942] dark:bg-[#0B1526] text-white p-5 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#8CCCF0] to-[#38BDF8] text-[#0F2942] flex items-center justify-center font-bold text-lg shadow-md">
              {candidate.fullName.charAt(0)}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                  {isRtl ? formatArabicCandidateName(candidate) : candidate.fullName}
                </h2>
                {isRtl && candidate.fullName && !(/[\u0600-\u06FF]/.test(candidate.fullName)) && (
                  <span className="text-xs text-slate-300 font-sans font-normal">
                    ({candidate.fullName})
                  </span>
                )}
                {candidate.isDemo && (
                  <span className="text-[10px] bg-amber-400 text-amber-950 font-bold px-2 py-0.5 rounded-full">
                    Demo
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300">
                {isRtl
                  ? translateArabicRole(candidate.currentJobTitle)
                  : candidate.currentJobTitle || 'Construction Professional'}{' '}
                •{' '}
                {isRtl
                  ? formatArabicLocation(candidate.currentLocation)
                  : candidate.currentLocation || 'Saudi Arabia'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap justify-end">
            <button
              type="button"
              onClick={scrollToInterviewQuestions}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all bg-[#8CCCF0] hover:bg-[#a6d8f5] text-[#173B5E] shadow-xs"
              title={
                language === 'ar'
                  ? 'الانتقال إلى قسم تجهيز أسئلة المقابلة من السيرة الذاتية'
                  : 'Jump to AI Interview Questions Guide'
              }
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>
                {language === 'ar' ? 'أسئلة المقابلة' : 'Interview Qs'}
                {liveCandidate.interviewQuestionsGuide?.questions?.length
                  ? ` (${liveCandidate.interviewQuestionsGuide.questions.length})`
                  : ''}
              </span>
            </button>

            <button
              type="button"
              onClick={handleExportCandidatePdf}
              disabled={isExportingPdf || isExportingArabicTablePdf}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white shadow-xs border border-rose-400/30"
              title={language === 'ar' ? 'خيار 1: إصدار بطاقة المرشح بصيغة PDF (صفحة A4 عمودية)' : 'Option 1: Export candidate dossier PDF (A4 Portrait)'}
            >
              {isExportingPdf ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
              ) : (
                <FileDown className="w-3.5 h-3.5 text-white" />
              )}
              <span>
                {isExportingPdf
                  ? language === 'ar'
                    ? 'جارٍ الإصدار...'
                    : 'Generating...'
                  : language === 'ar'
                  ? 'إصدار PDF (بطاقة)'
                  : 'PDF Card'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleExportCandidateArabicTablePdf}
              disabled={isExportingArabicTablePdf || isExportingPdf}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white shadow-xs border border-sky-400/30"
              title={language === 'ar' ? 'خيار 2: تحليل السيرة الذاتية بجدول عربي شامل PDF (صفحة A4 أفقية)' : 'Option 2: Export Arabic Table CV Analysis PDF (A4 Landscape)'}
            >
              {isExportingArabicTablePdf ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
              ) : (
                <Table2 className="w-3.5 h-3.5 text-white" />
              )}
              <span>
                {isExportingArabicTablePdf
                  ? language === 'ar'
                    ? 'جارٍ الإصدار...'
                    : 'Generating...'
                  : language === 'ar'
                  ? 'تحليل عربي PDF (جدول)'
                  : 'Arabic Table PDF'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleExportCandidateExcel}
              disabled={isExportingExcel}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs border border-emerald-400/30"
              title={language === 'ar' ? 'تصدير بيانات المرشح إلى ملف Excel (.xlsx)' : 'Export candidate to Excel (.xlsx)'}
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-white" />
              <span>{language === 'ar' ? 'تصدير إكسيل' : 'Export Excel'}</span>
            </button>

            {canEditCandidates && (
              <button
                onClick={() => setIsEditing(!isEditing)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  isEditing
                    ? 'bg-amber-400 text-amber-950'
                    : 'bg-[#1f4a75] hover:bg-[#285d94] text-white border border-white/10'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{isEditing ? t.common.cancel : t.profile.edit}</span>
              </button>
            )}

            <button
              onClick={onClose}
              className="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {exportPdfSuccess && (
          <div className="bg-rose-50 dark:bg-rose-500/15 text-rose-900 dark:text-rose-200 text-xs px-4 py-2 flex items-center gap-2 border-b border-rose-200 dark:border-rose-500/30 animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            <span className="font-bold">{exportPdfSuccess}</span>
          </div>
        )}

        {exportExcelSuccess && (
          <div className="bg-emerald-50 dark:bg-emerald-500/15 text-emerald-900 dark:text-emerald-200 text-xs px-4 py-2 flex items-center gap-2 border-b border-emerald-200 dark:border-emerald-500/30 animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span className="font-bold">
              {language === 'ar'
                ? `تم تصدير ملف Excel بنجاح للمرشح (${formatArabicCandidateName(candidate)}) باللغة العربية!`
                : `Successfully exported candidate (${candidate.fullName}) to Excel!`}
            </span>
          </div>
        )}

        {exportError && (
          <div className="bg-rose-50 dark:bg-rose-500/15 text-rose-800 dark:text-rose-200 text-xs px-4 py-2 flex items-center justify-between gap-2 border-b border-rose-200 dark:border-rose-500/30 animate-in fade-in">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              <span className="font-semibold">{exportError}</span>
            </div>
            <button onClick={() => setExportError(null)} className="text-rose-500 dark:text-rose-300 hover:text-rose-700 dark:hover:text-white">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {saveSuccess && (
          <div className="bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 text-xs px-4 py-2 flex items-center gap-2 border-b border-emerald-200 dark:border-emerald-500/30 font-bold">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>
              {language === 'ar'
                ? 'تم حفظ التعديلات بنجاح في قاعدة البيانات وتحديث التقرير!'
                : 'Changes successfully saved to Firestore database!'}
            </span>
          </div>
        )}

        {convertedEmployeeBanner && (
          <div className="bg-sky-50 dark:bg-sky-500/15 text-sky-900 dark:text-sky-200 text-xs px-4 py-2 flex items-center gap-2 border-b border-sky-200 dark:border-sky-500/30 font-bold">
            <UserCheck className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <span>{convertedEmployeeBanner}</span>
          </div>
        )}

        {/* Modal Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 bg-[#F8FAFC] dark:bg-[#0B1322]">
          {/* Quick Metrics Bar */}
          <div
            className={`grid grid-cols-2 ${
              typeof liveCandidate.interviewerRating === 'number' ? 'sm:grid-cols-5' : 'sm:grid-cols-4'
            } gap-3 bg-white dark:bg-[#111B2E] p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-xs`}
          >
            <div>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase">{t.candidates.table.totalExp}</span>
              <p className="text-base font-extrabold text-[#0F2942] dark:text-white mt-0.5 tabular-nums">
                {liveCandidate.totalExperienceYears !== null ? `${liveCandidate.totalExperienceYears} ${t.candidates.years}` : 'N/A'}
              </p>
            </div>
            <div>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase">{t.candidates.table.relevantExp}</span>
              <p className="text-base font-extrabold text-blue-700 dark:text-sky-400 mt-0.5 tabular-nums">
                {liveCandidate.relevantExperienceYears !== null ? `${liveCandidate.relevantExperienceYears} ${t.candidates.years}` : 'N/A'}
              </p>
            </div>
            <div>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase">{t.profile.confidence}</span>
              <p className="text-base font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5 tabular-nums">
                {liveCandidate.extractionConfidence || 95}%
              </p>
            </div>
            {typeof liveCandidate.interviewerRating === 'number' && (
              <div>
                <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 uppercase">
                  {t.pipeline.interviewerRating}
                </span>
                <p className="text-base font-extrabold text-amber-600 dark:text-amber-400 mt-0.5 flex items-center gap-1 tabular-nums">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                  <span>{liveCandidate.interviewerRating}%</span>
                  {isRtl && (
                    <span className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
                      ({getInterviewerRatingGradeAr(liveCandidate.interviewerRating)})
                    </span>
                  )}
                </p>
              </div>
            )}
            <div>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase">{t.candidates.table.status}</span>
              <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-1">
                {t.pipeline.stages[liveCandidate.recruitmentStatus] || liveCandidate.recruitmentStatus}
              </p>
            </div>
          </div>

          {/* Section 1: Personal & Contact Information */}
          <div className="bg-white dark:bg-[#111B2E] rounded-xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs">
            <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-2">
              <User className="w-4 h-4 text-[#0F2942] dark:text-sky-400" />
              {t.profile.personalDetails}
            </h3>

            {isEditing ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">Full Name</label>
                  <input
                    type="text"
                    value={formData.fullName}
                    onChange={e => setFormData({ ...formData, fullName: e.target.value })}
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">Phone</label>
                  <input
                    type="text"
                    value={formData.phone || ''}
                    onChange={e => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">Email</label>
                  <input
                    type="email"
                    value={formData.email || ''}
                    onChange={e => setFormData({ ...formData, email: e.target.value })}
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">Location</label>
                  <input
                    type="text"
                    value={formData.currentLocation || ''}
                    onChange={e => setFormData({ ...formData, currentLocation: e.target.value })}
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">Expected Salary</label>
                  <input
                    type="text"
                    value={formData.expectedSalary || ''}
                    onChange={e => setFormData({ ...formData, expectedSalary: e.target.value })}
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">Notice Period</label>
                  <input
                    type="text"
                    value={formData.noticePeriod || ''}
                    onChange={e => setFormData({ ...formData, noticePeriod: e.target.value })}
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">
                    {isRtl ? 'سنة التخرج' : 'Graduation Year'}
                  </label>
                  <input
                    type="text"
                    value={formData.graduationYear || ''}
                    onChange={e => setFormData({ ...formData, graduationYear: e.target.value })}
                    placeholder="مثال: 2018"
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">
                    {isRtl ? 'التقدير الأكاديمي' : 'Graduation Grade'}
                  </label>
                  <input
                    type="text"
                    value={formData.graduationGrade || ''}
                    onChange={e => setFormData({ ...formData, graduationGrade: e.target.value })}
                    placeholder="مثال: امتياز / جيد جداً / 3.8 GPA"
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">
                    {isRtl ? 'القسم / الوظيفة' : 'Department / Category'}
                  </label>
                  <select
                    value={formData.category || detectCandidateCategory(formData)}
                    onChange={e => setFormData({ ...formData, category: e.target.value as CandidateCategory })}
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-[#131F35] font-semibold text-slate-800 dark:text-slate-100"
                  >
                    {CATEGORIES_CONFIG.map(cat => (
                      <option key={cat.id} value={cat.id}>
                        {isRtl ? cat.titleAr : cat.titleEn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <FolderKanban className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400" />
                  <span>
                    {isRtl ? 'القسم: ' : 'Category: '}
                    <strong className="text-[#0F2942] dark:text-sky-300">
                      {getCategoryTitle(candidate.category || detectCandidateCategory(candidate), isRtl ? 'ar' : 'en')}
                    </strong>
                  </span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  <span className="tabular-nums">{candidate.phone || t.candidates.notProvided}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  <span className="truncate">{candidate.email || t.candidates.notProvided}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  <span>
                    {isRtl ? 'الموقع: ' : 'Location: '}
                    <strong className="text-slate-800 dark:text-slate-100">
                      {isRtl
                        ? formatArabicLocation(candidate.currentLocation)
                        : candidate.currentLocation || t.candidates.notProvided}
                    </strong>
                  </span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <DollarSign className="w-3.5 h-3.5 text-slate-400" />
                  <span>
                    {isRtl ? 'الراتب المتوقع: ' : 'Expected: '}
                    <strong className="text-slate-800 dark:text-slate-100">
                      {isRtl
                        ? translateArabicSalary(candidate.expectedSalary)
                        : candidate.expectedSalary || t.candidates.notProvided}
                    </strong>
                  </span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  <span>
                    {isRtl ? 'فترة الإشعار: ' : 'Notice: '}
                    <strong className="text-slate-800 dark:text-slate-100">
                      {isRtl
                        ? translateArabicNotice(candidate.noticePeriod)
                        : candidate.noticePeriod || t.candidates.notProvided}
                    </strong>
                  </span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <Building className="w-3.5 h-3.5 text-slate-400" />
                  <span>
                    {isRtl ? 'الشركة الحالية: ' : 'Current: '}
                    <strong className="text-slate-800 dark:text-slate-100">
                      {isRtl
                        ? translateArabicCompany(candidate.currentCompany)
                        : candidate.currentCompany || t.candidates.notProvided}
                    </strong>
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Section 2: Work & Project Experience */}
          <div className="bg-white dark:bg-[#111B2E] rounded-xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs">
            <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-[#0F2942] dark:text-sky-400" />
              {t.profile.workExperience}
            </h3>

            {candidate.constructionExperience && (
              <p className="text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-[#0D1627] p-3 rounded-lg mb-3 leading-relaxed border border-slate-100 dark:border-slate-800">
                {candidate.constructionExperience}
              </p>
            )}

            {candidate.projectExperience && candidate.projectExperience.length > 0 && (
              <div className="space-y-2.5">
                {candidate.projectExperience.map((proj, idx) => (
                  <div key={idx} className="p-3 rounded-lg bg-blue-50/40 dark:bg-sky-500/10 border border-blue-100/70 dark:border-sky-500/20 text-xs">
                    <div className="flex justify-between items-baseline font-bold text-[#0F2942] dark:text-sky-200">
                      <span>{proj.projectName}</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 font-normal">{proj.duration}</span>
                    </div>
                    {proj.role && <p className="text-[11px] font-semibold text-blue-700 dark:text-sky-400 mt-0.5">{proj.role}</p>}
                    {proj.description && <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">{proj.description}</p>}
                  </div>
                ))}
              </div>
            )}

            {candidate.previousCompanies && candidate.previousCompanies.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5 items-center">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Employers:</span>
                {candidate.previousCompanies.map(comp => (
                  <span key={comp} className="text-[11px] px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-md border border-slate-200/70 dark:border-slate-700">
                    {comp}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Section 3: Education & Skills */}
          <div className="bg-white dark:bg-[#111B2E] rounded-xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs">
            <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-[#0F2942] dark:text-sky-400" />
              {t.profile.educationSkills}
            </h3>

            <div className="text-xs space-y-1 mb-3">
              <p className="font-bold text-slate-900 dark:text-white">
                {isRtl
                  ? translateArabicDegree(candidate.educationLevel)
                  : candidate.educationLevel || t.candidates.notProvided}
              </p>
              <div className="text-slate-600 dark:text-slate-300 flex items-center gap-2 flex-wrap">
                <span>
                  {isRtl
                    ? translateArabicUniversity(candidate.university)
                    : candidate.university || 'University not stated'}
                </span>
                {candidate.graduationYear && (
                  <span>
                    • {isRtl ? `دفعة ${candidate.graduationYear}` : `Class of ${candidate.graduationYear}`}
                  </span>
                )}
                {candidate.graduationGrade && (
                  <span className="font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-500/30">
                    {isRtl
                      ? `التقدير: ${translateArabicGrade(candidate.graduationGrade)}`
                      : `Grade: ${candidate.graduationGrade}`}
                  </span>
                )}
              </div>
            </div>

            {/* Technical Skills */}
            <div className="mb-3">
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-1.5">Technical & Site Skills:</span>
              <div className="flex flex-wrap gap-1.5">
                {candidate.technicalSkills?.map(skill => (
                  <span key={skill} className="px-2 py-1 rounded bg-[#0F2942]/10 dark:bg-sky-500/15 text-[#0F2942] dark:text-sky-200 text-[11px] font-semibold border border-[#0F2942]/10 dark:border-sky-500/25">
                    {skill}
                  </span>
                ))}
              </div>
            </div>

            {/* Software Skills */}
            <div className="mb-3">
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-1.5">Software & CAD/BIM Tools:</span>
              <div className="flex flex-wrap gap-1.5">
                {candidate.softwareSkills?.map(soft => (
                  <span key={soft} className="px-2 py-1 rounded bg-cyan-50 dark:bg-cyan-500/15 text-cyan-800 dark:text-cyan-300 text-[11px] font-semibold border border-cyan-100 dark:border-cyan-500/25">
                    {soft}
                  </span>
                ))}
              </div>
            </div>

            {/* Certifications */}
            {candidate.certifications && candidate.certifications.length > 0 && (
              <div>
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-1.5">Certifications & Licenses:</span>
                <div className="flex flex-wrap gap-1.5">
                  {candidate.certifications.map(cert => (
                    <span key={cert} className="px-2 py-1 rounded bg-amber-50 dark:bg-amber-500/15 text-amber-900 dark:text-amber-300 text-[11px] font-semibold border border-amber-200 dark:border-amber-500/30">
                      {cert}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Executive Arabic Report Preview Section */}
          <div className="bg-emerald-50/50 dark:bg-emerald-950/20 rounded-xl p-4 border border-emerald-200/80 dark:border-emerald-500/25 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <h3 className="text-xs font-bold text-emerald-800 dark:text-emerald-300 uppercase tracking-wider flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                تحليل السيرة الذاتية المعتمد باللغة العربية
              </h3>
              <div className="flex items-center gap-2 flex-wrap">
                {/* Toggle between Table View and Card View */}
                <div className="inline-flex rounded-lg bg-white dark:bg-[#131F35] border border-emerald-200 dark:border-emerald-500/30 p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setArabicReportViewMode('table')}
                    className={`flex items-center gap-1 px-2 py-1 rounded-md transition-colors ${
                      arabicReportViewMode === 'table'
                        ? 'bg-[#0F2942] dark:bg-sky-600 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Table2 className="w-3 h-3" />
                    <span>عرض جدولي</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setArabicReportViewMode('cards')}
                    className={`flex items-center gap-1 px-2 py-1 rounded-md transition-colors ${
                      arabicReportViewMode === 'cards'
                        ? 'bg-[#0F2942] dark:bg-sky-600 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <LayoutGrid className="w-3 h-3" />
                    <span>عرض بطاقات</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleExportCandidateArabicTablePdf}
                  disabled={isExportingArabicTablePdf || isExportingPdf}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs font-bold shadow-xs transition-colors"
                  title="خيار 2: إصدار جدول التحليل العربي بصيغة PDF (صفحة A4 أفقية)"
                >
                  {isExportingArabicTablePdf ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-100" />
                  ) : (
                    <Table2 className="w-3.5 h-3.5 text-sky-100" />
                  )}
                  <span>{isExportingArabicTablePdf ? 'جارٍ الإصدار...' : 'تحليل جدولي PDF'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportCandidatePdf}
                  disabled={isExportingPdf || isExportingArabicTablePdf}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold shadow-xs transition-colors"
                  title="خيار 1: إصدار بطاقة المرشح بصيغة PDF (صفحة A4 عمودية)"
                >
                  {isExportingPdf ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-100" />
                  ) : (
                    <FileDown className="w-3.5 h-3.5 text-rose-100" />
                  )}
                  <span>{isExportingPdf ? 'جارٍ الإصدار...' : 'بطاقة PDF'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportCandidateExcel}
                  disabled={isExportingExcel}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors"
                  title="تصدير هذا التقرير إلى إكسيل"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-100" />
                  <span>Excel</span>
                </button>
              </div>
            </div>

            {arabicReportViewMode === 'table' ? (
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111B2E] shadow-2xs">
                <table dir="rtl" className="min-w-[1250px] w-full border-collapse text-[11px] text-right">
                  <thead>
                    <tr className="bg-[#0F2942] dark:bg-[#0B1526] text-white">
                      {EXECUTIVE_RESUME_ANALYSIS_COLUMNS.filter(
                        col => !['phone', 'email', 'recruitmentStatus'].includes(col.key)
                      ).map(col => (
                        <th
                          key={col.key}
                          className="py-2.5 px-2.5 font-bold border border-[#28527a] dark:border-slate-700 text-center align-middle whitespace-nowrap"
                        >
                          {col.headerAr}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="bg-white dark:bg-[#111B2E] text-slate-800 dark:text-slate-200">
                      {EXECUTIVE_RESUME_ANALYSIS_COLUMNS.filter(
                        col => !['phone', 'email', 'recruitmentStatus'].includes(col.key)
                      ).map(col => {
                        const scoreMap: Record<string, number> =
                          matchScore !== null && matchScore !== undefined
                            ? { [liveCandidate.id]: matchScore }
                            : {};
                        const val = col.getValue(liveCandidate, 0, scoreMap);
                        const isWide =
                          col.key === 'coursesAndCertifications' ||
                          col.key === 'careerHistoryWithPeriods' ||
                          col.key === 'projectsWithPeriods' ||
                          col.key === 'interviewerEvaluation' ||
                          col.key === 'hrNotes';
                        return (
                          <td
                            key={col.key}
                            className={`py-2.5 px-2.5 border border-slate-200 dark:border-slate-700/80 align-top whitespace-pre-line leading-relaxed ${
                              col.key === 'fullName' ? 'font-bold text-[#0F2942] dark:text-white' : ''
                            } ${col.key === 'aiScore' ? 'font-extrabold text-emerald-700 dark:text-emerald-400 text-center tabular-nums' : ''} ${
                              col.key === 'expectedSalary'
                                ? 'font-extrabold text-[#0F2942] dark:text-sky-300 bg-sky-50/70 dark:bg-sky-500/10 text-center whitespace-nowrap'
                                : ''
                            } ${
                              col.key === 'interviewerName'
                                ? 'font-bold text-[#0F2942] dark:text-amber-200 bg-amber-50/60 dark:bg-amber-500/10 text-center whitespace-nowrap'
                                : ''
                            } ${
                              col.key === 'interviewerEvaluation'
                                ? 'font-bold text-amber-900 dark:text-amber-200 bg-amber-50/60 dark:bg-amber-500/10'
                                : ''
                            } ${isWide ? 'min-w-[190px] max-w-[270px]' : ''}`}
                          >
                            {val !== null && val !== undefined && String(val).trim() !== ''
                              ? String(val)
                              : '—'}
                          </td>
                        );
                      })}
                    </tr>
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="bg-white dark:bg-[#131F35] p-3 rounded-lg border border-emerald-100 dark:border-emerald-500/20 space-y-1">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">اسم المرشح بالعربية:</span>
                  <p className="font-bold text-[#0F2942] dark:text-white text-sm">{formatArabicCandidateName(liveCandidate)}</p>
                </div>

                <div className="bg-white dark:bg-[#131F35] p-3 rounded-lg border border-emerald-100 dark:border-emerald-500/20 space-y-1">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">الخبرة الكلية:</span>
                  <p className="font-bold text-emerald-700 dark:text-emerald-400">{formatArabicTotalExperience(liveCandidate)}</p>
                </div>

                <div className="bg-white dark:bg-[#131F35] p-3 rounded-lg border border-emerald-100 dark:border-emerald-500/20 space-y-1">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">سنة التخرج والتقدير:</span>
                  <p className="font-bold text-emerald-800 dark:text-emerald-300">{formatArabicGraduationYearAndGrade(liveCandidate)}</p>
                </div>

                <div className="bg-white dark:bg-[#131F35] p-3 rounded-lg border border-emerald-100 dark:border-emerald-500/20 space-y-1">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">الراتب المتوقع:</span>
                  <p className="font-bold text-[#0F2942] dark:text-sky-300">{translateArabicSalary(liveCandidate.expectedSalary)}</p>
                </div>

                <div className="bg-white dark:bg-[#131F35] p-3 rounded-lg border border-emerald-100 dark:border-emerald-500/20 space-y-1 md:col-span-2">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">المؤهل والجامعة:</span>
                  <p className="text-slate-800 dark:text-slate-200 font-medium">{formatArabicQualificationAndUniversity(liveCandidate)}</p>
                </div>

                <div className="bg-white dark:bg-[#131F35] p-3 rounded-lg border border-emerald-100 dark:border-emerald-500/20 space-y-1 md:col-span-2">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">أحدث شركة ومسمى وظيفي:</span>
                  <p className="text-slate-800 dark:text-slate-200 font-semibold">{formatArabicCurrentJobAndCompany(liveCandidate)}</p>
                </div>

                <div className="bg-white dark:bg-[#131F35] p-3 rounded-lg border border-emerald-100 dark:border-emerald-500/20 space-y-1 md:col-span-2">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">أهم الكورسات والشهادات:</span>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{formatArabicCoursesAndCertifications(liveCandidate)}</p>
                </div>

                <div className="bg-white dark:bg-[#131F35] p-3 rounded-lg border border-emerald-100 dark:border-emerald-500/20 space-y-1 md:col-span-2">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
                    السجل الوظيفي والشركات السابقة (المسمى الوظيفي / الشركة / الفترة):
                  </span>
                  <p className="text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed font-sans bg-slate-50 dark:bg-[#0D1627] p-2.5 rounded border border-slate-100 dark:border-slate-800">
                    {formatArabicCareerHistoryWithPeriods(liveCandidate)}
                  </p>
                </div>

                <div className="bg-white dark:bg-[#131F35] p-3 rounded-lg border border-emerald-100 dark:border-emerald-500/20 space-y-1 md:col-span-2">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">المشاريع بفتراتها:</span>
                  <p className="text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed font-sans bg-blue-50/40 dark:bg-sky-500/10 p-2.5 rounded border border-blue-100 dark:border-sky-500/20">
                    {formatArabicProjectsWithPeriods(liveCandidate)}
                  </p>
                </div>

                <div className="bg-white dark:bg-[#131F35] p-3 rounded-lg border border-amber-200 dark:border-amber-500/30 space-y-1">
                  <span className="text-[11px] font-bold text-amber-800 dark:text-amber-300 block">اسم القائم بالمقابلة:</span>
                  <p className="text-[#0F2942] dark:text-amber-100 font-bold bg-amber-50/40 dark:bg-amber-500/10 p-2 rounded border border-amber-100 dark:border-amber-500/20">
                    {liveCandidate.interviewerName?.trim() || 'غير مذكور'}
                  </p>
                </div>

                <div className="bg-white dark:bg-[#131F35] p-3 rounded-lg border border-amber-200 dark:border-amber-500/30 space-y-1">
                  <span className="text-[11px] font-bold text-amber-800 dark:text-amber-300 block">تقييم القائم بالمقابلة:</span>
                  <p className="text-amber-950 dark:text-amber-100 font-semibold whitespace-pre-line leading-relaxed bg-amber-50/50 dark:bg-amber-500/10 p-2 rounded border border-amber-100 dark:border-amber-500/20">
                    {formatArabicInterviewerEvaluation(liveCandidate, false)}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Section 4: AI Extraction Evidence & Raw Summary */}
          {candidate.cvTextExcerpt && (
            <div className="bg-white dark:bg-[#111B2E] rounded-xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs">
              <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-slate-600 dark:text-sky-400" />
                {t.profile.aiExtractionSummary}
              </h3>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-mono bg-slate-50 dark:bg-[#0D1627] p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                {candidate.cvTextExcerpt}
              </p>
            </div>
          )}

          {/* Section 4b: AI Interview Questions Preparation Guide (CV-Based) */}
          <div ref={interviewQuestionsRef} className="scroll-mt-4">
            <InterviewQuestionsSection
              candidate={liveCandidate}
              vacancies={vacancies}
              canEdit={canEditCandidates}
              isHighlighted={highlightQuestionsSection}
              onSaveGuide={handleSaveInterviewGuide}
              onApplySuggestedRating={score => setInterviewerRating(score)}
            />
          </div>

          {/* Section 5: Recruiter Workflow & Status Management */}
          <div className="bg-white dark:bg-[#111B2E] rounded-xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#0F2942] dark:text-sky-400" />
              {t.profile.notesAndFeedback}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">{t.candidates.table.status}</label>
                <select
                  disabled={!canEditCandidates}
                  value={newStatus}
                  onChange={e => setNewStatus(e.target.value as RecruitmentStatus)}
                  className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100"
                >
                  {(
                    [
                      'New Application',
                      'Under Review',
                      'Shortlisted',
                      'Interview Scheduled',
                      'Interviewed',
                      'Offer Sent',
                      'Hired',
                      'Rejected',
                    ] as RecruitmentStatus[]
                  ).map(st => (
                    <option key={st} value={st}>
                      {t.pipeline.stages[st] || st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">{t.pipeline.interviewDate}</label>
                <input
                  disabled={!canEditCandidates}
                  type="date"
                  value={interviewDate ? interviewDate.slice(0, 10) : ''}
                  onChange={e => setInterviewDate(e.target.value)}
                  className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">{t.pipeline.interviewer}</label>
                <input
                  disabled={!canEditCandidates}
                  type="text"
                  placeholder="e.g. Dr. Tariq Al-Ghamdi"
                  value={interviewerName}
                  onChange={e => setInterviewerName(e.target.value)}
                  className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">{t.pipeline.feedback}</label>
                <input
                  disabled={!canEditCandidates}
                  type="text"
                  placeholder={isRtl ? 'ملاحظات وتقييم المقابلة...' : 'Evaluation feedback...'}
                  value={interviewFeedback}
                  onChange={e => setInterviewFeedback(e.target.value)}
                  className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">
                  {t.pipeline.interviewerRating}
                </label>
                <div className="flex items-center justify-between gap-2 p-1.5 px-2.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-slate-50/60 dark:bg-[#0D1627]">
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map(starIdx => {
                      const starScore = starIdx * 20;
                      const isFilled = interviewerRating !== null && interviewerRating >= starScore - 10;
                      return (
                        <button
                          key={starIdx}
                          type="button"
                          disabled={!canEditCandidates}
                          onClick={() => setInterviewerRating(starScore)}
                          className="p-0.5 transition-transform hover:scale-110 disabled:opacity-50"
                          title={`${starScore}%`}
                        >
                          <Star
                            className={`w-4 h-4 ${
                              isFilled
                                ? 'fill-amber-400 text-amber-500'
                                : 'text-slate-300 dark:text-slate-600 hover:text-amber-300'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <div className="relative flex items-center">
                      <input
                        disabled={!canEditCandidates}
                        type="number"
                        min={0}
                        max={100}
                        placeholder="0-100"
                        value={interviewerRating ?? ''}
                        onChange={e => {
                          const raw = e.target.value;
                          if (raw === '') {
                            setInterviewerRating(null);
                          } else {
                            const num = Number(raw);
                            if (!Number.isNaN(num)) {
                              setInterviewerRating(Math.max(0, Math.min(100, num)));
                            }
                          }
                        }}
                        className="w-16 px-2 py-1 text-center font-bold text-[#0F2942] dark:text-white bg-white dark:bg-[#131F35] border border-slate-300 dark:border-slate-700 rounded-md text-xs tabular-nums"
                      />
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 ms-1">%</span>
                    </div>

                    {interviewerRating !== null && (
                      <>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold whitespace-nowrap ${
                            interviewerRating >= 85
                              ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                              : interviewerRating >= 70
                              ? 'bg-sky-100 dark:bg-sky-500/20 text-sky-800 dark:text-sky-300'
                              : interviewerRating >= 60
                              ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                              : 'bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-300'
                          }`}
                        >
                          {getInterviewerRatingGradeAr(interviewerRating)}
                        </span>
                        {canEditCandidates && (
                          <button
                            type="button"
                            onClick={() => setInterviewerRating(null)}
                            className="p-0.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded"
                            title={isRtl ? 'مسح التقييم' : 'Clear rating'}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">
                  {t.pipeline.interviewerRecommendation}
                </label>
                <select
                  disabled={!canEditCandidates}
                  value={interviewerRecommendation || ''}
                  onChange={e =>
                    setInterviewerRecommendation(
                      (e.target.value || null) as Candidate['interviewerRecommendation']
                    )
                  }
                  className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-[#131F35] font-semibold text-slate-800 dark:text-slate-100"
                >
                  <option value="">
                    {isRtl ? '— لم يتم التحديد —' : '— Not Decided —'}
                  </option>
                  <option value="strongly_recommended">
                    {isRtl ? 'موصى به بشدة' : 'Strongly Recommended'}
                  </option>
                  <option value="recommended">
                    {isRtl ? 'موصى به للتعيين' : 'Recommended'}
                  </option>
                  <option value="hold">
                    {isRtl ? 'احتياطي / قيد المفاضلة' : 'Hold / Consider'}
                  </option>
                  <option value="not_recommended">
                    {isRtl ? 'غير مناسب' : 'Not Recommended'}
                  </option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1 text-xs">{t.candidates.addNotes}</label>
              <textarea
                disabled={!canEditCandidates}
                rows={2}
                value={hrNotes}
                onChange={e => setHrNotes(e.target.value)}
                placeholder="Confidential recruiter notes..."
                className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-xs"
              />
            </div>
          </div>
        </div>

        {/* Modal Bottom Action Bar */}
        <div className="bg-slate-50 dark:bg-[#0D1627] p-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleViewOriginalCV}
              disabled={isLoadingViewCv || isLoadingDownloadCv}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0F2942]/10 dark:bg-sky-500/15 hover:bg-[#0F2942]/20 dark:hover:bg-sky-500/25 disabled:opacity-60 text-[#0F2942] dark:text-sky-300 border border-[#0F2942]/20 dark:border-sky-500/30 text-xs font-semibold transition-colors"
              title={language === 'ar' ? 'عرض السيرة الذاتية الأصلية' : 'View Original CV'}
            >
              {isLoadingViewCv ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#0F2942] dark:text-sky-300" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
              <span>
                {isLoadingViewCv
                  ? language === 'ar'
                    ? 'جارٍ التحميل...'
                    : 'Loading CV...'
                  : language === 'ar'
                  ? 'عرض السيرة الذاتية'
                  : 'View CV'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleDownloadOriginalCV}
              disabled={isLoadingDownloadCv || isLoadingViewCv}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 disabled:opacity-60 text-slate-800 dark:text-slate-200 border border-slate-300/60 dark:border-slate-700 text-xs font-semibold transition-colors"
            >
              {isLoadingDownloadCv ? (
                <Loader2 className="w-4 h-4 animate-spin text-slate-700 dark:text-slate-300" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>
                {isLoadingDownloadCv
                  ? language === 'ar'
                    ? 'جارٍ التجهيز...'
                    : 'Preparing...'
                  : t.candidates.downloadCV}
              </span>
            </button>

            <button
              type="button"
              onClick={handleExportCandidatePdf}
              disabled={isExportingPdf || isExportingArabicTablePdf}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold shadow-xs transition-colors"
              title={language === 'ar' ? 'خيار 1: إصدار بطاقة المرشح بصيغة PDF (صفحة A4 عمودية)' : 'Option 1: Export Candidate Card PDF'}
            >
              {isExportingPdf ? (
                <Loader2 className="w-4 h-4 animate-spin text-rose-100" />
              ) : (
                <FileDown className="w-4 h-4 text-rose-100" />
              )}
              <span>
                {isExportingPdf
                  ? language === 'ar'
                    ? 'جارٍ الإصدار...'
                    : 'Exporting...'
                  : language === 'ar'
                  ? 'إصدار PDF (بطاقة)'
                  : 'PDF Card'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleExportCandidateArabicTablePdf}
              disabled={isExportingArabicTablePdf || isExportingPdf}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs font-semibold shadow-xs transition-colors"
              title={language === 'ar' ? 'خيار 2: تحليل السيرة الذاتية بجدول عربي PDF (صفحة A4 أفقية)' : 'Option 2: Export Arabic Table Analysis PDF'}
            >
              {isExportingArabicTablePdf ? (
                <Loader2 className="w-4 h-4 animate-spin text-sky-100" />
              ) : (
                <Table2 className="w-4 h-4 text-sky-100" />
              )}
              <span>
                {isExportingArabicTablePdf
                  ? language === 'ar'
                    ? 'جارٍ الإصدار...'
                    : 'Exporting...'
                  : language === 'ar'
                  ? 'تحليل عربي PDF (جدول)'
                  : 'Arabic Table PDF'}
              </span>
            </button>

            {(liveCandidate.interviewQuestionsGuide?.questions?.length ?? 0) > 0 && (
              <button
                type="button"
                onClick={handleExportInterviewAnalysisPdf}
                disabled={isExportingInterviewAnalysisPdf || isExportingPdf || isExportingArabicTablePdf}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white text-xs font-semibold shadow-xs transition-colors"
                title={
                  language === 'ar'
                    ? 'إصدار تقرير تحليل نتائج أسئلة المقابلة الشخصية PDF'
                    : 'Export Interview Questions Analysis PDF'
                }
              >
                {isExportingInterviewAnalysisPdf ? (
                  <Loader2 className="w-4 h-4 animate-spin text-purple-100" />
                ) : (
                  <BarChart3 className="w-4 h-4 text-purple-100" />
                )}
                <span>
                  {isExportingInterviewAnalysisPdf
                    ? language === 'ar'
                      ? 'جارٍ الإصدار...'
                      : 'Exporting...'
                    : language === 'ar'
                    ? 'تحليل أسئلة المقابلة PDF'
                    : 'Interview Analysis PDF'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportCandidateExcel}
              disabled={isExportingExcel}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-colors"
              title={language === 'ar' ? 'تصدير تقرير المرشح إلى ملف إكسيل (.xlsx)' : 'Export Candidate to Excel'}
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-100" />
              <span>{language === 'ar' ? 'تصدير إكسيل' : 'Export Excel'}</span>
            </button>

            {onOpenMatchModal && (
              <button
                onClick={() => {
                  onClose();
                  onOpenMatchModal(candidate);
                }}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-semibold shadow-xs transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                <span>{t.candidates.matchJob}</span>
              </button>
            )}

            {canEditCandidates &&
              (candidate.recruitmentStatus === 'Hired' || newStatus === 'Hired') && (
                existingConvertedEmployee ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 text-xs font-bold">
                    <UserCheck className="w-4 h-4" />
                    <span>
                      {language === 'ar'
                        ? `مسجل كموظف (${existingConvertedEmployee.employeeCode})`
                        : `Employee (${existingConvertedEmployee.employeeCode})`}
                    </span>
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={isConvertingEmployee}
                    onClick={handleQuickConvertToEmployee}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0F2942] hover:bg-[#173B5E] dark:bg-sky-600 dark:hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-bold shadow-xs transition-colors"
                  >
                    {isConvertingEmployee ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#8CCCF0]" />
                    ) : (
                      <UserCheck className="w-4 h-4 text-[#8CCCF0] dark:text-white" />
                    )}
                    <span>
                      {language === 'ar' ? 'ترحيل لسجل الموظفين' : 'Convert to Employee'}
                    </span>
                  </button>
                )
              )}

            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(true)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-600 hover:text-white text-rose-600 dark:text-rose-400 text-xs font-semibold border border-rose-200 dark:border-rose-500/30 transition-colors"
                title={language === 'ar' ? 'حذف المرشح وسيرته الذاتية نهائياً من Firebase' : 'Delete Candidate from Firebase'}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{language === 'ar' ? 'حذف المرشح' : 'Delete'}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {saveSuccess && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 text-xs font-bold animate-in fade-in">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>{language === 'ar' ? 'تم الحفظ!' : 'Saved!'}</span>
              </span>
            )}
            {canEditCandidates && (
              <button
                type="button"
                disabled={isSaving}
                onClick={handleSave}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F2942] hover:bg-[#173B5E] dark:bg-sky-600 dark:hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-bold shadow-xs transition-colors"
              >
                {isSaving ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#8CCCF0]" />
                ) : (
                  <Save className="w-4 h-4 text-[#8CCCF0] dark:text-white" />
                )}
                <span>
                  {isSaving
                    ? language === 'ar'
                      ? 'جارٍ الحفظ...'
                      : 'Saving...'
                    : t.profile.saveChanges}
                </span>
              </button>
            )}

            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white dark:bg-[#131F35] border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors"
            >
              {t.common.close}
            </button>
          </div>
        </div>

        {/* Delete Confirmation Dialog */}
        {showDeleteConfirm && (
          <div className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm rounded-2xl animate-in fade-in duration-200">
            <div className="bg-white dark:bg-[#111B2E] rounded-2xl max-w-sm w-full shadow-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 animate-in zoom-in-95 duration-200">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 border border-rose-100 dark:border-rose-500/30">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    {language === 'ar' ? 'حذف نهائي من Firebase' : 'Delete Candidate & CV'}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {language === 'ar'
                      ? `هل تريد مسح "${candidate.fullName}" نهائياً من قاعدة بيانات Firebase؟`
                      : `Are you sure you want to permanently delete "${candidate.fullName}" from Firebase?`}
                  </p>
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-500/15 text-rose-800 dark:text-rose-200 text-[11px] flex items-center gap-2 border border-rose-200 dark:border-rose-500/30">
                <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <span>
                  {language === 'ar'
                    ? 'تحذير: سيتم مسح بيانات المرشح وملف الـ CV بالكامل ولا يمكن التراجع.'
                    : 'Warning: This will wipe all data and uploaded CV. This cannot be undone.'}
                </span>
              </div>

              {deleteError && (
                <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/40 text-[11px] text-amber-900 dark:text-amber-200 font-semibold">
                  {deleteError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setDeleteError(null);
                    setShowDeleteConfirm(false);
                  }}
                  disabled={isDeleting}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="button"
                  onClick={handleDeleteCandidate}
                  disabled={isDeleting}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs"
                >
                  {isDeleting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>{language === 'ar' ? 'جارٍ الحذف...' : 'Deleting...'}</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{language === 'ar' ? 'نعم، حذف نهائي' : 'Yes, Delete Permanently'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
        {/* On-Demand Assembled CV Preview Overlay */}
        {cvPreviewUrl && (
          <div className="absolute inset-0 z-50 flex flex-col bg-slate-900/95 backdrop-blur-xs rounded-2xl overflow-hidden animate-in fade-in duration-200">
            <div className="flex items-center justify-between px-4 py-3 bg-[#173B5E] text-white border-b border-white/10">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-[#8CCCF0] shrink-0" />
                <span className="text-xs sm:text-sm font-bold truncate">{resolvedFileName}</span>
                {candidate.r2Key ? (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-sky-200 font-mono shrink-0">
                    R2
                  </span>
                ) : (
                  typeof candidate.totalChunks === 'number' && candidate.totalChunks > 0 && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-sky-200 font-mono shrink-0">
                      {candidate.totalChunks} {language === 'ar' ? 'أجزاء' : 'chunks'}
                    </span>
                  )
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={cvPreviewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{language === 'ar' ? 'فتح في نافذة جديدة' : 'Open in New Tab'}</span>
                </a>
                <button
                  type="button"
                  onClick={handleDownloadOriginalCV}
                  disabled={isLoadingDownloadCv}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t.candidates.downloadCV}</span>
                </button>
                <button
                  type="button"
                  onClick={handleClosePreview}
                  className="p-1.5 rounded-lg hover:bg-white/15 text-slate-200 hover:text-white transition-colors"
                  title={t.common.close}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-800 overflow-auto flex items-center justify-center p-2 sm:p-4">
              {cvPreviewMime.startsWith('image/') ? (
                <img
                  src={cvPreviewUrl}
                  alt={resolvedFileName}
                  className="max-w-full max-h-full object-contain rounded-lg shadow-lg bg-white"
                />
              ) : cvPreviewMime.includes('pdf') || cvPreviewMime.startsWith('text/') ? (
                <iframe
                  src={cvPreviewUrl}
                  title={resolvedFileName}
                  className="w-full h-full min-h-[65vh] rounded-lg bg-white border border-slate-700"
                />
              ) : (
                <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-700 rounded-2xl p-6 max-w-md text-center space-y-3 shadow-xl">
                  <FileText className="w-10 h-10 text-[#0F2942] dark:text-sky-400 mx-auto" />
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">{resolvedFileName}</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {language === 'ar'
                      ? 'تم تجميع ملف السيرة الذاتية بنجاح. هذا النوع من الملفات يتطلب التنزيل لفتحه في برنامج Word.'
                      : 'The CV file was assembled successfully. Please download this document format to open it.'}
                  </p>
                  <button
                    type="button"
                    onClick={handleDownloadOriginalCV}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F2942] hover:bg-[#173B5E] dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-xs font-bold"
                  >
                    <Download className="w-4 h-4" />
                    <span>{t.candidates.downloadCV}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
