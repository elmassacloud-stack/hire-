import React, { useMemo, useState } from 'react';
import {
  SlidersHorizontal,
  Plus,
  X,
  Trash2,
  Bookmark,
  BookmarkCheck,
  ArrowUpDown,
  RotateCcw,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Briefcase,
  GraduationCap,
  Star,
  Building2,
  Wrench,
  DollarSign,
  MapPin,
  Filter,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useRecruitment } from '../../context/RecruitmentContext';
import {
  CandidateSortKey,
  DynamicFilterRule,
  FilterFieldKey,
  FilterOperator,
} from '../../types';
import {
  countActiveFilters,
  extractDynamicSuggestions,
  FILTER_FIELD_DEFINITIONS,
  formatGradeLabel,
  formatRuleSummary,
  getFieldDefinition,
  GRADE_OPTIONS,
  OPERATOR_LABELS,
  RECOMMENDATION_OPTIONS,
  STATUS_OPTIONS,
} from '../../utils/candidateFilterEngine';
import { formatArabicRecruitmentStatus } from '../../utils/arabicTranslationUtils';
import { getInterviewerRecommendationAr } from '../../services/excelService';

interface AdvancedCandidateFilterBarProps {
  totalCandidatesCount: number;
  visibleCandidatesCount: number;
  onFiltersChanged?: () => void;
}

export const AdvancedCandidateFilterBar: React.FC<AdvancedCandidateFilterBarProps> = ({
  totalCandidatesCount,
  visibleCandidatesCount,
  onFiltersChanged,
}) => {
  const { language, isRtl } = useLanguage();
  const {
    candidates,
    filters,
    setFilters,
    searchQuery,
    setSearchQuery,
    resetFilters,
    filterPresets: savedPresets,
    saveFilterPreset: savePreset,
    applyFilterPreset: applyPreset,
    deleteFilterPreset: deletePreset,
  } = useRecruitment();

  const [isExpanded, setIsExpanded] = useState(false);
  const [showPresetsMenu, setShowPresetsMenu] = useState(false);
  const [presetNameInput, setPresetNameInput] = useState('');
  const [presetSavedBanner, setPresetSavedBanner] = useState(false);

  const suggestions = useMemo(() => extractDynamicSuggestions(candidates), [candidates]);
  const activeCount = useMemo(
    () => countActiveFilters(filters, searchQuery),
    [filters, searchQuery]
  );

  const updateFilter = <K extends keyof typeof filters>(key: K, value: (typeof filters)[K]) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    onFiltersChanged?.();
  };

  // Dynamic rule CRUD
  const addDynamicRule = (defaultField: FilterFieldKey = 'project') => {
    const def = getFieldDefinition(defaultField);
    const newRule: DynamicFilterRule = {
      id: `rule_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      field: def.key,
      operator: def.defaultOperator,
      value: '',
      valueTo: '',
    };
    setFilters(prev => ({
      ...prev,
      dynamicRules: [...(prev.dynamicRules || []), newRule],
    }));
    setIsExpanded(true);
  };

  const updateDynamicRule = (id: string, patch: Partial<DynamicFilterRule>) => {
    setFilters(prev => ({
      ...prev,
      dynamicRules: (prev.dynamicRules || []).map(rule => {
        if (rule.id !== id) return rule;
        if (patch.field && patch.field !== rule.field) {
          const newDef = getFieldDefinition(patch.field);
          return {
            ...rule,
            field: newDef.key,
            operator: newDef.defaultOperator,
            value: '',
            valueTo: '',
          };
        }
        return { ...rule, ...patch };
      }),
    }));
    onFiltersChanged?.();
  };

  const removeDynamicRule = (id: string) => {
    setFilters(prev => ({
      ...prev,
      dynamicRules: (prev.dynamicRules || []).filter(r => r.id !== id),
    }));
    onFiltersChanged?.();
  };

  const handleSavePreset = () => {
    const trimmed = presetNameInput.trim();
    if (!trimmed) return;
    savePreset(trimmed);
    setPresetNameInput('');
    setPresetSavedBanner(true);
    setTimeout(() => setPresetSavedBanner(false), 2500);
  };

  const handleClearAll = () => {
    resetFilters();
    onFiltersChanged?.();
  };

  // Build active removable chips
  const activeChips: { id: string; label: string; onRemove: () => void }[] = [];

  if (searchQuery.trim()) {
    activeChips.push({
      id: 'q',
      label: isRtl ? `بحث: "${searchQuery.trim()}"` : `Search: "${searchQuery.trim()}"`,
      onRemove: () => {
        setSearchQuery('');
        onFiltersChanged?.();
      },
    });
  }
  if (filters.graduationGrade) {
    activeChips.push({
      id: 'grade',
      label: `${isRtl ? 'التقدير' : 'Grade'}: ${formatGradeLabel(filters.graduationGrade, language)}`,
      onRemove: () => updateFilter('graduationGrade', ''),
    });
  }
  if (filters.minTotalExp !== '' || filters.maxTotalExp !== '') {
    const minStr = filters.minTotalExp !== '' ? filters.minTotalExp : '0';
    const maxStr = filters.maxTotalExp !== '' ? filters.maxTotalExp : '+';
    activeChips.push({
      id: 'exp',
      label: isRtl
        ? `الخبرة: ${minStr} – ${maxStr} سنوات`
        : `Exp: ${minStr} – ${maxStr} yrs`,
      onRemove: () => {
        setFilters(prev => ({ ...prev, minTotalExp: '', maxTotalExp: '' }));
        onFiltersChanged?.();
      },
    });
  }
  if (filters.projectName?.trim()) {
    activeChips.push({
      id: 'project',
      label: `${isRtl ? 'المشروع' : 'Project'}: ${filters.projectName.trim()}`,
      onRemove: () => updateFilter('projectName', ''),
    });
  }
  if (filters.previousCompany?.trim()) {
    activeChips.push({
      id: 'company',
      label: `${isRtl ? 'الشركة' : 'Company'}: ${filters.previousCompany.trim()}`,
      onRemove: () => updateFilter('previousCompany', ''),
    });
  }
  if (filters.technicalSkill?.trim()) {
    activeChips.push({
      id: 'skill',
      label: `${isRtl ? 'المهارة/البرنامج' : 'Skill/Tool'}: ${filters.technicalSkill.trim()}`,
      onRemove: () => updateFilter('technicalSkill', ''),
    });
  }
  if (filters.minInterviewerRating !== '' && filters.minInterviewerRating !== undefined) {
    activeChips.push({
      id: 'intRating',
      label: isRtl
        ? `تقييم المقابلة ≥ ${filters.minInterviewerRating}%`
        : `Interview Rating ≥ ${filters.minInterviewerRating}%`,
      onRemove: () => updateFilter('minInterviewerRating', ''),
    });
  }
  if (filters.interviewerRecommendation) {
    activeChips.push({
      id: 'intRec',
      label: `${isRtl ? 'توصية المقابلة' : 'Decision'}: ${
        isRtl
          ? getInterviewerRecommendationAr(filters.interviewerRecommendation as any)
          : filters.interviewerRecommendation
      }`,
      onRemove: () => updateFilter('interviewerRecommendation', ''),
    });
  }
  if (filters.maxExpectedSalary !== '' && filters.maxExpectedSalary !== undefined) {
    activeChips.push({
      id: 'salary',
      label: isRtl
        ? `الراتب المتوقع ≤ ${Number(filters.maxExpectedSalary).toLocaleString()}`
        : `Expected Salary ≤ ${Number(filters.maxExpectedSalary).toLocaleString()}`,
      onRemove: () => updateFilter('maxExpectedSalary', ''),
    });
  }
  if (filters.recruitmentStatus) {
    activeChips.push({
      id: 'status',
      label: `${isRtl ? 'الحالة' : 'Status'}: ${
        isRtl ? formatArabicRecruitmentStatus(filters.recruitmentStatus) : filters.recruitmentStatus
      }`,
      onRemove: () => updateFilter('recruitmentStatus', ''),
    });
  }
  if (
    (filters.graduationYearFrom !== '' && filters.graduationYearFrom !== undefined) ||
    (filters.graduationYearTo !== '' && filters.graduationYearTo !== undefined)
  ) {
    const f = filters.graduationYearFrom || '—';
    const t = filters.graduationYearTo || '—';
    activeChips.push({
      id: 'gradYear',
      label: isRtl ? `سنة التخرج: ${f} – ${t}` : `Grad Year: ${f} – ${t}`,
      onRemove: () => {
        setFilters(prev => ({ ...prev, graduationYearFrom: '', graduationYearTo: '' }));
        onFiltersChanged?.();
      },
    });
  }
  if (filters.location?.trim()) {
    activeChips.push({
      id: 'loc',
      label: `${isRtl ? 'الموقع' : 'Location'}: ${filters.location.trim()}`,
      onRemove: () => updateFilter('location', ''),
    });
  }
  if (filters.minScore !== '' && filters.minScore !== undefined) {
    activeChips.push({
      id: 'aiScore',
      label: isRtl ? `درجة AI ≥ ${filters.minScore}%` : `AI Score ≥ ${filters.minScore}%`,
      onRemove: () => updateFilter('minScore', ''),
    });
  }

  (filters.dynamicRules || []).forEach(rule => {
    if ((rule.value || '').trim() || (rule.operator === 'between' && (rule.valueTo || '').trim())) {
      activeChips.push({
        id: rule.id,
        label: formatRuleSummary(rule, language),
        onRemove: () => removeDynamicRule(rule.id),
      });
    }
  });

  // Helper to get datalist ID for a dynamic rule field
  const getDatalistForField = (field: FilterFieldKey): string | undefined => {
    switch (field) {
      case 'project':
        return 'almasa-filter-projects';
      case 'company':
        return 'almasa-filter-companies';
      case 'university':
        return 'almasa-filter-universities';
      case 'technicalSkill':
        return 'almasa-filter-skills';
      case 'softwareSkill':
        return 'almasa-filter-software';
      case 'certification':
        return 'almasa-filter-certs';
      case 'location':
        return 'almasa-filter-locations';
      case 'interviewerName':
        return 'almasa-filter-interviewers';
      case 'jobTitle':
        return 'almasa-filter-jobtitles';
      default:
        return undefined;
    }
  };

  // Group definitions for <optgroup> in dynamic rule selector
  const groupedFieldDefs = useMemo(() => {
    const groups: Record<string, typeof FILTER_FIELD_DEFINITIONS> = {};
    FILTER_FIELD_DEFINITIONS.forEach(def => {
      const gKey = isRtl ? def.groupAr : def.groupEn;
      if (!groups[gKey]) groups[gKey] = [];
      groups[gKey].push(def);
    });
    return Object.entries(groups);
  }, [isRtl]);

  return (
    <div className="space-y-3 pt-1">
      {/* Shared Live Autocomplete Datalists */}
      <datalist id="almasa-filter-projects">
        {suggestions.projects.map(item => (
          <option key={item} value={item} />
        ))}
      </datalist>
      <datalist id="almasa-filter-companies">
        {suggestions.companies.map(item => (
          <option key={item} value={item} />
        ))}
      </datalist>
      <datalist id="almasa-filter-universities">
        {suggestions.universities.map(item => (
          <option key={item} value={item} />
        ))}
      </datalist>
      <datalist id="almasa-filter-skills">
        {suggestions.skills.map(item => (
          <option key={item} value={item} />
        ))}
      </datalist>
      <datalist id="almasa-filter-software">
        {suggestions.software.map(item => (
          <option key={item} value={item} />
        ))}
      </datalist>
      <datalist id="almasa-filter-certs">
        {suggestions.certifications.map(item => (
          <option key={item} value={item} />
        ))}
      </datalist>
      <datalist id="almasa-filter-locations">
        {suggestions.locations.map(item => (
          <option key={item} value={item} />
        ))}
      </datalist>
      <datalist id="almasa-filter-interviewers">
        {suggestions.interviewers.map(item => (
          <option key={item} value={item} />
        ))}
      </datalist>
      <datalist id="almasa-filter-jobtitles">
        {suggestions.jobTitles.map(item => (
          <option key={item} value={item} />
        ))}
      </datalist>

      {/* Compact Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {/* Expand / Collapse Hybrid Filter Panel Button */}
          <button
            type="button"
            onClick={() => setIsExpanded(prev => !prev)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
              isExpanded || activeCount > 0
                ? 'bg-[#0F2942] dark:bg-sky-600 text-white border-[#0F2942] dark:border-sky-500 shadow-xs'
                : 'bg-slate-50 dark:bg-[#0D1627] text-[#0F2942] dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{isRtl ? 'فلترة متقدمة' : 'Advanced Filters'}</span>
            {activeCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-[#8CCCF0] text-[#0F2942] text-[10px] font-extrabold leading-none tabular-nums">
                {activeCount}
              </span>
            )}
            {isExpanded ? (
              <ChevronUp className="w-3.5 h-3.5 opacity-80" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 opacity-80" />
            )}
          </button>

          {/* Quick "+ Add Custom Rule" shortcut */}
          <button
            type="button"
            onClick={() => addDynamicRule('project')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-sky-50 dark:bg-sky-500/15 hover:bg-sky-100 dark:hover:bg-sky-500/25 text-[#0F2942] dark:text-sky-300 border border-sky-200 dark:border-sky-500/30 transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            <span>{isRtl ? 'إضافة شرط فلترة' : 'Add Filter Rule'}</span>
          </button>

          {/* Saved Filter Presets Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowPresetsMenu(prev => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-[#131F35] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors"
            >
              <Bookmark className="w-3.5 h-3.5 text-amber-500" />
              <span>{isRtl ? 'فلاتر محفوظة' : 'Saved Filters'}</span>
              {savedPresets.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold tabular-nums">
                  {savedPresets.length}
                </span>
              )}
            </button>

            {showPresetsMenu && (
              <div className="absolute z-30 mt-1.5 w-72 bg-white dark:bg-[#111B2E] rounded-xl shadow-xl border border-slate-200 dark:border-slate-700 p-2 space-y-1 start-0">
                <div className="flex items-center justify-between px-2 py-1 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    {isRtl ? 'عمليات البحث المحفوظة' : 'Saved Filter Presets'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPresetsMenu(false)}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {savedPresets.length === 0 ? (
                  <p className="text-[11px] text-slate-400 dark:text-slate-500 text-center py-4 px-2">
                    {isRtl
                      ? 'لا توجد فلاتر محفوظة بعد. اختر شروطك ثم اضغط «حفظ كبحث جاهز».'
                      : 'No saved filters yet. Set your criteria and save a preset.'}
                  </p>
                ) : (
                  <div className="max-h-56 overflow-y-auto space-y-1">
                    {savedPresets.map(preset => (
                      <div
                        key={preset.id}
                        className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 group"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            applyPreset(preset);
                            setShowPresetsMenu(false);
                            onFiltersChanged?.();
                          }}
                          className="flex-1 text-start text-xs font-bold text-[#0F2942] dark:text-sky-300 hover:text-sky-700 dark:hover:text-sky-200 truncate"
                        >
                          {preset.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => deletePreset(preset.id)}
                          className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded opacity-70 group-hover:opacity-100"
                          title={isRtl ? 'حذف' : 'Delete'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Clear All Button */}
          {activeCount > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 border border-rose-200/80 dark:border-rose-500/30 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isRtl ? 'مسح الكل' : 'Clear All'}</span>
            </button>
          )}
        </div>

        {/* Right Side: Live Counter + Sort Dropdown */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-bold tabular-nums">
            <Filter className="w-3 h-3 text-[#173B5E] dark:text-sky-400" />
            <span>
              {isRtl
                ? `عرض ${visibleCandidatesCount} من أصل ${totalCandidatesCount} مرشح`
                : `Showing ${visibleCandidatesCount} of ${totalCandidatesCount}`}
            </span>
          </div>

          <div className="inline-flex items-center gap-1.5 bg-white dark:bg-[#131F35] border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 hidden sm:inline">
              {isRtl ? 'ترتيب:' : 'Sort:'}
            </span>
            <select
              value={filters.sortBy || 'newest'}
              onChange={e => updateFilter('sortBy', e.target.value as CandidateSortKey)}
              className="bg-transparent text-xs font-bold text-[#0F2942] dark:text-sky-300 focus:outline-hidden cursor-pointer dark:bg-[#131F35]"
            >
              <option value="newest">{isRtl ? 'الأحدث إضافة' : 'Newest First'}</option>
              <option value="exp_desc">{isRtl ? 'الأعلى سنوات خبرة' : 'Highest Experience'}</option>
              <option value="exp_asc">{isRtl ? 'الأقل سنوات خبرة' : 'Lowest Experience'}</option>
              <option value="interviewer_desc">{isRtl ? 'الأعلى في تقييم المقابلة' : 'Highest Interview Rating'}</option>
              <option value="ai_desc">{isRtl ? 'الأعلى في درجة AI' : 'Highest AI Score'}</option>
              <option value="salary_asc">{isRtl ? 'الأقل راتباً متوقعاً' : 'Lowest Expected Salary'}</option>
              <option value="salary_desc">{isRtl ? 'الأعلى راتباً متوقعاً' : 'Highest Expected Salary'}</option>
              <option value="name_asc">{isRtl ? 'الاسم أبجدياً (أ - ي)' : 'Name (A–Z)'}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Active Filter Chips Strip */}
      {activeChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {activeChips.map(chip => (
            <span
              key={chip.id}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#173B5E]/10 dark:bg-sky-500/15 text-[#0F2942] dark:text-sky-200 border border-[#173B5E]/20 dark:border-sky-400/30 text-[11px] font-bold"
            >
              <span>{chip.label}</span>
              <button
                type="button"
                onClick={chip.onRemove}
                className="p-0.5 rounded-full hover:bg-[#173B5E]/15 dark:hover:bg-sky-400/20 text-[#0F2942] dark:text-sky-300 transition-colors"
                title={isRtl ? 'إزالة هذا الشرط' : 'Remove filter'}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* COLLAPSIBLE HYBRID FILTER PANEL */}
      {isExpanded && (
        <div className="bg-slate-50/90 dark:bg-[#0D1627] rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 space-y-5 animate-in fade-in duration-200">
          {/* Part A: Quick Filters Grid */}
          <div className="space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-xs font-extrabold text-[#0F2942] dark:text-white flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span>{isRtl ? 'الفلاتر السريعة (أهم بنود السيرة الذاتية)' : 'Quick Filters'}</span>
              </h3>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {isRtl
                  ? 'يدعم البحث التلقائي بالعربية والإنجليزية مع اقتراحات ذكية'
                  : 'Bilingual Arabic/English matching with live suggestions'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {/* 1. Graduation Grade */}
              <div className="bg-white dark:bg-[#131F35] p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-700/80 space-y-1.5">
                <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  <GraduationCap className="w-3.5 h-3.5 text-[#173B5E] dark:text-sky-400" />
                  <span>{isRtl ? 'التقدير الأكاديمي' : 'Graduation Grade'}</span>
                </label>
                <select
                  value={filters.graduationGrade || ''}
                  onChange={e => updateFilter('graduationGrade', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#0D1627] text-xs font-semibold text-slate-800 dark:text-slate-100 focus:border-[#173B5E] dark:focus:border-sky-400 focus:outline-hidden"
                >
                  <option value="">{isRtl ? 'جميع التقديرات' : 'All Grades'}</option>
                  {GRADE_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>
                      {isRtl ? opt.labelAr : opt.labelEn}
                    </option>
                  ))}
                </select>
              </div>

              {/* 2. Experience Years */}
              <div className="bg-white dark:bg-[#131F35] p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-700/80 space-y-1.5">
                <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  <Briefcase className="w-3.5 h-3.5 text-[#173B5E] dark:text-sky-400" />
                  <span>{isRtl ? 'سنوات الخبرة (من – إلى)' : 'Experience (Min – Max)'}</span>
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={50}
                    placeholder={isRtl ? 'من' : 'Min'}
                    value={filters.minTotalExp}
                    onChange={e =>
                      updateFilter('minTotalExp', e.target.value === '' ? '' : Number(e.target.value))
                    }
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#0D1627] text-xs font-semibold text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:border-[#173B5E] dark:focus:border-sky-400 focus:outline-hidden tabular-nums"
                  />
                  <input
                    type="number"
                    min={0}
                    max={50}
                    placeholder={isRtl ? 'إلى' : 'Max'}
                    value={filters.maxTotalExp}
                    onChange={e =>
                      updateFilter('maxTotalExp', e.target.value === '' ? '' : Number(e.target.value))
                    }
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#0D1627] text-xs font-semibold text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:border-[#173B5E] dark:focus:border-sky-400 focus:outline-hidden tabular-nums"
                  />
                </div>
              </div>

              {/* 3. Projects */}
              <div className="bg-white dark:bg-[#131F35] p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-700/80 space-y-1.5">
                <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  <Building2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>{isRtl ? 'مشروع معين / نوع مشاريع' : 'Specific Project / Scope'}</span>
                </label>
                <input
                  type="text"
                  list="almasa-filter-projects"
                  placeholder={isRtl ? 'مثال: Metro أو KAFD...' : 'e.g. Metro, KAFD...'}
                  value={filters.projectName || ''}
                  onChange={e => updateFilter('projectName', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#0D1627] text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:border-[#173B5E] dark:focus:border-sky-400 focus:outline-hidden"
                />
              </div>

              {/* 4. Company */}
              <div className="bg-white dark:bg-[#131F35] p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-700/80 space-y-1.5">
                <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  <Building2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{isRtl ? 'شركة حالية أو سابقة' : 'Current or Past Company'}</span>
                </label>
                <input
                  type="text"
                  list="almasa-filter-companies"
                  placeholder={isRtl ? 'مثال: نسما، بن لادن، CCC...' : 'e.g. Nesma, Binladin...'}
                  value={filters.previousCompany || ''}
                  onChange={e => updateFilter('previousCompany', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#0D1627] text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:border-[#173B5E] dark:focus:border-sky-400 focus:outline-hidden"
                />
              </div>

              {/* 5. Technical / Software Skills */}
              <div className="bg-white dark:bg-[#131F35] p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-700/80 space-y-1.5">
                <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  <Wrench className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                  <span>{isRtl ? 'مهارة فنية أو برنامج (CAD/BIM)' : 'Skill or Software Tool'}</span>
                </label>
                <input
                  type="text"
                  list="almasa-filter-skills"
                  placeholder={isRtl ? 'مثال: Revit، ETABS، حصر كميات...' : 'e.g. Revit, ETABS...'}
                  value={filters.technicalSkill || ''}
                  onChange={e => updateFilter('technicalSkill', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#0D1627] text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:border-[#173B5E] dark:focus:border-sky-400 focus:outline-hidden"
                />
              </div>

              {/* 6. Interviewer Rating & Recommendation */}
              <div className="bg-white dark:bg-[#131F35] p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-700/80 space-y-1.5">
                <label className="flex items-center gap-1.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                  <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                  <span>{isRtl ? 'تقييم المقابلة (≥ %) والتوصية' : 'Interview Rating & Decision'}</span>
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    placeholder={isRtl ? '≥ 80%' : 'Min %'}
                    value={filters.minInterviewerRating ?? ''}
                    onChange={e =>
                      updateFilter(
                        'minInterviewerRating',
                        e.target.value === '' ? '' : Number(e.target.value)
                      )
                    }
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#0D1627] text-xs font-semibold text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:border-[#173B5E] dark:focus:border-sky-400 focus:outline-hidden tabular-nums"
                  />
                  <select
                    value={filters.interviewerRecommendation || ''}
                    onChange={e => updateFilter('interviewerRecommendation', e.target.value)}
                    className="w-full px-1.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#0D1627] text-[11px] font-semibold text-slate-800 dark:text-slate-100 focus:border-[#173B5E] dark:focus:border-sky-400 focus:outline-hidden"
                  >
                    <option value="">{isRtl ? 'كل التوصيات' : 'All Decisions'}</option>
                    {RECOMMENDATION_OPTIONS.map(opt => (
                      <option key={opt.value} value={opt.value}>
                        {isRtl ? opt.labelAr : opt.labelEn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 7. Expected Salary & Recruitment Status */}
              <div className="bg-white dark:bg-[#131F35] p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-700/80 space-y-1.5">
                <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  <DollarSign className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{isRtl ? 'أقصى راتب متوقع / الحالة' : 'Max Salary & Status'}</span>
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="number"
                    min={0}
                    step={500}
                    placeholder={isRtl ? 'أقصى راتب' : 'Max salary'}
                    value={filters.maxExpectedSalary ?? ''}
                    onChange={e =>
                      updateFilter(
                        'maxExpectedSalary',
                        e.target.value === '' ? '' : Number(e.target.value)
                      )
                    }
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#0D1627] text-xs font-semibold text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:border-[#173B5E] dark:focus:border-sky-400 focus:outline-hidden tabular-nums"
                  />
                  <select
                    value={filters.recruitmentStatus || ''}
                    onChange={e => updateFilter('recruitmentStatus', e.target.value)}
                    className="w-full px-1.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#0D1627] text-[11px] font-semibold text-slate-800 dark:text-slate-100 focus:border-[#173B5E] dark:focus:border-sky-400 focus:outline-hidden"
                  >
                    <option value="">{isRtl ? 'كل الحالات' : 'All Statuses'}</option>
                    {STATUS_OPTIONS.map(opt => (
                      <option key={opt.value} value={opt.value}>
                        {isRtl ? opt.labelAr : opt.labelEn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 8. Graduation Year & City/Location */}
              <div className="bg-white dark:bg-[#131F35] p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-700/80 space-y-1.5">
                <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  <MapPin className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400" />
                  <span>{isRtl ? 'المدينة / سنة التخرج (من)' : 'City / Grad Year (≥)'}</span>
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    list="almasa-filter-locations"
                    placeholder={isRtl ? 'المدينة...' : 'City...'}
                    value={filters.location || ''}
                    onChange={e => updateFilter('location', e.target.value)}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#0D1627] text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:border-[#173B5E] dark:focus:border-sky-400 focus:outline-hidden"
                  />
                  <input
                    type="number"
                    min={1975}
                    max={2035}
                    placeholder={isRtl ? 'تخرج من' : 'Grad ≥'}
                    value={filters.graduationYearFrom ?? ''}
                    onChange={e =>
                      updateFilter(
                        'graduationYearFrom',
                        e.target.value === '' ? '' : Number(e.target.value)
                      )
                    }
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#0D1627] text-xs font-semibold text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:border-[#173B5E] dark:focus:border-sky-400 focus:outline-hidden tabular-nums"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Part B: Dynamic Custom Rule Builder */}
          <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-extrabold text-[#0F2942] dark:text-white flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>
                    {isRtl
                      ? 'شروط فلترة مخصصة (فلترة على أي بند إضافي في السيرة الذاتية)'
                      : 'Custom Filter Rules (Filter on Any Field)'}
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {isRtl
                    ? 'اختر أي بند (الجامعة، الشهادات، اسم القائم بالمقابلة، فترة الإخطار، الخبرة بين قيمتين...) وأضف شروط متعددة معاً'
                    : 'Combine unlimited rules across university, certifications, interviewer, notice period, ranges, etc.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => addDynamicRule('university')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F2942] dark:bg-sky-600 hover:bg-[#173B5E] dark:hover:bg-sky-500 text-white text-xs font-bold shadow-2xs transition-colors"
              >
                <Plus className="w-3.5 h-3.5 text-[#8CCCF0]" />
                <span>{isRtl ? 'إضافة شرط جديد' : 'Add Custom Rule'}</span>
              </button>
            </div>

            {filters.dynamicRules && filters.dynamicRules.length > 0 && (
              <div className="space-y-2">
                {filters.dynamicRules.map((rule, idx) => {
                  const def = getFieldDefinition(rule.field);
                  const datalistId = getDatalistForField(rule.field);

                  return (
                    <div
                      key={rule.id}
                      className="flex flex-col sm:flex-row sm:items-center gap-2 bg-white dark:bg-[#131F35] p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 shadow-2xs"
                    >
                      <span className="text-[10px] font-extrabold text-slate-400 px-1.5 shrink-0">
                        {idx === 0 ? (isRtl ? 'حيث' : 'WHERE') : isRtl ? 'و' : 'AND'}
                      </span>

                      <select
                        value={rule.field}
                        onChange={e =>
                          updateDynamicRule(rule.id, { field: e.target.value as FilterFieldKey })
                        }
                        className="sm:w-56 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1627] text-xs font-bold text-[#0F2942] dark:text-sky-300 focus:border-[#173B5E] dark:focus:border-sky-400 focus:outline-hidden"
                      >
                        {groupedFieldDefs.map(([groupLabel, items]) => (
                          <optgroup key={groupLabel} label={groupLabel}>
                            {items.map(item => (
                              <option key={item.key} value={item.key}>
                                {isRtl ? item.labelAr : item.labelEn}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>

                      <select
                        value={rule.operator}
                        onChange={e =>
                          updateDynamicRule(rule.id, { operator: e.target.value as FilterOperator })
                        }
                        className="sm:w-44 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1627] text-xs font-semibold text-slate-700 dark:text-slate-200 focus:border-[#173B5E] dark:focus:border-sky-400 focus:outline-hidden"
                      >
                        {def.operators.map(op => (
                          <option key={op} value={op}>
                            {isRtl ? OPERATOR_LABELS[op].ar : OPERATOR_LABELS[op].en}
                          </option>
                        ))}
                      </select>

                      <div className="flex-1 flex items-center gap-2">
                        {def.type === 'select' && def.options ? (
                          <select
                            value={rule.value}
                            onChange={e => updateDynamicRule(rule.id, { value: e.target.value })}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1627] text-xs font-semibold text-slate-800 dark:text-slate-100 focus:border-[#173B5E] dark:focus:border-sky-400 focus:outline-hidden"
                          >
                            <option value="">{isRtl ? '— اختر القيمة —' : '— Select —'}</option>
                            {def.options.map(opt => (
                              <option key={opt.value} value={opt.value}>
                                {isRtl ? opt.labelAr : opt.labelEn}
                              </option>
                            ))}
                          </select>
                        ) : def.type === 'number' && rule.operator === 'between' ? (
                          <div className="w-full grid grid-cols-2 gap-2">
                            <input
                              type="number"
                              placeholder={isRtl ? 'من' : 'From'}
                              value={rule.value}
                              onChange={e => updateDynamicRule(rule.id, { value: e.target.value })}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1627] text-xs font-semibold text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:border-[#173B5E] dark:focus:border-sky-400 focus:outline-hidden"
                            />
                            <input
                              type="number"
                              placeholder={isRtl ? 'إلى' : 'To'}
                              value={rule.valueTo || ''}
                              onChange={e => updateDynamicRule(rule.id, { valueTo: e.target.value })}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1627] text-xs font-semibold text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:border-[#173B5E] dark:focus:border-sky-400 focus:outline-hidden"
                            />
                          </div>
                        ) : def.type === 'number' ? (
                          <input
                            type="number"
                            placeholder={isRtl ? def.placeholderAr : def.placeholderEn}
                            value={rule.value}
                            onChange={e => updateDynamicRule(rule.id, { value: e.target.value })}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1627] text-xs font-semibold text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:border-[#173B5E] dark:focus:border-sky-400 focus:outline-hidden"
                          />
                        ) : (
                          <input
                            type="text"
                            list={datalistId}
                            placeholder={isRtl ? def.placeholderAr : def.placeholderEn}
                            value={rule.value}
                            onChange={e => updateDynamicRule(rule.id, { value: e.target.value })}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1627] text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:border-[#173B5E] dark:focus:border-sky-400 focus:outline-hidden"
                          />
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => removeDynamicRule(rule.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 rounded-lg transition-colors self-end sm:self-center"
                        title={isRtl ? 'حذف الشرط' : 'Delete rule'}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Part C: Save Preset Footer Bar */}
          <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <input
                type="text"
                value={presetNameInput}
                onChange={e => setPresetNameInput(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') handleSavePreset();
                }}
                placeholder={
                  isRtl
                    ? 'احفظ هذا الفلتر باسم (مثال: مهندسين مكتب فني +7 سنوات)...'
                    : 'Save current filter as preset...'
                }
                className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131F35] text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:border-[#173B5E] dark:focus:border-sky-400 focus:outline-hidden"
              />
              <button
                type="button"
                disabled={!presetNameInput.trim()}
                onClick={handleSavePreset}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white text-xs font-bold transition-colors shrink-0"
              >
                {presetSavedBanner ? (
                  <BookmarkCheck className="w-3.5 h-3.5" />
                ) : (
                  <Bookmark className="w-3.5 h-3.5" />
                )}
                <span>
                  {presetSavedBanner
                    ? isRtl
                      ? 'تم الحفظ!'
                      : 'Saved!'
                    : isRtl
                    ? 'حفظ الفلتر'
                    : 'Save Preset'}
                </span>
              </button>
            </div>

            <div className="flex items-center gap-2 justify-end">
              {activeCount > 0 && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{isRtl ? 'إعادة ضبط الفلاتر' : 'Reset Filters'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsExpanded(false)}
                className="px-3.5 py-1.5 rounded-lg bg-white dark:bg-[#131F35] border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors"
              >
                {isRtl ? 'إغلاق لوحة الفلاتر' : 'Hide Filters'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
