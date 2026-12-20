import { Candidate, RecruitmentStatus } from '../types';

export const ENGLISH_TO_ARABIC_NAME_WORDS: Record<string, string> = {
  // Titles / Prefixes
  eng: 'م.',
  engineer: 'م.',
  dr: 'د.',
  doctor: 'د.',
  prof: 'أ.د.',
  mr: 'السيد',
  ms: 'السيدة',

  // Common First & Last Names
  zain: 'زين',
  zein: 'زين',
  abdelaziz: 'عبد العزيز',
  abdel_aziz: 'عبد العزيز',
  abdulaziz: 'عبد العزيز',
  abdel: 'عبد',
  abdul: 'عبد',
  aziz: 'العزيز',
  rahman: 'الرحمن',
  abdelrahman: 'عبد الرحمن',
  abdulrahman: 'عبد الرحمن',
  abdullah: 'عبد الله',
  abdallah: 'عبد الله',
  ganzerly: 'الجنزرلي',
  elganzerly: 'الجنزرلي',
  el_ganzerly: 'الجنزرلي',
  khalil: 'خليل',
  otaibi: 'العتيبي',
  alotaibi: 'العتيبي',
  al_otaibi: 'العتيبي',
  sayed: 'السيد',
  elsayed: 'السيد',
  el_sayed: 'السيد',
  ibrahim: 'إبراهيم',
  khouly: 'الخولي',
  elkhouly: 'الخولي',
  el_khouly: 'الخولي',
  hisham: 'هشام',
  tariq: 'طارق',
  tareq: 'طارق',
  mansoor: 'منصور',
  mansour: 'منصور',
  alnajjar: 'النجار',
  al_najjar: 'النجار',
  najjar: 'النجار',
  ahmed: 'أحمد',
  ahmad: 'أحمد',
  hafez: 'حافظ',
  yassin: 'يس',
  yasin: 'يس',
  eisawy: 'عيسوي',
  isawy: 'عيسوي',
  mohamed: 'محمد',
  mohammed: 'محمد',
  muhammad: 'محمد',
  mahmoud: 'محمود',
  khaled: 'خالد',
  khalid: 'خالد',
  omar: 'عمر',
  amr: 'عمرو',
  hassan: 'حسن',
  hasan: 'حسن',
  hussein: 'حسين',
  ali: 'علي',
  saeed: 'سعيد',
  said: 'سعيد',
  mostafa: 'مصطفى',
  mustafa: 'مصطفى',
  sherif: 'شريف',
  kareem: 'كريم',
  karim: 'كريم',
  nasser: 'ناصر',
  salem: 'سالم',
  adel: 'عادل',
  samir: 'سمير',
  youssef: 'يوسف',
  yousef: 'يوسف',
  joseph: 'يوسف',
  ziad: 'زياد',
  zeyad: 'زياد',
  osama: 'أسامة',
  hossam: 'حسام',
  hany: 'هاني',
  hani: 'هاني',
  wael: 'وائل',
  ashraf: 'أشرف',
  tamer: 'تامر',
  alaa: 'علاء',
  gamal: 'جمال',
  jamal: 'جمال',
  salah: 'صلاح',
  kamal: 'كمال',
  fawzy: 'فوزي',
  fathy: 'فتحي',
  nabil: 'نبيل',
  emad: 'عماد',
  imad: 'عماد',
  magdy: 'مجدي',
  sameh: 'سامح',
  yasser: 'ياسر',
  shaban: 'شعبان',
  ramadan: 'رمضان',
  shaker: 'شاكر',
  farag: 'فرج',
  saad: 'سعد',
  morsy: 'مرسي',
  morsi: 'مرسي',
  reda: 'رضا',
  redha: 'رضا',
  sami: 'سامي',
  sammy: 'سامي',
  medhat: 'مدحت',
  shawky: 'شوقي',
  badawy: 'بدوي',
  metwally: 'متولي',
  sobhy: 'صبحي',
  saleh: 'صالح',
  ragab: 'رجب',
  shawkat: 'شوكت',
  hamdy: 'حمدي',
  atef: 'عاطف',
  essam: 'عصام',
  issam: 'عصام',
  ayman: 'أيمن',
  hazem: 'حازم',
  hatem: 'حاتم',
  bassem: 'باسم',
  basem: 'باسم',
  morad: 'مراد',
  murad: 'مراد',
  ghoneim: 'غنيم',
  elghoneim: 'الغنيم',
  shehata: 'شحاتة',
  soliman: 'سليمان',
  sulaiman: 'سليمان',
  suleiman: 'سليمان',
  zaki: 'زكي',
  fayez: 'فايز',
  nassif: 'نصيف',
  raouf: 'رؤوف',
  fouad: 'فؤاد',
  tawfik: 'توفيق',
  elshamy: 'الشامي',
  elmasry: 'المصري',
  masry: 'المصري',
  badran: 'بدران',
  qasim: 'قاسم',
  kassem: 'قاسم',
  amir: 'أمير',
  ameer: 'أمير',
  abbas: 'عباس',
  moustafa: 'مصطفى',
  afifi: 'عفيفي',
  afify: 'عفيفي',
  faisal: 'فيصل',
  sultan: 'سلطان',
  fahad: 'فهد',
  fahd: 'فهد',
  majed: 'ماجد',
  maged: 'ماجد',
  waleed: 'وليد',
  walid: 'وليد',
  rami: 'رامي',
  ramy: 'رامي',
  samer: 'سامر',
  maher: 'ماهر',
  yahya: 'يحيى',
  yehia: 'يحيى',
  gaber: 'جابر',
  jaber: 'جابر',
  barakat: 'بركات',
  shazly: 'الشاذلي',
  elshazly: 'الشاذلي',
};

// Fallback phonetic transliterator for English letters to Arabic characters
export function transliterateEnglishWordToPhoneticArabic(word: string): string {
  const w = word
    .toLowerCase()
    .trim()
    .replace(/([bcdfgjklmnpqrstvwxz])\1+/g, '$1');
  if (!w) return '';

  let res = '';
  let i = 0;
  while (i < w.length) {
    const two = w.slice(i, i + 2);
    const three = w.slice(i, i + 3);

    if (three === 'ing') {
      res += 'نج';
      i += 3;
      continue;
    }
    if (two === 'sh') {
      res += 'ش';
      i += 2;
      continue;
    }
    if (two === 'ch') {
      res += 'تش';
      i += 2;
      continue;
    }
    if (two === 'th') {
      res += 'ث';
      i += 2;
      continue;
    }
    if (two === 'kh') {
      res += 'خ';
      i += 2;
      continue;
    }
    if (two === 'gh') {
      res += 'غ';
      i += 2;
      continue;
    }
    if (two === 'ph') {
      res += 'ف';
      i += 2;
      continue;
    }
    if (two === 'ee' || two === 'ea') {
      res += 'ي';
      i += 2;
      continue;
    }
    if (two === 'oo') {
      res += 'و';
      i += 2;
      continue;
    }
    if (two === 'ou') {
      res += 'و';
      i += 2;
      continue;
    }

    const c = w[i];
    switch (c) {
      case 'a':
        res += i === 0 ? 'أ' : 'ا';
        break;
      case 'b':
        res += 'ب';
        break;
      case 'c':
        res += 'ك';
        break;
      case 'd':
        res += 'د';
        break;
      case 'e':
        res += i === 0 ? 'إ' : 'ي';
        break;
      case 'f':
        res += 'ف';
        break;
      case 'g':
        res += 'ج';
        break;
      case 'h':
        res += 'هـ';
        break;
      case 'i':
        res += i === 0 ? 'إ' : 'ي';
        break;
      case 'j':
        res += 'ج';
        break;
      case 'k':
        res += 'ك';
        break;
      case 'l':
        res += 'ل';
        break;
      case 'm':
        res += 'م';
        break;
      case 'n':
        res += 'ن';
        break;
      case 'o':
        res += i === 0 ? 'أو' : 'و';
        break;
      case 'p':
        res += 'ب';
        break;
      case 'q':
        res += 'ق';
        break;
      case 'r':
        res += 'ر';
        break;
      case 's':
        res += 'س';
        break;
      case 't':
        res += 'ت';
        break;
      case 'u':
        res += i === 0 ? 'أو' : 'و';
        break;
      case 'v':
        res += 'ف';
        break;
      case 'w':
        res += 'و';
        break;
      case 'x':
        res += 'كس';
        break;
      case 'y':
        res += 'ي';
        break;
      case 'z':
        res += 'ز';
        break;
      default:
        res += c;
    }
    i++;
  }
  return res;
}

export function formatArabicCandidateName(
  c: Candidate | { fullName?: string; fullNameAr?: string | null; fullNameArabic?: string | null }
): string {
  if (c.fullNameAr && c.fullNameAr.trim()) {
    return c.fullNameAr.trim();
  }
  if (c.fullNameArabic && c.fullNameArabic.trim()) {
    return c.fullNameArabic.trim();
  }
  const raw = c.fullName || '';
  if (/[\u0600-\u06FF]/.test(raw)) {
    return raw.trim();
  }

  // Handle common compound names like "Abdel Aziz", "El-Sayed", "Al-Najjar"
  const normalized = raw
    .replace(/\bAbdel\s+Aziz\b/gi, 'abdelaziz')
    .replace(/\bAbdul\s+Aziz\b/gi, 'abdelaziz')
    .replace(/\bAbdel\s+Rahman\b/gi, 'abdelrahman')
    .replace(/\bAbdul\s+Rahman\b/gi, 'abdelrahman')
    .replace(/\bAbd\s+Allah\b/gi, 'abdullah');

  const tokens = normalized.replace(/[.\-_,]/g, ' ').split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return 'مرشح بدون اسم';

  const translated = tokens.map(t => {
    const lower = t.toLowerCase();
    if (ENGLISH_TO_ARABIC_NAME_WORDS[lower]) {
      return ENGLISH_TO_ARABIC_NAME_WORDS[lower];
    }
    // Try transliterating prefix like "el" or "al"
    if (lower.startsWith('el') && lower.length > 2 && ENGLISH_TO_ARABIC_NAME_WORDS[lower.slice(2)]) {
      return `ال${ENGLISH_TO_ARABIC_NAME_WORDS[lower.slice(2)]}`;
    }
    if (lower.startsWith('al') && lower.length > 2 && ENGLISH_TO_ARABIC_NAME_WORDS[lower.slice(2)]) {
      return `ال${ENGLISH_TO_ARABIC_NAME_WORDS[lower.slice(2)]}`;
    }
    return transliterateEnglishWordToPhoneticArabic(t);
  });

  return translated.join(' ');
}

export const COMMON_ROLE_TRANSLATIONS: [RegExp, string][] = [
  [/General Manager|Managing Director|Executive Director|CEO/i, 'المدير العام'],
  [/Senior Project Manager/i, 'مدير مشروعات أول'],
  [/Project Manager|Project Lead/i, 'مدير المشروعات'],
  [/Project Director/i, 'مدير عام المشروعات'],
  [/Construction Manager/i, 'مدير إنشاءات'],
  [/Operations Director|Operations Manager/i, 'مدير العمليات التشغيلية'],
  [/Technical Office Manager/i, 'مدير المكتب الفني'],
  [/Senior Technical Office Engineer/i, 'مهندس مكتب فني أول'],
  [/Technical Office Engineer/i, 'مهندس مكتب فني'],
  [/Senior Structural Engineer/i, 'مهندس إنشائي أول'],
  [/Structural Engineer/i, 'مهندس إنشائي'],
  [/Senior Site Engineer/i, 'مهندس موقع أول'],
  [/Site Civil Engineer|Site Engineer/i, 'مهندس موقع مدني'],
  [/QA\/QC Manager|Quality Assurance Manager|Quality Manager/i, 'مدير إدارة وتوكيد الجودة'],
  [/QA\/QC Engineer|QA\/QC Inspector|Quality Inspector/i, 'مهندس / مفتش مراقبة جودة'],
  [/Planning & Scheduling Engineer|Planning Engineer/i, 'مهندس تخطيط ومتابعة مشروعات'],
  [/Cost Control Engineer|Cost Estimator/i, 'مهندس مراقبة تكاليف وتسعير'],
  [/Senior Quantity Surveyor|Quantity Surveyor|QS Engineer/i, 'مهندس حصر كميات'],
  [/Lead Document Controller|Senior Document Controller/i, 'مسؤول رئيسي لإدارة ومراقبة الوثائق'],
  [/Document Controller|DC/i, 'مراقب وثائق ومستندات'],
  [/HSE Manager|Safety Manager/i, 'مدير السلامة والصحة المهنية'],
  [/Safety Officer|HSE Officer|HSE Specialist/i, 'مسؤول السلامة والصحة المهنية'],
  [/Chief Surveyor|Senior Surveyor/i, 'كبير المساحين / مساح أول'],
  [/Surveyor|Land Surveyor/i, 'مهندس مساحة'],
  [/Civil Engineer/i, 'مهندس مدني'],
  [/Mechanical Engineer/i, 'مهندس ميكانيكا'],
  [/Electrical Engineer/i, 'مهندس كهرباء'],
  [/Architectural Engineer|Architect/i, 'مهندس معماري'],
  [/Senior Accountant|Accountant/i, 'محاسب مالي ومشاريع'],
  [/Storekeeper|Warehouse Manager/i, 'أمين ومسؤول مستودعات'],
  [/HR Manager/i, 'مدير الموارد البشرية'],
  [/HR Specialist|Recruiter/i, 'أخصائي توظيف وموارد بشرية'],
  [/Administration Manager|Administrative Manager|Admin Manager/i, 'مدير الشؤون الإدارية'],
  [/Office Manager/i, 'مدير مكتب'],
  [/Finance Manager|Financial Manager/i, 'المدير المالي'],
  [/Procurement Manager|Purchasing Manager/i, 'مدير المشتريات'],
  [/Contracts Manager|Commercial Manager/i, 'مدير العقود والتجاري'],
  [/Supply Chain Manager|Logistics Manager/i, 'مدير سلاسل الإمداد واللوجستيات'],
  [/Sales Manager/i, 'مدير المبيعات'],
  [/IT Manager/i, 'مدير تقنية المعلومات'],
  [/Administrative Coordinator|Admin Coordinator|Admin Officer/i, 'منسق شؤون إدارية'],
  [/Executive Secretary|Executive Assistant/i, 'سكرتير تنفيذي'],
  [/Faculty Member|Professor|Lecturer/i, 'عضو هيئة تدريس جامعي'],
];

export function translateArabicRole(role?: string | null): string {
  if (!role || !role.trim()) return 'مرشح هندسي';
  const raw = role.trim();
  if (/[\u0600-\u06FF]/.test(raw)) return raw;
  for (const [pattern, ar] of COMMON_ROLE_TRANSLATIONS) {
    if (pattern.test(raw)) return ar;
  }
  return raw;
}

export const COMMON_COMPANY_TRANSLATIONS: [RegExp, string][] = [
  [/Ecomatic Home appliances|Ecomatic/i, 'شركة إيكوماتيك للأجهزة المنزلية'],
  [/Bulldozer General Contracting|Bulldozer Contracting|Bulldozer/i, 'شركة بلدوزر للمقاولات العامة'],
  [/Nesma & Partners Contracting|Nesma & Partners|Nesma/i, 'شركة نسما وشركاهم للمقاولات'],
  [/Consolidated Contractors Company|CCC/i, 'شركة اتحاد المقاولين العالمية (CCC)'],
  [/Al-?Mabani General Contractors|Al-?Mabani/i, 'شركة المباني للمقاولات العامة'],
  [/Shibh Al-?Jazira Contracting Co\.\s*\(?SAJCO\)?|SAJCO/i, 'شركة شبه الجزيرة للمقاولات (ساجكو)'],
  [/Al-?Tamimi Global Contracting|Al-?Tamimi/i, 'شركة التميمي العالمية للمقاولات'],
  [/Sinopec International|Sinopec/i, 'شركة سينوبك العالمية'],
  [/Saudi Binladin Group|SBG|Binladin Group/i, 'مجموعة بن لادن السعودية'],
  [/Arab Contractors/i, 'شركة المقاولون العرب'],
  [/Dar Al-?Handasah/i, 'دار الهندسة للاستشارات'],
  [/El-?Seif Engineering Contracting|El Seif/i, 'شركة السيف مهندسون مقاولون'],
  [/Al-?Bawani/i, 'شركة البواني للمقاولات'],
  [/Al-?Arrab Contracting/i, 'شركة العراب للمقاولات'],
  [/Al-?Fanar/i, 'شركة الفنار للمقاولات والكهرباء'],
  [/Shafaq Engineering & Contracting|Shafaq/i, 'شركة الشفق للأعمال الهندسية والمقاولات'],
  [/Nokhba General Contracting|Nokhba/i, 'شركة النخبة للمقاولات العامة'],
  [/Dar Al-?Roya للاستشارات الهندسية|Dar Al-?Roya/i, 'مكتب دار الرؤية للاستشارات الهندسية'],
  [/Nahda University/i, 'جامعة النهضة'],
  [/Cairo University/i, 'جامعة القاهرة'],
  [/King Saud University|KSU/i, 'جامعة الملك سعود'],
  [/King Fahd University|KFUPM/i, 'جامعة الملك فهد للبترول والمعادن'],
];

export function translateArabicCompany(comp?: string | null): string {
  if (!comp || !comp.trim()) return 'غير مذكور';
  const raw = comp.trim();
  if (/[\u0600-\u06FF]/.test(raw)) return raw;
  for (const [pattern, ar] of COMMON_COMPANY_TRANSLATIONS) {
    if (pattern.test(raw)) return ar;
  }
  return raw
    .replace(/General Contracting/gi, 'للمقاولات العامة')
    .replace(/Contracting/gi, 'للمقاولات')
    .replace(/Construction & Development/gi, 'للإنشاء والتعمير')
    .replace(/Construction/gi, 'للإنشاء والتشييد')
    .replace(/Consultants?|Consulting/gi, 'للاستشارات الهندسية')
    .replace(/Engineering/gi, 'للأعمال الهندسية')
    .replace(/Home appliances/gi, 'للأجهزة المنزلية')
    .replace(/Company/gi, 'شركة')
    .replace(/Group/gi, 'مجموعة')
    .replace(/Partners/gi, 'وشركاه');
}

export const COMMON_LOCATION_TRANSLATIONS: [RegExp, string][] = [
  [/Cairo,?\s*Egypt/i, 'القاهرة، مصر'],
  [/Giza,?\s*Egypt/i, 'الجيزة، مصر'],
  [/Alexandria,?\s*Egypt/i, 'الإسكندرية، مصر'],
  [/Cairo/i, 'القاهرة، مصر'],
  [/Riyadh,?\s*(Saudi Arabia|KSA)/i, 'الرياض، المملكة العربية السعودية'],
  [/Jeddah,?\s*(Saudi Arabia|KSA)/i, 'جدة، المملكة العربية السعودية'],
  [/Dammam,?\s*(Saudi Arabia|KSA)/i, 'الدمام، السعودية'],
  [/Khobar,?\s*(Saudi Arabia|KSA)|Al[- ]?Khobar/i, 'الخبر، السعودية'],
  [/Riyadh/i, 'الرياض، السعودية'],
  [/Jeddah/i, 'جدة، السعودية'],
  [/Dammam/i, 'الدمام، السعودية'],
  [/Mecca|Makkah/i, 'مكة المكرمة'],
  [/Medina|Madinah/i, 'المدينة المنورة'],
  [/Saudi Arabia|KSA/i, 'المملكة العربية السعودية'],
  [/Egypt/i, 'جمهورية مصر العربية'],
  [/Dubai,?\s*UAE/i, 'دبي، الإمارات'],
  [/Abu Dhabi,?\s*UAE/i, 'أبو ظبي، الإمارات'],
];

export function formatArabicLocation(loc?: string | null): string {
  if (!loc || !loc.trim() || /^(null|undefined|n\/a|none)$/i.test(loc.trim())) return 'غير محدد';
  const raw = loc.trim();
  if (/[\u0600-\u06FF]/.test(raw)) return raw;
  for (const [pattern, ar] of COMMON_LOCATION_TRANSLATIONS) {
    if (pattern.test(raw)) return ar;
  }
  return raw;
}

export function translateArabicSalary(salary?: string | null): string {
  if (!salary || !salary.trim() || /^(null|undefined|n\/a|none)$/i.test(salary.trim())) return 'غير مذكور';
  const raw = salary.trim();
  if (/[\u0600-\u06FF]/.test(raw)) return raw;
  if (/Competitive/i.test(raw)) return 'تنافسي وفقاً للدرجة الوظيفية';
  if (/Negotiable/i.test(raw)) return 'قابل للتفاوض';
  return raw
    .replace(/SAR\s*\/?\s*month/gi, 'ريال سعودي / شهر')
    .replace(/SAR/gi, 'ريال سعودي')
    .replace(/EGP\s*\/?\s*month/gi, 'جنيه مصري / شهر')
    .replace(/EGP/gi, 'جنيه مصري')
    .replace(/USD/gi, 'دولار');
}

export function translateArabicNotice(notice?: string | null): string {
  if (!notice || !notice.trim() || /^(null|undefined|n\/a|none)$/i.test(notice.trim())) return 'غير مذكور';
  const raw = notice.trim();
  if (/[\u0600-\u06FF]/.test(raw)) return raw;
  if (/Immediately|Immediate|Available immediately/i.test(raw)) return 'فوري ومتاح مباشرة للعمل';
  if (/1\s*Month/i.test(raw)) return 'شهر واحد';
  if (/2\s*Months/i.test(raw)) return 'شهران';
  if (/3\s*Months/i.test(raw)) return '3 أشهر';
  return raw;
}

export function formatArabicRecruitmentStatus(status: string | null | undefined): string {
  switch (status) {
    case 'New Application':
      return 'طلب جديد';
    case 'Under Review':
      return 'قيد المراجعة';
    case 'Shortlisted':
      return 'القائمة المختصرة';
    case 'Interview Scheduled':
      return 'مقابلة مجدولة';
    case 'Interviewed':
      return 'تمت المقابلة';
    case 'Offer Sent':
      return 'عرض وظيفي مرسل';
    case 'Hired':
      return 'تم التعيين';
    case 'Rejected':
      return 'مستبعد';
    default:
      return status || 'طلب جديد';
  }
}

export const COMMON_GRADE_TRANSLATIONS: [RegExp, string][] = [
  [/Excellent with (Honours|Honors)|First Class Honours|First Class/i, 'امتياز مع مرتبة الشرف'],
  [/Excellent|Distinction/i, 'امتياز'],
  [/Very Good|Second Class Upper/i, 'جيد جداً'],
  [/Good|Second Class Lower/i, 'جيد'],
  [/Pass|Fair|Satisfactory/i, 'مقبول'],
];

export function translateArabicGrade(rawGrade?: string | null): string {
  if (!rawGrade) return '';
  if (/[\u0600-\u06FF]/.test(rawGrade)) return rawGrade.trim();
  for (const [pattern, ar] of COMMON_GRADE_TRANSLATIONS) {
    if (pattern.test(rawGrade)) return ar;
  }
  return rawGrade.trim();
}

export function formatArabicGraduationYear(c: Candidate | { graduationYear?: string | null }): string {
  if (c.graduationYear && c.graduationYear.trim()) {
    const match = c.graduationYear.match(/\b(19\d\d|20\d\d)\b/);
    return match ? match[0] : c.graduationYear.trim();
  }
  return '';
}

export function formatArabicGraduationYearAndGrade(
  c: Candidate | { graduationYear?: string | null; graduationGrade?: string | null }
): string {
  const yr = formatArabicGraduationYear(c);
  const rawGrade = c.graduationGrade || '';
  const grade = rawGrade ? translateArabicGrade(rawGrade) : '';

  if (yr && grade) {
    return `${yr} (${grade})`;
  }
  if (yr) {
    return yr;
  }
  if (grade) {
    return grade;
  }
  return 'غير مذكور';
}

export function formatArabicTotalExperience(
  c: Candidate | { totalExperienceFormattedArabic?: string | null; totalExperienceYears?: number | null }
): string {
  if (c.totalExperienceFormattedArabic && c.totalExperienceFormattedArabic.trim()) {
    return c.totalExperienceFormattedArabic.trim();
  }
  const yrs = c.totalExperienceYears;
  if (yrs === null || yrs === undefined) return 'غير مذكور';
  const num = Math.round(yrs);
  if (num >= 40) return `${num}+ سنة`;
  if (num === 1) return 'سنة واحدة';
  if (num === 2) return 'سنتان';
  if (num >= 3 && num <= 10) return `${num} سنوات`;
  return `${num} سنة`;
}

export const COMMON_DEGREE_TRANSLATIONS: [RegExp, string][] = [
  [/Ph\.?D|Doctorate|Doctor/i, 'دكتوراه'],
  [/Master|M\.?Sc|MSc|Postgraduate Diploma/i, 'ماجستير'],
  [/Diploma|Higher Diploma/i, 'دبلوم عالي'],
  [/Bachelor of Science|Bachelor's Degree|B\.?Sc|BSc|Bachelor/i, 'بكالوريوس'],
  [/Associate Degree/i, 'دبلوم مشارك'],
  [/High School|Secondary/i, 'الثانوية العامة'],
];

export function translateArabicDegree(degree?: string | null): string {
  if (!degree || !degree.trim()) return 'مؤهل عالي';
  const raw = degree.trim();
  if (/[\u0600-\u06FF]/.test(raw)) return raw;
  for (const [pattern, ar] of COMMON_DEGREE_TRANSLATIONS) {
    if (pattern.test(raw)) return ar;
  }
  return raw;
}

export const COMMON_MAJOR_TRANSLATIONS: [RegExp, string][] = [
  [/Civil & Structural|Civil and Structural/i, 'هندسة مدنية وإنشائية'],
  [/Civil Engineering|Civil/i, 'هندسة مدنية'],
  [/Structural Engineering|Structural/i, 'هندسة إنشائية'],
  [/Architectural Engineering|Architecture/i, 'هندسة معمارية'],
  [/Electrical Engineering|Electrical/i, 'هندسة كهربائية'],
  [/Mechanical Engineering|Mechanical/i, 'هندسة ميكانيكية'],
  [/Quantity Surveying|Quantity Surveyor|QS/i, 'حصر كميات ومكتب فني'],
  [/Project Management|Construction Management/i, 'إدارة مشروعات التشييد والبناء'],
  [/Accounting|Finance/i, 'محاسبة ومالية'],
  [/Information Technology|Computer/i, 'تكنولوجيا المعلومات'],
  [/Quality Management|QA\/QC/i, 'إدارة وتوكيد الجودة'],
  [/Safety|HSE/i, 'السلامة والصحة المهنية'],
];

export const COMMON_UNIVERSITY_TRANSLATIONS: [RegExp, string][] = [
  [/Cairo University/i, 'جامعة القاهرة'],
  [/Ain Shams University|Ain Shams/i, 'جامعة عين شمس'],
  [/Alexandria University/i, 'جامعة الإسكندرية'],
  [/King Saud University|KSU/i, 'جامعة الملك سعود'],
  [/King Fahd University|KFUPM/i, 'جامعة الملك فهد للبترول والمعادن'],
  [/King Abdulaziz University|KAU/i, 'جامعة الملك عبدالعزيز'],
  [/Mansoura University/i, 'جامعة المنصورة'],
  [/Assiut University/i, 'جامعة أسيوط'],
  [/Zagazig University/i, 'جامعة الزقازيق'],
  [/Helwan University/i, 'جامعة حلوان'],
  [/Al-?Azhar University/i, 'جامعة الأزهر'],
  [/Nahda University/i, 'جامعة النهضة'],
  [/October 6 University|6th of October/i, 'جامعة 6 أكتوبر'],
  [/British University in Egypt|BUE/i, 'الجامعة البريطانية'],
  [/American University in Cairo|AUC/i, 'الجامعة الأمريكية بالقاهرة'],
  [/German University in Cairo|GUC/i, 'الجامعة الألمانية بالقاهرة'],
];

export function translateArabicUniversity(uni?: string | null): string {
  if (!uni || !uni.trim()) return 'غير مذكور';
  const raw = uni.trim();
  if (/[\u0600-\u06FF]/.test(raw)) return raw;
  for (const [pattern, ar] of COMMON_UNIVERSITY_TRANSLATIONS) {
    if (pattern.test(raw)) return ar;
  }
  return raw;
}

export function formatArabicQualificationAndUniversity(c: Candidate): string {
  if (c.qualificationAndUniversityArabic && c.qualificationAndUniversityArabic.trim()) {
    return c.qualificationAndUniversityArabic.trim();
  }

  let degree = c.educationLevel || '';
  let major = '';
  let uni = c.university || '';
  const gradYear = formatArabicGraduationYear(c);

  // If already in Arabic
  if (/[\u0600-\u06FF]/.test(degree) && /[\u0600-\u06FF]/.test(uni)) {
    const yrStr = gradYear && gradYear !== 'غير مذكور' ? ` (${gradYear})` : '';
    return `${degree}${yrStr} - ${uni}`;
  }

  // Translate degree
  let arabicDegree = '';
  for (const [pattern, ar] of COMMON_DEGREE_TRANSLATIONS) {
    if (pattern.test(degree)) {
      arabicDegree = ar;
      break;
    }
  }

  // Translate major
  for (const [pattern, ar] of COMMON_MAJOR_TRANSLATIONS) {
    if (pattern.test(degree) || pattern.test(c.constructionExperience || '')) {
      major = ar;
      break;
    }
  }

  // Translate university
  let arabicUni = uni;
  for (const [pattern, ar] of COMMON_UNIVERSITY_TRANSLATIONS) {
    if (pattern.test(uni)) {
      arabicUni = ar;
      break;
    }
  }

  const fullDegreeTitle = arabicDegree
    ? `${arabicDegree}${major ? ` ${major}` : ''}`
    : degree || 'مؤهل هندسي عالي';

  const yrStr = gradYear && gradYear !== 'غير مذكور' ? ` (${gradYear})` : '';
  const uniStr = arabicUni ? ` - ${arabicUni}` : '';

  return `${fullDegreeTitle}${yrStr}${uniStr}`;
}

/**
 * Normalizes Arabic & English text for flexible bilingual search comparison:
 * - lowercases English characters
 * - strips Arabic tashkeel / diacritics and tatweel (ـ)
 * - unifies alef forms (أ, إ, آ, ٱ -> ا)
 * - unifies taa marbuta (ة -> ه)
 * - unifies alif maqsura (ى -> ي)
 * - collapses extra whitespace and common separators
 */
export function normalizeArabicText(str: string): string {
  if (!str) return '';
  return str
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ـ/g, '')
    .replace(/[\s\-_.,]+/g, ' ')
    .trim();
}

/**
 * Resolves the primary candidate name (matching the active UI language)
 * and an optional secondary name in the alternate language for dual-language display.
 */
export function getCandidateDisplayNames(
  c: Candidate | { fullName?: string; fullNameAr?: string | null; fullNameEn?: string | null; fullNameArabic?: string | null },
  isRtl: boolean
): { primaryName: string; secondaryName: string | null } {
  const hasArabic = (text: string) => /[\u0600-\u06FF]/.test(text);
  const rawFull = (c.fullName || '').trim();
  const explicitAr = (c.fullNameAr || c.fullNameArabic || '').trim();
  const explicitEn = (c.fullNameEn || '').trim();

  const arabicCandidate = explicitAr || (hasArabic(rawFull) ? rawFull : formatArabicCandidateName(c));
  const englishCandidate = explicitEn || (rawFull && !hasArabic(rawFull) ? rawFull : '');

  if (isRtl) {
    const primaryName = arabicCandidate || rawFull || 'مرشح بدون اسم';
    const alt = englishCandidate;
    const secondaryName =
      alt && normalizeArabicText(alt) !== normalizeArabicText(primaryName) ? alt : null;
    return { primaryName, secondaryName };
  }

  const primaryName = englishCandidate || rawFull || arabicCandidate || 'Unnamed Candidate';
  const alt = explicitAr || (hasArabic(rawFull) ? rawFull : '');
  const secondaryName =
    alt && normalizeArabicText(alt) !== normalizeArabicText(primaryName) ? alt : null;
  return { primaryName, secondaryName };
}

