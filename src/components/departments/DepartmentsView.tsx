import React, { useState, useMemo } from 'react';
import {
  FolderTree,
  Plus,
  Trash2,
  Pencil,
  Check,
  X,
  RotateCcw,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Layers,
} from 'lucide-react';
import { useDepartments, makeSafeSubId, MergedDepartment } from '../../context/DepartmentsContext';
import { useRecruitment } from '../../context/RecruitmentContext';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { SubDepartmentItem } from '../../types';

export const DepartmentsView: React.FC = () => {
  const { language } = useLanguage();
  const isAr = language === 'ar';
  const {
    allDepartments,
    loadingDepartments,
    saveCustomDepartment,
    saveSubDepartmentsForDepartment,
    deleteOrResetDepartment,
  } = useDepartments();
  const { candidates } = useRecruitment();
  const { canEditCandidates, isAdmin } = useAuth();

  // New Main Department Form State
  const [newTitleAr, setNewTitleAr] = useState('');
  const [newTitleEn, setNewTitleEn] = useState('');
  const [newSubsDraft, setNewSubsDraft] = useState('');
  const [isAddingDept, setIsAddingDept] = useState(false);

  // Per-department inline sub-department input
  const [subInputs, setSubInputs] = useState<Record<string, string>>({});
  const [busyDeptId, setBusyDeptId] = useState<string | null>(null);

  // Editing custom main department title
  const [editingDeptId, setEditingDeptId] = useState<string | null>(null);
  const [editTitleAr, setEditTitleAr] = useState('');
  const [editTitleEn, setEditTitleEn] = useState('');
  const [confirmDeleteDeptId, setConfirmDeleteDeptId] = useState<string | null>(null);

  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const candidateCountByDept = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of candidates) {
      const key = c.category || c.department || 'other';
      map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  }, [candidates]);

  const handleCreateMainDept = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);

    const trimmedAr = newTitleAr.trim();
    if (!trimmedAr) {
      setNotice({
        type: 'error',
        text: isAr ? 'يرجى إدخال اسم القسم الرئيسي.' : 'Please enter the main department name.',
      });
      return;
    }

    const parsedSubs: SubDepartmentItem[] = newSubsDraft
      .split(/[,،\n]+/)
      .map(s => s.trim())
      .filter(Boolean)
      .slice(0, 40)
      .map(name => ({
        id: makeSafeSubId(name),
        titleAr: name.slice(0, 100),
        titleEn: '',
      }));

    setIsAddingDept(true);
    try {
      await saveCustomDepartment({
        titleAr: trimmedAr,
        titleEn: newTitleEn.trim() || trimmedAr,
        subDepartments: parsedSubs,
      });
      setNewTitleAr('');
      setNewTitleEn('');
      setNewSubsDraft('');
      setNotice({
        type: 'success',
        text: isAr
          ? `تمت إضافة قسم «${trimmedAr}» بنجاح وسيظهر فوراً في مركز رفع السير الذاتية.`
          : `Added "${trimmedAr}" — it now appears in the CV Upload Center.`,
      });
    } catch (err: any) {
      setNotice({
        type: 'error',
        text:
          err?.message ||
          (isAr ? 'تعذر حفظ القسم الجديد.' : 'Failed to save the new department.'),
      });
    } finally {
      setIsAddingDept(false);
    }
  };

  const handleAddSubDepartment = async (dept: MergedDepartment) => {
    const raw = (subInputs[dept.id] || '').trim();
    if (!raw) return;
    setNotice(null);

    if (dept.subDepartments.length >= 40) {
      setNotice({
        type: 'error',
        text: isAr
          ? 'تم الوصول للحد الأقصى للتخصصات الفرعية لهذا القسم (40).'
          : 'Maximum sub-departments per department reached (40).',
      });
      return;
    }

    const exists = dept.subDepartments.some(
      s => s.titleAr.trim().toLowerCase() === raw.toLowerCase()
    );
    if (exists) {
      setNotice({
        type: 'error',
        text: isAr
          ? `التخصص الفرعي «${raw}» موجود بالفعل تحت «${dept.titleAr}».`
          : `"${raw}" already exists under "${dept.titleEn}".`,
      });
      return;
    }

    const nextSubs: SubDepartmentItem[] = [
      ...dept.subDepartments,
      { id: makeSafeSubId(raw), titleAr: raw.slice(0, 100), titleEn: '' },
    ];

    setBusyDeptId(dept.id);
    try {
      await saveSubDepartmentsForDepartment(dept.id, nextSubs);
      setSubInputs(prev => ({ ...prev, [dept.id]: '' }));
      setNotice({
        type: 'success',
        text: isAr
          ? `تمت إضافة التخصص «${raw}» تحت قسم «${dept.titleAr}».`
          : `Added "${raw}" under "${dept.titleEn}".`,
      });
    } catch (err: any) {
      setNotice({
        type: 'error',
        text: err?.message || (isAr ? 'تعذر إضافة التخصص الفرعي.' : 'Failed to add sub-department.'),
      });
    } finally {
      setBusyDeptId(null);
    }
  };

  const handleRemoveSubDepartment = async (dept: MergedDepartment, subId: string) => {
    setNotice(null);
    const nextSubs = dept.subDepartments.filter(s => s.id !== subId);
    setBusyDeptId(dept.id);
    try {
      await saveSubDepartmentsForDepartment(dept.id, nextSubs);
    } catch (err: any) {
      setNotice({
        type: 'error',
        text: err?.message || (isAr ? 'تعذر حذف التخصص الفرعي.' : 'Failed to remove sub-department.'),
      });
    } finally {
      setBusyDeptId(null);
    }
  };

  const startEditDept = (dept: MergedDepartment) => {
    setEditingDeptId(dept.id);
    setEditTitleAr(dept.titleAr);
    setEditTitleEn(dept.titleEn);
    setNotice(null);
  };

  const handleSaveDeptEdit = async (dept: MergedDepartment) => {
    const trimmedAr = editTitleAr.trim();
    if (!trimmedAr) return;
    setBusyDeptId(dept.id);
    setNotice(null);
    try {
      await saveCustomDepartment({
        deptId: dept.id,
        titleAr: trimmedAr,
        titleEn: editTitleEn.trim() || trimmedAr,
        descriptionAr: dept.descriptionAr,
        subDepartments: dept.subDepartments,
      });
      setEditingDeptId(null);
      setNotice({
        type: 'success',
        text: isAr ? `تم تحديث اسم القسم إلى «${trimmedAr}».` : `Updated department to "${trimmedAr}".`,
      });
    } catch (err: any) {
      setNotice({
        type: 'error',
        text: err?.message || (isAr ? 'تعذر تعديل اسم القسم.' : 'Failed to update department.'),
      });
    } finally {
      setBusyDeptId(null);
    }
  };

  const handleDeleteOrReset = async (dept: MergedDepartment) => {
    setBusyDeptId(dept.id);
    setNotice(null);
    try {
      await deleteOrResetDepartment(dept.id);
      setConfirmDeleteDeptId(null);
      setNotice({
        type: 'success',
        text: dept.isBuiltIn
          ? isAr
            ? `تمت استعادة الإعدادات الافتراضية لقسم «${dept.titleAr}».`
            : `Reset "${dept.titleEn}" to defaults.`
          : isAr
          ? `تم حذف قسم «${dept.titleAr}».`
          : `Deleted "${dept.titleAr}".`,
      });
    } catch (err: any) {
      setNotice({
        type: 'error',
        text:
          err?.message ||
          (isAr
            ? 'تعذر التنفيذ (متاح لحساب الأدمن فقط).'
            : 'Operation failed (Admin only).'),
      });
    } finally {
      setBusyDeptId(null);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header Banner */}
      <div className="almasa-card rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-[#0F2942]/10 dark:bg-sky-500/15 text-[#0F2942] dark:text-sky-400 flex items-center justify-center shrink-0">
            <FolderTree className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F2942] dark:text-white tracking-tight">
              {isAr ? 'الأقسام والتخصصات الفرعية' : 'Departments & Specializations'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              {isAr
                ? 'أضف أقساماً رئيسية جديدة أو أضف تخصصات فرعية تحت أي قسم لتظهر تلقائياً في مركز رفع السير الذاتية.'
                : 'Add new main departments or sub-specializations under any department; changes appear automatically in CV Upload Center.'}
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#0D1627] border border-slate-200 dark:border-slate-800 text-xs font-bold text-[#0F2942] dark:text-sky-300 self-start md:self-center tabular-nums shrink-0">
          <Layers className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          <span>
            {isAr
              ? `${allDepartments.length} قسم رئيسي`
              : `${allDepartments.length} Departments`}
          </span>
        </div>
      </div>

      {/* Inline Feedback Notice */}
      {notice && (
        <div
          className={`rounded-2xl p-3.5 border flex items-center justify-between gap-3 text-xs sm:text-sm font-medium ${
            notice.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="p-1 rounded-lg opacity-70 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Add New Main Department Card */}
      {canEditCandidates && (
        <form
          onSubmit={e => void handleCreateMainDept(e)}
          className="almasa-card rounded-2xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <Plus className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <h2 className="text-sm sm:text-base font-extrabold text-[#0F2942] dark:text-white">
              {isAr ? 'إضافة قسم رئيسي جديد' : 'Add New Main Department'}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                {isAr ? 'اسم القسم بالعربية *' : 'Arabic Name *'}
              </label>
              <input
                type="text"
                value={newTitleAr}
                onChange={e => setNewTitleAr(e.target.value)}
                maxLength={100}
                placeholder={isAr ? 'مثال: مهندس جودة QA/QC، مشتريات...' : 'e.g. QA/QC Engineer, Procurement...'}
                className="w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm bg-slate-50 dark:bg-[#0D1627] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                {isAr ? 'الاسم بالإنجليزية (اختياري)' : 'English Name (Optional)'}
              </label>
              <input
                type="text"
                value={newTitleEn}
                onChange={e => setNewTitleEn(e.target.value)}
                maxLength={100}
                placeholder="e.g. QA/QC Engineer"
                className="w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm bg-slate-50 dark:bg-[#0D1627] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                {isAr
                  ? 'أقسام فرعية أولية (مفصولة بفاصلة - اختياري)'
                  : 'Initial Sub-Departments (comma separated)'}
              </label>
              <input
                type="text"
                value={newSubsDraft}
                onChange={e => setNewSubsDraft(e.target.value)}
                placeholder={isAr ? 'مثال: مدني، معماري، كهرباء' : 'e.g. Civil, Architectural, Electrical'}
                className="w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm bg-slate-50 dark:bg-[#0D1627] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isAddingDept}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F2942] dark:bg-sky-600 hover:bg-[#173B5E] dark:hover:bg-sky-500 disabled:opacity-60 text-white text-xs sm:text-sm font-bold shadow-xs transition-colors"
            >
              {isAddingDept ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4 text-[#8CCCF0] dark:text-white" />
              )}
              <span>{isAr ? 'إضافة القسم الرئيسي' : 'Add Main Department'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Departments & Sub-Departments Management Grid */}
      {loadingDepartments ? (
        <div className="almasa-card rounded-2xl p-10 flex items-center justify-center gap-2 text-sm text-slate-500 dark:text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin text-sky-500" />
          <span>{isAr ? 'جارٍ تحميل الأقسام...' : 'Loading departments...'}</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {allDepartments.map(dept => {
            const isBusy = busyDeptId === dept.id;
            const isEditing = editingDeptId === dept.id;
            const candCount = candidateCountByDept.get(dept.id) || 0;

            return (
              <div
                key={dept.id}
                className="almasa-card rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  {/* Department Card Header */}
                  <div className="flex items-start justify-between gap-3">
                    {isEditing ? (
                      <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={editTitleAr}
                          onChange={e => setEditTitleAr(e.target.value)}
                          maxLength={100}
                          className="px-2.5 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-[#0D1627] border border-sky-400 text-slate-900 dark:text-white focus:outline-none"
                          placeholder={isAr ? 'الاسم بالعربية' : 'Arabic name'}
                        />
                        <input
                          type="text"
                          value={editTitleEn}
                          onChange={e => setEditTitleEn(e.target.value)}
                          maxLength={100}
                          className="px-2.5 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-[#0D1627] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none"
                          placeholder={isAr ? 'الاسم بالإنجليزية' : 'English name'}
                        />
                      </div>
                    ) : (
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm sm:text-base font-extrabold text-[#0F2942] dark:text-white truncate">
                            {dept.titleAr}
                          </h3>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                              dept.isBuiltIn
                                ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                                : 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-200/70 dark:border-sky-500/30'
                            }`}
                          >
                            {dept.isBuiltIn
                              ? isAr
                                ? 'أساسي'
                                : 'Built-in'
                              : isAr
                              ? 'مضاف'
                              : 'Custom'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 flex items-center gap-2 tabular-nums">
                          <span className="truncate">{dept.titleEn}</span>
                          {candCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>
                                {isAr ? `${candCount} مرشح` : `${candCount} candidates`}
                              </span>
                            </>
                          )}
                        </p>
                      </div>
                    )}

                    {/* Header Actions */}
                    <div className="flex items-center gap-1 shrink-0">
                      {isEditing ? (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleSaveDeptEdit(dept)}
                            className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
                            title={isAr ? 'حفظ' : 'Save'}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingDeptId(null)}
                            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                            title={isAr ? 'إلغاء' : 'Cancel'}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <>
                          {canEditCandidates && !dept.isBuiltIn && (
                            <button
                              type="button"
                              onClick={() => startEditDept(dept)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                              title={isAr ? 'تعديل اسم القسم' : 'Rename department'}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {isAdmin && dept.isBuiltIn && dept.hasFirestoreOverride && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDeleteOrReset(dept)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/15 transition-colors"
                              title={isAr ? 'استعادة الافتراضي' : 'Reset to default'}
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {isAdmin &&
                            !dept.isBuiltIn &&
                            (confirmDeleteDeptId === dept.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleDeleteOrReset(dept)}
                                  className="px-2 py-1 rounded-lg text-[10px] font-bold bg-rose-600 hover:bg-rose-700 text-white"
                                >
                                  {isAr ? 'تأكيد' : 'Confirm'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteDeptId(null)}
                                  className="px-2 py-1 rounded-lg text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                                >
                                  {isAr ? 'إلغاء' : 'Cancel'}
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteDeptId(dept.id)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-colors"
                                title={isAr ? 'حذف القسم' : 'Delete department'}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            ))}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Sub-Departments Chips */}
                  <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
                      {isAr
                        ? `الأقسام الفرعية / التخصصات (${dept.subDepartments.length}):`
                        : `Sub-Departments (${dept.subDepartments.length}):`}
                    </span>

                    <div className="flex flex-wrap gap-1.5 min-h-[28px]">
                      {dept.subDepartments.length === 0 ? (
                        <span className="text-[11px] text-slate-400 dark:text-slate-500 italic">
                          {isAr
                            ? 'لا توجد أقسام فرعية (عام فقط)'
                            : 'No sub-departments (General only)'}
                        </span>
                      ) : (
                        dept.subDepartments.map(sub => (
                          <span
                            key={sub.id}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-sky-50 dark:bg-sky-500/15 text-[#0F2942] dark:text-sky-200 border border-sky-200/80 dark:border-sky-500/30"
                          >
                            <span>{isAr ? sub.titleAr : sub.titleEn || sub.titleAr}</span>
                            {canEditCandidates && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleRemoveSubDepartment(dept, sub.id)}
                                className="p-0.5 rounded-full hover:bg-rose-100 dark:hover:bg-rose-500/25 hover:text-rose-600 dark:hover:text-rose-300 transition-colors"
                                title={isAr ? 'إزالة التخصص' : 'Remove'}
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                {/* Add Sub-Department Input Row */}
                {canEditCandidates && (
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                    <input
                      type="text"
                      value={subInputs[dept.id] || ''}
                      onChange={e =>
                        setSubInputs(prev => ({ ...prev, [dept.id]: e.target.value }))
                      }
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleAddSubDepartment(dept);
                        }
                      }}
                      maxLength={100}
                      placeholder={
                        isAr
                          ? 'أضف تخصص فرعي (مثال: مدني، تكاليف، كهرباء...)'
                          : 'Add sub-department (e.g. Civil, Cost...)'
                      }
                      className="flex-1 min-w-0 px-3 py-1.5 rounded-xl text-xs bg-slate-50 dark:bg-[#0D1627] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/35"
                    />
                    <button
                      type="button"
                      disabled={isBusy || !(subInputs[dept.id] || '').trim()}
                      onClick={() => void handleAddSubDepartment(dept)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#0F2942] dark:bg-sky-600 hover:bg-[#173B5E] dark:hover:bg-sky-500 disabled:opacity-45 text-white text-xs font-bold transition-colors shrink-0"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Plus className="w-3.5 h-3.5" />
                      )}
                      <span>{isAr ? 'إضافة' : 'Add'}</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
