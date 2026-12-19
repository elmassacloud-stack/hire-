import React, { useState, useMemo, useRef, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { useEvaluation } from '../../context/EvaluationContext';
import {
  CandidateCategory,
  CriterionCalcType,
  CriterionScoreEntry,
  DepartmentEvalTemplate,
  Employee,
  EvaluationCriterion,
  MonthlyEvaluation,
} from '../../types';
import {
  CATEGORIES_CONFIG,
  getCategoryTitle,
  renderCategoryIcon,
} from '../../utils/categoryClassifier';

const getCategoryConfig = (dept: CandidateCategory) =>
  CATEGORIES_CONFIG.find(c => c.id === dept) || CATEGORIES_CONFIG[CATEGORIES_CONFIG.length - 1];
import {
  calculateCriterionScore,
  downloadEvaluationSheetTemplate,
  exportMonthlyEvaluationsExcel,
  formatArabicMonthLabel,
  getCurrentMonthKey,
  getDefaultCriteriaForDepartment,
  getEvaluationGradeAr,
  getEvaluationGradeBadgeClass,
  recalculateMonthlyTotals,
} from '../../utils/evaluationDefaults';
import {
  Award,
  Upload,
  Download,
  FileSpreadsheet,
  Search,
  Calendar,
  Plus,
  Trash2,
  Save,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Loader2,
  Edit3,
  X,
  Copy,
  RotateCcw,
  Sparkles,
  Users,
  UserCheck,
  UserPlus,
  TrendingUp,
  Layers,
  FolderKanban,
  Check,
  FileCheck2,
  Scale,
  FileDown,
} from 'lucide-react';
import {
  downloadMonthlyEvaluationsPdf,
  downloadAnnualEvaluationsPdf,
} from '../../services/pdfService';
import { EmployeesView } from '../employees/EmployeesView';

interface EvaluationsViewProps {
  initialEmployee?: Employee | null;
}

type EvalSubTab = 'board' | 'employees' | 'upload' | 'templates';

function mapDepartmentTextToCategory(
  raw: string,
  fallback: CandidateCategory
): CandidateCategory {
  const val = (raw || '').toLowerCase().trim();
  if (!val) return fallback;
  for (const cat of CATEGORIES_CONFIG) {
    if (
      cat.id.toLowerCase() === val ||
      cat.titleAr.trim().toLowerCase() === val ||
      cat.titleEn.trim().toLowerCase() === val
    ) {
      return cat.id;
    }
  }
  if (val.includes('مكتب فني') || val.includes('technical')) return 'technical_office';
  if (val.includes('موقع') || val.includes('site') || val.includes('تنفيذ')) return 'site_engineer';
  if (val.includes('وثائق') || val.includes('dc') || val.includes('document'))
    return 'document_controller';
  if (val.includes('محاسب') || val.includes('مالي') || val.includes('account')) return 'accountant';
  if (val.includes('مخزن') || val.includes('مستودع') || val.includes('store')) return 'storekeeper';
  if (val.includes('مدير') || val.includes('إدارة عليا') || val.includes('manage'))
    return 'management';
  if (val.includes('مساح') || val.includes('survey')) return 'surveyor';
  if (val.includes('بشري') || val.includes('hr') || val.includes('human')) return 'HR';
  if (val.includes('إداري') || val.includes('اداري') || val.includes('admin'))
    return 'administrative';
  if (val.includes('أمن') || val.includes('امن') || val.includes('سلامة') || val.includes('hse'))
    return 'security_hse';
  return fallback;
}

const CALC_TYPE_LABELS: Record<
  CriterionCalcType,
  { ar: string; en: string; hintAr: string }
> = {
  direct_score: {
    ar: 'درجة مباشرة (من الحد الأقصى)',
    en: 'Direct Score',
    hintAr: 'مثال: تقييم المدير المباشر من 100 أو من 10',
  },
  deduction: {
    ar: 'خصم من 100 لكل وحدة (غياب / تأخير)',
    en: 'Deduction from 100',
    hintAr: 'تبدأ الدرجة من 100 ويُخصم منها (القيمة × الخصم لكل وحدة)',
  },
  ratio: {
    ar: 'نسبة تحقيق المستهدف',
    en: 'Target Ratio',
    hintAr: 'تُحسب النسبة كـ (القيمة الفعلية ÷ المستهدف) × 100',
  },
};

function normalizeLookup(val: string | number | null | undefined): string {
  return String(val ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function parseNumericCell(val: any): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  const cleaned = String(val)
    .replace(/%/g, '')
    .replace(/,/g, '.')
    .replace(/[^\d.-]/g, '')
    .trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function guessColumnForCriterion(
  headers: string[],
  criterion: EvaluationCriterion
): string {
  const keywords: string[] = [];
  const nameAr = criterion.nameAr.toLowerCase();
  const nameEn = criterion.nameEn.toLowerCase();
  const unitAr = (criterion.unitLabelAr || '').toLowerCase();

  keywords.push(nameAr, nameEn);
  if (unitAr) keywords.push(unitAr);
  if (criterion.id.includes('attendance') || nameAr.includes('حضور')) {
    keywords.push('غياب', 'حضور', 'absence', 'attendance');
  }
  if (criterion.id.includes('lateness') || nameAr.includes('تأخير')) {
    keywords.push('تأخير', 'تاخير', 'تأخر', 'late', 'delay');
  }
  if (criterion.id.includes('hse') || nameAr.includes('سلامة')) {
    keywords.push('سلامة', 'hse', 'safety');
  }
  if (nameAr.includes('جودة') || nameAr.includes('أداء') || nameAr.includes('تنفيذ')) {
    keywords.push('جودة', 'أداء', 'اداء', 'تنفيذ', 'performance', 'quality');
  }
  if (nameAr.includes('انضباط') || nameAr.includes('سلوك')) {
    keywords.push('انضباط', 'سلوك', 'discipline');
  }

  for (const h of headers) {
    const nh = h.toLowerCase().trim();
    if (keywords.some(k => k && (nh.includes(k) || k.includes(nh)))) {
      return h;
    }
  }
  return '';
}

export const EvaluationsView: React.FC<EvaluationsViewProps> = ({
  initialEmployee,
}) => {
  const { language } = useLanguage();
  const isAr = language === 'ar';
  const { currentUser, isAdmin, canEditCandidates } = useAuth();
  const {
    employees,
    templates,
    evaluations,
    loading,
    getTemplateForDepartment,
    bulkImportEmployees,
    saveDepartmentTemplate,
    saveMonthlyEvaluation,
    batchMergeMonthlyEvaluations,
    deleteMonthlyEvaluation,
  } = useEvaluation();

  const [subTab, setSubTab] = useState<EvalSubTab>('board');
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const showToast = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => {
      setFeedback(prev => (prev?.message === message ? null : prev));
    }, 5500);
  };

  // =========================================================
  // SUB-TAB 1: MONTHLY BOARD & ANNUAL / QUARTERLY SUMMARY
  // =========================================================
  const [boardMode, setBoardMode] = useState<'monthly' | 'annual'>('monthly');
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthKey());
  const [selectedYear, setSelectedYear] = useState<string>(
    String(new Date().getFullYear())
  );
  const [selectedQuarter, setSelectedQuarter] = useState<'all' | 'Q1' | 'Q2' | 'Q3' | 'Q4'>(
    'all'
  );
  const [boardDeptFilter, setBoardDeptFilter] = useState<string>('all');
  const [boardSearch, setBoardSearch] = useState<string>(
    initialEmployee?.employeeCode || ''
  );

  // Manual Entry Modal State
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [manualEmpId, setManualEmpId] = useState<string>('');
  const [manualMonth, setManualMonth] = useState<string>(getCurrentMonthKey());
  const [manualRawValues, setManualRawValues] = useState<Record<string, string>>({});
  const [manualNotes, setManualNotes] = useState<string>('');
  const [savingManual, setSavingManual] = useState(false);

  // Delete evaluation confirmation
  const [deleteEvalTarget, setDeleteEvalTarget] = useState<MonthlyEvaluation | null>(null);
  const [deletingEval, setDeletingEval] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  useEffect(() => {
    if (initialEmployee) {
      setBoardSearch(initialEmployee.employeeCode);
    }
  }, [initialEmployee]);

  // Evaluations for selectedMonth
  const monthEvaluationsMap = useMemo(() => {
    const map = new Map<string, MonthlyEvaluation>();
    evaluations.forEach(ev => {
      if (ev.month === selectedMonth) {
        map.set(ev.employeeId, ev);
      }
    });
    return map;
  }, [evaluations, selectedMonth]);

  // Employee counts per department for the 4-column Department Selector Card Grid
  const deptCountsForBoard = useMemo(() => {
    const counts: Record<string, number> = {};
    let total = 0;
    employees.forEach(emp => {
      if (boardMode === 'monthly') {
        const hasEval = monthEvaluationsMap.has(emp.id);
        if (emp.status !== 'active' && !hasEval) return;
      }
      counts[emp.department] = (counts[emp.department] || 0) + 1;
      total += 1;
    });
    return { counts, total };
  }, [employees, boardMode, monthEvaluationsMap]);

  const allEmployeeCountsByDept = useMemo(() => {
    const counts: Record<string, number> = {};
    employees.forEach(emp => {
      counts[emp.department] = (counts[emp.department] || 0) + 1;
    });
    return counts;
  }, [employees]);

  // Filtered rows for Monthly Board (includes active employees + any evaluated employee for that month)
  const boardRows = useMemo(() => {
    const q = boardSearch.trim().toLowerCase();
    return employees
      .filter(emp => {
        const hasEval = monthEvaluationsMap.has(emp.id);
        if (emp.status !== 'active' && !hasEval) return false;
        if (boardDeptFilter !== 'all' && emp.department !== boardDeptFilter) return false;
        if (!q) return true;
        return (
          emp.fullName.toLowerCase().includes(q) ||
          (emp.fullNameArabic || '').toLowerCase().includes(q) ||
          emp.employeeCode.toLowerCase().includes(q) ||
          emp.jobTitle.toLowerCase().includes(q)
        );
      })
      .map(emp => ({
        employee: emp,
        evaluation: monthEvaluationsMap.get(emp.id) || null,
        template: getTemplateForDepartment(emp.department),
      }))
      .sort((a, b) => {
        const scoreA = a.evaluation?.totalScore ?? -1;
        const scoreB = b.evaluation?.totalScore ?? -1;
        return scoreB - scoreA;
      });
  }, [employees, monthEvaluationsMap, boardDeptFilter, boardSearch, getTemplateForDepartment]);

  const boardKPIs = useMemo(() => {
    const evaluatedRows = boardRows.filter(r => r.evaluation !== null);
    const avg =
      evaluatedRows.length > 0
        ? Math.round(
            (evaluatedRows.reduce((s, r) => s + (r.evaluation?.totalScore || 0), 0) /
              evaluatedRows.length) *
              10
          ) / 10
        : 0;
    const top = evaluatedRows[0] || null;
    const needsAttention = evaluatedRows.filter(
      r => (r.evaluation?.totalScore || 0) < 70
    ).length;

    return {
      totalCount: boardRows.length,
      evaluatedCount: evaluatedRows.length,
      averageScore: avg,
      topRow: top,
      needsAttention,
    };
  }, [boardRows]);

  // Annual / Quarterly Rollup rows
  const annualRollupRows = useMemo(() => {
    const quarterMonths: Record<string, string[]> = {
      Q1: ['01', '02', '03'],
      Q2: ['04', '05', '06'],
      Q3: ['07', '08', '09'],
      Q4: ['10', '11', '12'],
    };
    const allowedMonths =
      selectedQuarter === 'all' ? null : new Set(quarterMonths[selectedQuarter]);

    const grouped = new Map<string, MonthlyEvaluation[]>();
    evaluations.forEach(ev => {
      const [y, m] = ev.month.split('-');
      if (y !== selectedYear) return;
      if (allowedMonths && !allowedMonths.has(m)) return;
      const list = grouped.get(ev.employeeId) || [];
      list.push(ev);
      grouped.set(ev.employeeId, list);
    });

    const q = boardSearch.trim().toLowerCase();
    return employees
      .filter(emp => {
        if (boardDeptFilter !== 'all' && emp.department !== boardDeptFilter) return false;
        if (!q) return true;
        return (
          emp.fullName.toLowerCase().includes(q) ||
          (emp.fullNameArabic || '').toLowerCase().includes(q) ||
          emp.employeeCode.toLowerCase().includes(q)
        );
      })
      .map(emp => {
        const list = (grouped.get(emp.id) || []).sort((a, b) =>
          a.month.localeCompare(b.month)
        );
        const avg =
          list.length > 0
            ? Math.round(
                (list.reduce((s, ev) => s + ev.totalScore, 0) / list.length) * 10
              ) / 10
            : null;
        const best = list.length > 0 ? Math.max(...list.map(e => e.totalScore)) : null;
        const lowest = list.length > 0 ? Math.min(...list.map(e => e.totalScore)) : null;
        return {
          employee: emp,
          monthsCount: list.length,
          avgScore: avg,
          bestScore: best,
          lowestScore: lowest,
          evaluations: list,
        };
      })
      .sort((a, b) => (b.avgScore ?? -1) - (a.avgScore ?? -1));
  }, [employees, evaluations, selectedYear, selectedQuarter, boardDeptFilter, boardSearch]);

  const openManualEntryModal = (emp?: Employee) => {
    const targetEmp = emp || employees[0];
    if (!targetEmp) {
      showToast(
        'error',
        isAr
          ? 'يرجى تسجيل موظف واحد على الأقل في "سجل الموظفين" أولاً.'
          : 'Please register at least one employee first.'
      );
      return;
    }
    setManualEmpId(targetEmp.id);
    setManualMonth(selectedMonth);
    const existing = evaluations.find(
      ev => ev.employeeId === targetEmp.id && ev.month === selectedMonth
    );
    const tpl = getTemplateForDepartment(targetEmp.department);
    const initVals: Record<string, string> = {};
    tpl.criteria.forEach(c => {
      const existingEntry = existing?.criteriaScores?.[c.id];
      initVals[c.id] = existingEntry !== undefined ? String(existingEntry.rawValue) : '';
    });
    setManualRawValues(initVals);
    setManualNotes(existing?.notes || '');
    setManualModalOpen(true);
  };

  const handleManualEmpOrMonthChange = (newEmpId: string, newMonth: string) => {
    setManualEmpId(newEmpId);
    setManualMonth(newMonth);
    const emp = employees.find(e => e.id === newEmpId);
    if (!emp) return;
    const existing = evaluations.find(
      ev => ev.employeeId === newEmpId && ev.month === newMonth
    );
    const tpl = getTemplateForDepartment(emp.department);
    const initVals: Record<string, string> = {};
    tpl.criteria.forEach(c => {
      const existingEntry = existing?.criteriaScores?.[c.id];
      initVals[c.id] = existingEntry !== undefined ? String(existingEntry.rawValue) : '';
    });
    setManualRawValues(initVals);
    setManualNotes(existing?.notes || '');
  };

  const manualTargetEmp = useMemo(
    () => employees.find(e => e.id === manualEmpId) || null,
    [employees, manualEmpId]
  );

  const manualTemplate = useMemo(
    () => (manualTargetEmp ? getTemplateForDepartment(manualTargetEmp.department) : null),
    [manualTargetEmp, getTemplateForDepartment]
  );

  const manualPreview = useMemo(() => {
    if (!manualTargetEmp || !manualTemplate) {
      return { totalScore: 0, evaluatedWeightPercent: 0, gradeAr: 'غير مُقيَّم', scores: {} as Record<string, CriterionScoreEntry> };
    }
    const now = new Date().toISOString();
    const existing = evaluations.find(
      ev => ev.employeeId === manualTargetEmp.id && ev.month === manualMonth
    );
    const scores: Record<string, CriterionScoreEntry> = {
      ...(existing?.criteriaScores || {}),
    };

    manualTemplate.criteria.forEach(crit => {
      const rawStr = manualRawValues[crit.id];
      const parsed = parseNumericCell(rawStr);
      if (parsed !== null) {
        const { score, weightedScore } = calculateCriterionScore(parsed, crit);
        scores[crit.id] = {
          criterionId: crit.id,
          criterionNameAr: crit.nameAr,
          weight: crit.weight,
          calcType: crit.calcType,
          rawValue: parsed,
          score,
          weightedScore,
          sourceFileName:
            existing?.criteriaScores?.[crit.id]?.rawValue === parsed
              ? existing.criteriaScores[crit.id].sourceFileName || 'إدخال يدوي'
              : 'إدخال يدوي',
          updatedAt: now,
          notes: null,
        };
      } else if (rawStr === '') {
        delete scores[crit.id];
      }
    });

    const totals = recalculateMonthlyTotals(scores);
    return { ...totals, scores };
  }, [manualTargetEmp, manualTemplate, manualRawValues, evaluations, manualMonth]);

  const handleSaveManualEval = async () => {
    if (!manualTargetEmp) return;
    if (Object.keys(manualPreview.scores).length === 0) {
      showToast(
        'error',
        isAr
          ? 'يرجى إدخال قيمة لبند تقييم واحد على الأقل قبل الحفظ.'
          : 'Please enter at least one criterion value.'
      );
      return;
    }

    setSavingManual(true);
    try {
      const now = new Date().toISOString();
      const evalId = `${manualTargetEmp.id}_${manualMonth}`;
      const existing = evaluations.find(ev => ev.id === evalId);
      const sources = Array.from(
        new Set([...(existing?.uploadedSources || []), 'إدخال يدوي'])
      );

      const payload: MonthlyEvaluation = {
        id: evalId,
        evaluationId: evalId,
        employeeId: manualTargetEmp.id,
        employeeCode: manualTargetEmp.employeeCode,
        employeeName: manualTargetEmp.fullNameArabic || manualTargetEmp.fullName,
        department: manualTargetEmp.department,
        month: manualMonth,
        criteriaScores: manualPreview.scores,
        totalScore: manualPreview.totalScore,
        evaluatedWeightPercent: manualPreview.evaluatedWeightPercent,
        gradeAr: manualPreview.gradeAr,
        uploadedSources: sources,
        notes: manualNotes.trim() || null,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
        updatedBy: currentUser?.email || 'system',
      };

      await saveMonthlyEvaluation(payload);
      setManualModalOpen(false);
      showToast(
        'success',
        isAr
          ? `تم حفظ تقييم "${payload.employeeName}" لشهر ${formatArabicMonthLabel(manualMonth)} (${payload.totalScore}% — ${payload.gradeAr}).`
          : `Saved evaluation for "${payload.employeeName}" (${payload.totalScore}%).`
      );
    } catch (err: any) {
      console.error('Failed to save manual evaluation:', err);
      showToast(
        'error',
        err?.message || (isAr ? 'فشل حفظ التقييم اليدوي.' : 'Failed to save evaluation.')
      );
    } finally {
      setSavingManual(false);
    }
  };

  const handleConfirmDeleteEval = async () => {
    if (!deleteEvalTarget) return;
    setDeletingEval(true);
    try {
      await deleteMonthlyEvaluation(deleteEvalTarget.id);
      showToast(
        'success',
        isAr
          ? `تم حذف تقييم "${deleteEvalTarget.employeeName}" لشهر ${formatArabicMonthLabel(deleteEvalTarget.month)}.`
          : `Deleted evaluation for "${deleteEvalTarget.employeeName}".`
      );
      setDeleteEvalTarget(null);
    } catch (err: any) {
      console.error('Failed to delete evaluation:', err);
      showToast('error', err?.message || 'Failed to delete evaluation.');
    } finally {
      setDeletingEval(false);
    }
  };

  // =========================================================
  // SUB-TAB 2: SEPARATE SHEET UPLOADER & COLUMN MAPPER
  // =========================================================
  const [uploadMonth, setUploadMonth] = useState<string>(getCurrentMonthKey());
  const [uploadDept, setUploadDept] = useState<CandidateCategory>('site_engineer');
  const [matchAcrossAllDepts, setMatchAcrossAllDepts] = useState<boolean>(true);
  const [autoCreateMissingEmployees, setAutoCreateMissingEmployees] = useState<boolean>(true);
  const [sourceLabel, setSourceLabel] = useState<string>('');
  const [templateDownloadCritIds, setTemplateDownloadCritIds] = useState<string[]>([]);
  const [sheetHeaders, setSheetHeaders] = useState<string[]>([]);
  const [sheetRows, setSheetRows] = useState<Record<string, any>[]>([]);
  const [codeColumn, setCodeColumn] = useState<string>('');
  const [nameColumn, setNameColumn] = useState<string>('');
  const [deptColumn, setDeptColumn] = useState<string>('');
  const [titleColumn, setTitleColumn] = useState<string>('');
  const [criterionColumnMap, setCriterionColumnMap] = useState<Record<string, string>>({});
  const [committingSheet, setCommittingSheet] = useState(false);
  const sheetFileInputRef = useRef<HTMLInputElement | null>(null);

  const uploadDeptTemplate = useMemo(
    () => getTemplateForDepartment(uploadDept),
    [uploadDept, getTemplateForDepartment]
  );

  // Keep download criteria selection synced when uploadDept changes
  useEffect(() => {
    setTemplateDownloadCritIds(uploadDeptTemplate.criteria.map(c => c.id));
  }, [uploadDept, uploadDeptTemplate]);

  const handleSheetFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSourceLabel(file.name.replace(/\.[^.]+$/, ''));

    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const data = ev.target?.result;
        const wb = XLSX.read(data, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json<Record<string, any>>(ws, { defval: '' });
        if (rows.length === 0) {
          showToast(
            'error',
            isAr ? 'الملف المرفوع فارغ ولا يحتوي على صفوف بيانات.' : 'Uploaded file is empty.'
          );
          return;
        }
        const headers = Object.keys(rows[0]).filter(h => !h.startsWith('__EMPTY'));
        setSheetHeaders(headers);
        setSheetRows(rows);

        // Auto-detect employee code and name columns
        const detectedCode =
          headers.find(h => {
            const l = h.toLowerCase();
            return (
              l.includes('كود') ||
              l.includes('بصمة') ||
              l.includes('code') ||
              l.includes('رقم وظيفي') ||
              l === 'id'
            );
          }) || headers[0] || '';
        const detectedName =
          headers.find(h => {
            const l = h.toLowerCase();
            return l.includes('اسم') || l.includes('name') || l.includes('موظف');
          }) || '';
        const detectedDept =
          headers.find(h => {
            const l = h.toLowerCase();
            return l.includes('قسم') || l.includes('department') || l.includes('إدارة') || l.includes('ادارة');
          }) || '';
        const detectedTitle =
          headers.find(h => {
            const l = h.toLowerCase();
            return l.includes('مسمى') || l.includes('وظيف') || l.includes('title') || l.includes('position');
          }) || '';

        setCodeColumn(detectedCode);
        setNameColumn(detectedName);
        setDeptColumn(detectedDept);
        setTitleColumn(detectedTitle);

        // Auto-map criteria columns
        const autoMap: Record<string, string> = {};
        const usedCols = new Set<string>([detectedCode, detectedName, detectedDept, detectedTitle]);
        uploadDeptTemplate.criteria.forEach(crit => {
          const match = guessColumnForCriterion(
            headers.filter(h => !usedCols.has(h)),
            crit
          );
          if (match) {
            autoMap[crit.id] = match;
            usedCols.add(match);
          }
        });
        setCriterionColumnMap(autoMap);
      } catch (err) {
        console.error('Sheet parse error:', err);
        showToast(
          'error',
          isAr
            ? 'تعذر قراءة الشيت. تأكد من رفع ملف Excel (.xlsx/.xls) أو CSV سليم.'
            : 'Could not parse spreadsheet.'
        );
      }
    };
    reader.readAsArrayBuffer(file);
  };

  // Compute live merge preview for every row in uploaded sheet
  // Supports auto-registering new employees directly from the uploaded sheet!
  const sheetMergePreview = useMemo(() => {
    if (sheetRows.length === 0) {
      return {
        matched: [] as {
          rowIndex: number;
          employee: Employee;
          isNewEmployee: boolean;
          mergedEval: MonthlyEvaluation;
          previousWeight: number;
          updatedCriteriaCount: number;
          newEntries: CriterionScoreEntry[];
        }[],
        newEmployeesToCreate: [] as Employee[],
        unmatched: [] as { rowIndex: number; rawCode: string; rawName: string }[],
      };
    }

    const mappedCriteria = uploadDeptTemplate.criteria.filter(
      c => criterionColumnMap[c.id] && criterionColumnMap[c.id].trim() !== ''
    );

    const eligibleEmployees = matchAcrossAllDepts
      ? employees
      : employees.filter(e => e.department === uploadDept);

    const empByCode = new Map<string, Employee>();
    const empByName = new Map<string, Employee>();
    eligibleEmployees.forEach(emp => {
      empByCode.set(normalizeLookup(emp.employeeCode), emp);
      empByName.set(normalizeLookup(emp.fullName), emp);
      if (emp.fullNameArabic) {
        empByName.set(normalizeLookup(emp.fullNameArabic), emp);
      }
    });

    // Track employees across ALL departments too, so auto-create never duplicates an existing code
    const allCodesSet = new Set(employees.map(e => normalizeLookup(e.employeeCode)));
    const autoCreatedByCode = new Map<string, Employee>();
    const autoCreatedByName = new Map<string, Employee>();
    const newEmployeesToCreate: Employee[] = [];

    const existingByEmp = new Map<string, MonthlyEvaluation>();
    evaluations.forEach(ev => {
      if (ev.month === uploadMonth) {
        existingByEmp.set(ev.employeeId, ev);
      }
    });

    const now = new Date().toISOString();
    const batchStamp = Date.now();
    const resolvedSource = sourceLabel.trim() || `شيت تقييم ${uploadMonth}`;

    const matched: {
      rowIndex: number;
      employee: Employee;
      isNewEmployee: boolean;
      mergedEval: MonthlyEvaluation;
      previousWeight: number;
      updatedCriteriaCount: number;
      newEntries: CriterionScoreEntry[];
    }[] = [];
    const unmatched: { rowIndex: number; rawCode: string; rawName: string }[] = [];

    const seenEmpIdx = new Map<string, number>();

    sheetRows.forEach((row, idx) => {
      const rawCode = codeColumn ? String(row[codeColumn] ?? '').trim() : '';
      const rawName = nameColumn ? String(row[nameColumn] ?? '').trim() : '';
      if (!rawCode && !rawName) return;

      let emp =
        (rawCode ? empByCode.get(normalizeLookup(rawCode)) : undefined) ||
        (rawName ? empByName.get(normalizeLookup(rawName)) : undefined) ||
        (rawCode ? autoCreatedByCode.get(normalizeLookup(rawCode)) : undefined) ||
        (rawName ? autoCreatedByName.get(normalizeLookup(rawName)) : undefined);

      let isNewEmployee = false;

      if (!emp) {
        if (!autoCreateMissingEmployees) {
          unmatched.push({ rowIndex: idx + 2, rawCode, rawName });
          return;
        }

        // Auto-create a valid Employee record from the uploaded sheet row
        const generatedCode =
          rawCode || `EMP-${employees.length + newEmployeesToCreate.length + 1001}`;
        const normGenCode = normalizeLookup(generatedCode);
        // If code already exists in another dept, skip creating duplicate
        if (allCodesSet.has(normGenCode)) {
          const existingAnywhere = employees.find(
            e => normalizeLookup(e.employeeCode) === normGenCode
          );
          if (existingAnywhere) {
            emp = existingAnywhere;
          }
        }

        if (!emp) {
          const rawDeptText = deptColumn ? String(row[deptColumn] ?? '').trim() : '';
          const rawTitleText = titleColumn ? String(row[titleColumn] ?? '').trim() : '';
          const resolvedDept = mapDepartmentTextToCategory(rawDeptText, uploadDept);
          const empId = `emp_${batchStamp}_${idx}`;
          const displayName = rawName || `موظف ${generatedCode}`;

          emp = {
            id: empId,
            employeeId: empId,
            employeeCode: generatedCode,
            fullName: displayName,
            fullNameArabic: displayName,
            department: resolvedDept,
            jobTitle: rawTitleText || getCategoryTitle(resolvedDept, 'ar'),
            projectSite: null,
            phone: null,
            email: null,
            hireDate: now.slice(0, 10),
            status: 'active',
            sourceCandidateId: null,
            notes: `تم تسجيله تلقائياً من شيت التقييم: ${resolvedSource}`,
            createdAt: now,
            updatedAt: now,
            createdBy: currentUser?.email || 'system',
          };

          isNewEmployee = true;
          allCodesSet.add(normGenCode);
          autoCreatedByCode.set(normGenCode, emp);
          autoCreatedByName.set(normalizeLookup(displayName), emp);
          newEmployeesToCreate.push(emp);
        }
      } else if (autoCreatedByCode.has(normalizeLookup(emp.employeeCode))) {
        isNewEmployee = true;
      }

      const existingEval = existingByEmp.get(emp.id);
      const empTemplate = getTemplateForDepartment(emp.department);
      const mergedCriteriaScores: Record<string, CriterionScoreEntry> = {
        ...(existingEval?.criteriaScores || {}),
      };
      const newEntries: CriterionScoreEntry[] = [];

      mappedCriteria.forEach(selectedCrit => {
        const colName = criterionColumnMap[selectedCrit.id];
        const numericVal = parseNumericCell(row[colName]);
        if (numericVal === null) return;

        const effectiveCrit =
          empTemplate.criteria.find(c => c.id === selectedCrit.id) || selectedCrit;
        const { score, weightedScore } = calculateCriterionScore(numericVal, effectiveCrit);

        const entry: CriterionScoreEntry = {
          criterionId: effectiveCrit.id,
          criterionNameAr: effectiveCrit.nameAr,
          weight: effectiveCrit.weight,
          calcType: effectiveCrit.calcType,
          rawValue: numericVal,
          score,
          weightedScore,
          sourceFileName: resolvedSource,
          updatedAt: now,
          notes: null,
        };
        mergedCriteriaScores[effectiveCrit.id] = entry;
        newEntries.push(entry);
      });

      if (newEntries.length === 0) return;

      const totals = recalculateMonthlyTotals(mergedCriteriaScores);
      const evalId = `${emp.id}_${uploadMonth}`;
      const sources = Array.from(
        new Set([...(existingEval?.uploadedSources || []), resolvedSource])
      );

      const mergedEval: MonthlyEvaluation = {
        id: evalId,
        evaluationId: evalId,
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        employeeName: emp.fullNameArabic || emp.fullName,
        department: emp.department,
        month: uploadMonth,
        criteriaScores: mergedCriteriaScores,
        totalScore: totals.totalScore,
        evaluatedWeightPercent: totals.evaluatedWeightPercent,
        gradeAr: totals.gradeAr,
        uploadedSources: sources,
        notes: existingEval?.notes || null,
        createdAt: existingEval?.createdAt || now,
        updatedAt: now,
        updatedBy: currentUser?.email || 'system',
      };

      const item = {
        rowIndex: idx + 2,
        employee: emp,
        isNewEmployee,
        mergedEval,
        previousWeight: existingEval?.evaluatedWeightPercent || 0,
        updatedCriteriaCount: newEntries.length,
        newEntries,
      };

      const prevPos = seenEmpIdx.get(emp.id);
      if (prevPos !== undefined) {
        matched[prevPos] = item;
      } else {
        seenEmpIdx.set(emp.id, matched.length);
        matched.push(item);
      }
    });

    // Only keep auto-created employees that actually have at least 1 valid evaluation entry
    const validNewIds = new Set(matched.filter(m => m.isNewEmployee).map(m => m.employee.id));
    const filteredNewEmployees = newEmployeesToCreate.filter(e => validNewIds.has(e.id));

    return { matched, newEmployeesToCreate: filteredNewEmployees, unmatched };
  }, [
    sheetRows,
    uploadDeptTemplate,
    criterionColumnMap,
    matchAcrossAllDepts,
    autoCreateMissingEmployees,
    codeColumn,
    nameColumn,
    deptColumn,
    titleColumn,
    employees,
    uploadDept,
    evaluations,
    uploadMonth,
    sourceLabel,
    getTemplateForDepartment,
    currentUser?.email,
  ]);

  const handleCommitSheetMerge = async () => {
    if (sheetMergePreview.matched.length === 0) {
      showToast(
        'error',
        isAr
          ? 'لا توجد صفوف مطابقة صالحة للدمج. تأكد من ربط عمود كود الموظف وعمود بند تقييم واحد على الأقل.'
          : 'No valid matched rows to merge.'
      );
      return;
    }

    setCommittingSheet(true);
    try {
      const resolvedSource = sourceLabel.trim() || `شيت تقييم ${uploadMonth}`;
      const autoNewCount = sheetMergePreview.newEmployeesToCreate.length;

      // Step 1: Persist any newly auto-discovered employees FIRST so Firestore rules `exists(employees/{id})` succeed
      if (autoNewCount > 0) {
        await bulkImportEmployees(sheetMergePreview.newEmployeesToCreate);
      }

      // Step 2: Merge all monthly evaluations
      await batchMergeMonthlyEvaluations(
        sheetMergePreview.matched.map(m => m.mergedEval),
        resolvedSource,
        uploadMonth
      );

      showToast(
        'success',
        autoNewCount > 0
          ? isAr
            ? `تم تسجيل ${autoNewCount} موظف جديد تلقائياً في سجل الموظفين، ودمج شيت "${resolvedSource}" لـ ${sheetMergePreview.matched.length} موظف في ${formatArabicMonthLabel(uploadMonth)} بنجاح!`
            : `Auto-registered ${autoNewCount} new employees and merged "${resolvedSource}" for ${sheetMergePreview.matched.length} employees.`
          : isAr
          ? `تم دمج الشيت "${resolvedSource}" بنجاح لـ ${sheetMergePreview.matched.length} موظف في شهر ${formatArabicMonthLabel(uploadMonth)} دون التأثير على باقي البنود.`
          : `Merged "${resolvedSource}" for ${sheetMergePreview.matched.length} employees.`
      );
      setSelectedMonth(uploadMonth);
      setSheetRows([]);
      setSheetHeaders([]);
      setCriterionColumnMap({});
      setSubTab('board');
    } catch (err: any) {
      console.error('Failed to merge sheet:', err);
      showToast(
        'error',
        err?.message || (isAr ? 'فشل دمج الشيت في قاعدة البيانات.' : 'Failed to commit sheet merge.')
      );
    } finally {
      setCommittingSheet(false);
    }
  };

  // =========================================================
  // SUB-TAB 3: DEPARTMENT TEMPLATES & WEIGHTS BUILDER
  // =========================================================
  const [selectedTemplateDept, setSelectedTemplateDept] =
    useState<CandidateCategory>('site_engineer');
  const [draftCriteria, setDraftCriteria] = useState<EvaluationCriterion[]>(() =>
    getTemplateForDepartment('site_engineer').criteria.map(c => ({ ...c }))
  );
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [copyTargetDept, setCopyTargetDept] = useState<CandidateCategory>('technical_office');
  const [copyingTemplate, setCopyingTemplate] = useState(false);

  useEffect(() => {
    const tpl = getTemplateForDepartment(selectedTemplateDept);
    setDraftCriteria(tpl.criteria.map(c => ({ ...c })));
  }, [selectedTemplateDept, templates, getTemplateForDepartment]);

  const draftWeightSum = useMemo(
    () =>
      Math.round(
        draftCriteria.reduce((acc, c) => acc + (Number(c.weight) || 0), 0) * 10
      ) / 10,
    [draftCriteria]
  );

  const handleUpdateCriterion = (
    idx: number,
    patch: Partial<EvaluationCriterion>
  ) => {
    setDraftCriteria(prev => {
      const next = [...prev];
      next[idx] = { ...next[idx], ...patch };
      return next;
    });
  };

  const handleAddCriterion = () => {
    const remaining = Math.max(0, Math.round((100 - draftWeightSum) * 10) / 10);
    setDraftCriteria(prev => [
      ...prev,
      {
        id: `crit_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`,
        nameAr: 'بند تقييم جديد',
        nameEn: 'New Criterion',
        weight: remaining > 0 ? remaining : 10,
        calcType: 'direct_score',
        targetValue: 100,
        unitLabelAr: 'نسبة %',
        description: '',
      },
    ]);
  };

  const handleRemoveCriterion = (idx: number) => {
    setDraftCriteria(prev => prev.filter((_, i) => i !== idx));
  };

  const handleAutoBalanceWeights = () => {
    if (draftCriteria.length === 0) return;
    const currentSum = draftCriteria.reduce((s, c) => s + (Number(c.weight) || 0), 0);
    if (currentSum <= 0) {
      const equal = Math.floor((100 / draftCriteria.length) * 10) / 10;
      const balanced = draftCriteria.map((c, idx) => ({
        ...c,
        weight:
          idx === draftCriteria.length - 1
            ? Math.round((100 - equal * (draftCriteria.length - 1)) * 10) / 10
            : equal,
      }));
      setDraftCriteria(balanced);
      return;
    }

    let running = 0;
    const balanced = draftCriteria.map((c, idx) => {
      if (idx === draftCriteria.length - 1) {
        return {
          ...c,
          weight: Math.max(0, Math.round((100 - running) * 10) / 10),
        };
      }
      const scaled = Math.round(((Number(c.weight) || 0) / currentSum) * 100);
      running += scaled;
      return { ...c, weight: scaled };
    });
    setDraftCriteria(balanced);
  };

  const handleResetDeptDefaults = () => {
    setDraftCriteria(getDefaultCriteriaForDepartment(selectedTemplateDept));
  };

  const handleSaveTemplate = async () => {
    if (draftCriteria.length === 0) {
      showToast(
        'error',
        isAr ? 'يجب إضافة بند تقييم واحد على الأقل.' : 'Add at least one criterion.'
      );
      return;
    }
    if (Math.abs(draftWeightSum - 100) > 0.01) {
      showToast(
        'error',
        isAr
          ? `مجموع نسب البنود حالياً ${draftWeightSum}% ويجب أن يساوي 100% بالضبط قبل الحفظ.`
          : `Weights sum to ${draftWeightSum}%. Must equal 100%.`
      );
      return;
    }
    if (draftCriteria.some(c => !c.nameAr.trim())) {
      showToast(
        'error',
        isAr ? 'يرجى كتابة اسم لكل بند تقييم.' : 'Please name all criteria.'
      );
      return;
    }

    setSavingTemplate(true);
    try {
      const payload: DepartmentEvalTemplate = {
        department: selectedTemplateDept,
        criteria: draftCriteria.map(c => ({
          ...c,
          nameAr: c.nameAr.trim(),
          nameEn: (c.nameEn || c.nameAr).trim(),
          weight: Number(c.weight),
          penaltyPerUnit:
            c.calcType === 'deduction' ? Number(c.penaltyPerUnit ?? 10) : undefined,
          targetValue:
            c.calcType !== 'deduction' ? Number(c.targetValue ?? 100) : undefined,
        })),
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser?.email || 'system',
      };
      await saveDepartmentTemplate(payload);
      showToast(
        'success',
        isAr
          ? `تم حفظ قالب التقييم لقسم "${getCategoryTitle(selectedTemplateDept, 'ar')}" بمجموع 100% بنجاح.`
          : `Saved template for ${getCategoryTitle(selectedTemplateDept, 'en')}.`
      );
    } catch (err: any) {
      console.error('Failed to save template:', err);
      showToast('error', err?.message || 'Failed to save template.');
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleCopyTemplateToDept = async () => {
    if (Math.abs(draftWeightSum - 100) > 0.01) {
      showToast(
        'error',
        isAr
          ? 'تأكد أن مجموع النسب يساوي 100% قبل النسخ لقسم آخر.'
          : 'Total weight must equal 100% before copying.'
      );
      return;
    }
    if (copyTargetDept === selectedTemplateDept) {
      showToast(
        'error',
        isAr ? 'اختر قسماً مختلفاً لنسخ القالب إليه.' : 'Choose a different target department.'
      );
      return;
    }

    setCopyingTemplate(true);
    try {
      await saveDepartmentTemplate({
        department: copyTargetDept,
        criteria: draftCriteria.map(c => ({ ...c })),
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser?.email || 'system',
      });
      showToast(
        'success',
        isAr
          ? `تم نسخ البنود والنسب بنجاح إلى قسم "${getCategoryTitle(copyTargetDept, 'ar')}".`
          : `Copied template to ${getCategoryTitle(copyTargetDept, 'en')}.`
      );
    } catch (err: any) {
      console.error('Failed to copy template:', err);
      showToast('error', err?.message || 'Failed to copy template.');
    } finally {
      setCopyingTemplate(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="almasa-card rounded-2xl p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#0F2942] dark:bg-sky-500/15 border border-[#0F2942] dark:border-sky-500/30 text-sky-300 dark:text-sky-400 flex items-center justify-center shadow-sm shrink-0">
              <Award className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-[#0F2942] dark:text-white tracking-tight">
                {isAr
                  ? 'تقييم الأداء الشهري وسجل الموظفين (KPIs)'
                  : 'Monthly Performance Evaluation & Employees (KPIs)'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                {isAr
                  ? 'سجل الموظفين مدمج تلقائياً هنا — ارفع شيتات التقييم المنفصلة وسيتم تسجيل أي موظف جديد ودمج نسبه شهرياً تلقائياً.'
                  : 'Unified Employee Registry & Monthly KPIs — upload separate sheets and new employees auto-register automatically.'}
              </p>
            </div>
          </div>

          {subTab !== 'board' && (
            <button
              type="button"
              onClick={() => setSubTab('board')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold self-start lg:self-center transition-colors"
            >
              <span>{isAr ? 'العودة إلى لوحة التقييمات' : 'Back to Board'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback Toast Banner */}
      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 border text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="w-4 h-4 opacity-70 hover:opacity-100" />
          </button>
        </div>
      )}

      {/* ========================================================= */}
      {/* SUB-TAB 1: MONTHLY BOARD & ANNUAL SUMMARY                 */}
      {/* ========================================================= */}
      {subTab === 'board' && (
        <div className="space-y-4">
          {/* Controls Strip */}
          <div className="almasa-card rounded-2xl p-4 flex flex-col xl:flex-row gap-3 xl:items-center justify-between">
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Monthly vs Annual toggle */}
              <div className="inline-flex rounded-xl bg-slate-100 dark:bg-[#0D1627] border border-slate-200/70 dark:border-slate-800 p-1">
                <button
                  type="button"
                  onClick={() => setBoardMode('monthly')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    boardMode === 'monthly'
                      ? 'bg-[#0F2942] dark:bg-sky-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {isAr ? 'تقييم شهري' : 'Monthly'}
                </button>
                <button
                  type="button"
                  onClick={() => setBoardMode('annual')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    boardMode === 'annual'
                      ? 'bg-[#0F2942] dark:bg-sky-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {isAr ? 'ملخص سنوي / ربع سنوي' : 'Annual / Quarterly'}
                </button>
              </div>

              {boardMode === 'monthly' ? (
                <div className="flex items-center gap-2 bg-slate-50 dark:bg-[#0D1627] border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5">
                  <Calendar className="w-4 h-4 text-[#0F2942] dark:text-sky-400" />
                  <input
                    type="month"
                    value={selectedMonth}
                    onChange={e => setSelectedMonth(e.target.value)}
                    className="bg-transparent text-xs font-bold text-[#0F2942] dark:text-slate-100 outline-none tabular-nums"
                  />
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <select
                    value={selectedYear}
                    onChange={e => setSelectedYear(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131F35] text-xs font-bold text-[#0F2942] dark:text-slate-100 outline-none focus:border-[#0F2942] dark:focus:border-sky-400 tabular-nums"
                  >
                    {[2027, 2026, 2025, 2024].map(y => (
                      <option key={y} value={String(y)}>
                        {y}
                      </option>
                    ))}
                  </select>
                  <select
                    value={selectedQuarter}
                    onChange={e => setSelectedQuarter(e.target.value as any)}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131F35] text-xs font-bold text-slate-700 dark:text-slate-200 outline-none focus:border-[#0F2942] dark:focus:border-sky-400"
                  >
                    <option value="all">{isAr ? 'السنة كاملة' : 'Full Year'}</option>
                    <option value="Q1">{isAr ? 'الربع الأول (يناير - مارس)' : 'Q1'}</option>
                    <option value="Q2">{isAr ? 'الربع الثاني (أبريل - يونيو)' : 'Q2'}</option>
                    <option value="Q3">{isAr ? 'الربع الثالث (يوليو - سبتمبر)' : 'Q3'}</option>
                    <option value="Q4">{isAr ? 'الربع الرابع (أكتوبر - ديسمبر)' : 'Q4'}</option>
                  </select>
                </div>
              )}

              <div className="relative min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute start-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={boardSearch}
                  onChange={e => setBoardSearch(e.target.value)}
                  placeholder={isAr ? 'بحث بالاسم أو الكود...' : 'Search name or code...'}
                  className="w-full ps-8 pe-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-[#0D1627] focus:bg-white dark:focus:bg-[#131F35] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-xs outline-none focus:border-[#0F2942] dark:focus:border-sky-400 transition-colors"
                />
              </div>
            </div>

            {boardMode === 'monthly' && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={boardKPIs.evaluatedCount === 0}
                  onClick={() =>
                    exportMonthlyEvaluationsExcel({
                      month: selectedMonth,
                      evaluations: boardRows
                        .map(r => r.evaluation)
                        .filter((ev): ev is MonthlyEvaluation => Boolean(ev)),
                      departmentLabel:
                        boardDeptFilter === 'all'
                          ? undefined
                          : getCategoryTitle(boardDeptFilter as CandidateCategory, 'ar'),
                    })
                  }
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold shadow-xs transition-colors"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>{isAr ? 'تصدير تقرير Excel' : 'Export Excel'}</span>
                </button>

                <button
                  type="button"
                  disabled={isExportingPdf || boardRows.length === 0}
                  onClick={async () => {
                    setIsExportingPdf(true);
                    try {
                      await downloadMonthlyEvaluationsPdf({
                        monthLabel: formatArabicMonthLabel(selectedMonth),
                        monthKey: selectedMonth,
                        departmentLabel:
                          boardDeptFilter === 'all'
                            ? undefined
                            : getCategoryTitle(boardDeptFilter as CandidateCategory, isAr ? 'ar' : 'en'),
                        rows: boardRows.map(r => ({
                          employee: r.employee,
                          evaluation: r.evaluation,
                        })),
                        averageScore: boardKPIs.averageScore,
                        evaluatedCount: boardKPIs.evaluatedCount,
                        language,
                      });
                      showToast(
                        'success',
                        isAr
                          ? 'تم إصدار وتحميل تقرير تقييم الأداء الشهري (PDF) بنجاح.'
                          : 'Monthly Performance Evaluation PDF downloaded.'
                      );
                    } catch (err) {
                      console.error('Failed to export monthly evaluations PDF:', err);
                      showToast(
                        'error',
                        isAr ? 'تعذر إصدار تقرير PDF.' : 'Failed to export PDF report.'
                      );
                    } finally {
                      setIsExportingPdf(false);
                    }
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-xs font-bold shadow-xs transition-colors"
                >
                  {isExportingPdf ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FileDown className="w-4 h-4" />
                  )}
                  <span>{isAr ? 'تصدير تقرير PDF' : 'Export PDF'}</span>
                </button>

                {canEditCandidates && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setUploadMonth(selectedMonth);
                        setSubTab('upload');
                      }}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-50 dark:bg-sky-500/15 hover:bg-sky-100 dark:hover:bg-sky-500/25 text-[#0F2942] dark:text-sky-300 border border-sky-200 dark:border-sky-500/30 text-xs font-bold transition-colors"
                    >
                      <Upload className="w-4 h-4" />
                      <span>{isAr ? 'رفع شيت لهذا الشهر' : 'Upload Sheet'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openManualEntryModal()}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F2942] dark:bg-sky-600 hover:bg-[#173B5E] dark:hover:bg-sky-500 text-white text-xs font-bold shadow-xs transition-colors"
                    >
                      <Plus className="w-4 h-4 text-sky-300 dark:text-white" />
                      <span>{isAr ? 'إدخال تقييم يدوي' : 'Manual Entry'}</span>
                    </button>
                  </>
                )}
              </div>
            )}

            {boardMode === 'annual' && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isExportingPdf || annualRollupRows.length === 0}
                  onClick={async () => {
                    setIsExportingPdf(true);
                    try {
                      const quarterText =
                        selectedQuarter === 'all'
                          ? isAr
                            ? `السنة كاملة ${selectedYear}`
                            : `Full Year ${selectedYear}`
                          : `${selectedQuarter} — ${selectedYear}`;
                      await downloadAnnualEvaluationsPdf({
                        periodLabel: quarterText,
                        departmentLabel:
                          boardDeptFilter === 'all'
                            ? undefined
                            : getCategoryTitle(boardDeptFilter as CandidateCategory, isAr ? 'ar' : 'en'),
                        rows: annualRollupRows,
                        language,
                      });
                      showToast(
                        'success',
                        isAr
                          ? 'تم إصدار وتحميل التقرير التراكمي لتقييم الأداء (PDF) بنجاح.'
                          : 'Annual Performance Rollup PDF downloaded.'
                      );
                    } catch (err) {
                      console.error('Failed to export annual evaluations PDF:', err);
                      showToast(
                        'error',
                        isAr ? 'تعذر إصدار تقرير PDF.' : 'Failed to export PDF report.'
                      );
                    } finally {
                      setIsExportingPdf(false);
                    }
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-xs font-bold shadow-xs transition-colors"
                >
                  {isExportingPdf ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FileDown className="w-4 h-4" />
                  )}
                  <span>{isAr ? 'تصدير التقرير التراكمي PDF' : 'Export Annual PDF'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Department Selector Card Grid (matching Candidates & Upload Center layout) */}
          <div className="almasa-card rounded-2xl p-5 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#0F2942]/10 dark:bg-sky-500/15 text-[#0F2942] dark:text-sky-400 flex items-center justify-center shrink-0">
                  <FolderKanban className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[#0F2942] dark:text-white">
                    {isAr
                      ? 'تصفية وعرض التقييمات حسب القسم والتخصص'
                      : 'Filter Evaluations by Department'}
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isAr
                      ? 'اختر أي قسم لعرض تقييمات موظفيه مباشرة بشكل منظم، أو اختر جميع الأقسام'
                      : 'Select any department card to view its employee evaluations directly'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setBoardDeptFilter('all')}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all self-start sm:self-center ${
                  boardDeptFilter === 'all'
                    ? 'bg-[#0F2942] dark:bg-sky-600 text-white border-[#0F2942] dark:border-sky-500 shadow-xs'
                    : 'bg-slate-50 dark:bg-[#0D1627] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Layers
                  className={`w-3.5 h-3.5 ${
                    boardDeptFilter === 'all' ? 'text-sky-300 dark:text-white' : 'text-slate-500 dark:text-slate-400'
                  }`}
                />
                <span>{isAr ? 'جميع الأقسام' : 'All Departments'}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
                    boardDeptFilter === 'all'
                      ? 'bg-white/20 text-sky-200'
                      : 'bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {deptCountsForBoard.total}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {CATEGORIES_CONFIG.map(cat => {
                const isSelected = boardDeptFilter === cat.id;
                const count = deptCountsForBoard.counts[cat.id] || 0;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setBoardDeptFilter(isSelected ? 'all' : cat.id)}
                    className={`p-3 rounded-xl border text-xs text-start transition-all flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'border-[#0F2942] dark:border-sky-400 bg-[#0F2942]/5 dark:bg-sky-500/15 text-[#0F2942] dark:text-sky-200 font-bold ring-1 ring-[#0F2942] dark:ring-sky-400/60'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1627] hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-200 font-medium'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <span className="truncate block font-bold">
                        {isAr ? cat.titleAr.trim() : cat.titleEn.trim()}
                      </span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 truncate block mt-0.5">
                        {isAr ? cat.titleEn.trim() : cat.titleAr.trim()}
                      </span>
                    </div>

                    <span
                      className={`shrink-0 min-w-[24px] h-6 px-1.5 rounded-full text-[11px] font-extrabold flex items-center justify-center border tabular-nums ${
                        isSelected
                          ? 'bg-[#0F2942] dark:bg-sky-600 text-white border-[#0F2942] dark:border-sky-500'
                          : count > 0
                          ? `${cat.badgeBg} ${cat.badgeText} ${cat.borderColor}`
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {boardMode === 'monthly' ? (
            <>
              {/* Monthly KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="almasa-card almasa-card-hover rounded-2xl p-4">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {isAr
                      ? `متوسط تقييم ${formatArabicMonthLabel(selectedMonth)}`
                      : `Average Score (${selectedMonth})`}
                  </span>
                  <div className="flex items-baseline gap-2 mt-2">
                    <span className="text-2xl font-extrabold text-[#0F2942] dark:text-white tabular-nums">
                      {boardKPIs.evaluatedCount > 0 ? `${boardKPIs.averageScore}%` : '—'}
                    </span>
                    {boardKPIs.evaluatedCount > 0 && (
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-lg border ${getEvaluationGradeBadgeClass(
                          boardKPIs.averageScore
                        )}`}
                      >
                        {getEvaluationGradeAr(boardKPIs.averageScore)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="almasa-card almasa-card-hover rounded-2xl p-4">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {isAr ? 'الموظفون المُقيَّمون' : 'Evaluated Employees'}
                  </span>
                  <p className="text-2xl font-extrabold text-sky-700 dark:text-sky-400 mt-2 tabular-nums">
                    {boardKPIs.evaluatedCount}{' '}
                    <span className="text-sm font-semibold text-slate-400 dark:text-slate-500">
                      / {boardKPIs.totalCount}
                    </span>
                  </p>
                </div>

                <div className="almasa-card almasa-card-hover rounded-2xl p-4">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {isAr ? 'الأعلى تقييماً في الشهر' : 'Top Performer'}
                  </span>
                  {boardKPIs.topRow?.evaluation ? (
                    <div className="mt-2">
                      <p className="text-sm font-extrabold text-emerald-700 dark:text-emerald-400 truncate">
                        {boardKPIs.topRow.employee.fullNameArabic ||
                          boardKPIs.topRow.employee.fullName}
                      </p>
                      <p className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                        {boardKPIs.topRow.evaluation.totalScore}% •{' '}
                        {getCategoryTitle(boardKPIs.topRow.employee.department, isAr ? 'ar' : 'en')}
                      </p>
                    </div>
                  ) : (
                    <p className="text-sm font-bold text-slate-400 dark:text-slate-500 mt-2">—</p>
                  )}
                </div>

                <div className="almasa-card almasa-card-hover rounded-2xl p-4">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {isAr ? 'يحتاجون متابعة (أقل من 70%)' : 'Needs Attention (<70%)'}
                  </span>
                  <p className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-2 tabular-nums">
                    {boardKPIs.needsAttention}
                  </p>
                </div>
              </div>

              {/* Monthly Evaluations Table */}
              <div className="almasa-card rounded-2xl overflow-hidden">
                {loading ? (
                  <div className="p-12 flex flex-col items-center text-slate-500 dark:text-slate-400">
                    <Loader2 className="w-7 h-7 animate-spin text-[#0F2942] dark:text-sky-400 mb-2" />
                    <span className="text-xs font-semibold">
                      {isAr ? 'جارٍ تحميل التقييمات...' : 'Loading evaluations...'}
                    </span>
                  </div>
                ) : boardRows.length === 0 ? (
                  <div className="p-12 text-center">
                    <Users className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                    <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                      {isAr
                        ? 'لا يوجد موظفون مسجلون لعرض تقييماتهم بعد'
                        : 'No employees found for evaluation yet'}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                      {isAr
                        ? 'يمكنك رفع شيت التقييم مباشرة الآن وسيتم تسجيل الموظفين تلقائياً في سجل الموظفين، أو فتح سجل الموظفين المدمج هنا.'
                        : 'Upload an evaluation sheet directly to auto-register employees, or manage them in the embedded Employee Registry.'}
                    </p>
                    {canEditCandidates && (
                      <div className="mt-4 flex flex-wrap justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setUploadMonth(selectedMonth);
                            setSubTab('upload');
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F2942] dark:bg-sky-600 text-white text-xs font-bold hover:bg-[#173B5E] dark:hover:bg-sky-500 transition-colors"
                        >
                          <Upload className="w-4 h-4 text-sky-300 dark:text-white" />
                          <span>
                            {isAr
                              ? 'رفع شيت التقييم (يسجّل الموظفين تلقائياً)'
                              : 'Upload Sheet (Auto-Registers Employees)'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSubTab('employees')}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                        >
                          <UserCheck className="w-4 h-4 text-[#0F2942] dark:text-sky-400" />
                          <span>{isAr ? 'فتح سجل الموظفين' : 'Open Employee Registry'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-start border-collapse">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-[#0D1627] border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                          <th className="py-3 px-4 text-start">{isAr ? 'الكود' : 'Code'}</th>
                          <th className="py-3 px-4 text-start">{isAr ? 'الموظف والقسم' : 'Employee'}</th>
                          <th className="py-3 px-4 text-start">
                            {isAr ? 'تفصيل البنود المرفوعة' : 'Criteria Breakdown'}
                          </th>
                          <th className="py-3 px-4 text-start">
                            {isAr ? 'اكتمال البنود' : 'Completeness'}
                          </th>
                          <th className="py-3 px-4 text-start">
                            {isAr ? 'التقييم النهائي' : 'Final Score'}
                          </th>
                          <th className="py-3 px-4 text-end">{isAr ? 'إجراءات' : 'Actions'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                        {boardRows.map(({ employee, evaluation, template }) => {
                          const catCfg = getCategoryConfig(employee.department);
                          const entries = evaluation
                            ? Object.values(evaluation.criteriaScores || {})
                            : [];

                          return (
                            <tr key={employee.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                              <td className="py-3.5 px-4 whitespace-nowrap font-mono font-bold text-[#0F2942] dark:text-sky-300 tabular-nums">
                                {employee.employeeCode}
                              </td>

                              <td className="py-3.5 px-4">
                                <div className="font-bold text-slate-900 dark:text-slate-100">
                                  {isAr
                                    ? employee.fullNameArabic || employee.fullName
                                    : employee.fullName}
                                </div>
                                <div className="flex items-center gap-1.5 mt-1">
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border ${catCfg.badgeBg} ${catCfg.badgeText} ${catCfg.borderColor}`}
                                  >
                                    {renderCategoryIcon(catCfg.iconName, 'w-3 h-3')}
                                    {isAr ? catCfg.titleAr : catCfg.titleEn}
                                  </span>
                                  {evaluation && evaluation.uploadedSources.length > 0 && (
                                    <span className="text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
                                      ({evaluation.uploadedSources.length}{' '}
                                      {isAr ? 'شيت' : 'sheets'})
                                    </span>
                                  )}
                                </div>
                              </td>

                              <td className="py-3.5 px-4 max-w-md">
                                {entries.length > 0 ? (
                                  <div className="flex flex-wrap gap-1.5">
                                    {entries.map(en => (
                                      <span
                                        key={en.criterionId}
                                        title={`${en.criterionNameAr} | القيمة: ${en.rawValue} | الوزن: ${en.weight}% | المصدر: ${en.sourceFileName || '-'}`}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-[11px]"
                                      >
                                        <span className="text-slate-600 dark:text-slate-300 truncate max-w-[110px]">
                                          {en.criterionNameAr}:
                                        </span>
                                        <strong className="text-[#0F2942] dark:text-sky-300 tabular-nums">{en.score}%</strong>
                                      </span>
                                    ))}
                                    {template.criteria
                                      .filter(c => !evaluation?.criteriaScores?.[c.id])
                                      .map(missing => (
                                        <span
                                          key={missing.id}
                                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50/70 dark:bg-amber-500/10 border border-dashed border-amber-300 dark:border-amber-500/30 text-[10px] text-amber-700 dark:text-amber-300"
                                        >
                                          {missing.nameAr}: {isAr ? 'بانتظار الشيت' : 'Pending'}
                                        </span>
                                      ))}
                                  </div>
                                ) : (
                                  <span className="text-slate-400 dark:text-slate-500">
                                    {isAr
                                      ? `لم تُرفع شيتات بعد (${template.criteria.length} بنود في قالب القسم)`
                                      : 'No sheets uploaded yet'}
                                  </span>
                                )}
                              </td>

                              <td className="py-3.5 px-4 whitespace-nowrap min-w-[130px]">
                                {evaluation ? (
                                  <div>
                                    <div className="flex items-center justify-between text-[11px] font-bold mb-1 tabular-nums">
                                      <span
                                        className={
                                          evaluation.evaluatedWeightPercent >= 100
                                            ? 'text-emerald-700 dark:text-emerald-400'
                                            : 'text-amber-700 dark:text-amber-400'
                                        }
                                      >
                                        {evaluation.evaluatedWeightPercent}% / 100%
                                      </span>
                                    </div>
                                    <div className="w-24 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                                      <div
                                        className={`h-full rounded-full ${
                                          evaluation.evaluatedWeightPercent >= 100
                                            ? 'bg-emerald-500'
                                            : 'bg-amber-500'
                                        }`}
                                        style={{
                                          width: `${Math.min(
                                            100,
                                            evaluation.evaluatedWeightPercent
                                          )}%`,
                                        }}
                                      />
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-slate-400 dark:text-slate-500 tabular-nums">0%</span>
                                )}
                              </td>

                              <td className="py-3.5 px-4 whitespace-nowrap">
                                {evaluation ? (
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={`px-2.5 py-1 rounded-xl text-xs font-extrabold border tabular-nums ${getEvaluationGradeBadgeClass(
                                        evaluation.totalScore
                                      )}`}
                                    >
                                      {evaluation.totalScore}%
                                    </span>
                                    <span className="font-bold text-slate-700 dark:text-slate-200">
                                      {evaluation.gradeAr}
                                    </span>
                                  </div>
                                ) : (
                                  <span className="text-slate-400 dark:text-slate-500">—</span>
                                )}
                              </td>

                              <td className="py-3.5 px-4 whitespace-nowrap text-end">
                                <div className="inline-flex items-center gap-1">
                                  {canEditCandidates && (
                                    <button
                                      type="button"
                                      onClick={() => openManualEntryModal(employee)}
                                      className="px-2.5 py-1.5 rounded-lg bg-[#0F2942]/8 dark:bg-sky-500/15 hover:bg-[#0F2942]/15 dark:hover:bg-sky-500/25 text-[#0F2942] dark:text-sky-300 text-xs font-bold inline-flex items-center gap-1 transition-colors"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                      <span>{evaluation ? (isAr ? 'تعديل' : 'Edit') : (isAr ? 'تقييم' : 'Score')}</span>
                                    </button>
                                  )}
                                  {isAdmin && evaluation && (
                                    <button
                                      type="button"
                                      onClick={() => setDeleteEvalTarget(evaluation)}
                                      title={isAr ? 'حذف التقييم' : 'Delete evaluation'}
                                      className="p-1.5 rounded-lg text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-colors"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          ) : (
            /* ANNUAL / QUARTERLY ROLLUP TABLE */
            <div className="almasa-card rounded-2xl overflow-hidden">
              <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#0F2942] dark:text-sky-400" />
                  <h2 className="text-sm font-extrabold text-[#0F2942] dark:text-white tabular-nums">
                    {isAr
                      ? `ملخص الأداء التراكمي — ${selectedYear} (${
                          selectedQuarter === 'all' ? 'السنة كاملة' : selectedQuarter
                        })`
                      : `Cumulative Performance Summary — ${selectedYear}`}
                  </h2>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-start border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-[#0D1627] border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-4 text-start">{isAr ? 'الكود' : 'Code'}</th>
                      <th className="py-3 px-4 text-start">{isAr ? 'الموظف' : 'Employee'}</th>
                      <th className="py-3 px-4 text-start">{isAr ? 'القسم' : 'Department'}</th>
                      <th className="py-3 px-4 text-start">
                        {isAr ? 'الأشهر المُقيَّمة' : 'Months'}
                      </th>
                      <th className="py-3 px-4 text-start">
                        {isAr ? 'متوسط التقييم' : 'Avg Score'}
                      </th>
                      <th className="py-3 px-4 text-start">
                        {isAr ? 'أعلى / أقل شهر' : 'High / Low'}
                      </th>
                      <th className="py-3 px-4 text-start">{isAr ? 'التقدير' : 'Grade'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-slate-700 dark:text-slate-200">
                    {annualRollupRows.map(row => (
                      <tr key={row.employee.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-[#0F2942] dark:text-sky-300 tabular-nums">
                          {row.employee.employeeCode}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-900 dark:text-slate-100">
                          {isAr
                            ? row.employee.fullNameArabic || row.employee.fullName
                            : row.employee.fullName}
                        </td>
                        <td className="py-3 px-4">
                          {getCategoryTitle(row.employee.department, isAr ? 'ar' : 'en')}
                        </td>
                        <td className="py-3 px-4 font-bold text-sky-700 dark:text-sky-400 tabular-nums">
                          {row.monthsCount} {isAr ? 'شهر' : 'mo'}
                        </td>
                        <td className="py-3 px-4">
                          {row.avgScore !== null ? (
                            <span
                              className={`px-2.5 py-1 rounded-lg font-extrabold border tabular-nums ${getEvaluationGradeBadgeClass(
                                row.avgScore
                              )}`}
                            >
                              {row.avgScore}%
                            </span>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300 tabular-nums">
                          {row.bestScore !== null
                            ? `${row.bestScore}% / ${row.lowestScore}%`
                            : '—'}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-700 dark:text-slate-200">
                          {row.avgScore !== null ? getEvaluationGradeAr(row.avgScore) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* EMBEDDED SUB-TAB: EMPLOYEE REGISTRY                       */}
      {/* ========================================================= */}
      {subTab === 'employees' && (
        <EmployeesView
          embedded
          onNavigateToEvaluations={emp => {
            if (emp) setBoardSearch(emp.employeeCode);
            setSubTab('board');
          }}
        />
      )}

      {/* ========================================================= */}
      {/* SUB-TAB 2: SEPARATE SHEET UPLOADER & COLUMN MAPPER        */}
      {/* ========================================================= */}
      {subTab === 'upload' && (
        <div className="space-y-4">
          {!canEditCandidates ? (
            <div className="bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 rounded-2xl p-6 text-center text-sm text-amber-800 dark:text-amber-300 font-semibold">
              {isAr
                ? 'صلاحية رفع شيتات التقييم مقتصرة على مدير النظام ومسؤولي الموارد البشرية.'
                : 'Only Admins and Recruiters can upload evaluation sheets.'}
            </div>
          ) : (
            <>
              {/* Step 1: Context & Ready Template Download */}
              <div className="almasa-card rounded-2xl p-5 space-y-4">
                <div className="flex items-center gap-2 text-sm font-extrabold text-[#0F2942] dark:text-white">
                  <span className="w-6 h-6 rounded-full bg-[#0F2942] dark:bg-sky-600 text-sky-300 dark:text-white text-xs flex items-center justify-center tabular-nums">
                    1
                  </span>
                  <span>
                    {isAr
                      ? 'حدد الشهر والقسم ومصدر الشيت (يُدمج مع الشيتات الأخرى تلقائياً)'
                      : 'Select Month, Department & Sheet Source'}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                      {isAr ? 'شهر التقييم' : 'Evaluation Month'}
                    </label>
                    <input
                      type="month"
                      value={uploadMonth}
                      onChange={e => setUploadMonth(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] font-bold text-[#0F2942] dark:text-slate-100 outline-none focus:border-[#0F2942] dark:focus:border-sky-400 tabular-nums transition-colors"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                      {isAr ? 'اسم مصدر الشيت (مثال: شيت البصمة)' : 'Sheet Source Label'}
                    </label>
                    <input
                      type="text"
                      value={sourceLabel}
                      onChange={e => setSourceLabel(e.target.value)}
                      placeholder={
                        isAr
                          ? 'مثال: شيت البصمة - ديسمبر أو تقييم مدير الموقع'
                          : 'e.g. Attendance Sheet - Dec'
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:border-[#0F2942] dark:focus:border-sky-400 transition-colors"
                    />
                  </div>
                </div>

                {/* Department Selector Card Grid for Upload Template */}
                <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-[#0F2942]/10 dark:bg-sky-500/15 text-[#0F2942] dark:text-sky-400 flex items-center justify-center shrink-0">
                      <FolderKanban className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <h3 className="text-xs font-bold text-[#0F2942] dark:text-white">
                        {isAr ? 'اختر القسم وقالب البنود المطلوب' : 'Select Department Criteria Template'}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {isAr
                          ? 'اختر القسم لتحديد قالب بنود التقييم والربط الافتراضي للموظفين الجدد'
                          : 'Choose the department card to load its criteria template'}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                    {CATEGORIES_CONFIG.map(cat => {
                      const isSelected = uploadDept === cat.id;
                      const count = allEmployeeCountsByDept[cat.id] || 0;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setUploadDept(cat.id)}
                          className={`p-3 rounded-xl border text-xs text-start transition-all flex items-center justify-between gap-2 ${
                            isSelected
                              ? 'border-[#0F2942] dark:border-sky-400 bg-[#0F2942]/5 dark:bg-sky-500/15 text-[#0F2942] dark:text-sky-200 font-bold ring-1 ring-[#0F2942] dark:ring-sky-400/60'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1627] hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-200 font-medium'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <span className="truncate block font-bold">
                              {isAr ? cat.titleAr.trim() : cat.titleEn.trim()}
                            </span>
                            <span className="text-[10px] text-slate-400 dark:text-slate-500 truncate block mt-0.5">
                              {isAr ? cat.titleEn.trim() : cat.titleAr.trim()}
                            </span>
                          </div>

                          <span
                            className={`shrink-0 min-w-[24px] h-6 px-1.5 rounded-full text-[11px] font-extrabold flex items-center justify-center border tabular-nums ${
                              isSelected
                                ? 'bg-[#0F2942] dark:bg-sky-600 text-white border-[#0F2942] dark:border-sky-500'
                                : count > 0
                                ? `${cat.badgeBg} ${cat.badgeText} ${cat.borderColor}`
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Toggles: Cross-department matching + Auto-create missing employees */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <label className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoCreateMissingEmployees}
                      onChange={e => setAutoCreateMissingEmployees(e.target.checked)}
                      className="mt-0.5 rounded border-emerald-400 text-emerald-700 accent-emerald-600"
                    />
                    <div className="text-xs">
                      <span className="font-bold text-emerald-900 dark:text-emerald-300 flex items-center gap-1.5">
                        <UserPlus className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                        {isAr
                          ? 'تسجيل الموظفين الجدد تلقائياً في سجل الموظفين'
                          : 'Auto-register new employees from sheet'}
                      </span>
                      <span className="text-emerald-800/80 dark:text-emerald-300/80 block mt-0.5">
                        {isAr
                          ? 'لا حاجة لإدخال بيانات الموظفين مرتين — أي موظف غير مسجل في الشيت سيُضاف تلقائياً لسجل الموظفين ويُحسب تقييمه فوراً.'
                          : 'No duplicate entry — any unregistered employee in the sheet is auto-created in the Employee Registry.'}
                      </span>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 p-3 rounded-xl bg-sky-50/70 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/30 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={matchAcrossAllDepts}
                      onChange={e => setMatchAcrossAllDepts(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-[#0F2942] accent-sky-600"
                    />
                    <div className="text-xs">
                      <span className="font-bold text-[#0F2942] dark:text-sky-300 block">
                        {isAr
                          ? 'مطابقة جميع موظفي الشركة (مثالي لشيت البصمة الموحّد)'
                          : 'Match employees across all departments'}
                      </span>
                      <span className="text-slate-600 dark:text-slate-300 block mt-0.5">
                        {isAr
                          ? 'عند التفعيل، يتم مطابقة كل كود بصمة وتطبيق وزن وبند قسم الموظف تلقائياً.'
                          : 'Each matched employee uses their own department weight for matching criteria.'}
                      </span>
                    </div>
                  </label>
                </div>

                {/* Pre-filled Excel Template Generator */}
                <div className="bg-slate-50 dark:bg-[#0D1627] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                        {isAr
                          ? 'هل تريد تحميل نموذج Excel جاهز بأكواد وأسماء الموظفين؟'
                          : 'Need a pre-filled Excel template?'}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {isAr
                          ? 'اختر البنود التي تريدها في هذا الشيت فقط (مثلاً الحضور والتأخير فقط، أو تقييم الموقع فقط):'
                          : 'Select only the criteria you want in this separate sheet:'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={templateDownloadCritIds.length === 0}
                      onClick={() => {
                        const chosenCriteria = uploadDeptTemplate.criteria.filter(c =>
                          templateDownloadCritIds.includes(c.id)
                        );
                        const targetEmps = matchAcrossAllDepts
                          ? employees.filter(e => e.status === 'active')
                          : employees.filter(
                              e => e.status === 'active' && e.department === uploadDept
                            );
                        downloadEvaluationSheetTemplate({
                          department: uploadDept,
                          employees: targetEmps,
                          criteria: chosenCriteria,
                          month: uploadMonth,
                        });
                      }}
                      className="shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#131F35] hover:bg-emerald-50 dark:hover:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/30 text-xs font-bold shadow-xs disabled:opacity-40 transition-colors"
                    >
                      <Download className="w-4 h-4" />
                      <span>{isAr ? 'تحميل نموذج Excel مخصص' : 'Download Custom Template'}</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {uploadDeptTemplate.criteria.map(crit => {
                      const checked = templateDownloadCritIds.includes(crit.id);
                      return (
                        <button
                          key={crit.id}
                          type="button"
                          onClick={() =>
                            setTemplateDownloadCritIds(prev =>
                              checked
                                ? prev.filter(id => id !== crit.id)
                                : [...prev, crit.id]
                            )
                          }
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors tabular-nums ${
                            checked
                              ? 'bg-[#0F2942] dark:bg-sky-600 text-white border-[#0F2942] dark:border-sky-500'
                              : 'bg-white dark:bg-[#131F35] text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3 text-sky-300 dark:text-white" />}
                          <span>
                            {crit.nameAr} ({crit.weight}%)
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Step 2: File Dropzone */}
              <div className="almasa-card rounded-2xl p-5 space-y-4">
                <div className="flex items-center gap-2 text-sm font-extrabold text-[#0F2942] dark:text-white">
                  <span className="w-6 h-6 rounded-full bg-[#0F2942] dark:bg-sky-600 text-sky-300 dark:text-white text-xs flex items-center justify-center tabular-nums">
                    2
                  </span>
                  <span>
                    {isAr ? 'ارفع ملف Excel أو CSV للشيت المنفصل' : 'Upload Excel or CSV File'}
                  </span>
                </div>

                <div
                  onClick={() => sheetFileInputRef.current?.click()}
                  className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-[#0F2942] dark:hover:border-sky-400 rounded-2xl p-7 text-center cursor-pointer transition-colors bg-slate-50/70 dark:bg-[#0D1627]"
                >
                  <input
                    ref={sheetFileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleSheetFileSelected}
                    className="hidden"
                  />
                  <FileSpreadsheet className="w-9 h-9 text-[#0F2942] dark:text-sky-400 mx-auto mb-2" />
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                    {sheetRows.length > 0
                      ? isAr
                        ? `تم تحميل الشيت (${sheetRows.length} صف • ${sheetHeaders.length} عمود) — اضغط لتغيير الملف`
                        : `Loaded ${sheetRows.length} rows — click to change file`
                      : isAr
                      ? 'اضغط هنا لاختيار شيت Excel (.xlsx / .xls) أو CSV'
                      : 'Click here to choose an Excel or CSV file'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {isAr
                      ? 'يمكنك رفع شيت الحضور والانصراف لوحده، ثم رفع شيت تقييم مدير الموقع لوحده — وسيجمع البرنامج النسب تلقائياً.'
                      : 'Upload attendance separately, then site manager scores separately — everything merges automatically.'}
                  </p>
                </div>
              </div>

              {/* Step 3: Column Mapping */}
              {sheetHeaders.length > 0 && (
                <div className="almasa-card rounded-2xl p-5 space-y-4">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-[#0F2942] dark:text-white">
                    <span className="w-6 h-6 rounded-full bg-[#0F2942] dark:bg-sky-600 text-sky-300 dark:text-white text-xs flex items-center justify-center tabular-nums">
                      3
                    </span>
                    <span>
                      {isAr
                        ? 'اربط أعمدة الشيت ببنود التقييم (اترك البنود غير الموجودة في هذا الشيت فارغة)'
                        : 'Map Spreadsheet Columns to Criteria'}
                    </span>
                  </div>

                  {/* Employee identifier & optional auto-registration columns */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 bg-sky-50/60 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/30 rounded-xl p-4 text-xs">
                    <div>
                      <label className="block font-bold text-[#0F2942] dark:text-sky-300 mb-1">
                        {isAr ? 'عمود كود الموظف / البصمة *' : 'Employee Code Column *'}
                      </label>
                      <select
                        value={codeColumn}
                        onChange={e => setCodeColumn(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 font-semibold outline-none focus:border-[#0F2942] dark:focus:border-sky-400"
                      >
                        <option value="">{isAr ? '— غير محدد —' : '— None —'}</option>
                        {sheetHeaders.map(h => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        {isAr ? 'عمود اسم الموظف' : 'Employee Name Column'}
                      </label>
                      <select
                        value={nameColumn}
                        onChange={e => setNameColumn(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 font-semibold outline-none focus:border-[#0F2942] dark:focus:border-sky-400"
                      >
                        <option value="">{isAr ? '— غير محدد —' : '— None —'}</option>
                        {sheetHeaders.map(h => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        {isAr ? 'عمود القسم (للموظفين الجدد)' : 'Department Column (Optional)'}
                      </label>
                      <select
                        value={deptColumn}
                        onChange={e => setDeptColumn(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 font-semibold outline-none focus:border-[#0F2942] dark:focus:border-sky-400"
                      >
                        <option value="">
                          {isAr
                            ? `— استخدام (${getCategoryTitle(uploadDept, 'ar')}) —`
                            : `— Default (${getCategoryTitle(uploadDept, 'en')}) —`}
                        </option>
                        {sheetHeaders.map(h => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        {isAr ? 'عمود المسمى الوظيفي (اختياري)' : 'Job Title Column (Optional)'}
                      </label>
                      <select
                        value={titleColumn}
                        onChange={e => setTitleColumn(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 font-semibold outline-none focus:border-[#0F2942] dark:focus:border-sky-400"
                      >
                        <option value="">{isAr ? '— افتراضي حسب القسم —' : '— Default —'}</option>
                        {sheetHeaders.map(h => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Criteria mapping grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    {uploadDeptTemplate.criteria.map(crit => {
                      const mappedCol = criterionColumnMap[crit.id] || '';
                      return (
                        <div
                          key={crit.id}
                          className={`p-3.5 rounded-xl border transition-colors ${
                            mappedCol
                              ? 'bg-emerald-50/50 dark:bg-emerald-500/10 border-emerald-300 dark:border-emerald-500/30'
                              : 'bg-slate-50/70 dark:bg-[#0D1627] border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <span className="font-bold text-slate-900 dark:text-slate-100">{crit.nameAr}</span>
                            <span className="text-[11px] font-extrabold px-2 py-0.5 rounded bg-[#0F2942]/10 dark:bg-sky-500/15 text-[#0F2942] dark:text-sky-300 tabular-nums">
                              {crit.weight}%
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-2">
                            {crit.calcType === 'deduction'
                              ? isAr
                                ? `خصم ${crit.penaltyPerUnit ?? 10} درجة لكل ${crit.unitLabelAr || 'وحدة'}`
                                : `-${crit.penaltyPerUnit ?? 10} pts per unit`
                              : crit.calcType === 'ratio'
                              ? isAr
                                ? `نسبة من المستهدف (${crit.targetValue ?? 26} ${crit.unitLabelAr || ''})`
                                : `Ratio of target (${crit.targetValue ?? 26})`
                              : isAr
                              ? `درجة مباشرة من ${crit.targetValue ?? 100}`
                              : `Direct score / ${crit.targetValue ?? 100}`}
                          </p>
                          <select
                            value={mappedCol}
                            onChange={e =>
                              setCriterionColumnMap(prev => ({
                                ...prev,
                                [crit.id]: e.target.value,
                              }))
                            }
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 font-semibold outline-none focus:border-[#0F2942] dark:focus:border-sky-400"
                          >
                            <option value="">
                              {isAr ? '— غير موجود في هذا الشيت (تجاهل) —' : '— Skip (not in this sheet) —'}
                            </option>
                            {sheetHeaders.map(h => (
                              <option key={h} value={h}>
                                {h}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Step 4: Live Merge Preview & Commit */}
              {sheetHeaders.length > 0 && (
                <div className="almasa-card rounded-2xl p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-sm font-extrabold text-[#0F2942] dark:text-white">
                      <span className="w-6 h-6 rounded-full bg-[#0F2942] dark:bg-sky-600 text-sky-300 dark:text-white text-xs flex items-center justify-center tabular-nums">
                        4
                      </span>
                      <span>
                        {isAr ? 'معاينة الدمج قبل الاعتماد والحفظ' : 'Live Merge Preview'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap text-xs tabular-nums">
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 font-bold">
                        {isAr
                          ? `جاهز للدمج: ${sheetMergePreview.matched.length} موظف`
                          : `Ready to Merge: ${sheetMergePreview.matched.length}`}
                      </span>
                      {sheetMergePreview.newEmployeesToCreate.length > 0 && (
                        <span className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-500/15 text-[#0F2942] dark:text-sky-300 border border-sky-200 dark:border-sky-500/30 font-bold">
                          {isAr
                            ? `سيُضافون تلقائياً لسجل الموظفين: ${sheetMergePreview.newEmployeesToCreate.length}`
                            : `Auto-Register New: ${sheetMergePreview.newEmployeesToCreate.length}`}
                        </span>
                      )}
                      {sheetMergePreview.unmatched.length > 0 && (
                        <span className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 font-bold">
                          {isAr
                            ? `غير مسجلين في السجل: ${sheetMergePreview.unmatched.length}`
                            : `Unmatched: ${sheetMergePreview.unmatched.length}`}
                        </span>
                      )}
                    </div>
                  </div>

                  {sheetMergePreview.unmatched.length > 0 && (
                    <div className="bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-xl p-3 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                      <div className="flex items-center gap-1.5 font-bold">
                        <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span>
                          {isAr
                            ? 'صفوف لم يتم مطابقتها مع موظفين مسجلين (سيتم تجاهلها):'
                            : 'Rows without matching registered employees (will be skipped):'}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {sheetMergePreview.unmatched.slice(0, 12).map((u, idx) => (
                          <span
                            key={idx}
                            className="px-2 py-0.5 rounded bg-white dark:bg-[#131F35] border border-amber-200 dark:border-amber-500/30 text-[11px] tabular-nums"
                          >
                            {isAr ? `صف ${u.rowIndex}` : `Row ${u.rowIndex}`}:{' '}
                            {u.rawCode || u.rawName}
                          </span>
                        ))}
                        {sheetMergePreview.unmatched.length > 12 && (
                          <span className="text-[11px] font-bold tabular-nums">
                            +{sheetMergePreview.unmatched.length - 12}
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {sheetMergePreview.matched.length > 0 ? (
                    <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto max-h-80">
                      <table className="w-full text-xs text-start">
                        <thead className="bg-slate-50 dark:bg-[#0D1627] sticky top-0 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                          <tr>
                            <th className="p-2.5 text-start font-bold">{isAr ? 'الكود' : 'Code'}</th>
                            <th className="p-2.5 text-start font-bold">{isAr ? 'الموظف' : 'Employee'}</th>
                            <th className="p-2.5 text-start font-bold">
                              {isAr ? 'البنود المدمجة من هذا الشيت' : 'New Criteria From Sheet'}
                            </th>
                            <th className="p-2.5 text-start font-bold">
                              {isAr ? 'الاكتمال بعد الدمج' : 'Completeness'}
                            </th>
                            <th className="p-2.5 text-start font-bold">
                              {isAr ? 'التقييم الجديد' : 'New Score'}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-slate-700 dark:text-slate-200">
                          {sheetMergePreview.matched.map(item => (
                            <tr key={item.employee.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                              <td className="p-2.5 font-mono font-bold text-[#0F2942] dark:text-sky-300 tabular-nums">
                                {item.employee.employeeCode}
                              </td>
                              <td className="p-2.5 font-bold text-slate-800 dark:text-slate-100">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span>{item.employee.fullNameArabic || item.employee.fullName}</span>
                                  {item.isNewEmployee && (
                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-500/15 text-[#0F2942] dark:text-sky-300 border border-sky-200 dark:border-sky-500/30">
                                      {isAr ? 'جديد — يُسجَّل تلقائياً' : 'New — Auto-Register'}
                                    </span>
                                  )}
                                </div>
                                <span className="block text-[10px] font-normal text-slate-500 dark:text-slate-400">
                                  {getCategoryTitle(item.employee.department, isAr ? 'ar' : 'en')}
                                </span>
                              </td>
                              <td className="p-2.5">
                                <div className="flex flex-wrap gap-1">
                                  {item.newEntries.map(en => (
                                    <span
                                      key={en.criterionId}
                                      className="px-2 py-0.5 rounded bg-sky-50 dark:bg-sky-500/15 border border-sky-200 dark:border-sky-500/30 text-slate-700 dark:text-sky-200 text-[11px] tabular-nums"
                                    >
                                      {en.criterionNameAr}: ({en.rawValue} →{' '}
                                      <strong>{en.score}%</strong>)
                                    </span>
                                  ))}
                                </div>
                              </td>
                              <td className="p-2.5 whitespace-nowrap font-bold tabular-nums">
                                <span className="text-slate-400 dark:text-slate-500">{item.previousWeight}%</span> →{' '}
                                <span className="text-emerald-700 dark:text-emerald-400">
                                  {item.mergedEval.evaluatedWeightPercent}%
                                </span>
                              </td>
                              <td className="p-2.5 whitespace-nowrap">
                                <span
                                  className={`px-2 py-0.5 rounded-lg font-extrabold border tabular-nums ${getEvaluationGradeBadgeClass(
                                    item.mergedEval.totalScore
                                  )}`}
                                >
                                  {item.mergedEval.totalScore}% ({item.mergedEval.gradeAr})
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-4">
                      {isAr
                        ? 'اختر عموداً واحداً على الأقل من الخطوة 3 لمعاينة النتائج قبل الحفظ.'
                        : 'Map at least one criterion column in Step 3 to preview merge results.'}
                    </p>
                  )}

                  <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      disabled={sheetMergePreview.matched.length === 0 || committingSheet}
                      onClick={handleCommitSheetMerge}
                      className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F2942] dark:bg-sky-600 hover:bg-[#173B5E] dark:hover:bg-sky-500 disabled:opacity-50 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors tabular-nums"
                    >
                      {committingSheet ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <FileCheck2 className="w-4 h-4 text-sky-300 dark:text-white" />
                      )}
                      <span>
                        {isAr
                          ? `اعتماد ودمج الشيت في تقييمات ${formatArabicMonthLabel(uploadMonth)} (${sheetMergePreview.matched.length} موظف)`
                          : `Commit & Merge Sheet (${sheetMergePreview.matched.length})`}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* SUB-TAB 3: DEPARTMENT TEMPLATES & WEIGHTS BUILDER         */}
      {/* ========================================================= */}
      {subTab === 'templates' && (
        <div className="space-y-4">
          {/* Department Selector Card Grid (matching Candidates & Upload Center layout) */}
          <div className="almasa-card rounded-2xl p-5 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#0F2942]/10 dark:bg-sky-500/15 text-[#0F2942] dark:text-sky-400 flex items-center justify-center shrink-0">
                  <FolderKanban className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[#0F2942] dark:text-white">
                    {isAr
                      ? 'اختر القسم لتخصيص بنود ونسب التقييم'
                      : 'Select Department to Customize Criteria & Weights'}
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isAr
                      ? 'اضغط على أي قسم لتعديل بنوده ونسب تقييمه، ويظهر عدد البنود داخل الدائرة لكل قسم'
                      : 'Click any department card to customize its evaluation criteria and weights'}
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#0D1627] border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 self-start sm:self-center tabular-nums">
                <Layers className="w-3.5 h-3.5 text-[#0F2942] dark:text-sky-400" />
                <span>
                  {isAr
                    ? `${CATEGORIES_CONFIG.length} قسم متاح للتخصيص`
                    : `${CATEGORIES_CONFIG.length} Departments`}
                </span>
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {CATEGORIES_CONFIG.map(cat => {
                const isSelected = selectedTemplateDept === cat.id;
                const isCustomized = Boolean(templates[cat.id]);
                const critCount = getTemplateForDepartment(cat.id).criteria.length;

                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedTemplateDept(cat.id)}
                    className={`p-3 rounded-xl border text-xs text-start transition-all flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'border-[#0F2942] dark:border-sky-400 bg-[#0F2942]/5 dark:bg-sky-500/15 text-[#0F2942] dark:text-sky-200 font-bold ring-1 ring-[#0F2942] dark:ring-sky-400/60'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1627] hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-200 font-medium'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <span className="truncate block font-bold">
                        {isAr ? cat.titleAr.trim() : cat.titleEn.trim()}
                      </span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 truncate block mt-0.5">
                        {isAr ? cat.titleEn.trim() : cat.titleAr.trim()}
                        {isCustomized && (
                          <span className="ms-1 text-emerald-600 dark:text-emerald-400 font-bold">
                            • {isAr ? 'مخصص' : 'Custom'}
                          </span>
                        )}
                      </span>
                    </div>

                    <span
                      title={isAr ? `${critCount} بنود تقييم` : `${critCount} criteria`}
                      className={`shrink-0 min-w-[24px] h-6 px-1.5 rounded-full text-[11px] font-extrabold flex items-center justify-center border tabular-nums ${
                        isSelected
                          ? 'bg-[#0F2942] dark:bg-sky-600 text-white border-[#0F2942] dark:border-sky-500'
                          : isCustomized
                          ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                          : `${cat.badgeBg} ${cat.badgeText} ${cat.borderColor}`
                      }`}
                    >
                      {critCount}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Criteria Editor Card */}
          <div className="almasa-card rounded-2xl p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h2 className="text-base font-extrabold text-[#0F2942] dark:text-white">
                  {isAr
                    ? `قالب تقييم قسم: ${getCategoryTitle(selectedTemplateDept, 'ar')}`
                    : `Evaluation Template: ${getCategoryTitle(selectedTemplateDept, 'en')}`}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {isAr
                    ? 'أضف أو عدّل البنود وحدد الوزن النسبي وطريقة الحساب لكل بند بحيث يساوي المجموع 100%.'
                    : 'Customize criteria, percentage weights, and calculation formulas totaling 100%.'}
                </p>
              </div>

              {canEditCandidates && (
                <button
                  type="button"
                  onClick={handleAddCriterion}
                  className="shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F2942] dark:bg-sky-600 hover:bg-[#173B5E] dark:hover:bg-sky-500 text-white text-xs font-bold shadow-xs transition-colors"
                >
                  <Plus className="w-4 h-4 text-sky-300 dark:text-white" />
                  <span>{isAr ? 'إضافة بند تقييم جديد' : 'Add Criterion'}</span>
                </button>
              )}
            </div>

            {/* Weight Sum Progress Indicator */}
            <div
              className={`rounded-xl p-3.5 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                Math.abs(draftWeightSum - 100) < 0.01
                  ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30'
                  : 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30'
              }`}
            >
              <div className="space-y-1 flex-1">
                <div className="flex items-center justify-between text-xs font-extrabold tabular-nums">
                  <span
                    className={
                      Math.abs(draftWeightSum - 100) < 0.01
                        ? 'text-emerald-800 dark:text-emerald-300'
                        : 'text-amber-900 dark:text-amber-300'
                    }
                  >
                    {isAr ? 'مجموع أوزان البنود:' : 'Total Weight:'} {draftWeightSum}% / 100%
                  </span>
                  <span
                    className={`text-[11px] ${
                      Math.abs(draftWeightSum - 100) < 0.01
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    {Math.abs(draftWeightSum - 100) < 0.01
                      ? isAr
                        ? 'جاهز للحفظ ✓'
                        : 'Ready to save ✓'
                      : draftWeightSum < 100
                      ? isAr
                        ? `متبقي ${Math.round((100 - draftWeightSum) * 10) / 10}%`
                        : `${Math.round((100 - draftWeightSum) * 10) / 10}% remaining`
                      : isAr
                      ? `زيادة ${Math.round((draftWeightSum - 100) * 10) / 10}%`
                      : `${Math.round((draftWeightSum - 100) * 10) / 10}% over`}
                  </span>
                </div>
                <div className="w-full h-2 bg-white/80 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      Math.abs(draftWeightSum - 100) < 0.01
                        ? 'bg-emerald-500'
                        : draftWeightSum > 100
                        ? 'bg-rose-500'
                        : 'bg-amber-500'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(0, draftWeightSum))}%` }}
                  />
                </div>
              </div>

              {canEditCandidates && Math.abs(draftWeightSum - 100) >= 0.01 && (
                <button
                  type="button"
                  onClick={handleAutoBalanceWeights}
                  className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#131F35] hover:bg-amber-100 dark:hover:bg-amber-500/20 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-500/30 text-xs font-bold transition-colors"
                >
                  <Scale className="w-3.5 h-3.5" />
                  <span>{isAr ? 'موازنة تلقائية لـ 100%' : 'Auto-Balance 100%'}</span>
                </button>
              )}
            </div>

            {/* Criteria Cards */}
            <div className="space-y-3">
              {draftCriteria.map((crit, idx) => (
                <div
                  key={crit.id}
                  className="border border-slate-200 dark:border-slate-800 rounded-2xl p-4 bg-slate-50/50 dark:bg-[#0D1627] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold text-[#0F2942] dark:text-sky-300 bg-[#0F2942]/10 dark:bg-sky-500/15 px-2.5 py-0.5 rounded-lg tabular-nums">
                      {isAr ? `البند #${idx + 1}` : `Criterion #${idx + 1}`}
                    </span>
                    {canEditCandidates && (
                      <button
                        type="button"
                        onClick={() => handleRemoveCriterion(idx)}
                        className="p-1.5 rounded-lg text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-colors"
                        title={isAr ? 'حذف البند' : 'Remove criterion'}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
                    <div className="sm:col-span-5">
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        {isAr ? 'اسم البند بالعربية *' : 'Criterion Name (AR) *'}
                      </label>
                      <input
                        type="text"
                        disabled={!canEditCandidates}
                        value={crit.nameAr}
                        onChange={e => handleUpdateCriterion(idx, { nameAr: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 font-semibold outline-none focus:border-[#0F2942] dark:focus:border-sky-400"
                      />
                    </div>

                    <div className="sm:col-span-4">
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        {isAr ? 'الاسم بالإنجليزية' : 'Criterion Name (EN)'}
                      </label>
                      <input
                        type="text"
                        disabled={!canEditCandidates}
                        value={crit.nameEn}
                        onChange={e => handleUpdateCriterion(idx, { nameEn: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 outline-none focus:border-[#0F2942] dark:focus:border-sky-400"
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <label className="block font-bold text-[#0F2942] dark:text-sky-300 mb-1">
                        {isAr ? 'الوزن النسبي (%)' : 'Weight (%)'}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={0.5}
                        disabled={!canEditCandidates}
                        value={crit.weight}
                        onChange={e =>
                          handleUpdateCriterion(idx, {
                            weight: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl border-2 border-[#0F2942]/30 dark:border-sky-500/40 bg-white dark:bg-[#131F35] font-extrabold text-[#0F2942] dark:text-sky-300 text-center tabular-nums outline-none focus:border-[#0F2942] dark:focus:border-sky-400"
                      />
                    </div>

                    <div className="sm:col-span-5">
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        {isAr ? 'طريقة الحساب' : 'Calculation Method'}
                      </label>
                      <select
                        disabled={!canEditCandidates}
                        value={crit.calcType}
                        onChange={e => {
                          const ct = e.target.value as CriterionCalcType;
                          handleUpdateCriterion(idx, {
                            calcType: ct,
                            penaltyPerUnit: ct === 'deduction' ? crit.penaltyPerUnit ?? 10 : undefined,
                            targetValue: ct !== 'deduction' ? crit.targetValue ?? 100 : undefined,
                          });
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 font-semibold outline-none focus:border-[#0F2942] dark:focus:border-sky-400"
                      >
                        {(Object.keys(CALC_TYPE_LABELS) as CriterionCalcType[]).map(ct => (
                          <option key={ct} value={ct}>
                            {isAr ? CALC_TYPE_LABELS[ct].ar : CALC_TYPE_LABELS[ct].en}
                          </option>
                        ))}
                      </select>
                    </div>

                    {crit.calcType === 'deduction' ? (
                      <div className="sm:col-span-3">
                        <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                          {isAr ? 'الخصم لكل وحدة' : 'Penalty / Unit'}
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={0.5}
                          disabled={!canEditCandidates}
                          value={crit.penaltyPerUnit ?? 10}
                          onChange={e =>
                            handleUpdateCriterion(idx, {
                              penaltyPerUnit: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 font-bold tabular-nums outline-none focus:border-[#0F2942] dark:focus:border-sky-400"
                        />
                      </div>
                    ) : (
                      <div className="sm:col-span-3">
                        <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                          {crit.calcType === 'ratio'
                            ? isAr
                              ? 'القيمة المستهدفة'
                              : 'Target Value'
                            : isAr
                            ? 'الحد الأقصى للدرجة'
                            : 'Max Scale'}
                        </label>
                        <input
                          type="number"
                          min={1}
                          step={1}
                          disabled={!canEditCandidates}
                          value={crit.targetValue ?? 100}
                          onChange={e =>
                            handleUpdateCriterion(idx, {
                              targetValue: Math.max(1, Number(e.target.value) || 100),
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 font-bold tabular-nums outline-none focus:border-[#0F2942] dark:focus:border-sky-400"
                        />
                      </div>
                    )}

                    <div className="sm:col-span-4">
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        {isAr ? 'وحدة القياس في الشيت' : 'Sheet Unit Label'}
                      </label>
                      <input
                        type="text"
                        disabled={!canEditCandidates}
                        value={crit.unitLabelAr || ''}
                        onChange={e =>
                          handleUpdateCriterion(idx, { unitLabelAr: e.target.value })
                        }
                        placeholder="مثال: يوم غياب / دقيقة تأخير / نسبة %"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:border-[#0F2942] dark:focus:border-sky-400"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Footer actions: Copy, Reset, Save */}
            {canEditCandidates && (
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleResetDeptDefaults}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{isAr ? 'استعادة الافتراضي' : 'Reset Defaults'}</span>
                  </button>

                  <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-[#0D1627] border border-slate-200 dark:border-slate-800 rounded-xl p-1">
                    <select
                      value={copyTargetDept}
                      onChange={e => setCopyTargetDept(e.target.value as CandidateCategory)}
                      className="bg-transparent text-xs font-semibold text-slate-700 dark:text-slate-200 px-2 py-1 outline-none"
                    >
                      {CATEGORIES_CONFIG.filter(c => c.id !== selectedTemplateDept).map(c => (
                        <option key={c.id} value={c.id} className="dark:bg-[#131F35]">
                          {isAr ? c.titleAr : c.titleEn}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={copyingTemplate || Math.abs(draftWeightSum - 100) >= 0.01}
                      onClick={handleCopyTemplateToDept}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#131F35] hover:bg-sky-50 dark:hover:bg-sky-500/15 text-[#0F2942] dark:text-sky-300 border border-slate-200 dark:border-slate-700 text-xs font-bold disabled:opacity-40 transition-colors"
                    >
                      {copyingTemplate ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{isAr ? 'نسخ القالب' : 'Copy'}</span>
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={savingTemplate || Math.abs(draftWeightSum - 100) >= 0.01}
                  onClick={handleSaveTemplate}
                  className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F2942] dark:bg-sky-600 hover:bg-[#173B5E] dark:hover:bg-sky-500 disabled:opacity-40 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors"
                >
                  {savingTemplate ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4 text-sky-300 dark:text-white" />
                  )}
                  <span>{isAr ? 'حفظ قالب القسم (100%)' : 'Save Department Template'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MANUAL EVALUATION ENTRY / EDIT MODAL                      */}
      {/* ========================================================= */}
      {manualModalOpen && manualTargetEmp && manualTemplate && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="almasa-card rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="bg-[#0F2942] dark:bg-[#0B1526] border-b border-white/10 text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-5 h-5 text-sky-300" />
                <h2 className="font-bold text-base">
                  {isAr ? 'إدخال / تعديل التقييم الشهري' : 'Manual Monthly Evaluation'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setManualModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    {isAr ? 'الموظف' : 'Employee'}
                  </label>
                  <select
                    value={manualEmpId}
                    onChange={e => handleManualEmpOrMonthChange(e.target.value, manualMonth)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 font-bold outline-none focus:border-[#0F2942] dark:focus:border-sky-400"
                  >
                    {employees.map(emp => (
                      <option key={emp.id} value={emp.id}>
                        [{emp.employeeCode}] {emp.fullNameArabic || emp.fullName} —{' '}
                        {getCategoryTitle(emp.department, isAr ? 'ar' : 'en')}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    {isAr ? 'الشهر' : 'Month'}
                  </label>
                  <input
                    type="month"
                    value={manualMonth}
                    onChange={e => handleManualEmpOrMonthChange(manualEmpId, e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] font-bold text-[#0F2942] dark:text-slate-100 tabular-nums outline-none focus:border-[#0F2942] dark:focus:border-sky-400"
                  />
                </div>
              </div>

              {/* Live score preview strip */}
              <div className="bg-slate-50 dark:bg-[#0D1627] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block tabular-nums">
                    {isAr
                      ? `النتيجة المحسوبة فوراً (اكتمال البنود: ${manualPreview.evaluatedWeightPercent}%)`
                      : `Live Calculated Score (${manualPreview.evaluatedWeightPercent}% complete)`}
                  </span>
                  <span className="text-sm font-extrabold text-[#0F2942] dark:text-white">
                    {manualPreview.gradeAr}
                  </span>
                </div>
                <span
                  className={`px-3.5 py-1.5 rounded-xl text-base font-extrabold border tabular-nums ${getEvaluationGradeBadgeClass(
                    manualPreview.totalScore
                  )}`}
                >
                  {manualPreview.totalScore}%
                </span>
              </div>

              {/* Criteria inputs */}
              <div className="space-y-2.5">
                {manualTemplate.criteria.map(crit => {
                  const rawStr = manualRawValues[crit.id] ?? '';
                  const entry = manualPreview.scores[crit.id];
                  return (
                    <div
                      key={crit.id}
                      className="border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 bg-white dark:bg-[#0D1627] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 dark:text-slate-100">{crit.nameAr}</span>
                          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-[#0F2942]/10 dark:bg-sky-500/15 text-[#0F2942] dark:text-sky-300 tabular-nums">
                            {isAr ? `الوزن ${crit.weight}%` : `${crit.weight}%`}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {crit.calcType === 'deduction'
                            ? isAr
                              ? `أدخل عدد (${crit.unitLabelAr || 'الوحدات'}) — يخصم ${crit.penaltyPerUnit ?? 10} لكل وحدة`
                              : `Deduction: -${crit.penaltyPerUnit ?? 10} per unit`
                            : crit.calcType === 'ratio'
                            ? isAr
                              ? `أدخل القيمة المحققة من مستهدف (${crit.targetValue ?? 26})`
                              : `Target: ${crit.targetValue ?? 26}`
                            : isAr
                            ? `أدخل الدرجة من (${crit.targetValue ?? 100})`
                            : `Direct score / ${crit.targetValue ?? 100}`}
                        </p>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <input
                          type="number"
                          step="any"
                          placeholder={isAr ? 'القيمة...' : 'Value...'}
                          value={rawStr}
                          onChange={e =>
                            setManualRawValues(prev => ({
                              ...prev,
                              [crit.id]: e.target.value,
                            }))
                          }
                          className="w-28 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 font-bold text-center tabular-nums focus:border-[#0F2942] dark:focus:border-sky-400 outline-none"
                        />
                        <div className="w-16 text-end tabular-nums">
                          {entry ? (
                            <span className="font-extrabold text-[#0F2942] dark:text-sky-300 text-sm">
                              {entry.score}%
                            </span>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500">—</span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  {isAr ? 'ملاحظات إضافية على تقييم الشهر' : 'Monthly Notes'}
                </label>
                <textarea
                  rows={2}
                  value={manualNotes}
                  onChange={e => setManualNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 outline-none focus:border-[#0F2942] dark:focus:border-sky-400"
                />
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-[#0D1627] px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setManualModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={savingManual}
                onClick={handleSaveManualEval}
                className="flex items-center gap-2 px-5 py-2 rounded-xl bg-[#0F2942] dark:bg-sky-600 hover:bg-[#173B5E] dark:hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-bold shadow-xs transition-colors"
              >
                {savingManual && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isAr ? 'حفظ التقييم الشهري' : 'Save Monthly Evaluation'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Evaluation Confirm Modal */}
      {deleteEvalTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="almasa-card rounded-2xl w-full max-w-md shadow-2xl p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-200/70 dark:border-rose-500/30 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                  {isAr ? 'تأكيد حذف التقييم الشهري' : 'Delete Monthly Evaluation'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                  {isAr
                    ? `هل تريد حذف سجل تقييم "${deleteEvalTarget.employeeName}" لشهر ${formatArabicMonthLabel(deleteEvalTarget.month)}؟`
                    : `Delete evaluation for "${deleteEvalTarget.employeeName}" (${deleteEvalTarget.month})?`}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setDeleteEvalTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={deletingEval}
                onClick={handleConfirmDeleteEval}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm transition-colors"
              >
                {deletingEval && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isAr ? 'حذف' : 'Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
