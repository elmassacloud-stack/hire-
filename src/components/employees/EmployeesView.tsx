import React, { useState, useMemo, useRef } from 'react';
import * as XLSX from 'xlsx';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { useRecruitment } from '../../context/RecruitmentContext';
import { useEvaluation } from '../../context/EvaluationContext';
import {
  Candidate,
  CandidateCategory,
  Employee,
  EmployeeStatus,
  MonthlyEvaluation,
} from '../../types';
import {
  CATEGORIES_CONFIG,
  detectCandidateCategory,
  getCategoryTitle,
  renderCategoryIcon,
} from '../../utils/categoryClassifier';

const getCategoryConfig = (dept: CandidateCategory) =>
  CATEGORIES_CONFIG.find(c => c.id === dept) || CATEGORIES_CONFIG[CATEGORIES_CONFIG.length - 1];
import {
  downloadEmployeeImportTemplate,
  formatArabicMonthLabel,
  getEvaluationGradeBadgeClass,
} from '../../utils/evaluationDefaults';
import { formatArabicCandidateName } from '../../utils/arabicTranslationUtils';
import {
  Users,
  UserPlus,
  Search,
  Building2,
  MapPin,
  Calendar,
  Phone,
  Mail,
  Edit3,
  Trash2,
  FileSpreadsheet,
  Upload,
  Download,
  UserCheck,
  Award,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  BarChart3,
  ArrowUpRight,
  Hash,
  Briefcase,
  Layers,
  FolderKanban,
  FileDown,
} from 'lucide-react';
import { downloadEmployeesDirectoryPdf } from '../../services/pdfService';

interface EmployeesViewProps {
  onNavigateToEvaluations?: (employee?: Employee) => void;
  embedded?: boolean;
}

const STATUS_META: Record<
  EmployeeStatus,
  { labelAr: string; labelEn: string; badgeClass: string }
> = {
  active: {
    labelAr: 'نشط',
    labelEn: 'Active',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  },
  on_leave: {
    labelAr: 'في إجازة',
    labelEn: 'On Leave',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  },
  suspended: {
    labelAr: 'موقوف',
    labelEn: 'Suspended',
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30',
  },
  terminated: {
    labelAr: 'منتهية خدمته',
    labelEn: 'Terminated',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
  },
};

function mapDepartmentTextToCategory(raw: string): CandidateCategory {
  const val = (raw || '').toLowerCase().trim();
  if (!val) return 'other';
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
  return 'other';
}

export const EmployeesView: React.FC<EmployeesViewProps> = ({
  onNavigateToEvaluations,
  embedded = false,
}) => {
  const { language } = useLanguage();
  const isAr = language === 'ar';
  const { currentUser, isAdmin, canEditCandidates } = useAuth();
  const { candidates } = useRecruitment();
  const {
    employees,
    evaluations,
    loading,
    saveEmployee,
    bulkImportEmployees,
    deleteEmployee,
    convertCandidateToEmployee,
  } = useEvaluation();

  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Toast / banner notifications
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Add / Edit employee modal state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [savingForm, setSavingForm] = useState(false);
  const [formState, setFormState] = useState<{
    employeeCode: string;
    fullName: string;
    fullNameArabic: string;
    department: CandidateCategory;
    jobTitle: string;
    projectSite: string;
    phone: string;
    email: string;
    hireDate: string;
    status: EmployeeStatus;
    notes: string;
  }>({
    employeeCode: '',
    fullName: '',
    fullNameArabic: '',
    department: 'site_engineer',
    jobTitle: '',
    projectSite: '',
    phone: '',
    email: '',
    hireDate: new Date().toISOString().slice(0, 10),
    status: 'active',
    notes: '',
  });

  // Hired candidates conversion modal
  const [isHiredModalOpen, setIsHiredModalOpen] = useState(false);
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [convertingAllHired, setConvertingAllHired] = useState(false);
  const [convertOverrides, setConvertOverrides] = useState<
    Record<string, { employeeCode: string; projectSite: string; hireDate: string }>
  >({});

  // Bulk Excel import modal
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [parsedImportRows, setParsedImportRows] = useState<Employee[]>([]);
  const [importFileName, setImportFileName] = useState<string>('');
  const [importingBulk, setImportingBulk] = useState(false);
  const importFileInputRef = useRef<HTMLInputElement | null>(null);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<Employee | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Employee Evaluation History profile modal
  const [profileEmployee, setProfileEmployee] = useState<Employee | null>(null);
  const [selectedProfileEvalId, setSelectedProfileEvalId] = useState<string | null>(null);
  const [isExportingEmployeesPdf, setIsExportingEmployeesPdf] = useState(false);

  const showToast = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => {
      setFeedback(prev => (prev?.message === message ? null : prev));
    }, 5000);
  };

  // Map employeeId -> sorted evaluations (newest month first)
  const evalsByEmployee = useMemo(() => {
    const map = new Map<string, MonthlyEvaluation[]>();
    evaluations.forEach(ev => {
      const list = map.get(ev.employeeId) || [];
      list.push(ev);
      map.set(ev.employeeId, list);
    });
    map.forEach(list => list.sort((a, b) => b.month.localeCompare(a.month)));
    return map;
  }, [evaluations]);

  // Candidates with status === 'Hired' who have NOT been converted into employees yet
  const convertedCandidateIds = useMemo(
    () =>
      new Set(
        employees
          .map(e => e.sourceCandidateId)
          .filter((id): id is string => Boolean(id))
      ),
    [employees]
  );

  const hiredCandidatesReady = useMemo(
    () =>
      candidates.filter(
        c =>
          c.recruitmentStatus === 'Hired' &&
          !convertedCandidateIds.has(c.id)
      ),
    [candidates, convertedCandidateIds]
  );

  // Filtered employees list
  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return employees.filter(emp => {
      if (departmentFilter !== 'all' && emp.department !== departmentFilter) return false;
      if (statusFilter !== 'all' && emp.status !== statusFilter) return false;
      if (!q) return true;
      return (
        emp.fullName.toLowerCase().includes(q) ||
        (emp.fullNameArabic || '').toLowerCase().includes(q) ||
        emp.employeeCode.toLowerCase().includes(q) ||
        emp.jobTitle.toLowerCase().includes(q) ||
        (emp.projectSite || '').toLowerCase().includes(q) ||
        (emp.phone || '').toLowerCase().includes(q)
      );
    });
  }, [employees, searchQuery, departmentFilter, statusFilter]);

  const activeCount = useMemo(
    () => employees.filter(e => e.status === 'active').length,
    [employees]
  );

  const coveredDepartmentsCount = useMemo(
    () => new Set(employees.map(e => e.department)).size,
    [employees]
  );

  const employeeCountsByDept = useMemo(() => {
    const counts: Record<string, number> = {};
    employees.forEach(emp => {
      counts[emp.department] = (counts[emp.department] || 0) + 1;
    });
    return counts;
  }, [employees]);

  const openAddModal = () => {
    setEditingEmployee(null);
    const nextCode = `EMP-${employees.length + 1001}`;
    setFormState({
      employeeCode: nextCode,
      fullName: '',
      fullNameArabic: '',
      department: 'site_engineer',
      jobTitle: '',
      projectSite: '',
      phone: '',
      email: '',
      hireDate: new Date().toISOString().slice(0, 10),
      status: 'active',
      notes: '',
    });
    setIsFormOpen(true);
  };

  const openEditModal = (emp: Employee) => {
    setEditingEmployee(emp);
    setFormState({
      employeeCode: emp.employeeCode,
      fullName: emp.fullName,
      fullNameArabic: emp.fullNameArabic || '',
      department: emp.department,
      jobTitle: emp.jobTitle,
      projectSite: emp.projectSite || '',
      phone: emp.phone || '',
      email: emp.email || '',
      hireDate: emp.hireDate || new Date().toISOString().slice(0, 10),
      status: emp.status,
      notes: emp.notes || '',
    });
    setIsFormOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = formState.employeeCode.trim();
    const name = formState.fullName.trim();
    const title = formState.jobTitle.trim();

    if (!code || !name || !title) {
      showToast(
        'error',
        isAr
          ? 'يرجى إدخال كود الموظف والاسم والمسمى الوظيفي.'
          : 'Please enter Employee Code, Full Name, and Job Title.'
      );
      return;
    }

    // Prevent duplicate fingerprint code
    const duplicate = employees.find(
      emp =>
        emp.employeeCode.trim().toLowerCase() === code.toLowerCase() &&
        emp.id !== editingEmployee?.id
    );
    if (duplicate) {
      showToast(
        'error',
        isAr
          ? `كود الموظف (${code}) مستخدم بالفعل للموظف "${duplicate.fullNameArabic || duplicate.fullName}".`
          : `Employee code (${code}) is already assigned to "${duplicate.fullName}".`
      );
      return;
    }

    setSavingForm(true);
    try {
      const now = new Date().toISOString();
      const id =
        editingEmployee?.id ||
        `emp_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

      const payload: Employee = {
        id,
        employeeId: id,
        employeeCode: code,
        fullName: name,
        fullNameArabic: formState.fullNameArabic.trim() || name,
        department: formState.department,
        jobTitle: title,
        projectSite: formState.projectSite.trim() || null,
        phone: formState.phone.trim() || null,
        email: formState.email.trim() || null,
        hireDate: formState.hireDate || now.slice(0, 10),
        status: formState.status,
        sourceCandidateId: editingEmployee?.sourceCandidateId || null,
        notes: formState.notes.trim() || null,
        createdAt: editingEmployee?.createdAt || now,
        updatedAt: now,
        createdBy: editingEmployee?.createdBy || currentUser?.email || 'system',
      };

      await saveEmployee(payload);
      setIsFormOpen(false);
      showToast(
        'success',
        editingEmployee
          ? isAr
            ? `تم تحديث بيانات الموظف "${payload.fullNameArabic || payload.fullName}" بنجاح.`
            : `Updated employee "${payload.fullName}" successfully.`
          : isAr
          ? `تم تسجيل الموظف "${payload.fullNameArabic || payload.fullName}" بكود (${payload.employeeCode}).`
          : `Registered employee "${payload.fullName}" (${payload.employeeCode}).`
      );
    } catch (err: any) {
      console.error('Failed to save employee:', err);
      showToast(
        'error',
        err?.message ||
          (isAr ? 'حدث خطأ أثناء حفظ بيانات الموظف.' : 'Failed to save employee.')
      );
    } finally {
      setSavingForm(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteEmployee(deleteTarget.id);
      if (profileEmployee?.id === deleteTarget.id) {
        setProfileEmployee(null);
      }
      showToast(
        'success',
        isAr
          ? `تم حذف الموظف "${deleteTarget.fullNameArabic || deleteTarget.fullName}" من السجل.`
          : `Deleted employee "${deleteTarget.fullName}".`
      );
      setDeleteTarget(null);
    } catch (err: any) {
      console.error('Failed to delete employee:', err);
      showToast(
        'error',
        err?.message || (isAr ? 'فشل حذف الموظف.' : 'Failed to delete employee.')
      );
    } finally {
      setDeleting(false);
    }
  };

  const openHiredModal = () => {
    const defaults: Record<
      string,
      { employeeCode: string; projectSite: string; hireDate: string }
    > = {};
    hiredCandidatesReady.forEach((cand, idx) => {
      defaults[cand.id] = {
        employeeCode: `EMP-${employees.length + 1001 + idx}`,
        projectSite: cand.currentLocation || 'المقر الرئيسي',
        hireDate: new Date().toISOString().slice(0, 10),
      };
    });
    setConvertOverrides(defaults);
    setIsHiredModalOpen(true);
  };

  const handleConvertCandidate = async (cand: Candidate) => {
    const ov = convertOverrides[cand.id];
    const code = (ov?.employeeCode || `EMP-${employees.length + 1001}`).trim();
    const dup = employees.find(
      e => e.employeeCode.trim().toLowerCase() === code.toLowerCase()
    );
    if (dup) {
      showToast(
        'error',
        isAr
          ? `الكود (${code}) مسجل بالفعل لموظف آخر. يرجى تغييره قبل الترحيل.`
          : `Code (${code}) already exists. Please pick another code.`
      );
      return;
    }

    setConvertingId(cand.id);
    try {
      const emp = await convertCandidateToEmployee(cand, {
        employeeCode: code,
        projectSite: ov?.projectSite,
        hireDate: ov?.hireDate,
      });
      showToast(
        'success',
        isAr
          ? `تم ترحيل "${emp.fullNameArabic || emp.fullName}" إلى سجل الموظفين بكود (${emp.employeeCode}).`
          : `Converted "${emp.fullName}" to employee (${emp.employeeCode}).`
      );
    } catch (err: any) {
      console.error('Failed to convert candidate:', err);
      showToast(
        'error',
        err?.message || (isAr ? 'فشل ترحيل المرشح.' : 'Failed to convert candidate.')
      );
    } finally {
      setConvertingId(null);
    }
  };

  const handleConvertAllHired = async () => {
    if (hiredCandidatesReady.length === 0) return;
    setConvertingAllHired(true);
    try {
      const now = new Date().toISOString();
      const usedCodes = new Set(
        employees.map(e => e.employeeCode.trim().toLowerCase())
      );
      let nextNum = employees.length + 1001;
      const toCreate: Employee[] = hiredCandidatesReady.map((cand, idx) => {
        const ov = convertOverrides[cand.id];
        let code = (ov?.employeeCode || `EMP-${nextNum}`).trim();
        while (usedCodes.has(code.toLowerCase())) {
          nextNum += 1;
          code = `EMP-${nextNum}`;
        }
        usedCodes.add(code.toLowerCase());
        nextNum += 1;

        const empId = `emp_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 5)}`;
        return {
          id: empId,
          employeeId: empId,
          employeeCode: code,
          fullName: cand.fullName,
          fullNameArabic: cand.fullNameArabic || formatArabicCandidateName(cand),
          department: cand.category || detectCandidateCategory(cand),
          jobTitle: cand.appliedJobTitle || cand.currentJobTitle || 'موظف',
          projectSite: ov?.projectSite || cand.currentLocation || 'المقر الرئيسي',
          phone: cand.phone || null,
          email: cand.email || null,
          hireDate: ov?.hireDate || now.slice(0, 10),
          status: 'active',
          sourceCandidateId: cand.id,
          notes: 'تم ترحيله تلقائياً من قاعدة المرشحين.',
          createdAt: now,
          updatedAt: now,
          createdBy: currentUser?.email || 'system',
        };
      });

      await bulkImportEmployees(toCreate);
      setIsHiredModalOpen(false);
      showToast(
        'success',
        isAr
          ? `تم ترحيل ${toCreate.length} مرشح مُعيَّن إلى سجل الموظفين دفعة واحدة بنجاح.`
          : `Converted all ${toCreate.length} hired candidates to employees.`
      );
    } catch (err: any) {
      console.error('Failed to bulk convert hired candidates:', err);
      showToast(
        'error',
        err?.message || (isAr ? 'فشل الترحيل الجماعي.' : 'Bulk conversion failed.')
      );
    } finally {
      setConvertingAllHired(false);
    }
  };

  const handleImportFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFileName(file.name);

    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const data = ev.target?.result;
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, {
          defval: '',
        });

        const now = new Date().toISOString();
        const existingCodeSet = new Set(
          employees.map(emp => emp.employeeCode.trim().toLowerCase())
        );
        const batchSeenCodes = new Set<string>();
        const parsed: Employee[] = [];

        rows.forEach((row, idx) => {
          const getField = (keys: string[]): string => {
            for (const key of Object.keys(row)) {
              const norm = key.trim().toLowerCase();
              if (keys.some(k => norm.includes(k))) {
                const v = row[key];
                if (v !== null && v !== undefined && String(v).trim() !== '') {
                  return String(v).trim();
                }
              }
            }
            return '';
          };

          const rawCode =
            getField(['كود', 'code', 'id', 'بصمة', 'رقم وظيفي', 'employee']) ||
            `EMP-${employees.length + 1001 + idx}`;
          const rawName = getField(['اسم', 'name', 'موظف']);
          if (!rawName) return;

          const normCode = rawCode.toLowerCase();
          if (existingCodeSet.has(normCode) || batchSeenCodes.has(normCode)) {
            return;
          }
          batchSeenCodes.add(normCode);

          const rawDept = getField(['قسم', 'department', 'إدارة', 'ادارة']);
          const rawTitle = getField(['مسمى', 'وظيف', 'title', 'position', 'role']) || 'موظف';
          const rawSite = getField(['موقع', 'مشروع', 'site', 'project', 'فرع']);
          const rawPhone = getField(['هاتف', 'جوال', 'موبايل', 'phone', 'mobile']);
          const rawEmail = getField(['بريد', 'ايميل', 'إيميل', 'email']);
          const rawHire = getField(['تعيين', 'تاريخ', 'hire', 'date']) || now.slice(0, 10);

          const empId = `emp_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 5)}`;
          parsed.push({
            id: empId,
            employeeId: empId,
            employeeCode: rawCode,
            fullName: rawName,
            fullNameArabic: rawName,
            department: mapDepartmentTextToCategory(rawDept),
            jobTitle: rawTitle,
            projectSite: rawSite || null,
            phone: rawPhone || null,
            email: rawEmail || null,
            hireDate: rawHire.slice(0, 10),
            status: 'active',
            sourceCandidateId: null,
            notes: `تم الاستيراد من ملف: ${file.name}`,
            createdAt: now,
            updatedAt: now,
            createdBy: currentUser?.email || 'system',
          });
        });

        setParsedImportRows(parsed);
        if (parsed.length === 0) {
          showToast(
            'error',
            isAr
              ? 'لم يتم العثور على موظفين جدد صالحين في الشيت (أو جميع الأكواد مسجلة مسبقاً).'
              : 'No new valid employee rows found (or all codes already exist).'
          );
        }
      } catch (err) {
        console.error('Excel parse error:', err);
        showToast(
          'error',
          isAr
            ? 'تعذر قراءة ملف Excel. تأكد من أنه ملف .xlsx أو .csv سليم.'
            : 'Failed to parse Excel file.'
        );
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleConfirmBulkImport = async () => {
    if (parsedImportRows.length === 0) return;
    setImportingBulk(true);
    try {
      await bulkImportEmployees(parsedImportRows);
      showToast(
        'success',
        isAr
          ? `تم استيراد وتسجيل ${parsedImportRows.length} موظف بنجاح في قاعدة البيانات.`
          : `Successfully imported ${parsedImportRows.length} employees.`
      );
      setParsedImportRows([]);
      setImportFileName('');
      setIsImportModalOpen(false);
    } catch (err: any) {
      console.error('Bulk import failed:', err);
      showToast(
        'error',
        err?.message || (isAr ? 'فشل استيراد الموظفين.' : 'Bulk import failed.')
      );
    } finally {
      setImportingBulk(false);
    }
  };

  // Profile modal computed evaluations
  const profileEvaluations = useMemo(() => {
    if (!profileEmployee) return [];
    return evalsByEmployee.get(profileEmployee.id) || [];
  }, [profileEmployee, evalsByEmployee]);

  const activeProfileEval = useMemo(() => {
    if (profileEvaluations.length === 0) return null;
    return (
      profileEvaluations.find(ev => ev.id === selectedProfileEvalId) ||
      profileEvaluations[0]
    );
  }, [profileEvaluations, selectedProfileEvalId]);

  const profileAverageScore = useMemo(() => {
    if (profileEvaluations.length === 0) return null;
    const sum = profileEvaluations.reduce((acc, ev) => acc + ev.totalScore, 0);
    return Math.round((sum / profileEvaluations.length) * 10) / 10;
  }, [profileEvaluations]);

  return (
    <div className="space-y-5">
      {/* Header / Action Bar */}
      <div className="almasa-card rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          {!embedded && (
            <div className="w-12 h-12 rounded-2xl bg-[#0F2942] dark:bg-sky-500/20 text-[#8CCCF0] dark:text-sky-300 border border-transparent dark:border-sky-500/30 flex items-center justify-center shadow-sm shrink-0">
              <Users className="w-6 h-6" />
            </div>
          )}
          <div>
            <h2
              className={`${
                embedded ? 'text-base' : 'text-xl'
              } font-extrabold text-[#0F2942] dark:text-white tracking-tight`}
            >
              {isAr ? 'سجل الموظفين وربط كود البصمة' : 'Employee Registry & Directory'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isAr
                ? 'يُحدَّث تلقائياً عند رفع أي شيت تقييم جديد — ويمكنك أيضاً إضافة أو تعديل الموظفين أو ترحيل المرشحين المعينين من هنا.'
                : 'Auto-updates whenever you upload evaluation sheets — or add, import, and convert hired candidates here.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isExportingEmployeesPdf || filteredEmployees.length === 0}
            onClick={async () => {
              setIsExportingEmployeesPdf(true);
              try {
                await downloadEmployeesDirectoryPdf(
                  filteredEmployees,
                  departmentFilter === 'all'
                    ? undefined
                    : getCategoryTitle(departmentFilter as CandidateCategory, isAr ? 'ar' : 'en'),
                  language
                );
                showToast(
                  'success',
                  isAr
                    ? `تم إصدار وتحميل سجل الموظفين (PDF) لعدد ${filteredEmployees.length} موظف.`
                    : `Employee directory PDF exported (${filteredEmployees.length} staff).`
                );
              } catch (err) {
                console.error('Failed to export employees PDF:', err);
                showToast(
                  'error',
                  isAr ? 'تعذر إصدار ملف PDF لسجل الموظفين.' : 'Failed to export employees PDF.'
                );
              } finally {
                setIsExportingEmployeesPdf(false);
              }
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-xs font-bold shadow-xs transition-colors"
          >
            {isExportingEmployeesPdf ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileDown className="w-4 h-4" />
            )}
            <span>{isAr ? 'تصدير السجل PDF' : 'Export PDF'}</span>
          </button>

          {canEditCandidates && (
            <>
              {hiredCandidatesReady.length > 0 && (
                <button
                  type="button"
                  onClick={openHiredModal}
                  className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 text-xs font-bold transition-colors tabular-nums"
                >
                  <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    {isAr
                      ? `ترحيل مرشح مُعيَّن (${hiredCandidatesReady.length})`
                      : `Convert Hired (${hiredCandidatesReady.length})`}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setParsedImportRows([]);
                  setImportFileName('');
                  setIsImportModalOpen(true);
                }}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold transition-colors"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>{isAr ? 'استيراد من Excel' : 'Import Excel'}</span>
              </button>

              <button
                type="button"
                onClick={openAddModal}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0F2942] hover:bg-[#173B5E] dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-xs font-bold shadow-sm transition-colors"
              >
                <UserPlus className="w-4 h-4 text-[#8CCCF0] dark:text-white" />
                <span>{isAr ? 'إضافة موظف جديد' : 'Add Employee'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 border text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200'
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
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="opacity-70 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="almasa-card almasa-card-hover rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {isAr ? 'إجمالي الموظفين' : 'Total Employees'}
            </span>
            <div className="w-8 h-8 rounded-xl bg-[#0F2942]/10 dark:bg-sky-500/15 text-[#0F2942] dark:text-sky-400 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-[#0F2942] dark:text-white mt-2 tabular-nums">{employees.length}</p>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
            {isAr ? 'مسجلون بكود بصمة موحّد' : 'Registered with unique code'}
          </p>
        </div>

        <div className="almasa-card almasa-card-hover rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {isAr ? 'على رأس العمل (نشط)' : 'Active Employees'}
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <UserCheck className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-2 tabular-nums">{activeCount}</p>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
            {isAr ? 'خاضعون للتقييم الشهري' : 'Eligible for monthly KPI'}
          </p>
        </div>

        <div className="almasa-card almasa-card-hover rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {isAr ? 'الأقسام المغطاة' : 'Departments Covered'}
            </span>
            <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-sky-700 dark:text-sky-400 mt-2 tabular-nums">
            {coveredDepartmentsCount}
          </p>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 tabular-nums">
            {isAr ? `من أصل ${CATEGORIES_CONFIG.length} قسم` : `Out of ${CATEGORIES_CONFIG.length} depts`}
          </p>
        </div>

        <div className="almasa-card almasa-card-hover rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {isAr ? 'مرشحون مُعيَّنون للترحيل' : 'Hired Ready to Convert'}
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Award className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-amber-700 dark:text-amber-400 mt-2 tabular-nums">
            {hiredCandidatesReady.length}
          </p>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
            {hiredCandidatesReady.length > 0 && canEditCandidates ? (
              <button
                type="button"
                onClick={openHiredModal}
                className="text-amber-700 dark:text-amber-400 hover:underline font-bold"
              >
                {isAr ? 'اضغط للترحيل الآن ←' : 'Click to convert →'}
              </button>
            ) : isAr ? (
              'جميع المعينين مُرحَّلون'
            ) : (
              'All hired converted'
            )}
          </p>
        </div>
      </div>

      {/* Department Selector Card Grid (matching Candidates & Evaluation Board layout) */}
      <div className="almasa-card rounded-2xl p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#0F2942]/10 dark:bg-sky-500/15 text-[#0F2942] dark:text-sky-400 flex items-center justify-center shrink-0">
              <FolderKanban className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#0F2942] dark:text-white">
                {isAr
                  ? 'تصفية وعرض الموظفين حسب القسم والتخصص'
                  : 'Filter Employees by Department'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'اختر أي قسم لعرض موظفيه مباشرة بشكل منظم، أو اختر جميع الأقسام'
                  : 'Select any department card to view its employees directly'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setDepartmentFilter('all')}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all self-start sm:self-center ${
              departmentFilter === 'all'
                ? 'bg-[#0F2942] dark:bg-sky-600 text-white border-[#0F2942] dark:border-sky-600 shadow-xs'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <Layers
              className={`w-3.5 h-3.5 ${
                departmentFilter === 'all' ? 'text-[#8CCCF0] dark:text-white' : 'text-slate-500 dark:text-slate-400'
              }`}
            />
            <span>{isAr ? 'جميع الأقسام' : 'All Departments'}</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
                departmentFilter === 'all'
                  ? 'bg-white/20 text-[#8CCCF0] dark:text-white'
                  : 'bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              {employees.length}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
          {CATEGORIES_CONFIG.map(cat => {
            const isSelected = departmentFilter === cat.id;
            const count = employeeCountsByDept[cat.id] || 0;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setDepartmentFilter(isSelected ? 'all' : cat.id)}
                className={`p-3 rounded-xl border text-xs text-start transition-all flex items-center justify-between gap-2 ${
                  isSelected
                    ? 'border-[#0F2942] dark:border-sky-500 bg-[#0F2942]/5 dark:bg-sky-500/15 text-[#0F2942] dark:text-sky-200 font-bold ring-1 ring-[#0F2942] dark:ring-sky-500'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1627] hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-300 font-medium'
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
                      ? 'bg-[#0F2942] dark:bg-sky-600 text-white border-[#0F2942] dark:border-sky-600'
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

      {/* Filters & Search Bar */}
      <div className="almasa-card rounded-2xl p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder={
              isAr
                ? 'ابحث بالاسم، كود البصمة، المسمى الوظيفي، أو اسم المشروع...'
                : 'Search by name, fingerprint code, title, or project site...'
            }
            className="w-full ps-10 pe-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-[#0D1627] text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-[#131F35] focus:border-[#0F2942] dark:focus:border-sky-400 focus:ring-2 focus:ring-[#8CCCF0]/40 outline-none text-xs sm:text-sm"
          />
        </div>

        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131F35] text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 focus:border-[#0F2942] dark:focus:border-sky-400 outline-none"
        >
          <option value="all">{isAr ? 'جميع الحالات' : 'All Statuses'}</option>
          {(Object.keys(STATUS_META) as EmployeeStatus[]).map(st => (
            <option key={st} value={st}>
              {isAr ? STATUS_META[st].labelAr : STATUS_META[st].labelEn}
            </option>
          ))}
        </select>
      </div>

      {/* Employees Table */}
      <div className="almasa-card rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-12 flex flex-col items-center justify-center text-slate-500 dark:text-slate-400">
            <Loader2 className="w-7 h-7 animate-spin text-[#0F2942] dark:text-sky-400 mb-2" />
            <span className="text-xs font-semibold">
              {isAr ? 'جارٍ تحميل سجل الموظفين...' : 'Loading employees...'}
            </span>
          </div>
        ) : filteredEmployees.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 flex items-center justify-center mx-auto mb-3">
              <Users className="w-7 h-7" />
            </div>
            <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">
              {employees.length === 0
                ? isAr
                  ? 'لا يوجد موظفون مسجلون حتى الآن'
                  : 'No employees registered yet'
                : isAr
                ? 'لا توجد نتائج مطابقة للبحث'
                : 'No matching employees'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
              {employees.length === 0
                ? isAr
                  ? 'ابدأ بإضافة موظف يدوياً، أو استيراد كشف الموظفين من Excel، أو ترحيل المرشحين المعينين لتفعيل نظام التقييم الشهري.'
                  : 'Start by adding an employee manually, importing an Excel roster, or converting hired candidates.'
                : isAr
                ? 'جرّب تغيير كلمات البحث أو فلتر القسم.'
                : 'Try adjusting your search or filter.'}
            </p>
            {employees.length === 0 && canEditCandidates && (
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={openAddModal}
                  className="px-4 py-2 rounded-xl bg-[#0F2942] hover:bg-[#173B5E] dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-xs font-bold"
                >
                  {isAr ? '+ إضافة أول موظف' : '+ Add First Employee'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsImportModalOpen(true)}
                  className="px-4 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 text-xs font-bold hover:bg-emerald-100 dark:hover:bg-emerald-500/25"
                >
                  {isAr ? 'استيراد كشف Excel' : 'Import Excel Roster'}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-[#0D1627] border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase">
                  <th className="py-3 px-4 text-start">{isAr ? 'كود البصمة' : 'Code'}</th>
                  <th className="py-3 px-4 text-start">{isAr ? 'الموظف' : 'Employee'}</th>
                  <th className="py-3 px-4 text-start">{isAr ? 'القسم' : 'Department'}</th>
                  <th className="py-3 px-4 text-start">{isAr ? 'الموقع / المشروع' : 'Site'}</th>
                  <th className="py-3 px-4 text-start">{isAr ? 'الحالة' : 'Status'}</th>
                  <th className="py-3 px-4 text-start">
                    {isAr ? 'أحدث تقييم شهري' : 'Latest Monthly Score'}
                  </th>
                  <th className="py-3 px-4 text-end">{isAr ? 'إجراءات' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs sm:text-sm">
                {filteredEmployees.map(emp => {
                  const catCfg = getCategoryConfig(emp.department);
                  const empEvals = evalsByEmployee.get(emp.id) || [];
                  const latestEval = empEvals[0];
                  const statusInfo = STATUS_META[emp.status] || STATUS_META.active;

                  return (
                    <tr
                      key={emp.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors group"
                    >
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 font-mono font-bold text-xs px-2.5 py-1 rounded-lg bg-[#0F2942]/8 dark:bg-sky-500/15 text-[#0F2942] dark:text-sky-300 border border-[#0F2942]/15 dark:border-sky-500/25 tabular-nums">
                          <Hash className="w-3 h-3 text-[#0F2942]/60 dark:text-sky-400/70" />
                          {emp.employeeCode}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex flex-col">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-slate-900 dark:text-white">
                              {isAr ? emp.fullNameArabic || emp.fullName : emp.fullName}
                            </span>
                            {emp.sourceCandidateId && (
                              <span
                                title={
                                  isAr
                                    ? 'مُرحَّل من قاعدة المرشحين'
                                    : 'Converted from Recruitment'
                                }
                                className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-500/30"
                              >
                                {isAr ? 'توظيف' : 'Hired'}
                              </span>
                            )}
                          </div>
                          <span className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1">
                            <Briefcase className="w-3 h-3 text-slate-400" />
                            {emp.jobTitle}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border ${catCfg.badgeBg} ${catCfg.badgeText} ${catCfg.borderColor}`}
                        >
                          {renderCategoryIcon(catCfg.iconName, 'w-3.5 h-3.5')}
                          {isAr ? catCfg.titleAr : catCfg.titleEn}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate max-w-[160px]">
                            {emp.projectSite || (isAr ? 'غير محدد' : 'Not set')}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 flex items-center gap-1 tabular-nums">
                          <Calendar className="w-3 h-3" />
                          {emp.hireDate}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold border ${statusInfo.badgeClass}`}
                        >
                          {isAr ? statusInfo.labelAr : statusInfo.labelEn}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {latestEval ? (
                          <button
                            type="button"
                            onClick={() => {
                              setProfileEmployee(emp);
                              setSelectedProfileEvalId(latestEval.id);
                            }}
                            className="text-start group/score"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className={`px-2 py-0.5 rounded-lg text-xs font-extrabold border tabular-nums ${getEvaluationGradeBadgeClass(
                                  latestEval.totalScore
                                )}`}
                              >
                                {latestEval.totalScore}%
                              </span>
                              <span className="text-xs font-bold text-slate-700 dark:text-slate-200 group-hover/score:text-[#0F2942] dark:group-hover/score:text-sky-300">
                                {latestEval.gradeAr}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 tabular-nums">
                              {formatArabicMonthLabel(latestEval.month)} •{' '}
                              {isAr
                                ? `اكتمال ${latestEval.evaluatedWeightPercent}%`
                                : `${latestEval.evaluatedWeightPercent}% complete`}
                            </p>
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400 dark:text-slate-500">
                            {isAr ? 'لا يوجد تقييم بعد' : 'Not evaluated yet'}
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap text-end">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setProfileEmployee(emp);
                              setSelectedProfileEvalId(latestEval?.id || null);
                            }}
                            title={isAr ? 'سجل التقييمات' : 'Evaluation History'}
                            className="px-2.5 py-1.5 rounded-lg bg-[#0F2942]/8 dark:bg-sky-500/15 hover:bg-[#0F2942]/15 dark:hover:bg-sky-500/25 text-[#0F2942] dark:text-sky-300 text-xs font-bold inline-flex items-center gap-1 transition-colors"
                          >
                            <BarChart3 className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">
                              {isAr ? 'السجل' : 'History'}
                            </span>
                          </button>

                          {canEditCandidates && (
                            <button
                              type="button"
                              onClick={() => openEditModal(emp)}
                              title={isAr ? 'تعديل البيانات' : 'Edit'}
                              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-[#0F2942] dark:hover:text-sky-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          )}

                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(emp)}
                              title={isAr ? 'حذف الموظف' : 'Delete'}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-colors"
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

      {/* Add / Edit Employee Modal */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="almasa-card rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden">
            <div className="bg-[#0F2942] dark:bg-[#0B1526] border-b border-white/10 text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <UserPlus className="w-5 h-5 text-sky-300" />
                <h2 className="font-bold text-base">
                  {editingEmployee
                    ? isAr
                      ? 'تعديل بيانات الموظف'
                      : 'Edit Employee'
                    : isAr
                    ? 'تسجيل موظف جديد'
                    : 'Register New Employee'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    {isAr ? 'كود الموظف / البصمة *' : 'Employee / Fingerprint Code *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.employeeCode}
                    onChange={e =>
                      setFormState({ ...formState, employeeCode: e.target.value })
                    }
                    placeholder="مثال: 1001 أو EMP-1001"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0F2942] dark:focus:border-sky-400 outline-none font-mono font-bold tabular-nums transition-colors"
                  />
                  <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
                    {isAr
                      ? 'يُستخدم لربط شيتات البصمة والتقييم تلقائياً.'
                      : 'Used to automatically match uploaded sheets.'}
                  </p>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    {isAr ? 'القسم (يحدد قالب التقييم) *' : 'Department (Eval Template) *'}
                  </label>
                  <select
                    value={formState.department}
                    onChange={e =>
                      setFormState({
                        ...formState,
                        department: e.target.value as CandidateCategory,
                      })
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 focus:border-[#0F2942] dark:focus:border-sky-400 outline-none font-semibold transition-colors"
                  >
                    {CATEGORIES_CONFIG.map(cat => (
                      <option key={cat.id} value={cat.id}>
                        {isAr ? cat.titleAr : cat.titleEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    {isAr ? 'الاسم الكامل *' : 'Full Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.fullName}
                    onChange={e =>
                      setFormState({ ...formState, fullName: e.target.value })
                    }
                    placeholder="م. أحمد محمود عبد الله"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0F2942] dark:focus:border-sky-400 outline-none transition-colors"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    {isAr ? 'المسمى الوظيفي *' : 'Job Title *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.jobTitle}
                    onChange={e =>
                      setFormState({ ...formState, jobTitle: e.target.value })
                    }
                    placeholder="مهندس موقع مدني"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0F2942] dark:focus:border-sky-400 outline-none transition-colors"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    {isAr ? 'الموقع / المشروع' : 'Project Site'}
                  </label>
                  <input
                    type="text"
                    value={formState.projectSite}
                    onChange={e =>
                      setFormState({ ...formState, projectSite: e.target.value })
                    }
                    placeholder="مشروع العاصمة الإدارية"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0F2942] dark:focus:border-sky-400 outline-none transition-colors"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    {isAr ? 'تاريخ التعيين' : 'Hire Date'}
                  </label>
                  <input
                    type="date"
                    value={formState.hireDate}
                    onChange={e =>
                      setFormState({ ...formState, hireDate: e.target.value })
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 focus:border-[#0F2942] dark:focus:border-sky-400 outline-none tabular-nums transition-colors"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    {isAr ? 'رقم الهاتف' : 'Phone'}
                  </label>
                  <input
                    type="text"
                    value={formState.phone}
                    onChange={e => setFormState({ ...formState, phone: e.target.value })}
                    placeholder="010xxxxxxxx"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0F2942] dark:focus:border-sky-400 outline-none tabular-nums transition-colors"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    {isAr ? 'البريد الإلكتروني' : 'Email'}
                  </label>
                  <input
                    type="email"
                    value={formState.email}
                    onChange={e => setFormState({ ...formState, email: e.target.value })}
                    placeholder="employee@almasa.com"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0F2942] dark:focus:border-sky-400 outline-none transition-colors"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    {isAr ? 'الحالة الوظيفية' : 'Employment Status'}
                  </label>
                  <select
                    value={formState.status}
                    onChange={e =>
                      setFormState({
                        ...formState,
                        status: e.target.value as EmployeeStatus,
                      })
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 focus:border-[#0F2942] dark:focus:border-sky-400 outline-none font-semibold transition-colors"
                  >
                    {(Object.keys(STATUS_META) as EmployeeStatus[]).map(st => (
                      <option key={st} value={st}>
                        {isAr ? STATUS_META[st].labelAr : STATUS_META[st].labelEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    {isAr ? 'ملاحظات إدارية' : 'Notes'}
                  </label>
                  <textarea
                    rows={2}
                    value={formState.notes}
                    onChange={e => setFormState({ ...formState, notes: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 focus:border-[#0F2942] dark:focus:border-sky-400 outline-none transition-colors"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={savingForm}
                  className="flex items-center gap-2 px-5 py-2 rounded-xl bg-[#0F2942] dark:bg-sky-600 hover:bg-[#173B5E] dark:hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-bold shadow-sm transition-colors"
                >
                  {savingForm && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {editingEmployee
                      ? isAr
                        ? 'حفظ التعديلات'
                        : 'Save Changes'
                      : isAr
                      ? 'تسجيل الموظف'
                      : 'Register Employee'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Excel Import Modal */}
      {isImportModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="almasa-card rounded-2xl w-full max-w-3xl shadow-2xl overflow-hidden">
            <div className="bg-[#0F2942] dark:bg-[#0B1526] border-b border-white/10 text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <FileSpreadsheet className="w-5 h-5 text-sky-300" />
                <h2 className="font-bold text-base">
                  {isAr ? 'استيراد كشف الموظفين من Excel' : 'Bulk Import Employees from Excel'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsImportModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="bg-sky-50 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/30 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-sky-900 dark:text-sky-200">
                  <p className="font-bold">
                    {isAr
                      ? 'حمّل النموذج الجاهز لتسجيل عشرات الموظفين دفعة واحدة'
                      : 'Download the template to register employees in bulk'}
                  </p>
                  <p className="text-sky-700 dark:text-sky-300/80 mt-0.5">
                    {isAr
                      ? 'يدعم الأعمدة: كود الموظف، الاسم الكامل، القسم، المسمى الوظيفي، الموقع، الهاتف، البريد، تاريخ التعيين.'
                      : 'Supports: Code, Full Name, Department, Job Title, Site, Phone, Email, Hire Date.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={downloadEmployeeImportTemplate}
                  className="shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#131F35] hover:bg-sky-100 dark:hover:bg-sky-500/20 text-[#0F2942] dark:text-sky-300 border border-sky-300 dark:border-sky-500/30 text-xs font-bold shadow-xs transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>{isAr ? 'تحميل نموذج Excel' : 'Download Template'}</span>
                </button>
              </div>

              <div
                onClick={() => importFileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-[#0F2942] dark:hover:border-sky-400 rounded-2xl p-6 text-center cursor-pointer transition-colors bg-slate-50/70 dark:bg-[#0D1627]"
              >
                <input
                  ref={importFileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleImportFileChange}
                  className="hidden"
                />
                <Upload className="w-8 h-8 text-[#0F2942] dark:text-sky-400 mx-auto mb-2" />
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  {importFileName
                    ? importFileName
                    : isAr
                    ? 'اضغط لاختيار ملف Excel أو CSV لكشف الموظفين'
                    : 'Click to upload Excel / CSV roster'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {isAr
                    ? 'سيتم تجاهل أي كود موظف مسجل مسبقاً تلقائياً لمنع التكرار.'
                    : 'Duplicate codes are automatically skipped.'}
                </p>
              </div>

              {parsedImportRows.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                    {isAr
                      ? `معاينة: سيتم تسجيل ${parsedImportRows.length} موظف جديد:`
                      : `Preview: ${parsedImportRows.length} new employees ready:`}
                  </p>
                  <div className="max-h-56 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                    <table className="w-full text-xs text-start">
                      <thead className="bg-slate-50 dark:bg-[#0D1627] sticky top-0 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                        <tr>
                          <th className="p-2.5 text-start font-bold">{isAr ? 'الكود' : 'Code'}</th>
                          <th className="p-2.5 text-start font-bold">{isAr ? 'الاسم' : 'Name'}</th>
                          <th className="p-2.5 text-start font-bold">{isAr ? 'القسم' : 'Dept'}</th>
                          <th className="p-2.5 text-start font-bold">{isAr ? 'المسمى' : 'Title'}</th>
                          <th className="p-2.5 text-start font-bold">{isAr ? 'الموقع' : 'Site'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-slate-700 dark:text-slate-200">
                        {parsedImportRows.map(row => (
                          <tr key={row.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                            <td className="p-2.5 font-mono font-bold text-[#0F2942] dark:text-sky-300 tabular-nums">
                              {row.employeeCode}
                            </td>
                            <td className="p-2.5 font-semibold text-slate-900 dark:text-slate-100">{row.fullName}</td>
                            <td className="p-2.5">{getCategoryTitle(row.department, isAr ? 'ar' : 'en')}</td>
                            <td className="p-2.5">{row.jobTitle}</td>
                            <td className="p-2.5 text-slate-500 dark:text-slate-400">{row.projectSite || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsImportModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={parsedImportRows.length === 0 || importingBulk}
                  onClick={handleConfirmBulkImport}
                  className="flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold tabular-nums shadow-sm transition-colors"
                >
                  {importingBulk && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {isAr
                      ? `اعتماد وتسجيل (${parsedImportRows.length})`
                      : `Confirm Import (${parsedImportRows.length})`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Convert Hired Candidates Modal */}
      {isHiredModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="almasa-card rounded-2xl w-full max-w-3xl shadow-2xl overflow-hidden">
            <div className="bg-[#0F2942] dark:bg-[#0B1526] border-b border-white/10 text-white px-5 py-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <UserCheck className="w-5 h-5 text-sky-300" />
                <h2 className="font-bold text-base">
                  {isAr
                    ? 'ترحيل المرشحين المُعيَّنين (Hired) إلى سجل الموظفين'
                    : 'Convert Hired Candidates to Employees'}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                {hiredCandidatesReady.length > 1 && (
                  <button
                    type="button"
                    disabled={convertingAllHired}
                    onClick={handleConvertAllHired}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-white text-xs font-bold tabular-nums transition-colors"
                  >
                    {convertingAllHired && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>
                      {isAr
                        ? `ترحيل الكل (${hiredCandidatesReady.length})`
                        : `Convert All (${hiredCandidatesReady.length})`}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsHiredModalOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-5 max-h-[70vh] overflow-y-auto space-y-3">
              {hiredCandidatesReady.length === 0 ? (
                <p className="text-center text-sm text-slate-500 dark:text-slate-400 py-8">
                  {isAr
                    ? 'تم ترحيل جميع المرشحين المُعيَّنين بالفعل!'
                    : 'All hired candidates have been converted!'}
                </p>
              ) : (
                hiredCandidatesReady.map(cand => {
                  const dept = cand.category || detectCandidateCategory(cand);
                  const ov = convertOverrides[cand.id] || {
                    employeeCode: `EMP-${employees.length + 1001}`,
                    projectSite: cand.currentLocation || 'المقر الرئيسي',
                    hireDate: new Date().toISOString().slice(0, 10),
                  };

                  return (
                    <div
                      key={cand.id}
                      className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-slate-50/70 dark:bg-[#0D1627] space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="font-bold text-sm text-[#0F2942] dark:text-white">
                            {isAr ? formatArabicCandidateName(cand) : cand.fullName}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {cand.appliedJobTitle || cand.currentJobTitle || 'مرشح معين'} •{' '}
                            {getCategoryTitle(dept, isAr ? 'ar' : 'en')}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={convertingId === cand.id}
                          onClick={() => handleConvertCandidate(cand)}
                          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold shadow-xs transition-colors"
                        >
                          {convertingId === cand.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <UserCheck className="w-3.5 h-3.5" />
                          )}
                          <span>{isAr ? 'ترحيل كموظف الآن' : 'Convert Now'}</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                            {isAr ? 'كود البصمة' : 'Fingerprint Code'}
                          </label>
                          <input
                            type="text"
                            value={ov.employeeCode}
                            onChange={e =>
                              setConvertOverrides(prev => ({
                                ...prev,
                                [cand.id]: { ...ov, employeeCode: e.target.value },
                              }))
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 focus:border-[#0F2942] dark:focus:border-sky-400 outline-none font-mono font-bold tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                            {isAr ? 'الموقع / المشروع' : 'Project Site'}
                          </label>
                          <input
                            type="text"
                            value={ov.projectSite}
                            onChange={e =>
                              setConvertOverrides(prev => ({
                                ...prev,
                                [cand.id]: { ...ov, projectSite: e.target.value },
                              }))
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 focus:border-[#0F2942] dark:focus:border-sky-400 outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                            {isAr ? 'تاريخ التعيين' : 'Hire Date'}
                          </label>
                          <input
                            type="date"
                            value={ov.hireDate}
                            onChange={e =>
                              setConvertOverrides(prev => ({
                                ...prev,
                                [cand.id]: { ...ov, hireDate: e.target.value },
                              }))
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 focus:border-[#0F2942] dark:focus:border-sky-400 outline-none tabular-nums"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Employee Evaluation History Modal */}
      {profileEmployee && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="almasa-card rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="bg-[#0F2942] dark:bg-[#0B1526] border-b border-white/10 text-white p-5 flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-xs px-2 py-0.5 rounded bg-white/15 text-sky-300 font-bold tabular-nums">
                    {profileEmployee.employeeCode}
                  </span>
                  <h2 className="text-lg font-extrabold">
                    {isAr
                      ? profileEmployee.fullNameArabic || profileEmployee.fullName
                      : profileEmployee.fullName}
                  </h2>
                </div>
                <p className="text-xs text-slate-300 mt-1">
                  {profileEmployee.jobTitle} •{' '}
                  {getCategoryTitle(profileEmployee.department, isAr ? 'ar' : 'en')}
                  {profileEmployee.projectSite ? ` • ${profileEmployee.projectSite}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProfileEmployee(null)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Contact & Summary Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-slate-50 dark:bg-[#0D1627] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {isAr ? 'المتوسط العام للتقييمات' : 'Average Evaluation Score'}
                  </span>
                  <p className="text-xl font-extrabold text-[#0F2942] dark:text-white mt-1 tabular-nums">
                    {profileAverageScore !== null ? `${profileAverageScore}%` : '—'}
                  </p>
                </div>
                <div className="bg-slate-50 dark:bg-[#0D1627] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {isAr ? 'عدد الأشهر المُقيَّمة' : 'Evaluated Months'}
                  </span>
                  <p className="text-xl font-extrabold text-sky-700 dark:text-sky-400 mt-1 tabular-nums">
                    {profileEvaluations.length}
                  </p>
                </div>
                <div className="bg-slate-50 dark:bg-[#0D1627] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  {profileEmployee.phone && (
                    <div className="flex items-center gap-1.5 tabular-nums">
                      <Phone className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                      <span>{profileEmployee.phone}</span>
                    </div>
                  )}
                  {profileEmployee.email && (
                    <div className="flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                      <span className="truncate">{profileEmployee.email}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                    <span>{profileEmployee.projectSite || '—'}</span>
                  </div>
                </div>
              </div>

              {profileEvaluations.length === 0 ? (
                <div className="bg-slate-50 dark:bg-[#0D1627] border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-8 text-center">
                  <BarChart3 className="w-8 h-8 text-slate-400 dark:text-slate-500 mx-auto mb-2" />
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    {isAr
                      ? 'لم تُسجَّل أي تقييمات شهرية لهذا الموظف بعد'
                      : 'No monthly evaluations recorded yet'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {isAr
                      ? 'يمكنك رفع شيتات التقييم الشهرية أو إدخال التقييم يدوياً من شاشة "تقييم الأداء الشهري".'
                      : 'Upload monthly sheets or enter scores in Monthly Evaluations.'}
                  </p>
                  {onNavigateToEvaluations && (
                    <button
                      type="button"
                      onClick={() => {
                        const emp = profileEmployee;
                        setProfileEmployee(null);
                        onNavigateToEvaluations(emp);
                      }}
                      className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F2942] dark:bg-sky-600 text-white text-xs font-bold hover:bg-[#173B5E] dark:hover:bg-sky-500 transition-colors"
                    >
                      <span>{isAr ? 'الانتقال لتقييم الأداء الشهري' : 'Go to Evaluations'}</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Month pills selector */}
                  <div className="flex flex-wrap gap-2">
                    {profileEvaluations.map(ev => {
                      const isSel = activeProfileEval?.id === ev.id;
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => setSelectedProfileEvalId(ev.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors flex items-center gap-2 ${
                            isSel
                              ? 'bg-[#0F2942] dark:bg-sky-600 text-white border-[#0F2942] dark:border-sky-500'
                              : 'bg-white dark:bg-[#131F35] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          <span>{formatArabicMonthLabel(ev.month)}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] tabular-nums ${
                              isSel
                                ? 'bg-white/20 text-sky-200'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {ev.totalScore}%
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Selected Month Breakdown */}
                  {activeProfileEval && (
                    <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-4 bg-white dark:bg-[#0F172A]/60">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                        <div>
                          <h3 className="font-extrabold text-sm text-[#0F2942] dark:text-white">
                            {isAr
                              ? `تفاصيل تقييم ${formatArabicMonthLabel(activeProfileEval.month)}`
                              : `Breakdown for ${activeProfileEval.month}`}
                          </h3>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                            {isAr
                              ? `نسبة اكتمال البنود المرفوعة: ${activeProfileEval.evaluatedWeightPercent}% من 100%`
                              : `Uploaded criteria weight: ${activeProfileEval.evaluatedWeightPercent}% of 100%`}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-3 py-1 rounded-xl text-sm font-extrabold border tabular-nums ${getEvaluationGradeBadgeClass(
                              activeProfileEval.totalScore
                            )}`}
                          >
                            {activeProfileEval.totalScore}% — {activeProfileEval.gradeAr}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        {Object.values(activeProfileEval.criteriaScores || {}).map(entry => (
                          <div
                            key={entry.criterionId}
                            className="bg-slate-50 dark:bg-[#0D1627] rounded-xl p-3 border border-slate-200/70 dark:border-slate-800"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="font-bold text-slate-800 dark:text-slate-100">
                                {entry.criterionNameAr}{' '}
                                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                                  ({isAr ? `الوزن ${entry.weight}%` : `Weight ${entry.weight}%`})
                                </span>
                              </div>
                              <div className="flex items-center gap-2 tabular-nums">
                                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {isAr ? `القيمة المدخلة: ${entry.rawValue}` : `Raw: ${entry.rawValue}`}
                                </span>
                                <span className="font-extrabold text-[#0F2942] dark:text-sky-300">
                                  {entry.score}%
                                </span>
                              </div>
                            </div>
                            <div className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden mt-2">
                              <div
                                className="h-full bg-[#0F2942] dark:bg-sky-500 rounded-full"
                                style={{ width: `${Math.min(100, Math.max(0, entry.score))}%` }}
                              />
                            </div>
                            {entry.sourceFileName && (
                              <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1.5">
                                {isAr ? 'مصدر البيانات: ' : 'Source: '}
                                {entry.sourceFileName}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="almasa-card rounded-2xl w-full max-w-md shadow-2xl p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 border border-rose-200/70 dark:border-rose-500/30">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                  {isAr ? 'تأكيد حذف الموظف' : 'Confirm Employee Deletion'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                  {isAr
                    ? `هل أنت متأكد من حذف الموظف "${deleteTarget.fullNameArabic || deleteTarget.fullName}" (كود ${deleteTarget.employeeCode}) من سجل الموظفين؟`
                    : `Are you sure you want to delete "${deleteTarget.fullName}" (${deleteTarget.employeeCode})?`}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold shadow-sm transition-colors"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isAr ? 'نعم، حذف نهائي' : 'Yes, Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
