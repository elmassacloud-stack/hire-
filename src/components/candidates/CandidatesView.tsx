import React, { useState, useMemo, useEffect } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useRecruitment } from '../../context/RecruitmentContext';
import { useAuth } from '../../context/AuthContext';
import {
  Search,
  X,
  Trash2,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Eye,
  Award,
  Layers,
  Table as TableIcon,
  ChevronDown,
  ChevronUp,
  ArrowRightLeft,
  CheckCircle2,
  FolderKanban,
  Check,
  ChevronsUpDown,
  AlertTriangle,
  Loader2,
  FileDown,
  ShieldCheck,
} from 'lucide-react';
import { Candidate, CandidateCategory } from '../../types';
import { downloadCandidatesListPdf } from '../../services/pdfService';
import {
  CATEGORIES_CONFIG,
  detectCandidateCategory,
  getCategoryMeta,
  getCategoryTitle,
  renderCategoryIcon,
} from '../../utils/categoryClassifier';
import {
  formatArabicCandidateName,
  getCandidateDisplayNames,
  translateArabicRole,
  translateArabicCompany,
} from '../../utils/arabicTranslationUtils';
import { ReclassifyModal } from './ReclassifyModal';
import { AdvancedCandidateFilterBar } from './AdvancedCandidateFilterBar';
import { countActiveFilters } from '../../utils/candidateFilterEngine';
import { AdminBackupPanel } from '../common/AdminBackupModal';

interface CandidatesViewProps {
  onSelectCandidate: (candidate: Candidate) => void;
  onOpenMatchModal: (candidate: Candidate) => void;
}

export const CandidatesView: React.FC<CandidatesViewProps> = ({
  onSelectCandidate,
  onOpenMatchModal,
}) => {
  const { t, language, isRtl } = useLanguage();
  const {
    candidates,
    filteredCandidates,
    searchQuery,
    setSearchQuery,
    filters,
    activeCategoryFilter,
    setActiveCategoryFilter,
    resetFilters,
    selectedCandidateIds,
    toggleSelectCandidate,
    selectAllCandidates,
    clearSelection,
    deleteCandidate,
    bulkDeleteCandidates,
    reclassifyCandidate,
    getMatchScoreForCandidate,
  } = useRecruitment();
  const { canEditCandidates, canExportExcel, isAdmin } = useAuth();

  // View mode: 'accordion' (default requested) or 'table'
  const [viewMode, setViewMode] = useState<'accordion' | 'table'>('accordion');

  // Reclassify Modal State
  const [reclassifyingCandidate, setReclassifyingCandidate] = useState<Candidate | null>(null);
  const [showBackupModal, setShowBackupModal] = useState<boolean>(false);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // Accordion open/close state for each of the departments (+ other)
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    CATEGORIES_CONFIG.forEach(c => {
      initial[c.id] = true; // All open by default so users see their candidates
    });
    return initial;
  });

  // Table pagination state (for flat table view)
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  const hasActiveFilters = useMemo(
    () => countActiveFilters(filters, searchQuery) > 0,
    [filters, searchQuery]
  );

  // Auto-expand selected department accordion and reset pagination when sidebar sub-tab or filters change
  useEffect(() => {
    if (activeCategoryFilter !== 'all') {
      setExpandedCategories(prev => ({ ...prev, [activeCategoryFilter]: true }));
    }
    setCurrentPage(1);
  }, [activeCategoryFilter, filters, searchQuery]);

  // Quick department change via inline dropdown
  const handleQuickReclassify = async (cand: Candidate, newCat: CandidateCategory) => {
    try {
      await reclassifyCandidate(cand.id, newCat);
      const catTitle = getCategoryTitle(newCat, language);
      showToast(
        isRtl
          ? `تم نقل المرشح "${cand.fullName}" إلى قسم "${catTitle}" بنجاح.`
          : `Candidate "${cand.fullName}" moved to "${catTitle}" successfully.`
      );
    } catch (err) {
      console.error('Failed to quick reclassify:', err);
    }
  };

  const showToast = (message: string) => {
    setSuccessToast(message);
    setTimeout(() => setSuccessToast(null), 4000);
  };

  // Group candidates by category based on detection or explicit category
  const candidatesByCategory = useMemo(() => {
    const map: Record<CandidateCategory, Candidate[]> = {
      technical_office: [],
      site_engineer: [],
      document_controller: [],
      accountant: [],
      storekeeper: [],
      management: [],
      surveyor: [],
      HR: [],
      administrative: [],
      security_hse: [],
      other: [],
    };

    filteredCandidates.forEach(cand => {
      const cat = cand.category || detectCandidateCategory(cand);
      if (map[cat]) {
        map[cat].push(cand);
      } else {
        map.other.push(cand);
      }
    });

    return map;
  }, [filteredCandidates]);

  // Overall candidate counts by category from unfiltered pool for badge statistics
  const totalCountsByCategory = useMemo(() => {
    const counts: Record<string, number> = {};
    CATEGORIES_CONFIG.forEach(c => (counts[c.id] = 0));

    candidates.forEach(cand => {
      const cat = cand.category || detectCandidateCategory(cand);
      counts[cat] = (counts[cat] || 0) + 1;
    });
    return counts;
  }, [candidates]);

  // Toggle individual accordion
  const toggleAccordion = (catId: string) => {
    setExpandedCategories(prev => ({
      ...prev,
      [catId]: !prev[catId],
    }));
  };

  // Expand all accordions
  const expandAll = () => {
    const updated: Record<string, boolean> = {};
    CATEGORIES_CONFIG.forEach(c => {
      updated[c.id] = true;
    });
    setExpandedCategories(updated);
  };

  // Collapse all accordions
  const collapseAll = () => {
    const updated: Record<string, boolean> = {};
    CATEGORIES_CONFIG.forEach(c => {
      updated[c.id] = false;
    });
    setExpandedCategories(updated);
  };

  // Candidates narrowed by active Sidebar department sub-tab
  const visibleCandidates = useMemo(() => {
    if (activeCategoryFilter === 'all') return filteredCandidates;
    return candidatesByCategory[activeCategoryFilter] || [];
  }, [activeCategoryFilter, filteredCandidates, candidatesByCategory]);

  // Table pagination calculations
  const totalPages = Math.ceil(visibleCandidates.length / pageSize) || 1;
  const paginatedCandidates = visibleCandidates.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const allVisibleSelected =
    paginatedCandidates.length > 0 &&
    paginatedCandidates.every(c => selectedCandidateIds.includes(c.id));

  const handleToggleSelectAll = () => {
    if (allVisibleSelected) {
      clearSelection();
    } else {
      selectAllCandidates(paginatedCandidates.map(c => c.id));
    }
  };

  const handleToggleSelectCategory = (catCandidates: Candidate[]) => {
    const allCatSelected =
      catCandidates.length > 0 && catCandidates.every(c => selectedCandidateIds.includes(c.id));

    if (allCatSelected) {
      // Unselect these candidates
      catCandidates.forEach(c => {
        if (selectedCandidateIds.includes(c.id)) {
          toggleSelectCandidate(c.id);
        }
      });
    } else {
      // Select all candidates in category
      const newIds = new Set(selectedCandidateIds);
      catCandidates.forEach(c => newIds.add(c.id));
      selectAllCandidates(Array.from(newIds));
    }
  };

  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);

  const handleQuickExportPdf = async () => {
    const selected = candidates.filter(c => selectedCandidateIds.includes(c.id));
    const candidatesToExport = selected.length > 0 ? selected : visibleCandidates;
    if (candidatesToExport.length === 0) return;

    try {
      setIsExportingPdf(true);
      const deptTitle =
        activeCategoryFilter !== 'all'
          ? isRtl
            ? `تقرير مرشحي قسم: ${getCategoryTitle(activeCategoryFilter, 'ar')}`
            : `Candidates Report — ${getCategoryTitle(activeCategoryFilter, 'en')}`
          : undefined;
      await downloadCandidatesListPdf({
        candidates: candidatesToExport,
        language: language === 'en' ? 'en' : 'ar',
        title: deptTitle,
      });
      showToast(
        isRtl
          ? `تم إصدار تقرير PDF بنجاح لعدد ${candidatesToExport.length} مرشح.`
          : `Successfully exported PDF report for ${candidatesToExport.length} candidates.`
      );
    } catch (err) {
      console.error('PDF export error:', err);
    } finally {
      setIsExportingPdf(false);
    }
  };

  // Candidate Delete states (Single & Bulk)
  const [candidateToDelete, setCandidateToDelete] = useState<Candidate | null>(null);
  const [isDeletingCandidate, setIsDeletingCandidate] = useState<boolean>(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState<boolean>(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState<boolean>(false);
  const [bulkDeleteError, setBulkDeleteError] = useState<string | null>(null);

  const confirmDeleteCandidate = async () => {
    if (!candidateToDelete) return;
    setIsDeletingCandidate(true);
    setDeleteError(null);
    try {
      const candidateName = candidateToDelete.fullName;
      await deleteCandidate(candidateToDelete.id);
      setCandidateToDelete(null);
      setDeleteError(null);
      setSuccessToast(
        language === 'ar'
          ? `تم حذف المرشح "${candidateName}" وسيرته الذاتية نهائياً من قاعدة بيانات Firebase.`
          : `Candidate "${candidateName}" and CV records were deleted permanently from Firebase.`
      );
    } catch (err: any) {
      console.error('Delete error:', err);
      setDeleteError(
        err?.message ||
          (language === 'ar'
            ? 'تعذر حذف المرشح. يرجى المحاولة مرة أخرى.'
            : 'Failed to delete candidate. Please try again.')
      );
    } finally {
      setIsDeletingCandidate(false);
    }
  };

  const confirmBulkDelete = async () => {
    if (selectedCandidateIds.length === 0) return;
    setIsBulkDeleting(true);
    setBulkDeleteError(null);
    try {
      const count = selectedCandidateIds.length;
      await bulkDeleteCandidates(selectedCandidateIds);
      setShowBulkDeleteModal(false);
      setBulkDeleteError(null);
      clearSelection();
      setSuccessToast(
        language === 'ar'
          ? `تم حذف ${count} من المرشحين وبياناتهم وسيرهم الذاتية نهائياً من Firebase.`
          : `Successfully deleted ${count} candidates and their CV records permanently from Firebase.`
      );
    } catch (err: any) {
      console.error('Bulk delete error:', err);
      setBulkDeleteError(
        err?.message ||
          (language === 'ar'
            ? 'تعذر حذف بعض أو كل المرشحين المحددين. يرجى المحاولة مرة أخرى.'
            : 'Failed to delete selected candidates. Please try again.')
      );
    } finally {
      setIsBulkDeleting(false);
    }
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-300">
      {/* Toast Notification */}
      {successToast && (
        <div className="fixed top-5 right-5 rtl:right-auto rtl:left-5 z-50 bg-[#0F2942] dark:bg-[#111B2E] text-white px-4 py-3 rounded-xl shadow-xl flex items-center gap-3 border border-white/20 dark:border-sky-400/30 animate-in slide-in-from-top duration-300">
          <CheckCircle2 className="w-5 h-5 text-[#8CCCF0] shrink-0" />
          <span className="text-xs sm:text-sm font-semibold">{successToast}</span>
          <button onClick={() => setSuccessToast(null)} className="text-slate-300 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Header & Search Controls */}
      <div className="almasa-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F2942] dark:text-white tracking-tight">
                {t.candidates.title}
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#8CCCF0]/25 dark:bg-sky-500/20 text-[#0F2942] dark:text-sky-200 border border-[#8CCCF0]/40 dark:border-sky-400/30 tabular-nums">
                {visibleCandidates.length}
              </span>
              {activeCategoryFilter !== 'all' && (() => {
                const activeMeta = getCategoryMeta(activeCategoryFilter);
                return (
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold border ${activeMeta.badgeBg} ${activeMeta.badgeText} ${activeMeta.borderColor}`}
                  >
                    {renderCategoryIcon(activeMeta.iconName, 'w-3.5 h-3.5')}
                    <span>{isRtl ? activeMeta.titleAr.trim() : activeMeta.titleEn.trim()}</span>
                    <button
                      type="button"
                      onClick={() => setActiveCategoryFilter('all')}
                      className="ms-0.5 hover:opacity-70"
                      title={isRtl ? 'عرض جميع الأقسام' : 'Show all departments'}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                );
              })()}
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {t.candidates.subtitle}
              {selectedCandidateIds.length > 0 &&
                ` • ${selectedCandidateIds.length} ${t.candidates.selectedCount}`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end">
            {/* View Mode Toggle: Accordion vs Table */}
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-[#0D1627] p-1 border border-slate-200/80 dark:border-slate-700/80">
              <button
                onClick={() => setViewMode('accordion')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  viewMode === 'accordion'
                    ? 'bg-[#0F2942] dark:bg-sky-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
                title={t.candidates.viewAccordion}
              >
                <Layers className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t.candidates.viewAccordion}</span>
              </button>
              <button
                onClick={() => setViewMode('table')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  viewMode === 'table'
                    ? 'bg-[#0F2942] dark:bg-sky-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
                title={t.candidates.viewTable}
              >
                <TableIcon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t.candidates.viewTable}</span>
              </button>
            </div>

            {canExportExcel && (
              <button
                onClick={handleQuickExportPdf}
                disabled={isExportingPdf || visibleCandidates.length === 0}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors shadow-xs"
              >
                {isExportingPdf ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FileDown className="w-4 h-4" />
                )}
                <span>
                  {isExportingPdf
                    ? isRtl
                      ? 'جارٍ إصدار PDF...'
                      : 'Exporting PDF...'
                    : selectedCandidateIds.length > 0
                    ? isRtl
                      ? `إصدار PDF (${selectedCandidateIds.length})`
                      : `Export PDF (${selectedCandidateIds.length})`
                    : isRtl
                    ? 'إصدار تقرير PDF'
                    : 'Export PDF'}
                </span>
              </button>
            )}

            {/* Admin-Only Full Backup Button (Excel + JSON + R2 ZIP) */}
            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowBackupModal(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-sm font-semibold transition-colors shadow-xs"
                title={
                  isRtl
                    ? 'تصدير نسخة احتياطية كاملة (Excel + ملفات R2 في ZIP)'
                    : 'Export full backup (Excel + R2 CV files in ZIP)'
                }
              >
                <ShieldCheck className="w-4 h-4" />
                <span>
                  {isRtl ? 'تصدير نسخة احتياطية كاملة' : 'Full Backup'}
                </span>
              </button>
            )}

            {/* Bulk Actions */}
            {selectedCandidateIds.length > 0 && isAdmin && (
              <button
                onClick={() => setShowBulkDeleteModal(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold transition-colors shadow-xs"
                title={language === 'ar' ? 'حذف نهائي من Firebase' : 'Delete permanently from Firebase'}
              >
                <Trash2 className="w-4 h-4" />
                <span>
                  {language === 'ar'
                    ? `حذف نهائي (${selectedCandidateIds.length})`
                    : `Delete (${selectedCandidateIds.length})`}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Search input bar */}
        <div className="relative">
          <Search className="w-4 h-4 absolute top-3.5 left-3.5 rtl:left-auto rtl:right-3.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder={t.candidates.searchPlaceholder}
            className="w-full pl-10 pr-10 rtl:pl-10 rtl:pr-10 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 focus:border-[#0F2942] dark:focus:border-sky-400 focus:outline-hidden text-xs sm:text-sm bg-slate-50/60 dark:bg-[#0D1627] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 transition-colors"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute top-3 right-3 rtl:right-auto rtl:left-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Hybrid Professional Filter Bar (Quick Filters + Custom Rule Builder + Sort + Presets) */}
        <AdvancedCandidateFilterBar
          totalCandidatesCount={candidates.length}
          visibleCandidatesCount={visibleCandidates.length}
          onFiltersChanged={() => setCurrentPage(1)}
        />

      </div>

      {/* Department Selector Card Grid (matching Upload Center layout) */}
      <div className="almasa-card rounded-2xl p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#0F2942]/10 dark:bg-sky-500/15 text-[#0F2942] dark:text-sky-400 flex items-center justify-center shrink-0">
              <FolderKanban className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#0F2942] dark:text-white">
                {isRtl ? 'تصفية وعرض المرشحين حسب القسم والتخصص' : 'Filter Candidates by Department'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isRtl
                  ? 'اختر أي قسم لعرض مرشحيه مباشرة بشكل منظم، أو اختر جميع الأقسام'
                  : 'Select any department card to view its candidates directly'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveCategoryFilter('all')}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all self-start sm:self-center ${
              activeCategoryFilter === 'all'
                ? 'bg-[#0F2942] dark:bg-sky-600 text-white border-[#0F2942] dark:border-sky-500 shadow-xs'
                : 'bg-slate-50 dark:bg-[#0D1627] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Layers className={`w-3.5 h-3.5 ${activeCategoryFilter === 'all' ? 'text-[#8CCCF0] dark:text-white' : 'text-slate-500 dark:text-slate-400'}`} />
            <span>{isRtl ? 'جميع الأقسام' : 'All Departments'}</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
                activeCategoryFilter === 'all'
                  ? 'bg-white/20 text-[#8CCCF0] dark:text-white'
                  : 'bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
              }`}
            >
              {hasActiveFilters ? `${filteredCandidates.length}/${candidates.length}` : candidates.length}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
          {CATEGORIES_CONFIG.map(cat => {
            const isSelected = activeCategoryFilter === cat.id;
            const totalCount = totalCountsByCategory[cat.id] || 0;
            const matchedCount = candidatesByCategory[cat.id]?.length || 0;
            const displayCount = hasActiveFilters ? matchedCount : totalCount;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() =>
                  setActiveCategoryFilter(isSelected ? 'all' : cat.id)
                }
                className={`p-3 rounded-xl border text-xs text-start transition-all flex items-center justify-between gap-2 ${
                  isSelected
                    ? 'border-[#0F2942] dark:border-sky-400 bg-[#0F2942]/5 dark:bg-sky-500/15 text-[#0F2942] dark:text-white font-bold ring-1 ring-[#0F2942] dark:ring-sky-400/50 shadow-2xs'
                    : hasActiveFilters && matchedCount === 0
                    ? 'border-slate-100 dark:border-slate-800/70 bg-slate-50/60 dark:bg-[#0D1627]/50 text-slate-400 dark:text-slate-500 font-medium opacity-70 hover:opacity-100'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131F35]/60 hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-200 font-medium'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <span className="truncate block font-bold">
                    {isRtl ? cat.titleAr.trim() : cat.titleEn.trim()}
                  </span>
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 truncate block mt-0.5">
                    {isRtl ? cat.titleEn.trim() : cat.titleAr.trim()}
                  </span>
                </div>

                <span
                  className={`shrink-0 min-w-[24px] h-6 px-1.5 rounded-full text-[11px] font-extrabold flex items-center justify-center border tabular-nums ${
                    isSelected
                      ? 'bg-[#0F2942] dark:bg-sky-500 text-white border-[#0F2942] dark:border-sky-400'
                      : displayCount > 0
                      ? `${cat.badgeBg} ${cat.badgeText} ${cat.borderColor}`
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {displayCount}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ======================================================== */}
      {/* 1. ACCORDION VIEW MODE (Default by Department)            */}
      {/* ======================================================== */}
      {viewMode === 'accordion' && (
        <div className="space-y-4">
          {/* Accordion toolbar: Expand/Collapse All */}
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {isRtl
                ? 'تصنيف المرشحين حسب الأقسام التسعة المعتمدة بشركة الماسة:'
                : 'Candidates categorized into ALMASA approved departments:'}
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={expandAll}
                className="text-xs font-semibold text-[#0F2942] dark:text-sky-400 hover:underline flex items-center gap-1"
              >
                <ChevronDown className="w-3.5 h-3.5" />
                <span>{t.candidates.expandAll}</span>
              </button>
              <span className="text-slate-300 dark:text-slate-600">•</span>
              <button
                onClick={collapseAll}
                className="text-xs font-semibold text-slate-600 dark:text-slate-400 hover:underline flex items-center gap-1"
              >
                <ChevronUp className="w-3.5 h-3.5" />
                <span>{t.candidates.collapseAll}</span>
              </button>
            </div>
          </div>

          {/* Render Categories Accordions */}
          {CATEGORIES_CONFIG.filter(
            cat => activeCategoryFilter === 'all' || activeCategoryFilter === cat.id
          ).map(category => {
            const catCandidates = candidatesByCategory[category.id] || [];
            const isExpanded = !!expandedCategories[category.id];

            // Don't show 'other' accordion if it has 0 candidates and not actively chosen
            if (category.id === 'other' && catCandidates.length === 0 && activeCategoryFilter !== 'other') {
              return null;
            }

            const allInCatSelected =
              catCandidates.length > 0 &&
              catCandidates.every(c => selectedCandidateIds.includes(c.id));

            return (
              <div
                key={category.id}
                className="almasa-card rounded-2xl overflow-hidden transition-all duration-200"
              >
                {/* Accordion Header */}
                <div
                  onClick={() => toggleAccordion(category.id)}
                  className="p-4 sm:p-5 flex items-center justify-between cursor-pointer select-none bg-slate-50/70 dark:bg-[#0D1627]/80 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 border-b border-slate-200/60 dark:border-slate-800 transition-colors"
                >
                  <div className="flex items-center gap-3.5">
                    {/* Department Icon with color styling */}
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-2xs ${category.badgeBg} ${category.badgeText} border ${category.borderColor}`}
                    >
                      {renderCategoryIcon(category.iconName, 'w-5 h-5')}
                    </div>

                    <div>
                      <div className="flex items-center gap-2.5 flex-wrap">
                        {/* Title with exact user request requirement: "مهندس مكتب فني (2)" */}
                        <h2 className="text-base sm:text-lg font-bold text-[#0F2942] dark:text-white tracking-tight">
                          {isRtl ? category.titleAr : category.titleEn}{' '}
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-extrabold tabular-nums ${
                              catCandidates.length > 0
                                ? `${category.badgeBg} ${category.badgeText} border ${category.borderColor}`
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            ({catCandidates.length})
                          </span>
                        </h2>

                        {catCandidates.length > 0 && (
                          <span className="text-[11px] text-slate-400 dark:text-slate-400 font-medium hidden sm:inline">
                            • {catCandidates.filter(c => c.recruitmentStatus === 'Shortlisted').length}{' '}
                            {isRtl ? 'مختصر' : 'shortlisted'}
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                        {isRtl ? category.descriptionAr : category.descriptionEn}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    {/* Quick selection of all in category */}
                    {catCandidates.length > 0 && (
                      <button
                        onClick={e => {
                          e.stopPropagation();
                          handleToggleSelectCategory(catCandidates);
                        }}
                        className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-colors hidden sm:block ${
                          allInCatSelected
                            ? 'bg-[#0F2942] dark:bg-sky-600 text-white border-[#0F2942] dark:border-sky-500'
                            : 'bg-white dark:bg-[#131F35] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {allInCatSelected
                          ? isRtl
                            ? 'إلغاء تحديد القسم'
                            : 'Deselect Category'
                          : isRtl
                          ? 'تحديد مرشحي القسم'
                          : 'Select Category'}
                      </button>
                    )}

                    {/* Chevron indicator */}
                    <div
                      className={`w-7 h-7 rounded-lg bg-white dark:bg-[#131F35] border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 dark:text-slate-400 transition-transform duration-200 ${
                        isExpanded ? 'rotate-180 text-[#0F2942] dark:text-sky-400' : ''
                      }`}
                    >
                      <ChevronDown className="w-4 h-4" />
                    </div>
                  </div>
                </div>

                {/* Accordion Body Content */}
                {isExpanded && (
                  <div className="p-0 animate-in fade-in duration-200">
                    {catCandidates.length === 0 ? (
                      <div className="py-10 px-5 text-center text-slate-400 bg-white dark:bg-[#111B2E]">
                        <div
                          className={`w-12 h-12 rounded-2xl mx-auto flex items-center justify-center mb-3 ${category.badgeBg} ${category.badgeText}`}
                        >
                          {renderCategoryIcon(category.iconName, 'w-6 h-6 opacity-60')}
                        </div>
                        <p className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300">
                          {t.candidates.noCandidatesInDept}
                        </p>
                        <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 max-w-md mx-auto">
                          {t.candidates.moveCandidatePrompt}
                        </p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left rtl:text-right border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-50/70 dark:bg-[#0D1627]/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider text-[11px]">
                              <th className="py-3 px-3 w-10">
                                <input
                                  type="checkbox"
                                  checked={allInCatSelected}
                                  onChange={() => handleToggleSelectCategory(catCandidates)}
                                  className="rounded border-slate-300 dark:border-slate-600 dark:bg-slate-800"
                                />
                              </th>
                              <th className="py-3 px-3">{t.candidates.table.name}</th>
                              <th className="py-3 px-3">{t.candidates.table.totalExp}</th>
                              <th className="py-3 px-3">{t.candidates.table.skills}</th>
                              <th className="py-3 px-3">{t.candidates.table.score}</th>
                              <th className="py-3 px-3">{t.candidates.table.status}</th>
                              {/* Dedicated Department / Reclassify column */}
                              <th className="py-3 px-3">{t.candidates.department} / {t.candidates.reclassify}</th>
                              <th className="py-3 px-3 text-right rtl:text-left">
                                {t.candidates.table.actions}
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                            {catCandidates.map(cand => {
                              const isSelected = selectedCandidateIds.includes(cand.id);
                              const score =
                                getMatchScoreForCandidate(cand.id) ?? cand.extractionConfidence;
                              const currentCat = cand.category || detectCandidateCategory(cand);

                              return (
                                <tr
                                  key={cand.id}
                                  className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors ${
                                    isSelected ? 'bg-sky-50/40 dark:bg-sky-500/10' : ''
                                  }`}
                                >
                                  {/* Select Checkbox */}
                                  <td className="py-3 px-3">
                                    <input
                                      type="checkbox"
                                      checked={isSelected}
                                      onChange={() => toggleSelectCandidate(cand.id)}
                                      className="rounded border-slate-300 dark:border-slate-600 dark:bg-slate-800"
                                    />
                                  </td>

                                  {/* Candidate Name & Role */}
                                  <td className="py-3 px-3">
                                    {(() => {
                                      const { primaryName, secondaryName } = getCandidateDisplayNames(cand, isRtl);
                                      return (
                                        <>
                                          <button
                                            onClick={() => onSelectCandidate(cand)}
                                            className="text-left rtl:text-right font-bold text-slate-900 dark:text-white hover:text-blue-700 dark:hover:text-sky-400 hover:underline block"
                                          >
                                            {primaryName}
                                          </button>
                                          {secondaryName && (
                                            <span className="text-[10px] text-slate-400 dark:text-slate-500 font-sans block leading-tight">
                                              {secondaryName}
                                            </span>
                                          )}
                                        </>
                                      );
                                    })()}
                                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                                      {isRtl
                                        ? translateArabicRole(cand.currentJobTitle)
                                        : cand.currentJobTitle || 'Not Provided'}
                                    </span>
                                  </td>

                                  {/* Experience */}
                                  <td className="py-3 px-3 tabular-nums">
                                    <div className="font-bold text-slate-800 dark:text-slate-200">
                                      {cand.totalExperienceYears !== null
                                        ? `${cand.totalExperienceYears} ${t.candidates.years}`
                                        : '—'}
                                    </div>
                                    <div className="text-[10px] text-blue-600 dark:text-sky-400 font-medium">
                                      {cand.relevantExperienceYears !== null
                                        ? `${cand.relevantExperienceYears} rel.`
                                        : ''}
                                    </div>
                                  </td>

                                  {/* Skills Tags */}
                                  <td className="py-3 px-3 max-w-[170px]">
                                    <div className="flex flex-wrap gap-1">
                                      {cand.technicalSkills?.slice(0, 2).map(skill => (
                                        <span
                                          key={skill}
                                          className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700 text-[10px] truncate max-w-[85px]"
                                        >
                                          {skill}
                                        </span>
                                      ))}
                                      {(cand.technicalSkills?.length || 0) > 2 && (
                                        <span className="text-[10px] text-slate-400 dark:text-slate-500 font-semibold">
                                          +{(cand.technicalSkills?.length || 0) - 2}
                                        </span>
                                      )}
                                    </div>
                                  </td>

                                  {/* AI Score Badge */}
                                  <td className="py-3 px-3">
                                    {score !== null ? (
                                      <span
                                        className={`inline-flex items-center gap-1 font-bold px-2 py-0.5 rounded text-[11px] tabular-nums ${
                                          score >= 85
                                            ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                                            : score >= 70
                                            ? 'bg-blue-100 dark:bg-sky-500/20 text-blue-800 dark:text-sky-300'
                                            : 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                                        }`}
                                      >
                                        <Award className="w-3 h-3" />
                                        {score}%
                                      </span>
                                    ) : (
                                      <span className="text-slate-400">—</span>
                                    )}
                                  </td>

                                  {/* Status */}
                                  <td className="py-3 px-3">
                                    <span
                                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                        cand.recruitmentStatus === 'Hired'
                                          ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                                          : cand.recruitmentStatus === 'Offer Sent'
                                          ? 'bg-teal-100 dark:bg-teal-500/20 text-teal-800 dark:text-teal-300'
                                          : cand.recruitmentStatus === 'Interview Scheduled'
                                          ? 'bg-cyan-100 dark:bg-cyan-500/20 text-cyan-800 dark:text-cyan-300'
                                          : cand.recruitmentStatus === 'Shortlisted'
                                          ? 'bg-purple-100 dark:bg-purple-500/20 text-purple-800 dark:text-purple-300'
                                          : cand.recruitmentStatus === 'Rejected'
                                          ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-300'
                                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                                      }`}
                                    >
                                      {t.pipeline.stages[cand.recruitmentStatus] ||
                                        cand.recruitmentStatus}
                                    </span>
                                  </td>

                                  {/* Department Reclassify Quick Action */}
                                  <td className="py-3 px-3">
                                    <div className="flex items-center gap-1.5">
                                      {/* Quick Dropdown Selector */}
                                      <select
                                        value={currentCat}
                                        disabled={!canEditCandidates}
                                        onChange={e =>
                                          handleQuickReclassify(
                                            cand,
                                            e.target.value as CandidateCategory
                                          )
                                        }
                                        className="text-[11px] py-1 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131F35] font-medium text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600 focus:outline-hidden focus:ring-1 focus:ring-[#0F2942] dark:focus:ring-sky-400 max-w-[130px] truncate"
                                        title={t.candidates.reclassify}
                                      >
                                        {CATEGORIES_CONFIG.map(c => (
                                          <option key={c.id} value={c.id}>
                                            {isRtl ? c.titleAr : c.titleEn}
                                          </option>
                                        ))}
                                      </select>

                                      {/* Reclassify Modal Button */}
                                      <button
                                        onClick={() => setReclassifyingCandidate(cand)}
                                        disabled={!canEditCandidates}
                                        className="p-1 rounded-md text-slate-400 hover:text-[#0F2942] dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                        title={t.candidates.reclassifyTitle}
                                      >
                                        <ArrowRightLeft className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </td>

                                  {/* Actions */}
                                  <td className="py-3 px-3 text-right rtl:text-left">
                                    <div className="flex items-center justify-end gap-1.5">
                                      <button
                                        onClick={() => onSelectCandidate(cand)}
                                        className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-[#0F2942] dark:hover:bg-sky-600 hover:text-white text-slate-700 dark:text-slate-300 transition-colors"
                                        title={t.candidates.viewProfile}
                                      >
                                        <Eye className="w-3.5 h-3.5" />
                                      </button>

                                      <button
                                        onClick={() => onOpenMatchModal(cand)}
                                        className="p-1.5 rounded-lg bg-cyan-50 dark:bg-cyan-500/15 hover:bg-cyan-600 hover:text-white text-cyan-700 dark:text-cyan-400 transition-colors"
                                        title={t.candidates.matchJob}
                                      >
                                        <Sparkles className="w-3.5 h-3.5" />
                                      </button>

                                      {isAdmin && (
                                        <button
                                          onClick={() => setCandidateToDelete(cand)}
                                          className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-600 hover:text-white text-rose-600 dark:text-rose-400 transition-colors"
                                          title={language === 'ar' ? 'حذف المرشح والـ CV' : 'Delete Candidate & CV'}
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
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
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ======================================================== */}
      {/* 2. FLAT TABLE VIEW MODE (Optional Alternative View)       */}
      {/* ======================================================== */}
      {viewMode === 'table' && (
        <div className="almasa-card rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left rtl:text-right border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-[#0D1627] border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider text-[11px]">
                  <th className="py-3.5 px-3 w-10">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={handleToggleSelectAll}
                      className="rounded border-slate-300 dark:border-slate-600 dark:bg-slate-800"
                    />
                  </th>
                  <th className="py-3.5 px-3">{t.candidates.table.name}</th>
                  <th className="py-3.5 px-3">{t.candidates.department}</th>
                  <th className="py-3.5 px-3">{t.candidates.table.appliedJob}</th>
                  <th className="py-3.5 px-3">{t.candidates.table.totalExp}</th>
                  <th className="py-3.5 px-3">{t.candidates.table.skills}</th>
                  <th className="py-3.5 px-3">{t.candidates.table.score}</th>
                  <th className="py-3.5 px-3">{t.candidates.table.status}</th>
                  <th className="py-3.5 px-3 text-right rtl:text-left">
                    {t.candidates.table.actions}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {paginatedCandidates.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-400">
                      <p className="font-semibold text-sm">
                        No candidate records match your active filters.
                      </p>
                      <button
                        onClick={() => {
                          resetFilters();
                          setActiveCategoryFilter('all');
                        }}
                        className="mt-2 text-xs text-blue-600 dark:text-sky-400 hover:underline font-bold"
                      >
                        Reset all filters
                      </button>
                    </td>
                  </tr>
                ) : (
                  paginatedCandidates.map(cand => {
                    const isSelected = selectedCandidateIds.includes(cand.id);
                    const score =
                      getMatchScoreForCandidate(cand.id) ?? cand.extractionConfidence;
                    const catId = cand.category || detectCandidateCategory(cand);

                    return (
                      <tr
                        key={cand.id}
                        className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors ${
                          isSelected ? 'bg-sky-50/40 dark:bg-sky-500/10' : ''
                        }`}
                      >
                        <td className="py-3.5 px-3">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectCandidate(cand.id)}
                            className="rounded border-slate-300 dark:border-slate-600 dark:bg-slate-800"
                          />
                        </td>

                        {/* Candidate Name & Role */}
                        <td className="py-3.5 px-3">
                          {(() => {
                            const { primaryName, secondaryName } = getCandidateDisplayNames(cand, isRtl);
                            return (
                              <>
                                <button
                                  onClick={() => onSelectCandidate(cand)}
                                  className="text-left rtl:text-right font-bold text-slate-900 dark:text-white hover:text-blue-700 dark:hover:text-sky-400 hover:underline block"
                                >
                                  {primaryName}
                                </button>
                                {secondaryName && (
                                  <span className="text-[10px] text-slate-400 dark:text-slate-500 font-sans block leading-tight">
                                    {secondaryName}
                                  </span>
                                )}
                              </>
                            );
                          })()}
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                            {isRtl
                              ? translateArabicRole(cand.currentJobTitle)
                              : cand.currentJobTitle || 'Not Provided'}
                          </span>
                        </td>

                        {/* Department & Reclassify Dropdown */}
                        <td className="py-3.5 px-3">
                          <div className="flex items-center gap-1.5">
                            <select
                              value={catId}
                              disabled={!canEditCandidates}
                              onChange={e =>
                                handleQuickReclassify(cand, e.target.value as CandidateCategory)
                              }
                              className="text-[11px] py-1 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131F35] font-semibold text-slate-700 dark:text-slate-200 max-w-[130px] truncate"
                            >
                              {CATEGORIES_CONFIG.map(c => (
                                <option key={c.id} value={c.id}>
                                  {isRtl ? c.titleAr : c.titleEn}
                                </option>
                              ))}
                            </select>
                            <button
                              onClick={() => setReclassifyingCandidate(cand)}
                              disabled={!canEditCandidates}
                              className="p-1 rounded-md text-slate-400 hover:text-[#0F2942] dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                              title={t.candidates.reclassifyTitle}
                            >
                              <ArrowRightLeft className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>

                        {/* Applied Job & Company */}
                        <td className="py-3.5 px-3">
                          <div className="font-semibold text-slate-800 dark:text-slate-200">
                            {isRtl
                              ? translateArabicRole(cand.appliedJobTitle) || 'عام'
                              : cand.appliedJobTitle || 'General'}
                          </div>
                          <div className="text-[11px] text-slate-400 dark:text-slate-500">
                            {isRtl
                              ? translateArabicCompany(cand.currentCompany)
                              : cand.currentCompany || 'N/A'}
                          </div>
                        </td>

                        {/* Experience */}
                        <td className="py-3.5 px-3 tabular-nums">
                          <div className="font-bold text-slate-800 dark:text-slate-200">
                            {cand.totalExperienceYears !== null
                              ? `${cand.totalExperienceYears} ${t.candidates.years}`
                              : '—'}
                          </div>
                          <div className="text-[10px] text-blue-600 dark:text-sky-400 font-medium">
                            {cand.relevantExperienceYears !== null
                              ? `${cand.relevantExperienceYears} rel.`
                              : ''}
                          </div>
                        </td>

                        {/* Skills */}
                        <td className="py-3.5 px-3 max-w-[170px]">
                          <div className="flex flex-wrap gap-1">
                            {cand.technicalSkills?.slice(0, 2).map(skill => (
                              <span
                                key={skill}
                                className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700 text-[10px] truncate max-w-[85px]"
                              >
                                {skill}
                              </span>
                            ))}
                            {(cand.technicalSkills?.length || 0) > 2 && (
                              <span className="text-[10px] text-slate-400 dark:text-slate-500 font-semibold">
                                +{(cand.technicalSkills?.length || 0) - 2}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Score */}
                        <td className="py-3.5 px-3">
                          {score !== null ? (
                            <span
                              className={`inline-flex items-center gap-1 font-bold px-2 py-0.5 rounded text-[11px] tabular-nums ${
                                score >= 85
                                  ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                                  : score >= 70
                                  ? 'bg-blue-100 dark:bg-sky-500/20 text-blue-800 dark:text-sky-300'
                                  : 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                              }`}
                            >
                              <Award className="w-3 h-3" />
                              {score}%
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>

                        {/* Status */}
                        <td className="py-3.5 px-3">
                          <span
                            className={`px-2 py-1 rounded-md text-[10px] font-bold ${
                              cand.recruitmentStatus === 'Hired'
                                ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                                : cand.recruitmentStatus === 'Offer Sent'
                                ? 'bg-teal-100 dark:bg-teal-500/20 text-teal-800 dark:text-teal-300'
                                : cand.recruitmentStatus === 'Interview Scheduled'
                                ? 'bg-cyan-100 dark:bg-cyan-500/20 text-cyan-800 dark:text-cyan-300'
                                : cand.recruitmentStatus === 'Shortlisted'
                                ? 'bg-purple-100 dark:bg-purple-500/20 text-purple-800 dark:text-purple-300'
                                : cand.recruitmentStatus === 'Rejected'
                                ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-300'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {t.pipeline.stages[cand.recruitmentStatus] || cand.recruitmentStatus}
                          </span>
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-3 text-right rtl:text-left">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => onSelectCandidate(cand)}
                              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-[#0F2942] dark:hover:bg-sky-600 hover:text-white text-slate-700 dark:text-slate-300 transition-colors"
                              title={t.candidates.viewProfile}
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>

                            <button
                              onClick={() => onOpenMatchModal(cand)}
                              className="p-1.5 rounded-lg bg-cyan-50 dark:bg-cyan-500/15 hover:bg-cyan-600 hover:text-white text-cyan-700 dark:text-cyan-400 transition-colors"
                              title={t.candidates.matchJob}
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                            </button>

                            {isAdmin && (
                              <button
                                onClick={() => setCandidateToDelete(cand)}
                                className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-600 hover:text-white text-rose-600 dark:text-rose-400 transition-colors"
                                title={language === 'ar' ? 'حذف المرشح والـ CV' : 'Delete Candidate & CV'}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Bar */}
          <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <span>Rows per page:</span>
              <select
                value={pageSize}
                onChange={e => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="p-1 border border-slate-200 dark:border-slate-700 rounded-md bg-white dark:bg-[#131F35] text-slate-700 dark:text-slate-200"
              >
                <option value="10">10</option>
                <option value="25">25</option>
                <option value="50">50</option>
              </select>
            </div>

            <div className="flex items-center gap-2 tabular-nums">
              <span>
                Page {currentPage} of {totalPages} ({visibleCandidates.length} records)
              </span>
              <div className="flex items-center gap-1">
                <button
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage(p => p - 1)}
                  className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                >
                  <ChevronLeft className="w-4 h-4 rtl:rotate-180" />
                </button>
                <button
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage(p => p + 1)}
                  className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                >
                  <ChevronRight className="w-4 h-4 rtl:rotate-180" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reclassify Modal */}
      {reclassifyingCandidate && (
        <ReclassifyModal
          candidate={reclassifyingCandidate}
          onClose={() => setReclassifyingCandidate(null)}
          onSuccess={(candName, newCatTitle) => {
            showToast(
              isRtl
                ? `تم نقل المرشح "${candName}" إلى قسم "${newCatTitle}" بنجاح.`
                : `Candidate "${candName}" moved to "${newCatTitle}" successfully.`
            );
          }}
        />
      )}



      {/* Single Candidate Deletion Confirmation Modal */}
      {candidateToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-[#111B2E] rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 border border-rose-100 dark:border-rose-500/30">
                <Trash2 className="w-6 h-6" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  {language === 'ar' ? 'تأكيد الحذف النهائي من Firebase' : 'Confirm Permanent Deletion from Firebase'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {language === 'ar'
                    ? 'هل أنت متأكد من رغبتك في حذف هذا المرشح وسيرته الذاتية نهائياً من قاعدة البيانات؟'
                    : 'Are you sure you want to permanently delete this candidate and their CV from Firebase?'}
                </p>
              </div>
            </div>

            {/* Candidate Summary Card */}
            <div className="bg-slate-50 dark:bg-[#0D1627] rounded-xl p-3.5 border border-slate-200 dark:border-slate-800 text-xs space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-slate-500 dark:text-slate-400 font-medium">{language === 'ar' ? 'اسم المرشح:' : 'Name:'}</span>
                <span className="font-bold text-[#0F2942] dark:text-white text-sm">{candidateToDelete.fullName}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500 dark:text-slate-400 font-medium">{language === 'ar' ? 'الوظيفة المتقدم لها:' : 'Applied Job:'}</span>
                <span className="font-semibold text-slate-700 dark:text-slate-300">{candidateToDelete.appliedJobTitle || candidateToDelete.currentJobTitle || '—'}</span>
              </div>
              {candidateToDelete.cvOriginalFileName && (
                <div className="flex justify-between items-center">
                  <span className="text-slate-500 dark:text-slate-400 font-medium">{language === 'ar' ? 'ملف الـ CV:' : 'CV File:'}</span>
                  <span className="font-mono text-slate-600 dark:text-slate-300 truncate max-w-[200px]" title={candidateToDelete.cvOriginalFileName}>
                    {candidateToDelete.cvOriginalFileName}
                  </span>
                </div>
              )}
            </div>

            <div className="p-3 rounded-xl bg-rose-50/80 dark:bg-rose-500/15 border border-rose-200/80 dark:border-rose-500/30 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <span>
                {language === 'ar'
                  ? 'تنبيه نهائي: سيتم مسح بيانات المرشح ومستند السيرة الذاتية (CV) وسجلات التقييم نهائياً من قاعدة بيانات Firebase. لا يمكن التراجع عن هذا الإجراء.'
                  : 'Final Warning: This will permanently wipe candidate profile, uploaded CV, and evaluation history from Firebase. This cannot be undone.'}
              </span>
            </div>

            {deleteError && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/40 text-xs text-amber-900 dark:text-amber-200 font-semibold">
                {deleteError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setDeleteError(null);
                  setCandidateToDelete(null);
                }}
                disabled={isDeletingCandidate}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-colors disabled:opacity-50"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={confirmDeleteCandidate}
                disabled={isDeletingCandidate}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs transition-colors"
              >
                {isDeletingCandidate ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{language === 'ar' ? 'جارٍ الحذف...' : 'Deleting...'}</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{language === 'ar' ? 'نعم، احذف نهائياً من Firebase' : 'Yes, Delete Permanently'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Delete Confirmation Modal */}
      {showBulkDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-[#111B2E] rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 border border-rose-100 dark:border-rose-500/30">
                <Trash2 className="w-6 h-6" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  {language === 'ar' ? 'تأكيد الحذف النهائي من Firebase' : 'Confirm Permanent Deletion'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {language === 'ar'
                    ? `هل أنت متأكد من حذف ${selectedCandidateIds.length} مرشحاً وسيرهم الذاتية نهائياً من قاعدة بيانات Firebase؟`
                    : `Are you sure you want to permanently delete ${selectedCandidateIds.length} selected candidates and their CV files from Firebase?`}
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-rose-50/80 dark:bg-rose-500/15 border border-rose-200/80 dark:border-rose-500/30 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <span>
                {language === 'ar'
                  ? 'سيتم حذف جميع المرشحين المحددين وسجلاتهم بصورة نهائية من Firebase ولا يمكن استرجاعها.'
                  : 'All selected candidate records, resumes, and evaluation notes will be permanently removed from Firebase.'}
              </span>
            </div>

            {bulkDeleteError && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/40 text-xs text-amber-900 dark:text-amber-200 font-semibold">
                {bulkDeleteError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setBulkDeleteError(null);
                  setShowBulkDeleteModal(false);
                }}
                disabled={isBulkDeleting}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-colors disabled:opacity-50"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={confirmBulkDelete}
                disabled={isBulkDeleting}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs transition-colors"
              >
                {isBulkDeleting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{language === 'ar' ? 'جارٍ الحذف...' : 'Deleting...'}</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>
                      {language === 'ar'
                        ? `حذف نهائي (${selectedCandidateIds.length})`
                        : `Delete (${selectedCandidateIds.length})`}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin-Only Full Backup Modal */}
      {isAdmin && showBackupModal && (
        <AdminBackupPanel variant="modal" onClose={() => setShowBackupModal(false)} />
      )}
    </div>
  );
};
