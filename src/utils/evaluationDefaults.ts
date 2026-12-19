import * as XLSX from 'xlsx';
import {
  CandidateCategory,
  CriterionScoreEntry,
  DepartmentEvalTemplate,
  Employee,
  EvaluationCriterion,
  MonthlyEvaluation,
} from '../types';
import { getCategoryTitle } from './categoryClassifier';

const nowIso = () => new Date().toISOString();

/**
 * Tailored default monthly evaluation criteria per department (each sums strictly to 100%).
 * Admin can freely customize, add, edit, or delete criteria for any department.
 */
export function getDefaultCriteriaForDepartment(
  department: CandidateCategory
): EvaluationCriterion[] {
  switch (department) {
    case 'site_engineer':
      return [
        {
          id: 'crit_attendance',
          nameAr: 'الحضور والانصراف',
          nameEn: 'Attendance',
          weight: 20,
          calcType: 'deduction',
          penaltyPerUnit: 10,
          unitLabelAr: 'يوم غياب',
          description: 'تبدأ الدرجة من 100 ويُخصم 10 درجات عن كل يوم غياب بدون إذن.',
        },
        {
          id: 'crit_lateness',
          nameAr: 'الالتزام بالمواعيد (التأخير)',
          nameEn: 'Punctuality / Lateness',
          weight: 15,
          calcType: 'deduction',
          penaltyPerUnit: 0.5,
          unitLabelAr: 'دقيقة تأخير',
          description: 'تبدأ الدرجة من 100 ويُخصم 0.5 درجة لكل دقيقة تأخير خلال الشهر.',
        },
        {
          id: 'crit_site_execution',
          nameAr: 'جودة التنفيذ والالتزام بالجدول الزمني',
          nameEn: 'Site Execution & Schedule',
          weight: 35,
          calcType: 'direct_score',
          targetValue: 100,
          unitLabelAr: 'نسبة %',
          description: 'تقييم مدير المشروع لجودة تنفيذ البنود ومعدل الإنجاز بالموقع.',
        },
        {
          id: 'crit_hse',
          nameAr: 'الالتزام بالسلامة المهنية (HSE)',
          nameEn: 'HSE Compliance',
          weight: 15,
          calcType: 'direct_score',
          targetValue: 100,
          unitLabelAr: 'نسبة %',
          description: 'تطبيق اشتراطات السلامة وعدم تسجيل مخالفات أمان بالموقع.',
        },
        {
          id: 'crit_reports',
          nameAr: 'التقارير اليومية والانضباط الإداري',
          nameEn: 'Daily Reports & Discipline',
          weight: 15,
          calcType: 'direct_score',
          targetValue: 100,
          unitLabelAr: 'نسبة %',
          description: 'انتظام تسليم التقارير اليومية والتعاون مع الاستشاري والإدارة.',
        },
      ];

    case 'technical_office':
      return [
        {
          id: 'crit_attendance',
          nameAr: 'الحضور والانصراف',
          nameEn: 'Attendance',
          weight: 20,
          calcType: 'deduction',
          penaltyPerUnit: 10,
          unitLabelAr: 'يوم غياب',
        },
        {
          id: 'crit_lateness',
          nameAr: 'الالتزام بالمواعيد (التأخير)',
          nameEn: 'Punctuality / Lateness',
          weight: 15,
          calcType: 'deduction',
          penaltyPerUnit: 0.5,
          unitLabelAr: 'دقيقة تأخير',
        },
        {
          id: 'crit_shop_drawings',
          nameAr: 'دقة المخططات التنفيذية وحصر الكميات',
          nameEn: 'Shop Drawings & QS Accuracy',
          weight: 40,
          calcType: 'direct_score',
          targetValue: 100,
          unitLabelAr: 'نسبة %',
        },
        {
          id: 'crit_deadlines',
          nameAr: 'الالتزام بمواعيد تسليم المستخلصات والاعتمادات',
          nameEn: 'Submittals & Deadlines',
          weight: 25,
          calcType: 'direct_score',
          targetValue: 100,
          unitLabelAr: 'نسبة %',
        },
      ];

    case 'document_controller':
      return [
        {
          id: 'crit_attendance',
          nameAr: 'الحضور والانصراف',
          nameEn: 'Attendance',
          weight: 20,
          calcType: 'deduction',
          penaltyPerUnit: 10,
          unitLabelAr: 'يوم غياب',
        },
        {
          id: 'crit_lateness',
          nameAr: 'الالتزام بالمواعيد (التأخير)',
          nameEn: 'Punctuality / Lateness',
          weight: 15,
          calcType: 'deduction',
          penaltyPerUnit: 0.5,
          unitLabelAr: 'دقيقة تأخير',
        },
        {
          id: 'crit_doc_accuracy',
          nameAr: 'دقة الأرشفة وسجلات التقديمات (IR / MIR / RFIs)',
          nameEn: 'Logs & Archiving Accuracy',
          weight: 40,
          calcType: 'direct_score',
          targetValue: 100,
          unitLabelAr: 'نسبة %',
        },
        {
          id: 'crit_turnaround',
          nameAr: 'سرعة التداول والرد على الاستشاري',
          nameEn: 'Turnaround Speed',
          weight: 25,
          calcType: 'direct_score',
          targetValue: 100,
          unitLabelAr: 'نسبة %',
        },
      ];

    case 'accountant':
      return [
        {
          id: 'crit_attendance',
          nameAr: 'الحضور والانصراف',
          nameEn: 'Attendance',
          weight: 20,
          calcType: 'deduction',
          penaltyPerUnit: 10,
          unitLabelAr: 'يوم غياب',
        },
        {
          id: 'crit_lateness',
          nameAr: 'الالتزام بالمواعيد (التأخير)',
          nameEn: 'Punctuality / Lateness',
          weight: 15,
          calcType: 'deduction',
          penaltyPerUnit: 0.5,
          unitLabelAr: 'دقيقة تأخير',
        },
        {
          id: 'crit_financial_accuracy',
          nameAr: 'دقة القيود والمراجعات والمستخلصات المالية',
          nameEn: 'Financial & Ledger Accuracy',
          weight: 40,
          calcType: 'direct_score',
          targetValue: 100,
          unitLabelAr: 'نسبة %',
        },
        {
          id: 'crit_closing_timeliness',
          nameAr: 'الالتزام بمواعيد الإغلاق الشهري والتقارير',
          nameEn: 'Monthly Closing Timeliness',
          weight: 25,
          calcType: 'direct_score',
          targetValue: 100,
          unitLabelAr: 'نسبة %',
        },
      ];

    case 'storekeeper':
      return [
        {
          id: 'crit_attendance',
          nameAr: 'الحضور والانصراف',
          nameEn: 'Attendance',
          weight: 25,
          calcType: 'deduction',
          penaltyPerUnit: 10,
          unitLabelAr: 'يوم غياب',
        },
        {
          id: 'crit_lateness',
          nameAr: 'الالتزام بالمواعيد (التأخير)',
          nameEn: 'Punctuality / Lateness',
          weight: 15,
          calcType: 'deduction',
          penaltyPerUnit: 0.5,
          unitLabelAr: 'دقيقة تأخير',
        },
        {
          id: 'crit_inventory_accuracy',
          nameAr: 'دقة الجرد ومطابقة أذون الصرف والاستلام',
          nameEn: 'Inventory & Voucher Accuracy',
          weight: 40,
          calcType: 'direct_score',
          targetValue: 100,
          unitLabelAr: 'نسبة %',
        },
        {
          id: 'crit_warehouse_order',
          nameAr: 'تنظيم المستودع وحفظ الخامات',
          nameEn: 'Warehouse Organization',
          weight: 20,
          calcType: 'direct_score',
          targetValue: 100,
          unitLabelAr: 'نسبة %',
        },
      ];

    case 'security_hse':
      return [
        {
          id: 'crit_attendance',
          nameAr: 'الحضور والانصراف',
          nameEn: 'Attendance',
          weight: 25,
          calcType: 'deduction',
          penaltyPerUnit: 10,
          unitLabelAr: 'يوم غياب',
        },
        {
          id: 'crit_lateness',
          nameAr: 'الالتزام بالورديات والتأخير',
          nameEn: 'Shift Punctuality',
          weight: 20,
          calcType: 'deduction',
          penaltyPerUnit: 0.5,
          unitLabelAr: 'دقيقة تأخير',
        },
        {
          id: 'crit_safety_audits',
          nameAr: 'التفتيش اليومي ورصد المخالفات',
          nameEn: 'Daily Safety Inspections',
          weight: 35,
          calcType: 'direct_score',
          targetValue: 100,
          unitLabelAr: 'نسبة %',
        },
        {
          id: 'crit_discipline',
          nameAr: 'الانضباط السلوكي والزي الرسمي',
          nameEn: 'Discipline & Uniform',
          weight: 20,
          calcType: 'direct_score',
          targetValue: 100,
          unitLabelAr: 'نسبة %',
        },
      ];

    default:
      return [
        {
          id: 'crit_attendance',
          nameAr: 'الحضور والانصراف',
          nameEn: 'Attendance',
          weight: 25,
          calcType: 'deduction',
          penaltyPerUnit: 10,
          unitLabelAr: 'يوم غياب',
          description: 'تبدأ الدرجة من 100 ويُخصم 10 درجات عن كل يوم غياب بدون إذن.',
        },
        {
          id: 'crit_lateness',
          nameAr: 'الالتزام بالمواعيد (التأخير)',
          nameEn: 'Punctuality / Lateness',
          weight: 15,
          calcType: 'deduction',
          penaltyPerUnit: 0.5,
          unitLabelAr: 'دقيقة تأخير',
          description: 'تبدأ الدرجة من 100 ويُخصم 0.5 درجة لكل دقيقة تأخير.',
        },
        {
          id: 'crit_job_performance',
          nameAr: 'جودة الأداء وإنجاز المهام',
          nameEn: 'Job Performance & Output',
          weight: 40,
          calcType: 'direct_score',
          targetValue: 100,
          unitLabelAr: 'نسبة %',
          description: 'تقييم المدير المباشر لجودة العمل وتحقيق المستهدفات.',
        },
        {
          id: 'crit_discipline',
          nameAr: 'الانضباط السلوكي والعمل الجماعي',
          nameEn: 'Discipline & Teamwork',
          weight: 20,
          calcType: 'direct_score',
          targetValue: 100,
          unitLabelAr: 'نسبة %',
          description: 'الالتزام بلوائح الشركة والتعاون مع فريق العمل.',
        },
      ];
  }
}

export function buildDefaultTemplate(
  department: CandidateCategory,
  updatedBy = 'system'
): DepartmentEvalTemplate {
  return {
    department,
    criteria: getDefaultCriteriaForDepartment(department),
    updatedAt: nowIso(),
    updatedBy,
  };
}

/**
 * Computes a 0..100 normalized score and weighted contribution for a single criterion.
 */
export function calculateCriterionScore(
  rawValue: number,
  criterion: EvaluationCriterion
): { score: number; weightedScore: number } {
  const safeVal = Number.isFinite(rawValue) ? rawValue : 0;
  let score = 0;

  if (criterion.calcType === 'deduction') {
    const penalty = typeof criterion.penaltyPerUnit === 'number' ? criterion.penaltyPerUnit : 10;
    score = 100 - Math.max(0, safeVal) * penalty;
  } else if (criterion.calcType === 'ratio') {
    const target =
      typeof criterion.targetValue === 'number' && criterion.targetValue > 0
        ? criterion.targetValue
        : 26;
    score = (Math.max(0, safeVal) / target) * 100;
  } else {
    // direct_score (supports max scale e.g. 100 or 10 or 5)
    const maxScale =
      typeof criterion.targetValue === 'number' && criterion.targetValue > 0
        ? criterion.targetValue
        : 100;
    score = (Math.max(0, safeVal) / maxScale) * 100;
  }

  score = Math.max(0, Math.min(100, Math.round(score * 10) / 10));
  const weightedScore = Math.round(((score * criterion.weight) / 100) * 10) / 10;
  return { score, weightedScore };
}

export function getEvaluationGradeAr(score: number): string {
  if (score >= 90) return 'ممتاز';
  if (score >= 80) return 'جيد جداً';
  if (score >= 70) return 'جيد';
  if (score >= 60) return 'مقبول';
  return 'يحتاج تحسين';
}

export function getEvaluationGradeBadgeClass(score: number): string {
  if (score >= 90)
    return 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30';
  if (score >= 80)
    return 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30';
  if (score >= 70)
    return 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30';
  if (score >= 60)
    return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30';
  return 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30';
}

/**
 * Recalculates an employee's monthly evaluation totals whenever one or more separate
 * criteria sheets are merged.
 *
 * - `evaluatedWeightPercent`: sum of weights of criteria that have data uploaded so far (0..100).
 * - `totalScore`: weighted total score across all uploaded criteria (normalized to 100 if partial
 *   OR exact cumulative weighted sum? We compute exact weighted sum out of 100 AND expose evaluatedWeightPercent
 *   so HR clearly sees e.g. "36 / 40% مكتمل" until all sheets are uploaded, or normalized score).
 *   Specifically: when evaluatedWeightPercent > 0, we compute normalized percentage `(sum(weightedScore) / evaluatedWeightPercent) * 100`
 *   so uploading the Attendance sheet alone with 95% immediately shows 95% (ممتاز) with a "مكتمل 40% من البنود" badge,
 *   and once 100% of criteria are uploaded it equals the exact weighted sum!
 */
export function recalculateMonthlyTotals(
  criteriaScores: Record<string, CriterionScoreEntry>
): {
  totalScore: number;
  evaluatedWeightPercent: number;
  gradeAr: string;
} {
  const entries = Object.values(criteriaScores);
  if (entries.length === 0) {
    return { totalScore: 0, evaluatedWeightPercent: 0, gradeAr: 'غير مُقيَّم' };
  }

  let weightedSum = 0;
  let weightSum = 0;
  for (const entry of entries) {
    weightedSum += entry.weightedScore;
    weightSum += entry.weight;
  }

  const evaluatedWeightPercent = Math.min(100, Math.round(weightSum * 10) / 10);
  const totalScore =
    weightSum > 0
      ? Math.max(0, Math.min(100, Math.round((weightedSum / weightSum) * 100 * 10) / 10))
      : 0;

  return {
    totalScore,
    evaluatedWeightPercent,
    gradeAr: getEvaluationGradeAr(totalScore),
  };
}

export function formatArabicMonthLabel(yyyyMm: string): string {
  const [yearStr, monthStr] = yyyyMm.split('-');
  const monthIdx = Number(monthStr) - 1;
  const arabicMonths = [
    'يناير',
    'فبراير',
    'مارس',
    'أبريل',
    'مايو',
    'يونيو',
    'يوليو',
    'أغسطس',
    'سبتمبر',
    'أكتوبر',
    'نوفمبر',
    'ديسمبر',
  ];
  if (monthIdx >= 0 && monthIdx < 12 && yearStr) {
    return `${arabicMonths[monthIdx]} ${yearStr}`;
  }
  return yyyyMm;
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

/**
 * Generates and downloads a ready-to-fill Excel template for a department and selected criteria
 * pre-populated with all active employees' codes & names.
 */
export function downloadEvaluationSheetTemplate(params: {
  department: CandidateCategory;
  employees: Employee[];
  criteria: EvaluationCriterion[];
  month: string;
}): void {
  const { department, employees, criteria, month } = params;
  const deptTitle = getCategoryTitle(department, 'ar');

  const headers = [
    'كود الموظف',
    'اسم الموظف',
    'القسم',
    ...criteria.map(c =>
      c.unitLabelAr ? `${c.nameAr} (${c.unitLabelAr})` : c.nameAr
    ),
    'ملاحظات',
  ];

  const rows =
    employees.length > 0
      ? employees.map(emp => [
          emp.employeeCode,
          emp.fullNameArabic || emp.fullName,
          deptTitle,
          ...criteria.map(c => (c.calcType === 'deduction' ? 0 : c.targetValue || 100)),
          '',
        ])
      : [
          [
            'EMP-001',
            'مثال: أحمد محمد علي',
            deptTitle,
            ...criteria.map(c => (c.calcType === 'deduction' ? 0 : c.targetValue || 100)),
            '',
          ],
        ];

  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  ws['!cols'] = headers.map((h, i) => ({
    wch: i === 0 ? 16 : i === 1 ? 28 : Math.max(20, h.length + 4),
  }));
  (ws as any)['!views'] = [{ rightToLeft: true }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'نموذج التقييم');
  XLSX.writeFile(wb, `نموذج_تقييم_${deptTitle.replace(/\s+/g, '_')}_${month}.xlsx`);
}

/**
 * Generates and downloads a ready-to-fill Employee Bulk Import Excel template.
 */
export function downloadEmployeeImportTemplate(): void {
  const headers = [
    'كود الموظف',
    'الاسم الكامل',
    'القسم',
    'المسمى الوظيفي',
    'الموقع / المشروع',
    'رقم الهاتف',
    'البريد الإلكتروني',
    'تاريخ التعيين',
  ];
  const sampleRow = [
    '1001',
    'م. أحمد محمود عبد الله',
    'مهندس موقع',
    'مهندس تنفيذ مدني',
    'مشروع العاصمة الإدارية',
    '01012345678',
    'ahmed@almasa.com',
    new Date().toISOString().slice(0, 10),
  ];

  const ws = XLSX.utils.aoa_to_sheet([headers, sampleRow]);
  ws['!cols'] = [
    { wch: 15 },
    { wch: 28 },
    { wch: 18 },
    { wch: 22 },
    { wch: 24 },
    { wch: 16 },
    { wch: 24 },
    { wch: 15 },
  ];
  (ws as any)['!views'] = [{ rightToLeft: true }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'بيانات الموظفين');
  XLSX.writeFile(wb, `نموذج_استيراد_الموظفين_الماسة.xlsx`);
}

/**
 * Exports a comprehensive Arabic RTL Monthly Performance Evaluation Excel report.
 */
export function exportMonthlyEvaluationsExcel(params: {
  month: string;
  evaluations: MonthlyEvaluation[];
  departmentLabel?: string;
}): void {
  const { month, evaluations, departmentLabel } = params;

  // Collect all unique criteria names across these evaluations for dynamic columns
  const criteriaNameSet = new Map<string, string>();
  evaluations.forEach(ev => {
    Object.values(ev.criteriaScores || {}).forEach(entry => {
      if (!criteriaNameSet.has(entry.criterionId)) {
        criteriaNameSet.set(entry.criterionId, `${entry.criterionNameAr} (${entry.weight}%)`);
      }
    });
  });
  const dynamicCriteria = Array.from(criteriaNameSet.entries());

  const headers = [
    'م',
    'كود الموظف',
    'اسم الموظف',
    'القسم',
    'الشهر',
    ...dynamicCriteria.map(([, label]) => label),
    'نسبة اكتمال البنود %',
    'التقييم النهائي %',
    'التقدير العام',
    'مصادر الشيتات المرفوعة',
    'ملاحظات',
  ];

  const rows = evaluations.map((ev, idx) => [
    idx + 1,
    ev.employeeCode,
    ev.employeeName,
    getCategoryTitle(ev.department, 'ar'),
    formatArabicMonthLabel(ev.month),
    ...dynamicCriteria.map(([critId]) => {
      const entry = ev.criteriaScores?.[critId];
      return entry ? `${entry.score}% (قيمة: ${entry.rawValue})` : '—';
    }),
    `${ev.evaluatedWeightPercent}%`,
    `${ev.totalScore}%`,
    ev.gradeAr,
    (ev.uploadedSources || []).join(' ، '),
    ev.notes || '',
  ]);

  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  ws['!cols'] = headers.map((h, i) => ({
    wch: i === 0 ? 6 : i === 2 ? 26 : Math.max(18, h.length + 3),
  }));
  (ws as any)['!views'] = [{ rightToLeft: true }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'تقييم الأداء الشهري');
  const suffix = departmentLabel ? `_${departmentLabel.replace(/\s+/g, '_')}` : '';
  XLSX.writeFile(wb, `تقرير_تقييم_الموظفين${suffix}_${month}.xlsx`);
}
