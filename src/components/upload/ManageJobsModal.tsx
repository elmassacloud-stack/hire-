import React, { useState, useMemo } from 'react';
import {
  Briefcase,
  Plus,
  X,
  Pencil,
  Trash2,
  Check,
  Loader2,
  AlertCircle,
  MapPin,
  CheckCircle2,
  FolderKanban,
} from 'lucide-react';
import { CandidateCategory, JobVacancy } from '../../types';
import { CATEGORIES_CONFIG } from '../../utils/categoryClassifier';
import { useRecruitment } from '../../context/RecruitmentContext';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';

interface ManageJobsModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedVacancyId: string | null;
  onSelectVacancy: (vacancy: JobVacancy | null) => void;
}

export const ManageJobsModal: React.FC<ManageJobsModalProps> = ({
  isOpen,
  onClose,
  selectedVacancyId,
  onSelectVacancy,
}) => {
  const { language } = useLanguage();
  const isAr = language === 'ar';
  const { vacancies, candidates, saveVacancy, deleteVacancy } = useRecruitment();
  const { canEditCandidates, isAdmin, currentUser } = useAuth();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [jobTitle, setJobTitle] = useState('');
  const [departmentCat, setDepartmentCat] = useState<CandidateCategory>('technical_office');
  const [jobLocation, setJobLocation] = useState(isAr ? 'مصر' : 'Egypt');
  const [description, setDescription] = useState('');
  const [vacancyStatus, setVacancyStatus] = useState<'active' | 'paused' | 'closed'>('active');
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const vacancyCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of candidates) {
      if (c.appliedJobId) {
        map.set(c.appliedJobId, (map.get(c.appliedJobId) || 0) + 1);
      }
    }
    return map;
  }, [candidates]);

  if (!isOpen) return null;

  const resetForm = () => {
    setEditingId(null);
    setJobTitle('');
    setDepartmentCat('technical_office');
    setJobLocation(isAr ? 'مصر' : 'Egypt');
    setDescription('');
    setVacancyStatus('active');
    setErrorMsg(null);
  };

  const resolveCategoryFromDept = (deptText: string): CandidateCategory => {
    const normalized = (deptText || '').trim().toLowerCase();
    const matched = CATEGORIES_CONFIG.find(
      c =>
        c.id.toLowerCase() === normalized ||
        c.titleAr.trim().toLowerCase() === normalized ||
        c.titleEn.trim().toLowerCase() === normalized
    );
    return matched ? matched.id : 'other';
  };

  const startEdit = (vac: JobVacancy) => {
    setEditingId(vac.id);
    setJobTitle(vac.jobTitle);
    setDepartmentCat(resolveCategoryFromDept(vac.department));
    setJobLocation(vac.jobLocation || (isAr ? 'مصر' : 'Egypt'));
    setDescription(vac.jobDescription || '');
    setVacancyStatus(vac.vacancyStatus);
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const trimmedTitle = jobTitle.trim();
    if (!trimmedTitle) {
      setErrorMsg(isAr ? 'يرجى إدخال المسمى الوظيفي.' : 'Please enter a job title.');
      return;
    }
    if (trimmedTitle.length > 150) {
      setErrorMsg(
        isAr
          ? 'المسمى الوظيفي يجب ألا يتجاوز 150 حرفاً.'
          : 'Job title must not exceed 150 characters.'
      );
      return;
    }

    const catMeta = CATEGORIES_CONFIG.find(c => c.id === departmentCat);
    const deptLabel = (catMeta ? catMeta.titleAr.trim() : departmentCat).slice(0, 100);
    const nowIso = new Date().toISOString();
    const existing = editingId ? vacancies.find(v => v.id === editingId) : null;
    const jobId = existing ? existing.jobId || existing.id : `vac_${Date.now()}`;

    const payload: JobVacancy = {
      id: jobId,
      jobId,
      jobTitle: trimmedTitle,
      department: deptLabel,
      jobDescription: description.trim().slice(0, 5000),
      minimumExperience: existing?.minimumExperience ?? 0,
      maximumExperience: existing?.maximumExperience ?? 15,
      requiredQualifications: existing?.requiredQualifications ?? [],
      requiredSkills: existing?.requiredSkills ?? [],
      preferredSkills: existing?.preferredSkills ?? [],
      requiredCertifications: existing?.requiredCertifications ?? [],
      jobLocation: jobLocation.trim().slice(0, 120) || (isAr ? 'مصر' : 'Egypt'),
      employmentType: existing?.employmentType ?? 'Full-time',
      vacancyStatus,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: existing ? nowIso : nowIso,
      createdBy: existing?.createdBy || currentUser?.email || 'hr_staff',
      isDemo: existing?.isDemo || false,
    };

    setIsSaving(true);
    try {
      await saveVacancy(payload);
      if (!existing && payload.vacancyStatus === 'active') {
        onSelectVacancy(payload);
      }
      setSuccessMsg(
        existing
          ? isAr
            ? `تم تحديث وظيفة «${payload.jobTitle}» بنجاح.`
            : `Updated "${payload.jobTitle}" successfully.`
          : isAr
          ? `تمت إضافة وظيفة «${payload.jobTitle}» وتحديدها لتوجيه السير الذاتية.`
          : `Added "${payload.jobTitle}" and selected it for CV routing.`
      );
      resetForm();
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          (isAr
            ? 'تعذر حفظ الوظيفة في قاعدة البيانات. يرجى المحاولة مجدداً.'
            : 'Failed to save job vacancy. Please try again.')
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (vac: JobVacancy) => {
    setDeletingId(vac.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await deleteVacancy(vac.id);
      if (selectedVacancyId === vac.id) {
        onSelectVacancy(null);
      }
      if (editingId === vac.id) {
        resetForm();
      }
      setConfirmDeleteId(null);
      setSuccessMsg(
        isAr
          ? `تم حذف وظيفة «${vac.jobTitle}».`
          : `Deleted "${vac.jobTitle}".`
      );
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          (isAr ? 'تعذر حذف الوظيفة (متاح لحساب Admin فقط).' : 'Failed to delete job (Admin only).')
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl bg-white dark:bg-[#0F182A] border border-slate-200 dark:border-slate-700/90 shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-[#0B1526]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#0F2942]/10 dark:bg-sky-500/15 text-[#0F2942] dark:text-sky-400 flex items-center justify-center shrink-0">
              <Briefcase className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-[#0F2942] dark:text-white truncate">
                {isAr ? 'إدارة الوظائف والأدوار' : 'Manage Jobs & Roles'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {isAr
                  ? 'أضف وظائف جديدة لتوجيه السير الذاتية إليها وظهورها في الوظائف الشاغرة'
                  : 'Add custom jobs for CV routing and vacancy matching'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
            aria-label={isAr ? 'إغلاق' : 'Close'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-200 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-200 font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Add / Edit Job Form */}
          {canEditCandidates && (
            <form
              onSubmit={e => void handleSubmit(e)}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#131F35]/70 p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold text-[#0F2942] dark:text-sky-300 flex items-center gap-1.5">
                  {editingId ? <Pencil className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                  <span>
                    {editingId
                      ? isAr
                        ? 'تعديل بيانات الوظيفة'
                        : 'Edit Job'
                      : isAr
                      ? 'إضافة وظيفة جديدة'
                      : 'Add New Job'}
                  </span>
                </h3>
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    {isAr ? 'إلغاء التعديل' : 'Cancel Edit'}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    {isAr ? 'المسمى الوظيفي *' : 'Job Title *'}
                  </label>
                  <input
                    type="text"
                    value={jobTitle}
                    onChange={e => setJobTitle(e.target.value)}
                    maxLength={150}
                    placeholder={
                      isAr
                        ? 'مثال: مهندس ميكانيكا MEP، محاسب تكاليف، مهندس جودة QA/QC...'
                        : 'e.g. MEP Engineer, Cost Accountant, QA/QC Engineer...'
                    }
                    className="w-full px-3 py-2 rounded-xl text-xs sm:text-sm bg-white dark:bg-[#0D1627] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    {isAr ? 'القسم التابع له' : 'Parent Department'}
                  </label>
                  <select
                    value={departmentCat}
                    onChange={e => setDepartmentCat(e.target.value as CandidateCategory)}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#0D1627] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                  >
                    {CATEGORIES_CONFIG.map(cat => (
                      <option key={cat.id} value={cat.id}>
                        {isAr ? cat.titleAr.trim() : cat.titleEn.trim()}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    {isAr ? 'الموقع / المدينة' : 'Location'}
                  </label>
                  <input
                    type="text"
                    value={jobLocation}
                    onChange={e => setJobLocation(e.target.value)}
                    maxLength={120}
                    placeholder={isAr ? 'مثال: القاهرة / الرياض' : 'e.g. Cairo / Riyadh'}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#0D1627] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                  />
                </div>

                {editingId && (
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      {isAr ? 'الحالة' : 'Status'}
                    </label>
                    <select
                      value={vacancyStatus}
                      onChange={e =>
                        setVacancyStatus(e.target.value as 'active' | 'paused' | 'closed')
                      }
                      className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#0D1627] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                    >
                      <option value="active">{isAr ? 'متاحة (نشطة)' : 'Active'}</option>
                      <option value="paused">{isAr ? 'مؤقتة' : 'Paused'}</option>
                      <option value="closed">{isAr ? 'مغلقة' : 'Closed'}</option>
                    </select>
                  </div>
                )}

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    {isAr ? 'وصف مختصر أو متطلبات (اختياري)' : 'Short Description (Optional)'}
                  </label>
                  <textarea
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                    rows={2}
                    maxLength={5000}
                    placeholder={
                      isAr
                        ? 'اكتب أهم المهارات أو المهام لمساعدة الذكاء الاصطناعي أثناء استخراج ومطابقة السير الذاتية...'
                        : 'Key responsibilities or skills to guide CV extraction & matching...'
                    }
                    className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#0D1627] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40 resize-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0F2942] dark:bg-sky-600 hover:bg-[#173B5E] dark:hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-bold shadow-xs transition-colors"
                >
                  {isSaving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : editingId ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {editingId
                      ? isAr
                        ? 'حفظ التعديلات'
                        : 'Save Changes'
                      : isAr
                      ? 'إضافة الوظيفة'
                      : 'Add Job'}
                  </span>
                </button>
              </div>
            </form>
          )}

          {/* Existing Custom Jobs List */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <FolderKanban className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <span>
                  {isAr
                    ? `الوظائف المضافة (${vacancies.length})`
                    : `Added Jobs (${vacancies.length})`}
                </span>
              </h3>
            </div>

            {vacancies.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'لا توجد وظائف مضافة بعد. أضف وظيفة جديدة من النموذج بالأعلى لتظهر فوراً في مركز رفع السير الذاتية.'
                  : 'No custom jobs added yet. Use the form above to add one.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1627]/60 overflow-hidden">
                {vacancies.map(vac => {
                  const isSelected = selectedVacancyId === vac.id;
                  const candCount = vacancyCounts.get(vac.id) || 0;
                  const statusLabel =
                    vac.vacancyStatus === 'active'
                      ? isAr
                        ? 'نشطة'
                        : 'Active'
                      : vac.vacancyStatus === 'paused'
                      ? isAr
                        ? 'مؤقتة'
                        : 'Paused'
                      : isAr
                      ? 'مغلقة'
                      : 'Closed';

                  return (
                    <div
                      key={vac.id}
                      className={`p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                        isSelected
                          ? 'bg-sky-50/80 dark:bg-sky-500/10'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                            {vac.jobTitle}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                              vac.vacancyStatus === 'active'
                                ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                : vac.vacancyStatus === 'paused'
                                ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {statusLabel}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          <span>{vac.department}</span>
                          {vac.jobLocation && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3 h-3" />
                                {vac.jobLocation}
                              </span>
                            </>
                          )}
                          {candCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                {isAr ? `${candCount} مرشح` : `${candCount} candidates`}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectVacancy(vac);
                            onClose();
                          }}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                            isSelected
                              ? 'bg-sky-600 text-white'
                              : 'bg-[#0F2942]/10 dark:bg-sky-500/15 text-[#0F2942] dark:text-sky-300 hover:bg-[#0F2942]/20 dark:hover:bg-sky-500/25'
                          }`}
                        >
                          {isSelected
                            ? isAr
                              ? 'محددة'
                              : 'Selected'
                            : isAr
                            ? 'تحديد'
                            : 'Select'}
                        </button>

                        {canEditCandidates && (
                          <button
                            type="button"
                            onClick={() => startEdit(vac)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-sky-700 dark:hover:text-sky-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            title={isAr ? 'تعديل' : 'Edit'}
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}

                        {isAdmin &&
                          (confirmDeleteId === vac.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={deletingId === vac.id}
                                onClick={() => void handleDelete(vac)}
                                className="px-2 py-1 rounded-lg text-[11px] font-bold bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-60"
                              >
                                {deletingId === vac.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : isAr ? (
                                  'تأكيد'
                                ) : (
                                  'Confirm'
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                              >
                                {isAr ? 'إلغاء' : 'No'}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(vac.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-colors"
                              title={isAr ? 'حذف الوظيفة' : 'Delete Job'}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
