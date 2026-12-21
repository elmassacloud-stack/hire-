import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useRecruitment } from '../../context/RecruitmentContext';
import { useDepartments } from '../../context/DepartmentsContext';
import { useAuth } from '../../context/AuthContext';
import { Candidate, CandidateCategory } from '../../types';
import {
  detectCandidateCategory,
  getCategoryMeta,
  renderCategoryIcon,
} from '../../utils/categoryClassifier';
import {
  formatArabicCandidateName,
  translateArabicRole,
} from '../../utils/arabicTranslationUtils';
import { X, ArrowRightLeft, Check, AlertCircle } from 'lucide-react';

interface ReclassifyModalProps {
  candidate: Candidate | null;
  onClose: () => void;
  onSuccess?: (candidateName: string, newCategoryTitle: string) => void;
}

export const ReclassifyModal: React.FC<ReclassifyModalProps> = ({
  candidate,
  onClose,
  onSuccess,
}) => {
  const { t, language, isRtl } = useLanguage();
  const { reclassifyCandidate } = useRecruitment();
  const { allDepartments, getDepartmentDisplayTitle } = useDepartments();
  const { canEditCandidates } = useAuth();

  const currentCat = candidate ? candidate.category || detectCandidateCategory(candidate) : 'other';
  const [selectedCat, setSelectedCat] = useState<CandidateCategory>(currentCat);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!candidate) return null;

  const handleConfirm = async () => {
    if (selectedCat === currentCat) {
      onClose();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await reclassifyCandidate(candidate.id, selectedCat);
      const newTitle = getDepartmentDisplayTitle(selectedCat, language === 'en' ? 'en' : 'ar');
      onSuccess?.(candidate.fullName, newTitle);
      onClose();
    } catch (err: any) {
      console.error('Failed to reclassify candidate:', err);
      setError(err?.message || 'Failed to update department in Firestore');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white dark:bg-[#111B2E] rounded-2xl w-full max-w-2xl max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        {/* Header */}
        <div className="bg-[#0F2942] dark:bg-[#0B1526] text-white px-5 py-4 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#8CCCF0] to-[#38BDF8] text-[#0F2942] flex items-center justify-center font-bold shadow-sm">
              <ArrowRightLeft className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white tracking-tight">
                {t.candidates.reclassifyTitle}
              </h3>
              <p className="text-xs text-slate-300">
                {isRtl ? formatArabicCandidateName(candidate) : candidate.fullName} •{' '}
                {isRtl ? translateArabicRole(candidate.currentJobTitle) : (candidate.currentJobTitle || 'Candidate')}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Current status pill banner */}
        <div className="bg-slate-50 dark:bg-[#0D1627] px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
          <span className="text-slate-500 dark:text-slate-400 font-medium">
            {isRtl ? 'القسم الحالي:' : 'Current Department:'}
          </span>
          <span className="font-bold text-[#0F2942] dark:text-sky-200 px-2.5 py-1 rounded-md bg-white dark:bg-[#131F35] border border-slate-200 dark:border-slate-700 shadow-2xs">
            {getDepartmentDisplayTitle(currentCat, language === 'en' ? 'en' : 'ar')}
          </span>
        </div>

        {/* Scrollable category options list */}
        <div className="p-5 overflow-y-auto max-h-[55vh] space-y-2.5">
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-3">
            {t.candidates.selectTargetDepartment}:
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {allDepartments.map(dept => {
              const builtInMeta = dept.isBuiltIn ? getCategoryMeta(dept.id) : null;
              const badgeBg = builtInMeta?.badgeBg || 'bg-sky-50 dark:bg-sky-500/15';
              const badgeText = builtInMeta?.badgeText || 'text-sky-800 dark:text-sky-300';
              const iconName = builtInMeta?.iconName || 'FolderKanban';
              const isSelected = selectedCat === dept.id;
              const isCurrent = currentCat === dept.id;

              return (
                <div
                  key={dept.id}
                  onClick={() => setSelectedCat(dept.id)}
                  className={`p-3 rounded-xl border cursor-pointer transition-all flex items-start gap-3 text-start ${
                    isSelected
                      ? 'border-[#0F2942] dark:border-sky-400 bg-sky-50/70 dark:bg-sky-500/15 ring-2 ring-[#0F2942]/15 dark:ring-sky-400/20 shadow-2xs'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131F35]/60 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50/70 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${badgeBg} ${badgeText}`}
                  >
                    {renderCategoryIcon(iconName, 'w-4 h-4')}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        {isRtl ? dept.titleAr : dept.titleEn}
                      </span>
                      {isSelected && (
                        <span className="w-4 h-4 rounded-full bg-[#0F2942] dark:bg-sky-500 text-white flex items-center justify-center shrink-0">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                      {isRtl
                        ? dept.descriptionAr || builtInMeta?.descriptionAr || ''
                        : builtInMeta?.descriptionEn || dept.descriptionAr || ''}
                    </p>
                    {isCurrent && (
                      <span className="inline-block mt-1 text-[10px] text-blue-700 dark:text-sky-300 bg-blue-100/70 dark:bg-sky-500/20 px-1.5 py-0.5 rounded font-medium">
                        {isRtl ? 'القسم الحالي' : 'Current'}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2 border border-rose-200 dark:border-rose-500/30 mt-3">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-slate-50 dark:bg-[#0D1627] px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
          <button
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
          >
            {t.common.cancel}
          </button>
          <button
            onClick={handleConfirm}
            disabled={saving || !canEditCandidates}
            className="flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-semibold bg-[#0F2942] hover:bg-[#173B5E] dark:bg-sky-600 dark:hover:bg-sky-500 text-white transition-all shadow-xs disabled:opacity-50"
          >
            {saving ? (
              <span className="inline-block animate-spin rounded-full h-3.5 w-3.5 border-2 border-white border-t-transparent" />
            ) : (
              <Check className="w-3.5 h-3.5" />
            )}
            <span>{t.candidates.reclassifyConfirm}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
