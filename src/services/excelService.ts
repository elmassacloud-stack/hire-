import * as XLSX from 'xlsx';
import { Candidate, Language } from '../types';
import { detectCandidateCategory, getCategoryTitle } from '../utils/categoryClassifier';
import {
  formatArabicCandidateName,
  formatArabicTotalExperience,
  translateArabicGrade,
  formatArabicGraduationYear,
  formatArabicGraduationYearAndGrade,
  formatArabicQualificationAndUniversity,
  translateArabicRole,
  translateArabicCompany,
  formatArabicLocation,
  translateArabicSalary,
  translateArabicNotice,
  formatArabicRecruitmentStatus,
  normalizeArabicText,
} from '../utils/arabicTranslationUtils';

export {
  formatArabicCandidateName,
  formatArabicTotalExperience,
  translateArabicGrade,
  formatArabicGraduationYear,
  formatArabicGraduationYearAndGrade,
  formatArabicQualificationAndUniversity,
  translateArabicRole,
  translateArabicCompany,
  formatArabicLocation,
  translateArabicSalary,
  translateArabicNotice,
  formatArabicRecruitmentStatus,
  normalizeArabicText,
};

export interface ExcelExportOptions {
  candidates: Candidate[];
  selectedColumnKeys?: string[];
  includeVacancySummarySheet?: boolean;
  language?: Language;
  matchScoreMap?: Record<string, number>;
}

export function formatArabicCurrentJobAndCompany(c: Candidate): string {
  if (c.currentRoleAndCompanyArabic && c.currentRoleAndCompanyArabic.trim()) {
    return c.currentRoleAndCompanyArabic.trim();
  }

  const role = translateArabicRole(c.currentJobTitle || '');
  const comp = translateArabicCompany(c.currentCompany || '');

  if (role && comp) {
    return `${role} - ${comp}`;
  }
  return role || comp || 'غير مذكور';
}

const COMMON_CERT_TRANSLATIONS: [RegExp, string][] = [
  [/Concrete Consultant|Consultant Engineer/i, 'مهندس استشاري خرسانة مسلحة'],
  [/FIDIC|FIDIC Contracts/i, 'عقود الفيديك والتحكيم الهندسي (FIDIC)'],
  [/Engineering Arbitration|Arbitration/i, 'التحكيم الهندسي وفض النزاعات'],
  [/PMP|Project Management Professional/i, 'إدارة المشاريع الاحترافية (PMP)'],
  [/Saudi Council of Engineers|SCE Consultant|SCE/i, 'الهيئة السعودية للمهندسين (درجة استشاري / محترف)'],
  [/OSHA|OSHA 30/i, 'معايير السلامة والصحة المهنية (OSHA)'],
  [/LEED|LEED AP|LEED Green/i, 'المباني الخضراء والاستدامة (LEED)'],
  [/ISO 9001|Lead Auditor|IRCA/i, 'كبير مراجعي نظم إدارة الجودة (ISO 9001:2015)'],
  [/CSWIP|NDT/i, 'فحص اللحام والاختبارات غير الإتلافية (CSWIP / NDT)'],
  [/Primavera|P6/i, 'التخطيط والجدولة الزمنية (Primavera P6)'],
  [/AutoCAD/i, 'التصميم الهندسي (AutoCAD)'],
  [/ETABS/i, 'التحليل والتصميم الإنشائي (ETABS)'],
  [/SAP\s*2000|SAP\s*80|SAP/i, 'التحليل الإنشائي (SAP 2000)'],
  [/Revit|BIM/i, 'النمذجة ومعلومات البناء (Revit BIM)'],
  [/Quality Management|QA\/QC/i, 'إدارة الجودة والمطالبات والمواصفات'],
  [/Value Engineering|SAVE/i, 'الهندسة القيمية (Value Engineering)'],
];

export function formatArabicCoursesAndCertifications(c: Candidate): string {
  if (c.coursesAndCertificationsArabic && c.coursesAndCertificationsArabic.trim()) {
    return c.coursesAndCertificationsArabic.trim();
  }

  const items: string[] = [];
  const rawList = [...(c.certifications || []), ...(c.softwareSkills || []), ...(c.technicalSkills || [])];

  for (const item of rawList) {
    let matched = false;
    for (const [pattern, ar] of COMMON_CERT_TRANSLATIONS) {
      if (pattern.test(item)) {
        if (!items.includes(ar)) items.push(ar);
        matched = true;
        break;
      }
    }
    if (!matched && /[\u0600-\u06FF]/.test(item) && !items.includes(item)) {
      items.push(item);
    }
  }

  if (items.length > 0) {
    return items.join('، ');
  }

  return (c.certifications && c.certifications.length > 0)
    ? c.certifications.join('، ')
    : 'شهادات تخصصية في المجال الهندسي والمقاولات';
}

export interface CareerHistoryEntry {
  jobTitle: string;
  company: string;
  period: string;
}

function parseCareerHistoryLine(rawLine: string): CareerHistoryEntry | null {
  const cleaned = rawLine
    .replace(/^[\s•●▪◦\-\*–—]+/, '')
    .replace(/\bPresent\b/gi, 'حتى الآن')
    .replace(/\bCurrent\b/gi, 'حتى الآن')
    .trim();

  if (!cleaned) return null;

  // Format 1: Already formatted as "Job Title / Company / Period"
  const slashParts = cleaned.split(/\s+\/\s+/).map(s => s.trim()).filter(Boolean);
  if (slashParts.length === 3) {
    return {
      jobTitle: slashParts[0],
      company: slashParts[1],
      period: slashParts[2],
    };
  }

  let period = '';
  let rest = cleaned;

  // Format 2: Leading "(period) Company: Job Title"
  const leadingPeriodMatch = rest.match(/^\(([^)]+)\)\s*(.+)$/);
  if (leadingPeriodMatch) {
    period = leadingPeriodMatch[1].trim();
    rest = leadingPeriodMatch[2].trim();
  } else {
    // Check trailing "(period)" if it contains a year or "الآن"
    const trailingPeriodMatch = rest.match(/^(.+?)\s*\(([^)]*(?:19\d{2}|20\d{2}|الآن|حتى الآن)[^)]*)\)$/);
    if (trailingPeriodMatch) {
      rest = trailingPeriodMatch[1].trim();
      period = trailingPeriodMatch[2].trim();
    }
  }

  // Split "Company: Job Title" on the first colon
  const colonIdx = rest.search(/[:：]/);
  if (colonIdx !== -1) {
    const company = rest.slice(0, colonIdx).trim();
    const jobTitle = rest.slice(colonIdx + 1).trim();
    return {
      jobTitle: jobTitle || 'غير مذكور',
      company: company || 'غير مذكور',
      period: period || 'غير مذكور',
    };
  }

  // Fallback: "Job Title - Company"
  const dashParts = rest.split(/\s+[-–—]\s+/).map(s => s.trim()).filter(Boolean);
  if (dashParts.length >= 2) {
    return {
      jobTitle: dashParts[0],
      company: dashParts.slice(1).join(' - '),
      period: period || 'غير مذكور',
    };
  }

  return {
    jobTitle: rest,
    company: 'غير مذكور',
    period: period || 'غير مذكور',
  };
}

export function parseCareerHistoryEntries(c: Candidate): CareerHistoryEntry[] {
  const entries: CareerHistoryEntry[] = [];

  if (c.careerHistoryWithPeriodsArabic && c.careerHistoryWithPeriodsArabic.trim()) {
    const raw = c.careerHistoryWithPeriodsArabic.trim();
    // Split on newlines, pipes, or inline bullet markers
    const chunks = raw
      .split(/\r?\n|\s*\|\s*|\s+(?=[•●▪]\s*)/)
      .map(s => s.trim())
      .filter(Boolean);

    for (const chunk of chunks) {
      const parsed = parseCareerHistoryLine(chunk);
      if (parsed) entries.push(parsed);
    }

    if (entries.length > 0) {
      return entries;
    }
  }

  // Fallback 1: projectExperience
  if (c.projectExperience && c.projectExperience.length > 0) {
    c.projectExperience.forEach(p => {
      const period = p.duration
        ? p.duration.replace(/\bPresent\b/gi, 'حتى الآن').replace(/\bCurrent\b/gi, 'حتى الآن').trim()
        : 'غير مذكور';
      const company = translateArabicCompany(p.clientOrLocation || p.projectName);
      const jobTitle = translateArabicRole(p.role || c.currentJobTitle || 'مسؤول تنفيذي');
      entries.push({ jobTitle, company, period });
    });
  }

  // Fallback 2: previousCompanies
  if (c.previousCompanies && c.previousCompanies.length > 0) {
    c.previousCompanies.forEach(comp => {
      const company = translateArabicCompany(comp);
      const jobTitle = translateArabicRole(c.currentJobTitle || 'مهندس مشروعات');
      const alreadyHas = entries.some(e => e.company.includes(company));
      if (!alreadyHas) {
        entries.push({ jobTitle, company, period: 'غير مذكور' });
      }
    });
  }

  if (entries.length > 0) {
    return entries;
  }

  // Fallback 3: current role & company
  return [
    {
      jobTitle: translateArabicRole(c.currentJobTitle || c.appliedJobTitle || 'غير مذكور'),
      company: translateArabicCompany(c.currentCompany || 'غير مذكور'),
      period: 'حتى الآن',
    },
  ];
}

export function formatArabicCareerHistoryWithPeriods(c: Candidate): string {
  const entries = parseCareerHistoryEntries(c);
  return entries
    .map(e => `• ${e.jobTitle} / ${e.company} / ${e.period}`)
    .join('\n');
}

export function formatArabicProjectsWithPeriods(c: Candidate): string {
  if (c.projectExperience && c.projectExperience.length > 0) {
    const lines = c.projectExperience
      .filter(p => p && (p.projectName || p.description))
      .map(p => {
        const cleanDuration = p.duration
          ? p.duration
              .replace(/\bPresent\b/gi, 'حتى الآن')
              .replace(/\bCurrent\b/gi, 'حتى الآن')
              .replace(/\bOngoing\b/gi, 'مستمر')
              .trim()
          : '';
        const name = (p.projectName || 'مشروع').trim();
        const role = p.role ? translateArabicRole(p.role) : '';
        const loc = p.clientOrLocation ? translateArabicCompany(p.clientOrLocation) : '';

        let line = `• ${name}`;
        if (cleanDuration) line += ` (${cleanDuration})`;
        if (role && role !== 'غير مذكور') line += ` — ${role}`;
        if (loc && loc !== 'غير مذكور' && !name.includes(loc)) line += ` [${loc}]`;
        return line;
      });

    if (lines.length > 0) {
      return lines.join('\n');
    }
  }

  if (c.constructionExperience && c.constructionExperience.trim()) {
    return c.constructionExperience.trim();
  }

  return 'غير مذكور';
}

export function formatArabicAppliedJobTitle(appliedTitle: string | null | undefined): string {
  if (!appliedTitle) return 'طلب عام بدون وظيفة محددة';
  return translateArabicRole(appliedTitle);
}

export function getInterviewerRatingGradeAr(rating: number | null | undefined): string {
  if (rating === null || rating === undefined || Number.isNaN(rating)) return '';
  if (rating >= 90) return 'ممتاز';
  if (rating >= 80) return 'جيد جداً';
  if (rating >= 70) return 'جيد';
  if (rating >= 60) return 'مقبول';
  return 'ضعيف';
}

export function getInterviewerRecommendationAr(
  rec: Candidate['interviewerRecommendation']
): string {
  switch (rec) {
    case 'strongly_recommended':
      return 'موصى به بشدة';
    case 'recommended':
      return 'موصى به للتعيين';
    case 'hold':
      return 'احتياطي / قيد المفاضلة';
    case 'not_recommended':
      return 'غير مناسب';
    default:
      return '';
  }
}

export function formatArabicInterviewerEvaluation(
  c: Candidate,
  includeInterviewerName = true
): string {
  const parts: string[] = [];
  if (typeof c.interviewerRating === 'number' && !Number.isNaN(c.interviewerRating)) {
    const grade = getInterviewerRatingGradeAr(c.interviewerRating);
    parts.push(`${c.interviewerRating}% (${grade})`);
  }
  const recLabel = getInterviewerRecommendationAr(c.interviewerRecommendation);
  if (recLabel) {
    parts.push(recLabel);
  }
  if (includeInterviewerName && c.interviewerName && c.interviewerName.trim()) {
    parts.push(`المُقيّم: ${c.interviewerName.trim()}`);
  }
  if (c.interviewFeedback && c.interviewFeedback.trim()) {
    parts.push(c.interviewFeedback.trim());
  }
  return parts.length > 0 ? parts.join('\n') : 'لم يُقيّم بعد';
}

// ==========================================
// COLUMN DEFINITIONS FOR EXCEL EXPORT
// ==========================================

export interface ColumnDefinition {
  key: string;
  headerAr: string;
  headerEn: string;
  getValue: (c: Candidate, index: number, matchScoreMap: Record<string, number>) => string | number;
  width: number;
}

export const EXECUTIVE_RESUME_ANALYSIS_COLUMNS: ColumnDefinition[] = [
  {
    key: 'serialNumber',
    headerAr: 'م',
    headerEn: '#',
    getValue: (_c, index) => index + 1,
    width: 6,
  },
  {
    key: 'fullName',
    headerAr: 'اسم المرشح',
    headerEn: 'Candidate Name',
    getValue: c => formatArabicCandidateName(c),
    width: 28,
  },
  {
    key: 'totalExperienceYears',
    headerAr: 'الخبرة الكلية',
    headerEn: 'Total Experience',
    getValue: c => formatArabicTotalExperience(c),
    width: 16,
  },
  {
    key: 'qualificationAndUniversity',
    headerAr: 'المؤهل والجامعة',
    headerEn: 'Qualification & University',
    getValue: c => formatArabicQualificationAndUniversity(c),
    width: 44,
  },
  {
    key: 'graduationYear',
    headerAr: 'سنة التخرج والتقدير',
    headerEn: 'Graduation Year & Grade',
    getValue: c => formatArabicGraduationYearAndGrade(c),
    width: 20,
  },
  {
    key: 'currentRoleAndCompany',
    headerAr: 'أحدث شركة ومسمى وظيفي',
    headerEn: 'Latest Company & Role',
    getValue: c => formatArabicCurrentJobAndCompany(c),
    width: 36,
  },
  {
    key: 'coursesAndCertifications',
    headerAr: 'أهم الكورسات والشهادات',
    headerEn: 'Key Courses & Certifications',
    getValue: c => formatArabicCoursesAndCertifications(c),
    width: 44,
  },
  {
    key: 'careerHistoryWithPeriods',
    headerAr: 'السجل الوظيفي والشركات السابقة (مع الفترات)',
    headerEn: 'Career History & Companies (with Periods)',
    getValue: c => formatArabicCareerHistoryWithPeriods(c),
    width: 52,
  },
  {
    key: 'projectsWithPeriods',
    headerAr: 'المشاريع بفتراتها',
    headerEn: 'Projects & Periods',
    getValue: c => formatArabicProjectsWithPeriods(c),
    width: 48,
  },
  {
    key: 'phone',
    headerAr: 'رقم الهاتف',
    headerEn: 'Phone Number',
    getValue: c => c.phone || 'غير مذكور',
    width: 18,
  },
  {
    key: 'email',
    headerAr: 'البريد الإلكتروني',
    headerEn: 'Email Address',
    getValue: c => c.email || 'غير مذكور',
    width: 28,
  },
  {
    key: 'appliedJobTitle',
    headerAr: 'الوظيفة المتقدم لها',
    headerEn: 'Applied Vacancy',
    getValue: c => formatArabicAppliedJobTitle(c.appliedJobTitle),
    width: 26,
  },
  {
    key: 'recruitmentStatus',
    headerAr: 'حالة التوظيف',
    headerEn: 'Recruitment Status',
    getValue: c => formatArabicRecruitmentStatus(c.recruitmentStatus),
    width: 18,
  },
  {
    key: 'aiScore',
    headerAr: 'تقييم الذكاء الاصطناعي (%)',
    headerEn: 'AI Match Score (%)',
    getValue: (c, _i, matchScoreMap) => {
      const score = matchScoreMap[c.id] ?? (c.extractionConfidence ?? null);
      return score !== null ? `${score}%` : 'لم يُقيّم';
    },
    width: 18,
  },
  {
    key: 'category',
    headerAr: 'القسم والتخصص',
    headerEn: 'Department / Category',
    getValue: c => getCategoryTitle(c.category || detectCandidateCategory(c), 'ar'),
    width: 22,
  },
  {
    key: 'expectedSalary',
    headerAr: 'الراتب المتوقع',
    headerEn: 'Expected Salary',
    getValue: c => translateArabicSalary(c.expectedSalary),
    width: 18,
  },
  {
    key: 'noticePeriod',
    headerAr: 'فترة الإخطار',
    headerEn: 'Notice Period',
    getValue: c => translateArabicNotice(c.noticePeriod),
    width: 16,
  },
  {
    key: 'interviewerName',
    headerAr: 'اسم القائم بالمقابلة',
    headerEn: 'Interviewer Name',
    getValue: c => (c.interviewerName && c.interviewerName.trim() ? c.interviewerName.trim() : 'غير مذكور'),
    width: 24,
  },
  {
    key: 'interviewerEvaluation',
    headerAr: 'تقييم القائم بالمقابلة',
    headerEn: 'Interviewer Evaluation',
    getValue: c => formatArabicInterviewerEvaluation(c, false),
    width: 30,
  },
  {
    key: 'hrNotes',
    headerAr: 'ملاحظات HR والتقييم الفني',
    headerEn: 'HR Notes',
    getValue: c => c.hrNotes || '',
    width: 32,
  },
];

// ==========================================
// WORKBOOK GENERATOR
// ==========================================

export function generateCandidatesWorkbook(options: ExcelExportOptions): XLSX.WorkBook {
  const {
    candidates,
    selectedColumnKeys,
    includeVacancySummarySheet = true,
    language = 'ar', // Default to Arabic for contracting operations
    matchScoreMap = {},
  } = options;

  const isAr = language === 'ar';

  // Determine active columns
  let activeColumns = EXECUTIVE_RESUME_ANALYSIS_COLUMNS;
  if (selectedColumnKeys && selectedColumnKeys.length > 0) {
    activeColumns = EXECUTIVE_RESUME_ANALYSIS_COLUMNS.filter(col =>
      selectedColumnKeys.includes(col.key)
    );
    // If filtering left zero columns, revert to all
    if (activeColumns.length === 0) {
      activeColumns = EXECUTIVE_RESUME_ANALYSIS_COLUMNS;
    }
  }

  // Build Sheet 1: Candidates Analysis
  const rows: Record<string, any>[] = candidates.map((c, index) => {
    const rowObj: Record<string, any> = {};
    activeColumns.forEach(col => {
      const header = isAr ? col.headerAr : col.headerEn;
      rowObj[header] = col.getValue(c, index, matchScoreMap);
    });
    return rowObj;
  });

  const candidateSheet = XLSX.utils.json_to_sheet(rows);

  // Set column widths
  candidateSheet['!cols'] = activeColumns.map(col => ({ wch: col.width }));

  // Set Right-To-Left view natively for Excel if Arabic
  if (isAr) {
    (candidateSheet as any)['!views'] = [{ RTL: true }];
  }

  // Create Workbook
  const workbook = XLSX.utils.book_new();
  const candidatesSheetName = isAr ? 'تحليل السير الذاتية' : 'Resumes Analysis';
  XLSX.utils.book_append_sheet(workbook, candidateSheet, candidatesSheetName);

  // Sheet 2: Vacancy Summary (Optional)
  if (includeVacancySummarySheet) {
    const vacancyMap: Record<string, { total: number; statuses: Record<string, number> }> = {};

    candidates.forEach(c => {
      const vName = formatArabicAppliedJobTitle(c.appliedJobTitle);
      if (!vacancyMap[vName]) {
        vacancyMap[vName] = { total: 0, statuses: {} };
      }
      vacancyMap[vName].total += 1;
      const st = formatArabicRecruitmentStatus(c.recruitmentStatus);
      vacancyMap[vName].statuses[st] = (vacancyMap[vName].statuses[st] || 0) + 1;
    });

    const summaryRows: Record<string, any>[] = Object.entries(vacancyMap).map(([jobTitle, data]) => ({
      [isAr ? 'الوظيفة الشاغرة' : 'Job Vacancy']: jobTitle,
      [isAr ? 'إجمالي المرشحين' : 'Total Candidates']: data.total,
      [isAr ? 'طلبات جديدة' : 'New']: data.statuses['طلب جديد'] || data.statuses['New Application'] || 0,
      [isAr ? 'قيد المراجعة' : 'Under Review']: data.statuses['قيد المراجعة'] || data.statuses['Under Review'] || 0,
      [isAr ? 'القائمة المختصرة' : 'Shortlisted']: data.statuses['القائمة المختصرة'] || data.statuses['Shortlisted'] || 0,
      [isAr ? 'مقابلات مجدولة' : 'Interview Scheduled']: data.statuses['مقابلة مجدولة'] || data.statuses['Interview Scheduled'] || 0,
      [isAr ? 'تمت المقابلة' : 'Interviewed']: data.statuses['تمت المقابلة'] || data.statuses['Interviewed'] || 0,
      [isAr ? 'عروض مرسلة' : 'Offer Sent']: data.statuses['عرض وظيفي مرسل'] || data.statuses['Offer Sent'] || 0,
      [isAr ? 'تم التعيين' : 'Hired']: data.statuses['تم التعيين'] || data.statuses['Hired'] || 0,
      [isAr ? 'مستبعد' : 'Rejected']: data.statuses['مستبعد'] || data.statuses['Rejected'] || 0,
    }));

    const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
    summarySheet['!cols'] = [
      { wch: 32 },
      { wch: 18 },
      { wch: 14 },
      { wch: 14 },
      { wch: 16 },
      { wch: 18 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
    ];

    if (isAr) {
      (summarySheet as any)['!views'] = [{ RTL: true }];
    }

    const summarySheetName = isAr ? 'ملخص الوظائف' : 'Vacancy Summary';
    XLSX.utils.book_append_sheet(workbook, summarySheet, summarySheetName);
  }

  return workbook;
}

export function downloadCandidatesExcel(
  options: ExcelExportOptions,
  filename?: string
): { success: boolean; count: number } {
  try {
    const wb = generateCandidatesWorkbook(options);
    const dateStr = new Date().toISOString().slice(0, 10);
    const isAr = options.language !== 'en';
    const defaultName = isAr
      ? `تقرير_تحليل_السير_الذاتية_${dateStr}.xlsx`
      : `ALMASA_Resumes_Analysis_${dateStr}.xlsx`;
    XLSX.writeFile(wb, filename || defaultName, { bookType: 'xlsx', type: 'binary' });
    return { success: true, count: options.candidates.length };
  } catch (error) {
    console.error('Error exporting XLSX workbook:', error);
    throw error;
  }
}
