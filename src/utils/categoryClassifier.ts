import { Candidate, CandidateCategory, Language } from '../types';
import React from 'react';
import {
  Compass,
  HardHat,
  FileText,
  Calculator,
  Warehouse,
  Briefcase,
  Map,
  ClipboardList,
  ShieldCheck,
  FolderKanban,
  UserCheck,
} from 'lucide-react';

export interface CategoryMeta {
  id: CandidateCategory;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  iconName: string;
  badgeBg: string;
  badgeText: string;
  borderColor: string;
  accentBg: string;
  accentText: string;
}

export const CATEGORIES_CONFIG: CategoryMeta[] = [
  {
    id: 'technical_office',
    titleAr: 'مهندس مكتب فني',
    titleEn: 'Technical Office Engineer',
    descriptionAr: 'مهندسو المكتب الفني، إعداد ومراجعة المخططات التنفيذية، واعتمادات المواد والتصميم الإنشائي',
    descriptionEn: 'Shop drawings preparation, technical submittals, RFI coordination, and structural design',
    iconName: 'Compass',
    badgeBg: 'bg-blue-50 dark:bg-blue-500/15',
    badgeText: 'text-blue-800 dark:text-blue-300',
    borderColor: 'border-blue-200 dark:border-blue-500/30',
    accentBg: 'bg-blue-600 dark:bg-blue-500',
    accentText: 'text-blue-600 dark:text-blue-400',
  },
  {
    id: 'site_engineer',
    titleAr: 'مهندس موقع',
    titleEn: 'Site Engineer',
    descriptionAr: 'مهندسو الموقع التنفيذيون، الإشراف على صب الخرسانات وأعمال الحديد والتشطيبات الميدانية',
    descriptionEn: 'On-site execution, concrete pours, rebar supervision, and subcontractor management',
    iconName: 'HardHat',
    badgeBg: 'bg-amber-50 dark:bg-amber-500/15',
    badgeText: 'text-amber-800 dark:text-amber-300',
    borderColor: 'border-amber-200 dark:border-amber-500/30',
    accentBg: 'bg-amber-500 dark:bg-amber-500',
    accentText: 'text-amber-600 dark:text-amber-400',
  },
  {
    id: 'document_controller',
    titleAr: 'DC ',
    titleEn: 'DC ',
    descriptionAr: 'مراقبو الوثائق، أنظمة Aconex و Procore، وسجلات المراسلات والمخططات الرسمية',
    descriptionEn: 'Document Control, EDMS (Aconex/Procore), transmittals, and inspection records tracking',
    iconName: 'FileText',
    badgeBg: 'bg-cyan-50 dark:bg-cyan-500/15',
    badgeText: 'text-cyan-800 dark:text-cyan-300',
    borderColor: 'border-cyan-200 dark:border-cyan-500/30',
    accentBg: 'bg-cyan-600 dark:bg-cyan-500',
    accentText: 'text-cyan-600 dark:text-cyan-400',
  },
  {
    id: 'accountant',
    titleAr: 'محاسب',
    titleEn: 'Accountant',
    descriptionAr: 'المحاسبة المالية، ومحاسبو المواقع والمستخلصات والتكاليف والقيود والحسابات',
    descriptionEn: 'Financial accounting, site expenditures, cost bookkeeping, and financial analysis',
    iconName: 'Calculator',
    badgeBg: 'bg-emerald-50 dark:bg-emerald-500/15',
    badgeText: 'text-emerald-800 dark:text-emerald-300',
    borderColor: 'border-emerald-200 dark:border-emerald-500/30',
    accentBg: 'bg-emerald-600 dark:bg-emerald-500',
    accentText: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    id: 'storekeeper',
    titleAr: 'أمين مخزن',
    titleEn: 'Storekeeper',
    descriptionAr: 'أمناء المستودعات والمخازن، أذون الصرف والإضافة، ومراقبة العهد ومخزون المواد الإنشائية',
    descriptionEn: 'Warehouse administration, inventory issuance, materials receiving, and stock control',
    iconName: 'Warehouse',
    badgeBg: 'bg-orange-50 dark:bg-orange-500/15',
    badgeText: 'text-orange-800 dark:text-orange-300',
    borderColor: 'border-orange-200 dark:border-orange-500/30',
    accentBg: 'bg-orange-600 dark:bg-orange-500',
    accentText: 'text-orange-600 dark:text-orange-400',
  },
  {
    id: 'management',
    titleAr: 'مديرين',
    titleEn: 'Managers / Directors',
    descriptionAr: 'مديرو المشاريع، ومديرو العمليات، ورؤساء الأقسام الإدارية والهندسية',
    descriptionEn: 'Project managers, construction directors, executive leaders, and operations heads',
    iconName: 'Briefcase',
    badgeBg: 'bg-purple-50 dark:bg-purple-500/15',
    badgeText: 'text-purple-800 dark:text-purple-300',
    borderColor: 'border-purple-200 dark:border-purple-500/30',
    accentBg: 'bg-purple-600 dark:bg-purple-500',
    accentText: 'text-purple-600 dark:text-purple-400',
  },
  {
    id: 'surveyor',
    titleAr: 'مساح',
    titleEn: 'Surveyor',
    descriptionAr: 'مساحو الأراضي والمواقع، أعمال الرفع المساحي والـ Total Station والميزانية الشبكية',
    descriptionEn: 'Land surveying, topographical levels, GPS/Total Station alignment, and grid setting out',
    iconName: 'Map',
    badgeBg: 'bg-teal-50 dark:bg-teal-500/15',
    badgeText: 'text-teal-800 dark:text-teal-300',
    borderColor: 'border-teal-200 dark:border-teal-500/30',
    accentBg: 'bg-teal-600 dark:bg-teal-500',
    accentText: 'text-teal-600 dark:text-teal-400',
  },
  {
    id: 'HR',
    titleAr: 'موارد بشرية (HR)',
    titleEn: 'Human Resources (HR)',
    descriptionAr: 'مسؤولو التوظيف، شؤون العاملين، إدارة الموارد البشرية، والتدريب والتطوير',
    descriptionEn: 'Talent acquisition, personnel management, HR operations, and organizational development',
    iconName: 'UserCheck',
    badgeBg: 'bg-pink-50 dark:bg-pink-500/15',
    badgeText: 'text-pink-800 dark:text-pink-300',
    borderColor: 'border-pink-200 dark:border-pink-500/30',
    accentBg: 'bg-pink-600 dark:bg-pink-500',
    accentText: 'text-pink-600 dark:text-pink-400',
  },
  {
    id: 'administrative',
    titleAr: 'إداري',
    titleEn: 'Administrative Staff',
    descriptionAr: 'الشؤون الإدارية، العلاقات الحكومية، وسكرتارية المشاريع والاستقبال',
    descriptionEn: 'Administrative coordination, public relations, and secretarial staff',
    iconName: 'ClipboardList',
    badgeBg: 'bg-indigo-50 dark:bg-indigo-500/15',
    badgeText: 'text-indigo-800 dark:text-indigo-300',
    borderColor: 'border-indigo-200 dark:border-indigo-500/30',
    accentBg: 'bg-indigo-600 dark:bg-indigo-500',
    accentText: 'text-indigo-600 dark:text-indigo-400',
  },
  {
    id: 'security_hse',
    titleAr: 'أمن',
    titleEn: 'Security & Safety',
    descriptionAr: 'مسؤولو ومشرفو الأمن والسلامة والصحة المهنية (HSE) وحراسة بوابات المواقع',
    descriptionEn: 'Site security guards, HSE safety officers, emergency response, and risk controllers',
    iconName: 'ShieldCheck',
    badgeBg: 'bg-rose-50 dark:bg-rose-500/15',
    badgeText: 'text-rose-800 dark:text-rose-300',
    borderColor: 'border-rose-200 dark:border-rose-500/30',
    accentBg: 'bg-rose-600 dark:bg-rose-500',
    accentText: 'text-rose-600 dark:text-rose-400',
  },
  {
    id: 'other',
    titleAr: 'وظائف أخرى',
    titleEn: 'Other Roles',
    descriptionAr: 'المهن والوظائف المساندة الأخرى وغير المصنفة',
    descriptionEn: 'Other supporting roles and unclassified applicants',
    iconName: 'FolderKanban',
    badgeBg: 'bg-slate-100 dark:bg-slate-800',
    badgeText: 'text-slate-700 dark:text-slate-300',
    borderColor: 'border-slate-200 dark:border-slate-700',
    accentBg: 'bg-slate-600 dark:bg-slate-500',
    accentText: 'text-slate-600 dark:text-slate-400',
  },
];

export interface SubSpecialization {
  id: 'civil' | 'architectural' | 'electrical' | 'mechanical';
  titleAr: string;
  titleEn: string;
}

const ENGINEERING_SUB_SPECIALIZATIONS: SubSpecialization[] = [
  { id: 'civil', titleAr: 'مدني', titleEn: 'Civil' },
  { id: 'architectural', titleAr: 'معماري', titleEn: 'Architectural' },
  { id: 'electrical', titleAr: 'كهرباء', titleEn: 'Electrical' },
  { id: 'mechanical', titleAr: 'ميكانيكا', titleEn: 'Mechanical' },
];

export const DEPARTMENT_SUB_SPECIALIZATIONS: Partial<Record<CandidateCategory, SubSpecialization[]>> = {
  technical_office: ENGINEERING_SUB_SPECIALIZATIONS,
  site_engineer: ENGINEERING_SUB_SPECIALIZATIONS,
};

export function getSubSpecializationLabel(
  catId: CandidateCategory,
  subId: string | null | undefined,
  lang: Language
): string | null {
  if (!subId) return null;
  const list = DEPARTMENT_SUB_SPECIALIZATIONS[catId];
  if (!list) return null;
  const found = list.find(s => s.id === subId);
  if (!found) return null;
  return lang === 'ar' ? found.titleAr : found.titleEn;
}

export function getCategoryTitle(catId: CandidateCategory, lang: Language): string {
  const meta = CATEGORIES_CONFIG.find(c => c.id === catId);
  if (!meta) return catId;
  return lang === 'ar' ? meta.titleAr : meta.titleEn;
}

export function getCategoryMeta(catId: CandidateCategory): CategoryMeta {
  const meta = CATEGORIES_CONFIG.find(c => c.id === catId);
  if (meta) return meta;
  return CATEGORIES_CONFIG[CATEGORIES_CONFIG.length - 1]; // fallback to other
}

export function renderCategoryIcon(iconName: string, className: string = 'w-4 h-4'): React.ReactElement {
  switch (iconName) {
    case 'Compass':
      return React.createElement(Compass, { className });
    case 'HardHat':
      return React.createElement(HardHat, { className });
    case 'FileText':
      return React.createElement(FileText, { className });
    case 'Calculator':
      return React.createElement(Calculator, { className });
    case 'Warehouse':
      return React.createElement(Warehouse, { className });
    case 'Briefcase':
      return React.createElement(Briefcase, { className });
    case 'Map':
      return React.createElement(Map, { className });
    case 'ClipboardList':
      return React.createElement(ClipboardList, { className });
    case 'ShieldCheck':
      return React.createElement(ShieldCheck, { className });
    case 'UserCheck':
      return React.createElement(UserCheck, { className });
    case 'FolderKanban':
    default:
      return React.createElement(FolderKanban, { className });
  }
}

export function detectCandidateCategory(candidate: Candidate): CandidateCategory {
  // If explicitly categorized by HR, honor it
  if (candidate.category) {
    return candidate.category;
  }

  // 1. Primary check: Job titles (applied job & current job title)
  const titlesText = [candidate.appliedJobTitle || '', candidate.currentJobTitle || '']
    .join(' ')
    .toLowerCase();

  // HR (موارد بشرية)
  if (/(human resources|\bhr\b|موارد بشرية|أخصائي توظيف|مسؤول توظيف|recruiter|recruitment|talent acquisition)/i.test(titlesText)) {
    return 'HR';
  }

  // DC (Document Controller)
  if (/(\bdc\b|document controller|مراقب مستندات|مراقب وثائق|مستندات|وثائق)/i.test(titlesText)) {
    return 'document_controller';
  }

  // Storekeeper (أمين مخزن)
  if (/(storekeeper|warehouse|مخزن|أمين مخزن|مستودع|أمين مستودع|مستودعات|أمين عهدة)/i.test(titlesText)) {
    return 'storekeeper';
  }

  // Surveyor (مساح)
  if (/(surveyor|surveying|مساح|مساحة|مساحي|جيوديسي)/i.test(titlesText)) {
    return 'surveyor';
  }

  // Security & Safety (أمن)
  if (/(security|safety|hse|أمن|سلامة|حارس|وقاية|صحة وسلامة|حراسة|مسؤول أمن)/i.test(titlesText)) {
    return 'security_hse';
  }

  // Accountant (محاسب)
  if (/(accountant|accounting|محاسب|حسابات|مالي|financial|تكاليف|دفاتر)/i.test(titlesText)) {
    return 'accountant';
  }

  // Technical Office (مهندس مكتب فني)
  if (/(مكتب فني|technical office|shop drawing|مخططات تنفيذية|حصر كميات|quantity surveyor|qs\b|bim|نمذجة)/i.test(titlesText)) {
    return 'technical_office';
  }

  // Site Engineer (مهندس موقع)
  if (/(site engineer|site civil|مهندس موقع|مهندس تنفيذي|تنفيذ|موقع|site execution|ميداني)/i.test(titlesText)) {
    return 'site_engineer';
  }

  // Management (مديرين)
  if (/(project manager|general manager|director|مدير مشروع|مدير مشاريع|مدير عام|رئيس قطاع|مدير تنفيذي|مدير إدارة|مديرين)/i.test(titlesText)) {
    return 'management';
  }

  // Administrative (إداري)
  if (/(admin|administrative|إداري|شؤون موظفين|سكرتير|secretary|reception|استقبال|علاقات حكومية)/i.test(titlesText)) {
    return 'administrative';
  }

  // 2. Secondary check: Skills, construction experience, and general text
  const bodyText = [
    (candidate.technicalSkills || []).join(' '),
    (candidate.softwareSkills || []).join(' '),
    candidate.constructionExperience || '',
    (candidate.certifications || []).join(' '),
  ]
    .join(' ')
    .toLowerCase();

  if (/(\bdc\b|aconex|procore|transmittal|edms)/i.test(bodyText)) {
    return 'document_controller';
  }

  if (/(storekeeper|warehouse|مستودع|أمين عهدة|stock control)/i.test(bodyText)) {
    return 'storekeeper';
  }

  if (/(total station|leica|topcon|civil 3d|leveling|رفع مساحي|مساح)/i.test(bodyText)) {
    return 'surveyor';
  }

  if (/(osha|nebosh|أمن وسلامة|cctv|access control|حراسة)/i.test(bodyText)) {
    return 'security_hse';
  }

  if (/(دفتر الأستاذ|قوائم مالية|ميزانية|financial analysis|محاسبة)/i.test(bodyText)) {
    return 'accountant';
  }

  if (/(etabs|sap2000|safe|revit structure|structural analysis|تصميم إنشائي|مخططات شوب دروينج|shop drawing)/i.test(bodyText)) {
    return 'technical_office';
  }

  if (/(صب خرسانة|حدادة مسلحة|خرسانات|rebar inspection|site oversight)/i.test(bodyText)) {
    return 'site_engineer';
  }

  if (/(pmp|project director|مدير مشروع)/i.test(bodyText)) {
    return 'management';
  }

  if (/(قوى|qiwa|مقيم|gosi|شؤون إدارية)/i.test(bodyText)) {
    return 'administrative';
  }

  return 'other';
}
