import {
  Candidate,
  CandidateSortKey,
  DynamicFilterRule,
  FilterCriteria,
  FilterFieldKey,
  FilterOperator,
  Language,
} from '../types';
import {
  formatArabicCandidateName,
  formatArabicLocation,
  formatArabicRecruitmentStatus,
  normalizeArabicText,
  translateArabicCompany,
  translateArabicDegree,
  translateArabicGrade,
  translateArabicNotice,
  translateArabicRole,
  translateArabicUniversity,
} from './arabicTranslationUtils';
import {
  formatArabicCoursesAndCertifications,
  formatArabicProjectsWithPeriods,
  getInterviewerRecommendationAr,
} from '../services/excelService';

export interface FilterFieldDefinition {
  key: FilterFieldKey;
  labelAr: string;
  labelEn: string;
  groupAr: string;
  groupEn: string;
  type: 'text' | 'number' | 'select';
  operators: FilterOperator[];
  defaultOperator: FilterOperator;
  placeholderAr?: string;
  placeholderEn?: string;
  options?: { value: string; labelAr: string; labelEn: string }[];
}

export const GRADE_OPTIONS = [
  { value: 'excellent', labelAr: 'امتياز (Excellent)', labelEn: 'Excellent' },
  { value: 'very_good', labelAr: 'جيد جداً (Very Good)', labelEn: 'Very Good' },
  { value: 'good', labelAr: 'جيد (Good)', labelEn: 'Good' },
  { value: 'pass', labelAr: 'مقبول (Pass / Fair)', labelEn: 'Pass / Fair' },
];

export const RECOMMENDATION_OPTIONS = [
  { value: 'strongly_recommended', labelAr: 'موصى به بشدة', labelEn: 'Strongly Recommended' },
  { value: 'recommended', labelAr: 'موصى به للتعيين', labelEn: 'Recommended' },
  { value: 'hold', labelAr: 'احتياطي / قيد المفاضلة', labelEn: 'Hold / Consider' },
  { value: 'not_recommended', labelAr: 'غير مناسب', labelEn: 'Not Recommended' },
];

export const STATUS_OPTIONS = [
  { value: 'New Application', labelAr: 'طلب جديد', labelEn: 'New Application' },
  { value: 'Under Review', labelAr: 'قيد المراجعة', labelEn: 'Under Review' },
  { value: 'Shortlisted', labelAr: 'القائمة المختصرة', labelEn: 'Shortlisted' },
  { value: 'Interview Scheduled', labelAr: 'مقابلة مجدولة', labelEn: 'Interview Scheduled' },
  { value: 'Interviewed', labelAr: 'تمت المقابلة', labelEn: 'Interviewed' },
  { value: 'Offer Sent', labelAr: 'تم إرسال العرض', labelEn: 'Offer Sent' },
  { value: 'Hired', labelAr: 'تم التعيين', labelEn: 'Hired' },
  { value: 'Rejected', labelAr: 'مستبعد', labelEn: 'Rejected' },
];

export const OPERATOR_LABELS: Record<FilterOperator, { ar: string; en: string }> = {
  contains: { ar: 'يحتوي على', en: 'Contains' },
  equals: { ar: 'يساوي', en: 'Equals' },
  gte: { ar: 'أكبر من أو يساوي (≥)', en: 'Greater or equal (≥)' },
  lte: { ar: 'أقل من أو يساوي (≤)', en: 'Less or equal (≤)' },
  between: { ar: 'بين قيمتين', en: 'Between' },
};

export const FILTER_FIELD_DEFINITIONS: FilterFieldDefinition[] = [
  {
    key: 'project',
    labelAr: 'المشاريع (اسم / نوع / موقع)',
    labelEn: 'Projects (Name / Scope / Site)',
    groupAr: 'الخبرة والمشاريع والشركات',
    groupEn: 'Experience, Projects & Companies',
    type: 'text',
    operators: ['contains'],
    defaultOperator: 'contains',
    placeholderAr: 'مثال: Metro أو KAFD أو أبراج...',
    placeholderEn: 'e.g. Metro, KAFD, High-rise...',
  },
  {
    key: 'company',
    labelAr: 'الشركة (الحالية أو السابقة)',
    labelEn: 'Company (Current or Previous)',
    groupAr: 'الخبرة والمشاريع والشركات',
    groupEn: 'Experience, Projects & Companies',
    type: 'text',
    operators: ['contains'],
    defaultOperator: 'contains',
    placeholderAr: 'مثال: بن لادن، نسما، البواني...',
    placeholderEn: 'e.g. Nesma, Binladin, CCC...',
  },
  {
    key: 'totalExperienceYears',
    labelAr: 'سنوات الخبرة الكلية',
    labelEn: 'Total Experience (Years)',
    groupAr: 'الخبرة والمشاريع والشركات',
    groupEn: 'Experience, Projects & Companies',
    type: 'number',
    operators: ['gte', 'lte', 'between', 'equals'],
    defaultOperator: 'gte',
    placeholderAr: 'مثال: 5',
    placeholderEn: 'e.g. 5',
  },
  {
    key: 'relevantExperienceYears',
    labelAr: 'سنوات الخبرة ذات الصلة',
    labelEn: 'Relevant Experience (Years)',
    groupAr: 'الخبرة والمشاريع والشركات',
    groupEn: 'Experience, Projects & Companies',
    type: 'number',
    operators: ['gte', 'lte', 'between', 'equals'],
    defaultOperator: 'gte',
    placeholderAr: 'مثال: 4',
    placeholderEn: 'e.g. 4',
  },
  {
    key: 'jobTitle',
    labelAr: 'المسمى الوظيفي',
    labelEn: 'Job Title',
    groupAr: 'الخبرة والمشاريع والشركات',
    groupEn: 'Experience, Projects & Companies',
    type: 'text',
    operators: ['contains'],
    defaultOperator: 'contains',
    placeholderAr: 'مثال: مهندس إنشائي، مكتب فني...',
    placeholderEn: 'e.g. Structural Engineer...',
  },
  {
    key: 'graduationGrade',
    labelAr: 'التقدير الأكاديمي',
    labelEn: 'Graduation Grade',
    groupAr: 'المؤهل والتخرج',
    groupEn: 'Education & Graduation',
    type: 'select',
    operators: ['equals', 'contains'],
    defaultOperator: 'equals',
    options: GRADE_OPTIONS,
  },
  {
    key: 'graduationYear',
    labelAr: 'سنة التخرج',
    labelEn: 'Graduation Year',
    groupAr: 'المؤهل والتخرج',
    groupEn: 'Education & Graduation',
    type: 'number',
    operators: ['equals', 'gte', 'lte', 'between'],
    defaultOperator: 'gte',
    placeholderAr: 'مثال: 2018',
    placeholderEn: 'e.g. 2018',
  },
  {
    key: 'university',
    labelAr: 'الجامعة',
    labelEn: 'University',
    groupAr: 'المؤهل والتخرج',
    groupEn: 'Education & Graduation',
    type: 'text',
    operators: ['contains'],
    defaultOperator: 'contains',
    placeholderAr: 'مثال: جامعة الملك فهد، عين شمس...',
    placeholderEn: 'e.g. KFUPM, Ain Shams...',
  },
  {
    key: 'educationLevel',
    labelAr: 'المؤهل العلمي / التخصص',
    labelEn: 'Degree / Major',
    groupAr: 'المؤهل والتخرج',
    groupEn: 'Education & Graduation',
    type: 'text',
    operators: ['contains'],
    defaultOperator: 'contains',
    placeholderAr: 'مثال: هندسة مدنية، محاسبة...',
    placeholderEn: 'e.g. Civil Engineering...',
  },
  {
    key: 'technicalSkill',
    labelAr: 'المهارات الفنية',
    labelEn: 'Technical Skills',
    groupAr: 'المهارات والشهادات',
    groupEn: 'Skills & Certifications',
    type: 'text',
    operators: ['contains'],
    defaultOperator: 'contains',
    placeholderAr: 'مثال: Shop Drawings، حصر كميات...',
    placeholderEn: 'e.g. Shop Drawings, BBS...',
  },
  {
    key: 'softwareSkill',
    labelAr: 'البرامج والأنظمة (CAD/BIM)',
    labelEn: 'Software & CAD/BIM Tools',
    groupAr: 'المهارات والشهادات',
    groupEn: 'Skills & Certifications',
    type: 'text',
    operators: ['contains'],
    defaultOperator: 'contains',
    placeholderAr: 'مثال: Revit، ETABS، AutoCAD...',
    placeholderEn: 'e.g. Revit, ETABS, Primavera...',
  },
  {
    key: 'certification',
    labelAr: 'الكورسات والشهادات',
    labelEn: 'Courses & Certifications',
    groupAr: 'المهارات والشهادات',
    groupEn: 'Skills & Certifications',
    type: 'text',
    operators: ['contains'],
    defaultOperator: 'contains',
    placeholderAr: 'مثال: PMP، OSHA، الهيئة السعودية...',
    placeholderEn: 'e.g. PMP, OSHA, SCE...',
  },
  {
    key: 'interviewerRating',
    labelAr: 'تقييم القائم بالمقابلة (%)',
    labelEn: 'Interviewer Rating (%)',
    groupAr: 'التقييم والمقابلة والراتب',
    groupEn: 'Evaluation, Interview & Salary',
    type: 'number',
    operators: ['gte', 'lte', 'between', 'equals'],
    defaultOperator: 'gte',
    placeholderAr: 'مثال: 80',
    placeholderEn: 'e.g. 80',
  },
  {
    key: 'interviewerRecommendation',
    labelAr: 'توصية القائم بالمقابلة',
    labelEn: 'Interviewer Recommendation',
    groupAr: 'التقييم والمقابلة والراتب',
    groupEn: 'Evaluation, Interview & Salary',
    type: 'select',
    operators: ['equals'],
    defaultOperator: 'equals',
    options: RECOMMENDATION_OPTIONS,
  },
  {
    key: 'interviewerName',
    labelAr: 'اسم القائم بالمقابلة',
    labelEn: 'Interviewer Name',
    groupAr: 'التقييم والمقابلة والراتب',
    groupEn: 'Evaluation, Interview & Salary',
    type: 'text',
    operators: ['contains'],
    defaultOperator: 'contains',
    placeholderAr: 'مثال: د. طارق الغامدي...',
    placeholderEn: 'e.g. Dr. Tariq...',
  },
  {
    key: 'aiScore',
    labelAr: 'درجة تقييم الذكاء الاصطناعي (%)',
    labelEn: 'AI Match Score (%)',
    groupAr: 'التقييم والمقابلة والراتب',
    groupEn: 'Evaluation, Interview & Salary',
    type: 'number',
    operators: ['gte', 'lte', 'between'],
    defaultOperator: 'gte',
    placeholderAr: 'مثال: 85',
    placeholderEn: 'e.g. 85',
  },
  {
    key: 'recruitmentStatus',
    labelAr: 'حالة التوظيف',
    labelEn: 'Recruitment Status',
    groupAr: 'التقييم والمقابلة والراتب',
    groupEn: 'Evaluation, Interview & Salary',
    type: 'select',
    operators: ['equals'],
    defaultOperator: 'equals',
    options: STATUS_OPTIONS,
  },
  {
    key: 'expectedSalary',
    labelAr: 'الراتب المتوقع (رقم)',
    labelEn: 'Expected Salary (Number)',
    groupAr: 'التقييم والمقابلة والراتب',
    groupEn: 'Evaluation, Interview & Salary',
    type: 'number',
    operators: ['lte', 'gte', 'between'],
    defaultOperator: 'lte',
    placeholderAr: 'مثال: 20000',
    placeholderEn: 'e.g. 20000',
  },
  {
    key: 'noticePeriod',
    labelAr: 'فترة الإخطار',
    labelEn: 'Notice Period',
    groupAr: 'التقييم والمقابلة والراتب',
    groupEn: 'Evaluation, Interview & Salary',
    type: 'text',
    operators: ['contains'],
    defaultOperator: 'contains',
    placeholderAr: 'مثال: فوري، شهر واحد...',
    placeholderEn: 'e.g. Immediate, 1 Month...',
  },
  {
    key: 'location',
    labelAr: 'المدينة / الموقع',
    labelEn: 'City / Location',
    groupAr: 'التقييم والمقابلة والراتب',
    groupEn: 'Evaluation, Interview & Salary',
    type: 'text',
    operators: ['contains'],
    defaultOperator: 'contains',
    placeholderAr: 'مثال: الرياض، جدة، الدمام...',
    placeholderEn: 'e.g. Riyadh, Jeddah...',
  },
];

export function getFieldDefinition(key: FilterFieldKey): FilterFieldDefinition {
  return (
    FILTER_FIELD_DEFINITIONS.find(f => f.key === key) || FILTER_FIELD_DEFINITIONS[0]
  );
}

/**
 * Extracts a clean numeric value from free-text salary or year strings (e.g. "26,000 SAR/month" -> 26000).
 */
export function parseNumericValue(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') return Number.isNaN(raw) ? null : raw;
  const cleaned = String(raw).replace(/,/g, '');
  const match = cleaned.match(/\d+(\.\d+)?/);
  if (!match) return null;
  const num = Number(match[0]);
  return Number.isNaN(num) ? null : num;
}

/**
 * Normalizes a candidate's graduationGrade into canonical buckets ('excellent' | 'very_good' | 'good' | 'pass' | 'unknown')
 * so searching in Arabic or English works seamlessly.
 */
export function canonicalizeGrade(rawGrade?: string | null): string {
  if (!rawGrade || !rawGrade.trim()) return '';
  const lower = rawGrade.toLowerCase().trim();
  const arNorm = normalizeArabicText(translateArabicGrade(rawGrade));

  if (
    /very\s*good|v\.?\s*good|3\.[0-6]|جيد\s*جدا/.test(lower) ||
    arNorm.includes(normalizeArabicText('جيد جداً')) ||
    arNorm.includes(normalizeArabicText('جيد جدا'))
  ) {
    return 'very_good';
  }
  if (
    /excellent|distinction|honors|honours|summa|magna|3\.[7-9]|4\.0|امتياز|ممتاز/.test(lower) ||
    arNorm.includes(normalizeArabicText('امتياز')) ||
    arNorm.includes(normalizeArabicText('ممتاز'))
  ) {
    return 'excellent';
  }
  if (
    /\bgood\b|2\.[5-9]/.test(lower) ||
    arNorm === normalizeArabicText('جيد') ||
    (arNorm.includes(normalizeArabicText('جيد')) && !arNorm.includes(normalizeArabicText('جدا')))
  ) {
    return 'good';
  }
  if (
    /pass|fair|acceptable|satisfactory|مقبول/.test(lower) ||
    arNorm.includes(normalizeArabicText('مقبول'))
  ) {
    return 'pass';
  }
  return lower;
}

export function matchesGradeFilter(
  candidateGrade: string | null | undefined,
  targetGrade: string
): boolean {
  if (!targetGrade || !targetGrade.trim()) return true;
  if (!candidateGrade || !candidateGrade.trim()) return false;

  const targetLower = targetGrade.toLowerCase().trim();
  const candCanon = canonicalizeGrade(candidateGrade);
  const targetCanon =
    ['excellent', 'very_good', 'good', 'pass'].includes(targetLower)
      ? targetLower
      : canonicalizeGrade(targetGrade);

  if (targetCanon && candCanon && targetCanon === candCanon) return true;

  // Fallback substring match across raw and translated Arabic
  const rawLower = candidateGrade.toLowerCase();
  const arNorm = normalizeArabicText(translateArabicGrade(candidateGrade));
  const needleNorm = normalizeArabicText(targetGrade);
  return rawLower.includes(targetLower) || arNorm.includes(needleNorm);
}

function matchesBilingualText(haystacks: (string | null | undefined)[], needle: string): boolean {
  const trimmed = needle.trim();
  if (!trimmed) return true;
  const lowerNeedle = trimmed.toLowerCase();
  const arNeedle = normalizeArabicText(trimmed);

  return haystacks.some(h => {
    if (!h) return false;
    if (h.toLowerCase().includes(lowerNeedle)) return true;
    if (arNeedle && normalizeArabicText(h).includes(arNeedle)) return true;
    return false;
  });
}

function compareNumber(
  candidateNum: number | null,
  operator: FilterOperator,
  valA: string,
  valB?: string
): boolean {
  const numA = parseNumericValue(valA);
  const numB = parseNumericValue(valB);

  if (operator === 'between') {
    if (numA === null && numB === null) return true;
    if (candidateNum === null) return false;
    if (numA !== null && candidateNum < numA) return false;
    if (numB !== null && candidateNum > numB) return false;
    return true;
  }

  if (numA === null) return true;
  if (candidateNum === null) return false;

  switch (operator) {
    case 'gte':
      return candidateNum >= numA;
    case 'lte':
      return candidateNum <= numA;
    case 'equals':
      return Math.abs(candidateNum - numA) < 0.001;
    default:
      return candidateNum >= numA;
  }
}

export function evaluateDynamicRule(
  cand: Candidate,
  rule: DynamicFilterRule,
  matchScore: number
): boolean {
  const val = (rule.value || '').trim();
  const valTo = (rule.valueTo || '').trim();
  if (!val && !(rule.operator === 'between' && valTo)) return true;

  switch (rule.field) {
    case 'graduationGrade':
      return matchesGradeFilter(cand.graduationGrade, val);

    case 'totalExperienceYears':
      return compareNumber(cand.totalExperienceYears, rule.operator, val, valTo);

    case 'relevantExperienceYears':
      return compareNumber(cand.relevantExperienceYears, rule.operator, val, valTo);

    case 'graduationYear':
      return compareNumber(parseNumericValue(cand.graduationYear), rule.operator, val, valTo);

    case 'expectedSalary':
      return compareNumber(parseNumericValue(cand.expectedSalary), rule.operator, val, valTo);

    case 'aiScore':
      return compareNumber(matchScore, rule.operator, val, valTo);

    case 'interviewerRating':
      return compareNumber(
        typeof cand.interviewerRating === 'number' ? cand.interviewerRating : null,
        rule.operator,
        val,
        valTo
      );

    case 'interviewerRecommendation':
      return (cand.interviewerRecommendation || '') === val;

    case 'recruitmentStatus':
      return cand.recruitmentStatus === val;

    case 'interviewerName':
      return matchesBilingualText([cand.interviewerName], val);

    case 'project': {
      const projTexts: (string | null | undefined)[] = [
        cand.constructionExperience,
        formatArabicProjectsWithPeriods(cand),
        ...(cand.projectExperience || []).flatMap(p => [
          p.projectName,
          p.role,
          p.clientOrLocation,
          p.description,
          p.duration,
          translateArabicRole(p.role),
          translateArabicCompany(p.clientOrLocation),
        ]),
      ];
      return matchesBilingualText(projTexts, val);
    }

    case 'company': {
      const compTexts: (string | null | undefined)[] = [
        cand.currentCompany,
        translateArabicCompany(cand.currentCompany),
        cand.currentRoleAndCompanyArabic,
        cand.careerHistoryWithPeriodsArabic,
        ...(cand.previousCompanies || []).flatMap(c => [c, translateArabicCompany(c)]),
        ...(cand.projectExperience || []).flatMap(p => [
          p.clientOrLocation,
          translateArabicCompany(p.clientOrLocation),
        ]),
      ];
      return matchesBilingualText(compTexts, val);
    }

    case 'university':
      return matchesBilingualText(
        [cand.university, translateArabicUniversity(cand.university), cand.qualificationAndUniversityArabic],
        val
      );

    case 'educationLevel':
      return matchesBilingualText(
        [cand.educationLevel, translateArabicDegree(cand.educationLevel), cand.qualificationAndUniversityArabic],
        val
      );

    case 'technicalSkill':
      return matchesBilingualText([...(cand.technicalSkills || []), ...(cand.softwareSkills || [])], val);

    case 'softwareSkill':
      return matchesBilingualText(cand.softwareSkills || [], val);

    case 'certification':
      return matchesBilingualText(
        [
          ...(cand.certifications || []),
          cand.coursesAndCertificationsArabic,
          formatArabicCoursesAndCertifications(cand),
        ],
        val
      );

    case 'noticePeriod':
      return matchesBilingualText([cand.noticePeriod, translateArabicNotice(cand.noticePeriod)], val);

    case 'location':
      return matchesBilingualText([cand.currentLocation, formatArabicLocation(cand.currentLocation)], val);

    case 'jobTitle':
      return matchesBilingualText(
        [
          cand.currentJobTitle,
          cand.appliedJobTitle,
          translateArabicRole(cand.currentJobTitle),
          translateArabicRole(cand.appliedJobTitle),
          cand.currentRoleAndCompanyArabic,
        ],
        val
      );

    default:
      return true;
  }
}

export interface FilterSuggestions {
  projects: string[];
  companies: string[];
  universities: string[];
  skills: string[];
  software: string[];
  certifications: string[];
  locations: string[];
  interviewers: string[];
  jobTitles: string[];
}

export function extractDynamicSuggestions(candidates: Candidate[]): FilterSuggestions {
  const projects = new Set<string>();
  const companies = new Set<string>();
  const universities = new Set<string>();
  const skills = new Set<string>();
  const software = new Set<string>();
  const certifications = new Set<string>();
  const locations = new Set<string>();
  const interviewers = new Set<string>();
  const jobTitles = new Set<string>();

  const add = (set: Set<string>, val?: string | null) => {
    if (!val) return;
    const t = val.trim();
    if (t && !/^(غير مذكور|n\/a|none|null)$/i.test(t)) {
      set.add(t);
    }
  };

  candidates.forEach(c => {
    add(companies, c.currentCompany);
    add(companies, translateArabicCompany(c.currentCompany));
    (c.previousCompanies || []).forEach(comp => {
      add(companies, comp);
      add(companies, translateArabicCompany(comp));
    });

    (c.projectExperience || []).forEach(p => {
      add(projects, p.projectName);
      add(projects, p.clientOrLocation);
    });

    add(universities, c.university);
    add(universities, translateArabicUniversity(c.university));

    (c.technicalSkills || []).forEach(s => add(skills, s));
    (c.softwareSkills || []).forEach(s => {
      add(software, s);
      add(skills, s);
    });
    (c.certifications || []).forEach(cert => add(certifications, cert));

    add(locations, c.currentLocation);
    add(locations, formatArabicLocation(c.currentLocation));

    add(interviewers, c.interviewerName);

    add(jobTitles, c.currentJobTitle);
    add(jobTitles, translateArabicRole(c.currentJobTitle));
  });

  return {
    projects: Array.from(projects).slice(0, 60),
    companies: Array.from(companies).slice(0, 60),
    universities: Array.from(universities).slice(0, 40),
    skills: Array.from(skills).slice(0, 80),
    software: Array.from(software).slice(0, 50),
    certifications: Array.from(certifications).slice(0, 50),
    locations: Array.from(locations).slice(0, 40),
    interviewers: Array.from(interviewers).slice(0, 40),
    jobTitles: Array.from(jobTitles).slice(0, 50),
  };
}

export function sortCandidatesList(
  list: Candidate[],
  sortBy: CandidateSortKey | undefined,
  matchScoreMap: Record<string, number>
): Candidate[] {
  const mode = sortBy || 'newest';
  const copy = [...list];

  copy.sort((a, b) => {
    switch (mode) {
      case 'exp_desc':
        return (b.totalExperienceYears ?? -1) - (a.totalExperienceYears ?? -1);
      case 'exp_asc':
        return (a.totalExperienceYears ?? 999) - (b.totalExperienceYears ?? 999);
      case 'ai_desc': {
        const sA = matchScoreMap[a.id] ?? a.extractionConfidence ?? 0;
        const sB = matchScoreMap[b.id] ?? b.extractionConfidence ?? 0;
        return sB - sA;
      }
      case 'interviewer_desc': {
        const rA = typeof a.interviewerRating === 'number' ? a.interviewerRating : -1;
        const rB = typeof b.interviewerRating === 'number' ? b.interviewerRating : -1;
        return rB - rA;
      }
      case 'salary_asc': {
        const salA = parseNumericValue(a.expectedSalary) ?? Number.MAX_SAFE_INTEGER;
        const salB = parseNumericValue(b.expectedSalary) ?? Number.MAX_SAFE_INTEGER;
        return salA - salB;
      }
      case 'salary_desc': {
        const salA = parseNumericValue(a.expectedSalary) ?? -1;
        const salB = parseNumericValue(b.expectedSalary) ?? -1;
        return salB - salA;
      }
      case 'name_asc':
        return formatArabicCandidateName(a).localeCompare(formatArabicCandidateName(b), 'ar');
      case 'newest':
      default:
        return (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '');
    }
  });

  return copy;
}

export interface ActiveFilterChip {
  id: string;
  label: string;
  onRemove: () => void;
}

export function formatGradeLabel(value: string, lang: Language): string {
  const found = GRADE_OPTIONS.find(o => o.value === value);
  if (found) return lang === 'ar' ? found.labelAr : found.labelEn;
  return value;
}

export function formatRuleSummary(rule: DynamicFilterRule, lang: Language): string {
  const def = getFieldDefinition(rule.field);
  const fieldLabel = lang === 'ar' ? def.labelAr : def.labelEn;
  const opLabel = lang === 'ar' ? OPERATOR_LABELS[rule.operator].ar : OPERATOR_LABELS[rule.operator].en;

  let displayVal = rule.value;
  if (rule.field === 'graduationGrade') {
    displayVal = formatGradeLabel(rule.value, lang);
  } else if (rule.field === 'interviewerRecommendation') {
    displayVal =
      lang === 'ar'
        ? getInterviewerRecommendationAr(rule.value as Candidate['interviewerRecommendation']) || rule.value
        : rule.value.replace(/_/g, ' ');
  } else if (rule.field === 'recruitmentStatus') {
    displayVal =
      lang === 'ar' ? formatArabicRecruitmentStatus(rule.value) : rule.value;
  }

  if (rule.operator === 'between') {
    const fromTxt = rule.value || '—';
    const toTxt = rule.valueTo || '—';
    return lang === 'ar'
      ? `${fieldLabel}: من ${fromTxt} إلى ${toTxt}`
      : `${fieldLabel}: ${fromTxt} – ${toTxt}`;
  }

  return `${fieldLabel} ${opLabel} ${displayVal}`;
}

export function countActiveFilters(filters: FilterCriteria, searchQuery: string): number {
  let count = 0;
  if ((searchQuery || '').trim()) count += 1;
  if (filters.vacancyId) count += 1;
  if ((filters.jobTitle || '').trim()) count += 1;
  if (filters.minTotalExp !== '' && filters.minTotalExp !== undefined) count += 1;
  if (filters.maxTotalExp !== '' && filters.maxTotalExp !== undefined) count += 1;
  if (filters.minRelExp !== '' && filters.minRelExp !== undefined) count += 1;
  if (filters.maxRelExp !== '' && filters.maxRelExp !== undefined) count += 1;
  if ((filters.educationLevel || '').trim()) count += 1;
  if ((filters.graduationGrade || '').trim()) count += 1;
  if ((filters.university || '').trim()) count += 1;
  if (filters.graduationYearFrom !== '' && filters.graduationYearFrom !== undefined) count += 1;
  if (filters.graduationYearTo !== '' && filters.graduationYearTo !== undefined) count += 1;
  if ((filters.technicalSkill || '').trim()) count += 1;
  if ((filters.softwareSkill || '').trim()) count += 1;
  if ((filters.certification || '').trim()) count += 1;
  if ((filters.constructionExperience || '').trim()) count += 1;
  if ((filters.projectName || '').trim()) count += 1;
  if ((filters.previousCompany || '').trim()) count += 1;
  if ((filters.location || '').trim()) count += 1;
  if ((filters.recruitmentStatus || '').trim()) count += 1;
  if (filters.minScore !== '' && filters.minScore !== undefined) count += 1;
  if (filters.minInterviewerRating !== '' && filters.minInterviewerRating !== undefined) count += 1;
  if ((filters.interviewerRecommendation || '').trim()) count += 1;
  if ((filters.interviewerName || '').trim()) count += 1;
  if (filters.maxExpectedSalary !== '' && filters.maxExpectedSalary !== undefined) count += 1;
  const activeRules = (filters.dynamicRules || []).filter(
    r => (r.value || '').trim() !== '' || (r.operator === 'between' && (r.valueTo || '').trim() !== '')
  );
  count += activeRules.length;
  return count;
}
