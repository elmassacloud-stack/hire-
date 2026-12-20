import React, { useState, useEffect, useRef } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useRecruitment } from '../../context/RecruitmentContext';
import { useEvaluation } from '../../context/EvaluationContext';
import { useAuth } from '../../context/AuthContext';
import {
  Sparkles,
  Award,
  CheckCircle2,
  XCircle,
  FileText,
  User,
  Briefcase,
  AlertCircle,
  RefreshCw,
  MessageSquare,
  ShieldCheck,
  UploadCloud,
  Building2,
  UserCheck,
  UserPlus,
  FolderKanban,
  Trophy,
  Star,
  Check,
  X,
  ArrowRightLeft,
  Loader2,
  Layers,
  FileDown,
} from 'lucide-react';
import {
  Candidate,
  CandidateCategory,
  CandidateMatch,
  DepartmentPlacementResult,
  DepartmentRecommendationItem,
  ExtractionResultJSON,
} from '../../types';
import {
  CATEGORIES_CONFIG,
  detectCandidateCategory,
  getCategoryMeta,
  getCategoryTitle,
  renderCategoryIcon,
} from '../../utils/categoryClassifier';
import {
  formatArabicCandidateName,
  translateArabicRole,
  formatArabicRecruitmentStatus,
} from '../../utils/arabicTranslationUtils';
import { mapVacancyToCategory } from '../upload/UploadCenterView';
import {
  downloadDepartmentPlacementPdf,
  downloadVacancyMatchPdf,
} from '../../services/pdfService';
import { uploadCvToR2, getFirebaseBearerToken } from '../../services/r2Service';

interface MatchingViewProps {
  initialCandidate?: Candidate | null;
}

type MatchingMode = 'department_placement' | 'vacancy_match';

const fileToBase64 = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const cleanBase64 = result.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
      resolve(cleanBase64);
    };
    reader.onerror = err => reject(err);
  });

export const MatchingView: React.FC<MatchingViewProps> = ({ initialCandidate }) => {
  const { t, language, isRtl } = useLanguage();
  const {
    candidates,
    vacancies,
    evaluateMatch,
    matches,
    saveCandidate,
  } = useRecruitment();
  const { employees, convertCandidateToEmployee, saveEmployee } = useEvaluation();
  const { currentUser, canEditCandidates } = useAuth();

  // Dual mode switcher: 1) AI Smart Department Placement & Hiring  2) Specific Vacancy Match
  const [activeMode, setActiveMode] = useState<MatchingMode>('department_placement');

  const [selectedCandidateId, setSelectedCandidateId] = useState<string>(
    initialCandidate?.id || candidates[0]?.id || ''
  );
  const [selectedVacancyId, setSelectedVacancyId] = useState<string>(
    initialCandidate?.appliedJobId || vacancies[0]?.id || ''
  );

  // Sync when navigated from a candidate row's match button
  useEffect(() => {
    if (initialCandidate?.id) {
      setSelectedCandidateId(initialCandidate.id);
      if (initialCandidate.appliedJobId) {
        setSelectedVacancyId(initialCandidate.appliedJobId);
      }
    }
  }, [initialCandidate?.id]);

  // Ensure default candidate/vacancy selected once data loads
  useEffect(() => {
    if (!selectedCandidateId && candidates.length > 0) {
      setSelectedCandidateId(candidates[0].id);
    }
  }, [candidates, selectedCandidateId]);

  useEffect(() => {
    if (!selectedVacancyId && vacancies.length > 0) {
      setSelectedVacancyId(vacancies[0].id);
    }
  }, [vacancies, selectedVacancyId]);

  // Vacancy match state
  const [isEvaluating, setIsEvaluating] = useState<boolean>(false);
  const [evaluationError, setEvaluationError] = useState<string | null>(null);
  const [vacancyTargetDept, setVacancyTargetDept] = useState<CandidateCategory>('technical_office');

  // Department placement state (cached per candidateId)
  const [placementCache, setPlacementCache] = useState<Record<string, DepartmentPlacementResult>>({});
  const [isAnalyzingPlacement, setIsAnalyzingPlacement] = useState<boolean>(false);
  const [placementError, setPlacementError] = useState<string | null>(null);
  const [manualDeptChoice, setManualDeptChoice] = useState<CandidateCategory>('technical_office');
  const [manualRoleTitle, setManualRoleTitle] = useState<string>('');

  // Quick CV Upload state inside AI Matching tab
  const [isUploadingCv, setIsUploadingCv] = useState<boolean>(false);
  const [uploadStepText, setUploadStepText] = useState<string>('');
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const cvFileInputRef = useRef<HTMLInputElement>(null);

  // Action feedback state (placement / shortlist / hire / pdf)
  const [busyActionKey, setBusyActionKey] = useState<string | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 5000);
  };

  const handleExportPlacementPdf = async () => {
    if (!selectedCandidate || !currentPlacement) return;
    setIsExportingPdf(true);
    try {
      await downloadDepartmentPlacementPdf(
        selectedCandidate,
        currentPlacement,
        vacancies,
        language
      );
      showToast(
        isRtl
          ? 'تم إصدار وتحميل تقرير ترشيح الأقسام بالذكاء الاصطناعي (PDF) بنجاح.'
          : 'AI Department Placement PDF report downloaded.'
      );
    } catch (err) {
      console.error('Failed to export placement PDF:', err);
      setPlacementError(
        isRtl ? 'فشل إصدار ملف PDF. يرجى المحاولة مرة أخرى.' : 'Failed to export PDF report.'
      );
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleExportVacancyMatchPdf = async () => {
    if (!selectedCandidate || !selectedVacancy || !currentMatch) return;
    setIsExportingPdf(true);
    try {
      await downloadVacancyMatchPdf(
        selectedCandidate,
        selectedVacancy,
        currentMatch,
        language
      );
      showToast(
        isRtl
          ? 'تم إصدار وتحميل تقرير المطابقة مع الوظيفة الشاغرة (PDF) بنجاح.'
          : 'AI Vacancy Match PDF report downloaded.'
      );
    } catch (err) {
      console.error('Failed to export match PDF:', err);
      setEvaluationError(
        isRtl ? 'فشل إصدار ملف PDF. يرجى المحاولة مرة أخرى.' : 'Failed to export PDF report.'
      );
    } finally {
      setIsExportingPdf(false);
    }
  };

  const selectedCandidate = candidates.find(c => c.id === selectedCandidateId) || null;
  const selectedVacancy = vacancies.find(v => v.id === selectedVacancyId) || null;

  // Auto-sync vacancy target department when vacancy selection changes
  useEffect(() => {
    if (selectedVacancy) {
      setVacancyTargetDept(mapVacancyToCategory(selectedVacancy));
    }
  }, [selectedVacancy?.id]);

  // Sync manual department default to candidate's current category
  useEffect(() => {
    if (selectedCandidate) {
      setManualDeptChoice(selectedCandidate.category || detectCandidateCategory(selectedCandidate));
      setManualRoleTitle(
        isRtl
          ? translateArabicRole(selectedCandidate.currentJobTitle)
          : selectedCandidate.currentJobTitle || ''
      );
    }
  }, [selectedCandidate?.id, isRtl]);

  const currentMatch: CandidateMatch | undefined = matches.find(
    m => m.candidateId === selectedCandidateId && m.jobId === selectedVacancyId
  );

  const currentPlacement: DepartmentPlacementResult | undefined = selectedCandidateId
    ? placementCache[selectedCandidateId]
    : undefined;

  const existingEmployeeRecord = selectedCandidate
    ? employees.find(e => e.sourceCandidateId === selectedCandidate.id)
    : undefined;

  // =====================================================
  // Mode 1: AI Department Placement Analysis
  // =====================================================
  const runDepartmentPlacementForCandidate = async (candidateObj: Candidate) => {
    setIsAnalyzingPlacement(true);
    setPlacementError(null);
    try {
      const res = await fetch('/api/recommend-department', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidate: candidateObj,
          vacancies,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || (isRtl ? 'تعذر تشغيل تحليل ترشيح الأقسام.' : 'AI placement analysis failed.'));
      }
      const result: DepartmentPlacementResult = data.data;
      setPlacementCache(prev => ({
        ...prev,
        [candidateObj.id]: result,
      }));
      if (result.bestDepartmentId) {
        setManualDeptChoice(result.bestDepartmentId);
        const topRec = result.recommendations?.[0];
        if (topRec) {
          setManualRoleTitle(isRtl ? topRec.recommendedRoleTitleAr : topRec.recommendedRoleTitleEn);
        }
      }
    } catch (err: any) {
      console.error('Department placement error:', err);
      setPlacementError(
        err?.message ||
          (isRtl ? 'حدث خطأ أثناء تحليل السيرة الذاتية وترشيح الأقسام.' : 'Failed to run department placement analysis.')
      );
    } finally {
      setIsAnalyzingPlacement(false);
    }
  };

  const handleRunPlacement = async () => {
    if (!selectedCandidate) {
      setPlacementError(isRtl ? 'يرجى اختيار مرشح أو رفع سيرة ذاتية أولاً.' : 'Please select a candidate or upload a CV first.');
      return;
    }
    await runDepartmentPlacementForCandidate(selectedCandidate);
  };

  // =====================================================
  // Instant CV Upload -> Extract -> Save -> Auto AI Placement
  // =====================================================
  const handleQuickCvUpload = async (file: File) => {
    if (file.size > 25 * 1024 * 1024) {
      setPlacementError(
        isRtl
          ? `الملف "${file.name}" يتجاوز الحد الأقصى المسموح به (25 ميجابايت).`
          : `File "${file.name}" exceeds the 25MB limit.`
      );
      return;
    }

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const allowedExts = ['pdf', 'docx', 'doc', 'png', 'jpg', 'jpeg', 'webp', 'txt'];
    if (!allowedExts.includes(ext)) {
      setPlacementError(
        isRtl
          ? 'التنسيق غير مدعوم. يرجى رفع ملف PDF أو DOCX أو صورة (PNG/JPG) أو TXT.'
          : 'Unsupported file format. Please upload PDF, DOCX, PNG/JPG, or TXT.'
      );
      return;
    }

    const extMimeMap: Record<string, string> = {
      pdf: 'application/pdf',
      docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      doc: 'application/msword',
      png: 'image/png',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      webp: 'image/webp',
      txt: 'text/plain',
    };
    const mimeType = file.type || extMimeMap[ext] || 'application/octet-stream';

    setIsUploadingCv(true);
    setPlacementError(null);
    setUploadStepText(
      isRtl
        ? `جارٍ قراءة وتحليل السيرة الذاتية "${file.name}" بالذكاء الاصطناعي...`
        : `Reading and extracting "${file.name}" with AI...`
    );

    try {
      const base64 = await fileToBase64(file);

      const idToken = await getFirebaseBearerToken();
      const extractRes = await fetch('/api/extract-cv', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          fileBase64: base64,
          mimeType,
          fileName: file.name,
        }),
      });
      const extractData = await extractRes.json();
      if (!extractRes.ok || !extractData.success) {
        throw new Error(extractData.error || 'CV extraction failed');
      }

      const data: ExtractionResultJSON = extractData.data;
      const detectedCat = detectCandidateCategory(data as any);
      const candidateId = `cand_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

      const r2Upload = await uploadCvToR2({
        file,
        fileName: file.name,
        mimeType,
        department: detectedCat,
      });

      const resolvedName = (data.fullName || file.name.replace(/\.[^.]+$/, '')).slice(0, 200);
      const resolvedNameAr = (
        data.fullNameAr ||
        data.fullNameArabic ||
        formatArabicCandidateName({ fullName: resolvedName })
      )
        .trim()
        .slice(0, 200);
      const resolvedNameEn = (
        data.fullNameEn ||
        (!/[\u0600-\u06FF]/.test(resolvedName) ? resolvedName : '')
      )
        .trim()
        .slice(0, 200) || null;
      const resolvedKeywords = Array.from(
        new Set(
          [
            ...(Array.isArray(data.searchKeywords) ? data.searchKeywords : []),
            data.appliedJobTitle || '',
            data.currentJobTitle || '',
            data.currentRoleAndCompanyArabic || '',
            r2Upload.department || detectedCat,
          ]
            .map(k => (typeof k === 'string' ? k.trim().slice(0, 100) : ''))
            .filter(Boolean)
        )
      ).slice(0, 60);

      const newCandidate: Candidate = {
        id: candidateId,
        candidateId,
        fullName: resolvedName,
        fullNameAr: resolvedNameAr,
        fullNameEn: resolvedNameEn,
        searchKeywords: resolvedKeywords,
        phone: data.phone,
        email: data.email,
        currentLocation: data.currentLocation,
        appliedJobId: null,
        appliedJobTitle: data.appliedJobTitle || data.currentJobTitle || (isRtl ? 'تقييم وتسكين ذكي' : 'AI Placement Review'),
        currentJobTitle: data.currentJobTitle,
        category: detectedCat,
        totalExperienceYears: data.totalExperienceYears,
        relevantExperienceYears: data.relevantExperienceYears,
        currentCompany: data.currentCompany,
        previousCompanies: data.previousCompanies || [],
        educationLevel: data.educationLevel,
        university: data.university,
        graduationYear: data.graduationYear,
        graduationGrade: data.graduationGrade || null,
        technicalSkills: data.technicalSkills || [],
        softwareSkills: data.softwareSkills || [],
        constructionExperience: data.constructionExperience,
        projectExperience: data.projectExperience || [],
        certifications: data.certifications || [],
        languages: data.languages || [],
        currentSalary: data.currentSalary,
        expectedSalary: data.expectedSalary,
        noticePeriod: data.noticePeriod,
        fullNameArabic: resolvedNameAr,
        totalExperienceFormattedArabic:
          data.totalExperienceFormattedArabic ||
          (data.totalExperienceYears ? `${data.totalExperienceYears} سنة` : null),
        qualificationAndUniversityArabic: data.qualificationAndUniversityArabic || null,
        currentRoleAndCompanyArabic: data.currentRoleAndCompanyArabic || null,
        coursesAndCertificationsArabic: data.coursesAndCertificationsArabic || null,
        careerHistoryWithPeriodsArabic: data.careerHistoryWithPeriodsArabic || null,
        r2Key: r2Upload.r2Key.slice(0, 500),
        fileUrl: r2Upload.fileUrl.slice(0, 1000),
        fileType: r2Upload.fileType.slice(0, 100),
        department: r2Upload.department.slice(0, 100),
        cvStoragePath: r2Upload.r2Key.slice(0, 500),
        cvOriginalFileName: r2Upload.fileName.slice(0, 255),
        cvMimeType: r2Upload.fileType.slice(0, 100),
        fileName: r2Upload.fileName.slice(0, 255),
        mimeType: r2Upload.fileType.slice(0, 100),
        totalChunks: 0,
        cvTextExcerpt: data.evidenceSummary,
        extractionStatus: 'completed',
        extractionConfidence: data.extractionConfidence || 90,
        missingFields: data.missingFields || [],
        duplicateStatus: 'unique',
        recruitmentStatus: 'New Application',
        hrNotes: isRtl
          ? 'تم رفع السيرة الذاتية عبر تبويب المطابقة الذكية لتقييمها وترشيح أنسب قسم.'
          : 'Uploaded via AI Smart Matching for automated department placement evaluation.',
        assignedRecruiterId: currentUser?.uid || 'hr_admin',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        createdBy: currentUser?.email || 'elmassacloud@gmail.com',
        isDemo: false,
      };

      setUploadStepText(
        isRtl
          ? 'تم حفظ المرشح في القاعدة — جارٍ تقييم وترشيح أفضل 3 أقسام مناسبة...'
          : 'Candidate saved — analyzing best-fit departments with AI...'
      );

      await saveCandidate(newCandidate, { skipAuditLog: true });
      setSelectedCandidateId(newCandidate.id);

      // Immediately run AI Department Placement on the newly uploaded candidate!
      await runDepartmentPlacementForCandidate(newCandidate);
      showToast(
        isRtl
          ? `تم تحليل السيرة الذاتية للمرشح «${formatArabicCandidateName(newCandidate)}» وترشيح أنسب الأقسام بنجاح.`
          : `Successfully extracted "${newCandidate.fullName}" and generated AI department recommendations.`
      );
    } catch (err: any) {
      console.error('Quick CV upload failed:', err);
      setPlacementError(
        err?.message ||
          (isRtl ? 'تعذر قراءة السيرة الذاتية المرفوعة. يرجى المحاولة مرة أخرى.' : 'Failed to process uploaded CV.')
      );
    } finally {
      setIsUploadingCv(false);
      setUploadStepText('');
      if (cvFileInputRef.current) {
        cvFileInputRef.current.value = '';
      }
    }
  };

  // =====================================================
  // Mode 2: Specific Vacancy Matching
  // =====================================================
  const handleRunVacancyMatch = async () => {
    if (!selectedCandidateId || !selectedVacancyId) {
      setEvaluationError(
        isRtl
          ? 'يرجى اختيار المرشح والوظيفة الشاغرة أولاً.'
          : 'Please select both a candidate and a job vacancy.'
      );
      return;
    }

    setIsEvaluating(true);
    setEvaluationError(null);

    try {
      await evaluateMatch(selectedCandidateId, selectedVacancyId);
    } catch (err: any) {
      console.error('Error running AI matching:', err);
      setEvaluationError(err?.message || 'AI evaluation failed');
    } finally {
      setIsEvaluating(false);
    }
  };

  // =====================================================
  // Shared Direct HR Action Handlers (Place / Shortlist / Hire to Employees)
  // =====================================================
  const executeHrDecision = async (params: {
    action: 'assign_dept' | 'shortlist' | 'hire_employee';
    departmentId: CandidateCategory;
    roleTitle: string;
    score?: number;
    vacancyId?: string | null;
    actionKey: string;
  }) => {
    if (!selectedCandidate || !canEditCandidates) return;

    setBusyActionKey(params.actionKey);
    const deptLabel = getCategoryTitle(params.departmentId, language);
    const candDisplayName = isRtl
      ? formatArabicCandidateName(selectedCandidate)
      : selectedCandidate.fullName;

    try {
      const scoreTag = typeof params.score === 'number' ? ` (${params.score}%)` : '';
      const aiNoteLine = isRtl
        ? `تسكين/قرار بناءً على تقييم AI: قسم «${deptLabel}» — المسمى المقترح: ${params.roleTitle}${scoreTag}`
        : `AI-assisted placement: Department "${deptLabel}" — Role: ${params.roleTitle}${scoreTag}`;

      const mergedNotes = selectedCandidate.hrNotes
        ? `${selectedCandidate.hrNotes}\n${aiNoteLine}`.slice(0, 4000)
        : aiNoteLine;

      const updatedStatus =
        params.action === 'hire_employee'
          ? 'Hired'
          : params.action === 'shortlist'
          ? 'Shortlisted'
          : selectedCandidate.recruitmentStatus;

      const updatedCandidate: Candidate = {
        ...selectedCandidate,
        category: params.departmentId,
        appliedJobTitle: params.roleTitle || selectedCandidate.appliedJobTitle,
        appliedJobId: params.vacancyId ?? selectedCandidate.appliedJobId,
        recruitmentStatus: updatedStatus,
        hrNotes: mergedNotes,
        updatedAt: new Date().toISOString(),
      };

      await saveCandidate(updatedCandidate);

      if (params.action === 'shortlist') {
        showToast(
          isRtl
            ? `تم تسكين «${candDisplayName}» في قسم «${deptLabel}» وإدراجه في القائمة المختصرة بنجاح.`
            : `"${candDisplayName}" assigned to "${deptLabel}" and moved to Shortlisted.`
        );
      } else if (params.action === 'hire_employee') {

        if (existingEmployeeRecord) {
          // Update existing employee's department & job title
          await saveEmployee({
            ...existingEmployeeRecord,
            department: params.departmentId,
            jobTitle: params.roleTitle || existingEmployeeRecord.jobTitle,
            notes: `${existingEmployeeRecord.notes ? existingEmployeeRecord.notes + '\n' : ''}${aiNoteLine}`,
            updatedAt: new Date().toISOString(),
          });
          showToast(
            isRtl
              ? `تم تحديث سجل الموظف (${existingEmployeeRecord.employeeCode}) ونقله إلى قسم «${deptLabel}» بنجاح!`
              : `Updated employee (${existingEmployeeRecord.employeeCode}) to department "${deptLabel}"!`
          );
        } else {
          const newEmp = await convertCandidateToEmployee(updatedCandidate, {
            department: params.departmentId,
            jobTitle: params.roleTitle || updatedCandidate.appliedJobTitle || updatedCandidate.currentJobTitle || 'موظف',
            notes: aiNoteLine,
          });
          showToast(
            isRtl
              ? `تم تعيين «${candDisplayName}» وترحيله لسجل الموظفين في قسم «${deptLabel}» بكود (${newEmp.employeeCode})!`
              : `Hired "${candDisplayName}" and added to Employees in "${deptLabel}" (${newEmp.employeeCode})!`
          );
        }
      } else {
        showToast(
          isRtl
            ? `تم تسكين «${candDisplayName}» في قسم «${deptLabel}» بنجاح.`
            : `"${candDisplayName}" placed in department "${deptLabel}" successfully.`
        );
      }
    } catch (err: any) {
      console.error('Failed to execute HR decision:', err);
      const errMsg =
        err?.message ||
        (isRtl ? 'حدث خطأ أثناء تنفيذ القرار. يرجى المحاولة مرة أخرى.' : 'Failed to save placement decision.');
      if (activeMode === 'department_placement') {
        setPlacementError(errMsg);
      } else {
        setEvaluationError(errMsg);
      }
    } finally {
      setBusyActionKey(null);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 rtl:right-auto rtl:left-5 z-50 bg-[#0F2942] dark:bg-[#0B1526] text-white px-4 py-3 rounded-xl shadow-xl flex items-center gap-3 border border-white/15 dark:border-sky-400/25 max-w-md animate-in slide-in-from-top duration-300">
          <CheckCircle2 className="w-5 h-5 text-[#8CCCF0] shrink-0" />
          <span className="text-xs sm:text-sm font-semibold leading-snug">{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-slate-300 hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Header & Dual Mode Switcher */}
      <div className="almasa-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-cyan-100 dark:bg-cyan-500/15 text-cyan-800 dark:text-cyan-300 border border-cyan-200/80 dark:border-cyan-500/25 flex items-center justify-center font-bold shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F2942] dark:text-white tracking-tight">
                  {t.matching.title}
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                  {isRtl
                    ? 'تقييم ذكي لترشيح أنسب قسم وتسكين أو توظيف المرشحين مباشرةً، أو مطابقة تفصيلية مع وظيفة شاغرة محددة.'
                    : 'AI-driven department placement & instant hiring, plus detailed matching against specific open vacancies.'}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-blue-50/80 dark:bg-sky-500/10 border border-blue-200 dark:border-sky-500/25 text-blue-900 dark:text-sky-200 rounded-xl px-3.5 py-2 text-xs flex items-center gap-2 max-w-md">
            <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-sky-400 shrink-0" />
            <span className="font-medium text-[11px] leading-tight">
              {t.matching.scoringMethodology}
            </span>
          </div>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-1.5 rounded-2xl bg-slate-100 dark:bg-[#0B1324] border border-slate-200/80 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setActiveMode('department_placement')}
            className={`flex items-center justify-center gap-2.5 px-4 py-3 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              activeMode === 'department_placement'
                ? 'bg-[#0F2942] dark:bg-sky-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-[#0F2942] dark:hover:text-white hover:bg-white/80 dark:hover:bg-slate-800/60'
            }`}
          >
            <Building2 className={`w-4 h-4 ${activeMode === 'department_placement' ? 'text-[#8CCCF0] dark:text-white' : 'text-slate-500 dark:text-slate-400'}`} />
            <span>
              {isRtl
                ? 'ترشيح أنسب قسم والتسكين / التوظيف الفوري'
                : 'AI Department Placement & Direct Hiring'}
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                activeMode === 'department_placement'
                  ? 'bg-[#8CCCF0] text-[#0F2942] dark:bg-white/20 dark:text-white'
                  : 'bg-cyan-100 dark:bg-cyan-500/15 text-cyan-800 dark:text-cyan-300'
              }`}
            >
              {isRtl ? 'جديد' : 'NEW'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveMode('vacancy_match')}
            className={`flex items-center justify-center gap-2.5 px-4 py-3 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              activeMode === 'vacancy_match'
                ? 'bg-[#0F2942] dark:bg-sky-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-[#0F2942] dark:hover:text-white hover:bg-white/80 dark:hover:bg-slate-800/60'
            }`}
          >
            <Briefcase className={`w-4 h-4 ${activeMode === 'vacancy_match' ? 'text-[#8CCCF0] dark:text-white' : 'text-slate-500 dark:text-slate-400'}`} />
            <span>
              {isRtl
                ? 'مطابقة تفصيلية مع وظيفة شاغرة محددة'
                : 'Match Against Specific Job Vacancy'}
            </span>
          </button>
        </div>

        {/* ============================================================ */}
        {/* MODE 1 CONTROLS: Candidate Picker + Instant CV Upload Zone   */}
        {/* ============================================================ */}
        {activeMode === 'department_placement' && (
          <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              {/* Left / Primary: Select Existing Candidate */}
              <div className="lg:col-span-7 bg-slate-50/80 dark:bg-[#0D1627] rounded-xl p-4 border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between gap-3">
                <div>
                  <label className="text-xs font-bold text-[#0F2942] dark:text-slate-200 mb-1.5 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-cyan-600 dark:text-sky-400" />
                    <span>
                      {isRtl
                        ? 'الخيار 1: اختر مرشحاً أو موظفاً من قاعدة البيانات'
                        : 'Option 1: Select an Existing Candidate'}
                    </span>
                  </label>
                  <select
                    value={selectedCandidateId}
                    onChange={e => setSelectedCandidateId(e.target.value)}
                    disabled={isUploadingCv || isAnalyzingPlacement}
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm bg-white dark:bg-[#131F35] font-semibold text-slate-800 dark:text-slate-100 focus:border-[#0F2942] dark:focus:border-sky-400 focus:outline-hidden"
                  >
                    {candidates.length === 0 && (
                      <option value="">
                        {isRtl ? 'لا يوجد مرشحون بعد — ارفع سيرة ذاتية من اليسار' : 'No candidates yet — upload a CV'}
                      </option>
                    )}
                    {candidates.map(c => {
                      const cat = c.category || detectCandidateCategory(c);
                      const catName = getCategoryTitle(cat, language);
                      return (
                        <option key={c.id} value={c.id}>
                          {isRtl ? formatArabicCandidateName(c) : c.fullName} —{' '}
                          {isRtl ? translateArabicRole(c.currentJobTitle) : c.currentJobTitle || 'Candidate'} (
                          {c.totalExperienceYears ?? '?'} {isRtl ? 'سنوات' : 'yrs'}) • [{catName}]
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  {selectedCandidate && (
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#131F35] border border-slate-200 dark:border-slate-700 font-semibold">
                        <FolderKanban className="w-3 h-3 text-[#0F2942] dark:text-sky-400" />
                        {isRtl ? 'القسم الحالي:' : 'Current Dept:'}{' '}
                        <strong className="text-[#0F2942] dark:text-white">
                          {getCategoryTitle(
                            selectedCandidate.category || detectCandidateCategory(selectedCandidate),
                            language
                          )}
                        </strong>
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#131F35] border border-slate-200 dark:border-slate-700 font-semibold">
                        {isRtl
                          ? formatArabicRecruitmentStatus(selectedCandidate.recruitmentStatus)
                          : selectedCandidate.recruitmentStatus}
                      </span>
                      {existingEmployeeRecord && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300 font-bold">
                          <UserCheck className="w-3 h-3" />
                          {isRtl
                            ? `مسجل كموظف (${existingEmployeeRecord.employeeCode})`
                            : `Employee (${existingEmployeeRecord.employeeCode})`}
                        </span>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={isAnalyzingPlacement || isUploadingCv || !selectedCandidate}
                    onClick={handleRunPlacement}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F2942] hover:bg-[#173B5E] dark:bg-sky-600 dark:hover:bg-sky-500 disabled:opacity-45 text-white text-xs sm:text-sm font-bold shadow-xs transition-all ms-auto"
                  >
                    {isAnalyzingPlacement ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin text-[#8CCCF0] dark:text-white" />
                        <span>
                          {isRtl ? 'جارٍ تقييم الأقسام الأنسب...' : 'Analyzing Best Departments...'}
                        </span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4 text-[#8CCCF0] dark:text-white" />
                        <span>
                          {currentPlacement
                            ? isRtl
                              ? 'إعادة تحليل وترشيح الأقسام'
                              : 'Re-analyze Departments'
                            : isRtl
                            ? 'تحليل وترشيح أنسب قسم بالذكاء الاصطناعي'
                            : 'Analyze & Recommend Best Departments'}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Right / Quick Direct CV Upload Zone */}
              <div
                onDragOver={e => {
                  e.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={e => {
                  e.preventDefault();
                  setIsDraggingFile(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file && !isUploadingCv) handleQuickCvUpload(file);
                }}
                className={`lg:col-span-5 rounded-xl p-4 border-2 border-dashed transition-all flex flex-col items-center justify-center text-center gap-2 ${
                  isDraggingFile
                    ? 'border-[#0F2942] dark:border-sky-400 bg-sky-50 dark:bg-sky-500/15'
                    : 'border-sky-300/80 dark:border-sky-500/35 bg-sky-50/40 dark:bg-sky-950/25 hover:bg-sky-50/80 dark:hover:bg-sky-950/40'
                }`}
              >
                <input
                  ref={cvFileInputRef}
                  type="file"
                  accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,.txt"
                  className="hidden"
                  onChange={e => {
                    const file = e.target.files?.[0];
                    if (file) handleQuickCvUpload(file);
                  }}
                />
                {isUploadingCv ? (
                  <div className="py-2 space-y-2">
                    <Loader2 className="w-7 h-7 animate-spin text-[#0F2942] dark:text-sky-400 mx-auto" />
                    <p className="text-xs font-bold text-[#0F2942] dark:text-sky-200">{uploadStepText}</p>
                  </div>
                ) : (
                  <>
                    <div className="w-9 h-9 rounded-xl bg-white dark:bg-[#131F35] border border-sky-200 dark:border-sky-500/30 text-[#0F2942] dark:text-sky-400 flex items-center justify-center shadow-2xs">
                      <UploadCloud className="w-5 h-5 text-cyan-600 dark:text-sky-400" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-[#0F2942] dark:text-white">
                        {isRtl
                          ? 'الخيار 2: ارفع سيرة ذاتية جديدة للتقييم والتسكين الفوري'
                          : 'Option 2: Upload New CV for Instant Placement'}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {isRtl
                          ? 'اسحب ملف (PDF / DOCX / صورة) هنا ليقرأه الـ AI ويرشّح لك أفضل قسم فوراً'
                          : 'Drop PDF, DOCX, or Image to extract & rank best-fit departments automatically'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!canEditCandidates || isAnalyzingPlacement}
                      onClick={() => cvFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white dark:bg-[#131F35] hover:bg-[#0F2942] dark:hover:bg-sky-600 hover:text-white text-[#0F2942] dark:text-sky-300 border border-[#0F2942]/25 dark:border-sky-500/35 text-xs font-bold transition-colors shadow-2xs disabled:opacity-50"
                    >
                      <UploadCloud className="w-3.5 h-3.5" />
                      <span>{isRtl ? 'اختيار ملف السيرة الذاتية' : 'Choose CV File'}</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {placementError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-800 dark:text-rose-200 text-xs border border-rose-200 dark:border-rose-500/30 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <span>{placementError}</span>
              </div>
            )}
          </div>
        )}

        {/* ============================================================ */}
        {/* MODE 2 CONTROLS: Specific Vacancy Match                      */}
        {/* ============================================================ */}
        {activeMode === 'vacancy_match' && (
          <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-slate-400" />
                  {t.matching.selectCandidate}
                </label>
                <select
                  value={selectedCandidateId}
                  onChange={e => setSelectedCandidateId(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm bg-slate-50/60 dark:bg-[#131F35] font-semibold text-slate-800 dark:text-slate-100 focus:border-[#0F2942] dark:focus:border-sky-400 outline-none"
                >
                  {candidates.map(c => (
                    <option key={c.id} value={c.id}>
                      {isRtl ? formatArabicCandidateName(c) : c.fullName} —{' '}
                      {isRtl ? translateArabicRole(c.currentJobTitle) : c.currentJobTitle || 'Engineer'} (
                      {c.totalExperienceYears ?? '?'} {isRtl ? 'سنوات' : 'yrs exp'})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5 flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-slate-400" />
                  {t.matching.selectVacancy}
                </label>
                <select
                  value={selectedVacancyId}
                  onChange={e => setSelectedVacancyId(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm bg-slate-50/60 dark:bg-[#131F35] font-semibold text-slate-800 dark:text-slate-100 focus:border-[#0F2942] dark:focus:border-sky-400 outline-none"
                >
                  {vacancies.map(v => (
                    <option key={v.id} value={v.id}>
                      {v.jobTitle} — {v.department} ({v.minimumExperience}-{v.maximumExperience}{' '}
                      {isRtl ? 'سنوات' : 'yrs'})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={isEvaluating || !selectedCandidateId || !selectedVacancyId}
                onClick={handleRunVacancyMatch}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F2942] hover:bg-[#173B5E] dark:bg-sky-600 dark:hover:bg-sky-500 disabled:opacity-45 text-white text-xs sm:text-sm font-bold shadow-xs transition-all"
              >
                {isEvaluating ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-[#8CCCF0] dark:text-white" />
                    <span>{t.matching.evaluating}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-[#8CCCF0] dark:text-white" />
                    <span>{t.matching.runMatch}</span>
                  </>
                )}
              </button>
            </div>

            {evaluationError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-800 dark:text-rose-200 text-xs border border-rose-200 dark:border-rose-500/30 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <span>{evaluationError}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ============================================================ */}
      {/* MODE 1 RESULTS: AI Top-3 Department Recommendations + Actions */}
      {/* ============================================================ */}
      {activeMode === 'department_placement' && (
        <>
          {currentPlacement && selectedCandidate ? (
            <div className="space-y-5">
              {/* Executive Summary Banner */}
              <div className="bg-gradient-to-l from-[#0F2942] via-[#173B5E] to-[#1E4B76] dark:from-[#0B172A] dark:via-[#112440] dark:to-[#163156] rounded-2xl p-5 sm:p-6 text-white shadow-md border border-white/10">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-2 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#8CCCF0]/20 border border-[#8CCCF0]/40 text-[#8CCCF0] text-[11px] font-extrabold">
                        <Sparkles className="w-3.5 h-3.5" />
                        {isRtl ? 'ملخص توصية الذكاء الاصطناعي' : 'AI Placement Executive Summary'}
                      </span>
                      <span className="text-xs text-sky-100/90 font-semibold">
                        {isRtl ? formatArabicCandidateName(selectedCandidate) : selectedCandidate.fullName}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-white/95 leading-relaxed font-medium">
                      {isRtl ? currentPlacement.executiveSummaryAr : currentPlacement.executiveSummaryEn}
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
                    <button
                      type="button"
                      disabled={isExportingPdf}
                      onClick={handleExportPlacementPdf}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-xs font-extrabold shadow-sm border border-rose-400/30 transition-all"
                    >
                      {isExportingPdf ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <FileDown className="w-4 h-4" />
                      )}
                      <span>{isRtl ? 'تصدير التقرير PDF' : 'Export PDF Report'}</span>
                    </button>

                    <div className="bg-white/10 backdrop-blur-xs border border-white/20 rounded-2xl px-5 py-3.5 text-center shrink-0 min-w-[140px]">
                      <span className="text-[11px] text-sky-200 font-semibold block">
                        {isRtl ? 'جاهزية التوظيف بالماسة' : 'ALMASA Readiness'}
                      </span>
                      <span className="text-3xl font-black text-white block mt-0.5 tabular-nums">
                        {currentPlacement.overallReadinessScore}%
                      </span>
                      <span className="text-[10px] font-bold text-[#8CCCF0] block mt-0.5">
                        {getCategoryTitle(currentPlacement.bestDepartmentId, language)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Ranked Top 3 Department Cards */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {currentPlacement.recommendations.map((rec: DepartmentRecommendationItem, idx: number) => {
                  const meta = getCategoryMeta(rec.departmentId);
                  const isTop = idx === 0;
                  const rankLabel =
                    idx === 0
                      ? isRtl
                        ? 'الأنسب #1 (التوصية الأولى)'
                        : '#1 Top Recommendation'
                      : idx === 1
                      ? isRtl
                        ? 'بديل قوي #2'
                        : '#2 Strong Alternative'
                      : isRtl
                      ? 'خيار إضافي #3'
                      : '#3 Secondary Option';
                  const roleTitle = isRtl ? rec.recommendedRoleTitleAr : rec.recommendedRoleTitleEn;
                  const matchedVacancy = rec.matchingVacancyId
                    ? vacancies.find(v => v.id === rec.matchingVacancyId)
                    : undefined;
                  const isAlreadyInDept =
                    (selectedCandidate.category || detectCandidateCategory(selectedCandidate)) ===
                    rec.departmentId;

                  return (
                    <div
                      key={rec.departmentId}
                      className={`almasa-card almasa-card-hover rounded-2xl p-5 flex flex-col justify-between gap-4 transition-all ${
                        isTop
                          ? '!border-emerald-400 dark:!border-emerald-500/70 ring-2 ring-emerald-100 dark:ring-emerald-500/20 shadow-md'
                          : ''
                      }`}
                    >
                      <div className="space-y-3.5">
                        {/* Rank + Score Header */}
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold border ${
                              isTop
                                ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/35'
                                : idx === 1
                                ? 'bg-sky-100 dark:bg-sky-500/20 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-500/35'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {isTop ? <Trophy className="w-3.5 h-3.5" /> : <Star className="w-3.5 h-3.5" />}
                            <span>{rankLabel}</span>
                          </span>

                          <span
                            className={`text-xl font-black tabular-nums ${
                              rec.score >= 80
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : rec.score >= 65
                                ? 'text-[#0F2942] dark:text-sky-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {rec.score}%
                          </span>
                        </div>

                        {/* Department Title & Icon */}
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${meta.badgeBg} ${meta.badgeText} ${meta.borderColor}`}
                          >
                            {renderCategoryIcon(meta.iconName, 'w-5 h-5')}
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-base font-extrabold text-[#0F2942] dark:text-white truncate">
                              {isRtl ? meta.titleAr.trim() : meta.titleEn.trim()}
                            </h3>
                            <p className="text-xs font-semibold text-cyan-700 dark:text-sky-400 truncate">
                              {roleTitle}
                            </p>
                          </div>
                        </div>

                        {/* Fit Progress Bar */}
                        <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              rec.score >= 80
                                ? 'bg-emerald-500'
                                : rec.score >= 65
                                ? 'bg-[#0F2942] dark:bg-sky-500'
                                : 'bg-amber-500'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(0, rec.score))}%` }}
                          />
                        </div>

                        {/* Matched Open Vacancy Badge if any */}
                        {matchedVacancy && (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-500/30 text-indigo-800 dark:text-indigo-300 text-[11px] font-bold">
                            <Briefcase className="w-3 h-3 shrink-0" />
                            <span className="truncate">
                              {isRtl ? 'يطابق شاغر مفتوح:' : 'Matches Open Vacancy:'}{' '}
                              {matchedVacancy.jobTitle}
                            </span>
                          </div>
                        )}

                        {/* Rationale */}
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-[#0D1627] p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                          {isRtl ? rec.reasoningAr : rec.reasoningEn}
                        </p>

                        {/* Strengths */}
                        {rec.strengths?.length > 0 && (
                          <div className="space-y-1">
                            <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 block">
                              {isRtl ? 'نقاط القوة الداعمة:' : 'Key Strengths:'}
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {rec.strengths.map((s, i) => (
                                <span
                                  key={i}
                                  className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30 text-[11px] font-semibold"
                                >
                                  ✓ {s}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Gaps */}
                        {rec.gaps?.length > 0 && (
                          <div className="space-y-1">
                            <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400 block">
                              {isRtl ? 'نقاط يُنصح بالتحقق منها:' : 'Areas to Verify:'}
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {rec.gaps.map((g, i) => (
                                <span
                                  key={i}
                                  className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/30 text-[11px] font-medium"
                                >
                                  • {g}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* One-Click HR Decision Actions */}
                      {canEditCandidates && (
                        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={busyActionKey !== null}
                              onClick={() =>
                                executeHrDecision({
                                  action: 'assign_dept',
                                  departmentId: rec.departmentId,
                                  roleTitle,
                                  score: rec.score,
                                  vacancyId: rec.matchingVacancyId || null,
                                  actionKey: `assign_${rec.departmentId}`,
                                })
                              }
                              className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-[11px] font-bold border transition-colors ${
                                isAlreadyInDept
                                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
                                  : 'bg-slate-50 dark:bg-[#131F35] hover:bg-[#0F2942] dark:hover:bg-sky-600 hover:text-white text-[#0F2942] dark:text-sky-300 border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              {busyActionKey === `assign_${rec.departmentId}` ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <FolderKanban className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {isAlreadyInDept
                                  ? isRtl
                                    ? 'تأكيد القسم الحالي'
                                    : 'Confirm Dept'
                                  : isRtl
                                  ? 'تسكين في القسم'
                                  : 'Place in Dept'}
                              </span>
                            </button>

                            <button
                              type="button"
                              disabled={busyActionKey !== null}
                              onClick={() =>
                                executeHrDecision({
                                  action: 'shortlist',
                                  departmentId: rec.departmentId,
                                  roleTitle,
                                  score: rec.score,
                                  vacancyId: rec.matchingVacancyId || null,
                                  actionKey: `shortlist_${rec.departmentId}`,
                                })
                              }
                              className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-[11px] font-bold bg-purple-50 dark:bg-purple-500/15 hover:bg-purple-600 dark:hover:bg-purple-600 hover:text-white text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-500/30 transition-colors"
                            >
                              {busyActionKey === `shortlist_${rec.departmentId}` ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              )}
                              <span>{isRtl ? 'ترشيح ومقابلة' : 'Shortlist'}</span>
                            </button>
                          </div>

                          <button
                            type="button"
                            disabled={busyActionKey !== null}
                            onClick={() =>
                              executeHrDecision({
                                action: 'hire_employee',
                                departmentId: rec.departmentId,
                                roleTitle,
                                score: rec.score,
                                vacancyId: rec.matchingVacancyId || null,
                                actionKey: `hire_${rec.departmentId}`,
                              })
                            }
                            className={`w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-extrabold transition-colors shadow-2xs ${
                              isTop
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                : 'bg-[#0F2942] hover:bg-[#173B5E] dark:bg-sky-600 dark:hover:bg-sky-500 text-white'
                            }`}
                          >
                            {busyActionKey === `hire_${rec.departmentId}` ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <UserPlus className="w-4 h-4" />
                            )}
                            <span>
                              {existingEmployeeRecord
                                ? isRtl
                                  ? 'نقل الموظف وتحديثه بهذا القسم'
                                  : 'Transfer Employee to This Dept'
                                : isRtl
                                ? 'توظيف وترحيل لسجل الموظفين بهذا القسم'
                                : 'Hire & Add to Employees in This Dept'}
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Manual Override Bar: Choose Any Other ALMASA Department */}
              {canEditCandidates && (
                <div className="almasa-card rounded-2xl p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <ArrowRightLeft className="w-4 h-4 text-[#0F2942] dark:text-sky-400" />
                    <h3 className="text-sm font-bold text-[#0F2942] dark:text-white">
                      {isRtl
                        ? 'تسكين أو توظيف يدوي في أي قسم آخر من اختيارك'
                        : 'Manual Placement / Hiring in Any Other Department'}
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                    <div className="md:col-span-4">
                      <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                        {isRtl ? 'اختر القسم' : 'Select Department'}
                      </label>
                      <select
                        value={manualDeptChoice}
                        onChange={e => setManualDeptChoice(e.target.value as CandidateCategory)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 bg-slate-50/70 dark:bg-[#131F35] outline-none focus:border-[#0F2942] dark:focus:border-sky-400"
                      >
                        {CATEGORIES_CONFIG.filter(c => c.id !== 'other').map(c => (
                          <option key={c.id} value={c.id}>
                            {isRtl ? c.titleAr.trim() : c.titleEn.trim()}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="md:col-span-4">
                      <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                        {isRtl ? 'المسمى الوظيفي المعتمد' : 'Assigned Job Title'}
                      </label>
                      <input
                        type="text"
                        value={manualRoleTitle}
                        onChange={e => setManualRoleTitle(e.target.value)}
                        placeholder={isRtl ? 'مثال: مهندس مكتب فني أول' : 'e.g. Senior Technical Office Engineer'}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-[#131F35] focus:border-[#0F2942] dark:focus:border-sky-400 focus:outline-hidden"
                      />
                    </div>

                    <div className="md:col-span-4 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busyActionKey !== null}
                        onClick={() =>
                          executeHrDecision({
                            action: 'assign_dept',
                            departmentId: manualDeptChoice,
                            roleTitle: manualRoleTitle || getCategoryTitle(manualDeptChoice, language),
                            actionKey: 'manual_assign',
                          })
                        }
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-[#0F2942] dark:hover:bg-sky-600 hover:text-white text-[#0F2942] dark:text-slate-200 text-xs font-bold transition-colors"
                      >
                        {busyActionKey === 'manual_assign' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <FolderKanban className="w-3.5 h-3.5" />
                        )}
                        <span>{isRtl ? 'تسكين' : 'Assign'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={busyActionKey !== null}
                        onClick={() =>
                          executeHrDecision({
                            action: 'hire_employee',
                            departmentId: manualDeptChoice,
                            roleTitle: manualRoleTitle || getCategoryTitle(manualDeptChoice, language),
                            actionKey: 'manual_hire',
                          })
                        }
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                      >
                        {busyActionKey === 'manual_hire' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <UserPlus className="w-3.5 h-3.5" />
                        )}
                        <span>{isRtl ? 'توظيف وترحيل' : 'Hire'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Suggested Interview Questions for Top Recommended Department */}
              {currentPlacement.recommendations[0]?.suggestedQuestions?.length > 0 && (
                <div className="almasa-card rounded-2xl p-5">
                  <h3 className="font-bold text-sm text-[#0F2942] dark:text-white flex items-center gap-2 mb-3">
                    <MessageSquare className="w-4 h-4 text-cyan-600 dark:text-sky-400" />
                    <span>
                      {isRtl
                        ? `أسئلة مقابلة مقترحة لقسم «${getCategoryTitle(currentPlacement.bestDepartmentId, 'ar')}»`
                        : `Suggested Interview Questions for "${getCategoryTitle(currentPlacement.bestDepartmentId, 'en')}"`}
                    </span>
                  </h3>
                  <div className="space-y-2">
                    {currentPlacement.recommendations[0].suggestedQuestions.map((q, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-[#0D1627] border border-slate-100 dark:border-slate-800 text-xs flex items-start gap-2.5"
                      >
                        <span className="w-5 h-5 rounded-full bg-[#0F2942] dark:bg-sky-600 text-white flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5 tabular-nums">
                          {idx + 1}
                        </span>
                        <p className="text-slate-800 dark:text-slate-200 leading-relaxed font-medium">{q}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="almasa-card rounded-2xl p-10 sm:p-12 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-sky-50 dark:bg-sky-500/15 border border-sky-200 dark:border-sky-500/30 text-[#0F2942] dark:text-sky-400 flex items-center justify-center mx-auto">
                <Layers className="w-7 h-7 text-cyan-600 dark:text-sky-400" />
              </div>
              <h3 className="text-base font-bold text-[#0F2942] dark:text-white">
                {isRtl
                  ? 'جاهز لتقييم المرشح وترشيح أنسب قسم في شركة الماسة'
                  : 'Ready to Evaluate & Recommend Best ALMASA Department'}
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-lg mx-auto leading-relaxed">
                {isRtl
                  ? 'اختر أي مرشح من الأعلى واضغط «تحليل وترشيح أنسب قسم»، أو ارفع سيرة ذاتية جديدة مباشرةً ليقوم الذكاء الاصطناعي بترتيب أفضل 3 أقسام مناسبة له مع أزرار التسكين والتوظيف الفوري.'
                  : 'Select any candidate above and click Analyze, or upload a new CV directly to get AI-ranked top 3 department recommendations with one-click placement and hiring actions.'}
              </p>
            </div>
          )}
        </>
      )}

      {/* ============================================================ */}
      {/* MODE 2 RESULTS: Specific Vacancy Match + Direct Action Bar   */}
      {/* ============================================================ */}
      {activeMode === 'vacancy_match' && (
        <>
          {currentMatch && selectedCandidate && selectedVacancy ? (
            <div className="space-y-6">
              {/* Top Result Header with PDF Export */}
              <div className="bg-gradient-to-l from-[#0F2942] via-[#173B5E] to-[#1E4B76] dark:from-[#0B172A] dark:via-[#112440] dark:to-[#163156] rounded-2xl px-5 py-3.5 text-white flex flex-wrap items-center justify-between gap-3 shadow-sm border border-white/10">
                <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold">
                  <Sparkles className="w-4 h-4 text-[#8CCCF0] shrink-0" />
                  <span>
                    {isRtl
                      ? `نتيجة مطابقة «${formatArabicCandidateName(selectedCandidate)}» مع «${selectedVacancy.jobTitle}»`
                      : `Match Result: "${selectedCandidate.fullName}" × "${selectedVacancy.jobTitle}"`}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={isExportingPdf}
                  onClick={handleExportVacancyMatchPdf}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-xs font-extrabold shadow-xs border border-rose-400/30 transition-all"
                >
                  {isExportingPdf ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileDown className="w-3.5 h-3.5" />
                  )}
                  <span>{isRtl ? 'تصدير تقرير المطابقة PDF' : 'Export Match PDF'}</span>
                </button>
              </div>

              {/* Score Cards Row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="almasa-card rounded-2xl p-5 flex flex-col justify-between">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t.matching.overallScore}</span>
                  <div className="mt-2 flex items-baseline gap-2 flex-wrap">
                    <span className="text-3xl font-black text-[#0F2942] dark:text-white tabular-nums">
                      {currentMatch.overallMatchScore}%
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                        currentMatch.overallMatchScore >= 80
                          ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                          : currentMatch.overallMatchScore >= 65
                          ? 'bg-blue-100 dark:bg-sky-500/20 text-blue-800 dark:text-sky-300'
                          : 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      {currentMatch.overallMatchScore >= 80
                        ? isRtl
                          ? 'توافق قوي'
                          : 'Strong Fit'
                        : currentMatch.overallMatchScore >= 65
                        ? isRtl
                          ? 'متوسط'
                          : 'Moderate'
                        : isRtl
                        ? 'فجوات للمراجعة'
                        : 'Gap Review'}
                    </span>
                  </div>
                </div>

                <div className="almasa-card rounded-2xl p-5">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t.matching.skillsScore}</span>
                  <div className="mt-2 text-2xl font-black text-cyan-700 dark:text-cyan-400 tabular-nums">{currentMatch.skillsMatch}%</div>
                  <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 mt-2 overflow-hidden">
                    <div className="h-full bg-cyan-600 dark:bg-cyan-400 rounded-full" style={{ width: `${currentMatch.skillsMatch}%` }} />
                  </div>
                </div>

                <div className="almasa-card rounded-2xl p-5">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t.matching.experienceScore}</span>
                  <div className="mt-2 text-2xl font-black text-indigo-700 dark:text-indigo-400 tabular-nums">{currentMatch.experienceMatch}%</div>
                  <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 mt-2 overflow-hidden">
                    <div className="h-full bg-indigo-600 dark:bg-indigo-400 rounded-full" style={{ width: `${currentMatch.experienceMatch}%` }} />
                  </div>
                </div>

                <div className="almasa-card rounded-2xl p-5">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t.matching.qualificationScore}</span>
                  <div className="mt-2 text-2xl font-black text-teal-700 dark:text-teal-400 tabular-nums">{currentMatch.qualificationMatch}%</div>
                  <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 mt-2 overflow-hidden">
                    <div className="h-full bg-teal-600 dark:bg-teal-400 rounded-full" style={{ width: `${currentMatch.qualificationMatch}%` }} />
                  </div>
                </div>
              </div>

              {/* Direct Action Bar right under Vacancy Match Scores */}
              {canEditCandidates && (
                <div className="bg-gradient-to-l from-sky-50 to-white dark:from-sky-950/35 dark:to-[#111B2E] rounded-2xl p-4 sm:p-5 border border-sky-200 dark:border-sky-500/30 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-[#0F2942] dark:text-sky-400" />
                      <h3 className="text-sm font-extrabold text-[#0F2942] dark:text-white">
                        {isRtl
                          ? 'اتخاذ قرار فوري بناءً على تقييم الذكاء الاصطناعي'
                          : 'Take Immediate Action Based on AI Evaluation'}
                      </h3>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {isRtl
                        ? `تسكين أو توظيف «${formatArabicCandidateName(selectedCandidate)}» على وظيفة «${selectedVacancy.jobTitle}» في القسم المحدد:`
                        : `Place or hire "${selectedCandidate.fullName}" for "${selectedVacancy.jobTitle}" in selected department:`}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={vacancyTargetDept}
                      onChange={e => setVacancyTargetDept(e.target.value as CandidateCategory)}
                      className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-xs font-bold text-[#0F2942] dark:text-slate-100 outline-none"
                    >
                      {CATEGORIES_CONFIG.filter(c => c.id !== 'other').map(c => (
                        <option key={c.id} value={c.id}>
                          {isRtl ? c.titleAr.trim() : c.titleEn.trim()}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      disabled={busyActionKey !== null}
                      onClick={() =>
                        executeHrDecision({
                          action: 'assign_dept',
                          departmentId: vacancyTargetDept,
                          roleTitle: selectedVacancy.jobTitle,
                          score: currentMatch.overallMatchScore,
                          vacancyId: selectedVacancy.id,
                          actionKey: 'vac_assign',
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#131F35] hover:bg-[#0F2942] dark:hover:bg-sky-600 hover:text-white text-[#0F2942] dark:text-sky-300 border border-slate-300 dark:border-slate-700 text-xs font-bold transition-colors"
                    >
                      {busyActionKey === 'vac_assign' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <FolderKanban className="w-3.5 h-3.5" />
                      )}
                      <span>{isRtl ? 'تسكين في القسم' : 'Place in Dept'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyActionKey !== null}
                      onClick={() =>
                        executeHrDecision({
                          action: 'shortlist',
                          departmentId: vacancyTargetDept,
                          roleTitle: selectedVacancy.jobTitle,
                          score: currentMatch.overallMatchScore,
                          vacancyId: selectedVacancy.id,
                          actionKey: 'vac_shortlist',
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold transition-colors"
                    >
                      {busyActionKey === 'vac_shortlist' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      <span>{isRtl ? 'إدراج بالقائمة المختصرة' : 'Shortlist'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyActionKey !== null}
                      onClick={() =>
                        executeHrDecision({
                          action: 'hire_employee',
                          departmentId: vacancyTargetDept,
                          roleTitle: selectedVacancy.jobTitle,
                          score: currentMatch.overallMatchScore,
                          vacancyId: selectedVacancy.id,
                          actionKey: 'vac_hire',
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition-colors shadow-xs"
                    >
                      {busyActionKey === 'vac_hire' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <UserPlus className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {existingEmployeeRecord
                          ? isRtl
                            ? 'تحديث الموظف بهذا القسم'
                            : 'Update Employee Dept'
                          : isRtl
                          ? 'توظيف وترحيل لسجل الموظفين'
                          : 'Hire & Add to Employees'}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {/* Mandatory Criteria & Gaps Breakdown */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="almasa-card rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-sm text-[#0F2942] dark:text-white flex items-center gap-2">
                      <Award className="w-4 h-4 text-[#8CCCF0] dark:text-sky-400" />
                      {t.matching.mandatoryAssessment}
                    </h3>
                    <span
                      className={`text-xs font-bold px-2.5 py-1 rounded-full flex items-center gap-1 ${
                        currentMatch.mandatoryRequirementsMet
                          ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                          : 'bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-300'
                      }`}
                    >
                      {currentMatch.mandatoryRequirementsMet ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {t.matching.mandatoryMet}
                        </>
                      ) : (
                        <>
                          <XCircle className="w-3.5 h-3.5" />
                          {t.matching.mandatoryUnmet}
                        </>
                      )}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-[#0D1627] p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                    {currentMatch.mandatoryRequirementsNotes}
                  </p>

                  {currentMatch.missingRequirements && currentMatch.missingRequirements.length > 0 && (
                    <div>
                      <span className="text-[11px] font-bold text-rose-700 dark:text-rose-400 uppercase tracking-wider block mb-1">
                        {t.matching.missingSkills}:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {currentMatch.missingRequirements.map((req, i) => (
                          <span
                            key={i}
                            className="text-xs px-2.5 py-1 rounded-md bg-rose-50 dark:bg-rose-500/15 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 font-semibold"
                          >
                            {req}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="almasa-card rounded-2xl p-5 space-y-3">
                  <h3 className="font-bold text-sm text-[#0F2942] dark:text-white flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[#8CCCF0] dark:text-sky-400" />
                    {t.matching.explanation}
                  </h3>

                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-[#0D1627] p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                    {currentMatch.matchExplanation}
                  </p>

                  <div>
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                      {t.matching.supportingEvidence}:
                    </span>
                    <p className="text-xs text-slate-600 dark:text-sky-200 font-mono bg-blue-50/50 dark:bg-sky-500/10 p-2.5 rounded-lg border border-blue-100 dark:border-sky-500/25">
                      "{currentMatch.supportingEvidence}"
                    </p>
                  </div>
                </div>
              </div>

              {/* AI Suggested Targeted Interview Questions */}
              {currentMatch.suggestedInterviewQuestions &&
                currentMatch.suggestedInterviewQuestions.length > 0 && (
                  <div className="almasa-card rounded-2xl p-5">
                    <h3 className="font-bold text-sm text-[#0F2942] dark:text-white flex items-center gap-2 mb-3">
                      <MessageSquare className="w-4 h-4 text-cyan-600 dark:text-sky-400" />
                      {t.matching.suggestedQuestions}
                    </h3>

                    <div className="space-y-2">
                      {currentMatch.suggestedInterviewQuestions.map((q, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded-xl bg-slate-50 dark:bg-[#0D1627] border border-slate-100 dark:border-slate-800 text-xs flex items-start gap-2.5"
                        >
                          <span className="w-5 h-5 rounded-full bg-[#0F2942] dark:bg-sky-600 text-white flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5 tabular-nums">
                            {idx + 1}
                          </span>
                          <p className="text-slate-800 dark:text-slate-200 leading-relaxed font-medium">{q}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
            </div>
          ) : (
            <div className="almasa-card rounded-2xl p-12 text-center text-slate-400 dark:text-slate-500">
              <Sparkles className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
              <p className="text-sm font-semibold">{t.matching.noMatchYet}</p>
            </div>
          )}
        </>
      )}
    </div>
  );
};
