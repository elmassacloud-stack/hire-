import React, { useState, useRef, useEffect } from 'react';
import {
  History,
  Clock,
  Trash2,
  X,
  ChevronDown,
  Search,
  Briefcase,
  Layers,
  MapPin,
  Sparkles,
  Award,
  ArrowRight,
  ArrowLeft,
  Check,
} from 'lucide-react';
import { RecentSearchItem, FilterCriteria, JobVacancy, Language } from '../../types';
import { useLanguage } from '../../context/LanguageContext';
import { areFiltersEqual } from '../../context/RecruitmentContext';

interface RecentSearchesDropdownProps {
  recentSearches: RecentSearchItem[];
  currentQuery: string;
  currentFilters: FilterCriteria;
  vacancies: JobVacancy[];
  onApplySearch: (item: RecentSearchItem) => void;
  onRemoveSearch: (id: string) => void;
  onClearAll: () => void;
}

export function formatRelativeTime(timestamp: number, language: Language): string {
  const diffSec = Math.floor((Date.now() - timestamp) / 1000);
  if (diffSec < 45) {
    return language === 'ar' ? 'الآن' : 'Just now';
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return language === 'ar' ? `منذ ${diffMin} د` : `${diffMin}m ago`;
  }
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    return language === 'ar' ? `منذ ${diffHours} س` : `${diffHours}h ago`;
  }
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) {
    return language === 'ar' ? `منذ ${diffDays} يوم` : `${diffDays}d ago`;
  }
  const date = new Date(timestamp);
  return date.toLocaleDateString(language === 'ar' ? 'ar-EG' : 'en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export const RecentSearchesDropdown: React.FC<RecentSearchesDropdownProps> = ({
  recentSearches,
  currentQuery,
  currentFilters,
  vacancies,
  onApplySearch,
  onRemoveSearch,
  onClearAll,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const { language, t, isRtl } = useLanguage();

  // Close when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const vacancyMap = React.useMemo(() => {
    const map: Record<string, string> = {};
    vacancies.forEach(v => {
      map[v.id] = v.jobTitle;
    });
    return map;
  }, [vacancies]);

  // Generate badges/chips describing a saved search item
  const renderSearchSummaryChips = (item: RecentSearchItem) => {
    const chips: React.ReactNode[] = [];
    const f = item.filters;

    if (item.searchQuery?.trim()) {
      chips.push(
        <span
          key="query"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 dark:bg-sky-500/15 text-blue-800 dark:text-sky-300 text-[11px] font-medium border border-blue-200/80 dark:border-sky-500/30"
          title={`${t.candidates.searchKeywords}: ${item.searchQuery}`}
        >
          <Search className="w-3 h-3 shrink-0 text-blue-600 dark:text-sky-400" />
          <span className="truncate max-w-[120px]">"{item.searchQuery}"</span>
        </span>
      );
    }

    if (f.vacancyId) {
      const title = vacancyMap[f.vacancyId] || f.vacancyId;
      chips.push(
        <span
          key="vacancy"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-500/15 text-indigo-800 dark:text-indigo-300 text-[11px] font-medium border border-indigo-200/80 dark:border-indigo-500/30"
          title={`${t.filters.vacancy}: ${title}`}
        >
          <Briefcase className="w-3 h-3 shrink-0 text-indigo-600 dark:text-indigo-400" />
          <span className="truncate max-w-[130px]">{title}</span>
        </span>
      );
    }

    if (f.recruitmentStatus) {
      const statusLabel =
        (t.pipeline?.stages as Record<string, string>)?.[f.recruitmentStatus] || f.recruitmentStatus;
      chips.push(
        <span
          key="status"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-500/15 text-amber-900 dark:text-amber-300 text-[11px] font-medium border border-amber-200/80 dark:border-amber-500/30"
          title={`${t.filters.recruitmentStatus}: ${statusLabel}`}
        >
          <Layers className="w-3 h-3 shrink-0 text-amber-600 dark:text-amber-400" />
          <span className="truncate max-w-[110px]">{statusLabel}</span>
        </span>
      );
    }

    if (f.minTotalExp !== '') {
      chips.push(
        <span
          key="exp"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-[11px] font-medium border border-slate-200 dark:border-slate-700"
        >
          <Clock className="w-3 h-3 shrink-0 text-slate-500 dark:text-slate-400" />
          <span>
            Exp ≥ {f.minTotalExp} {t.candidates.years}
          </span>
        </span>
      );
    }

    if (f.minRelExp !== '') {
      chips.push(
        <span
          key="relExp"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-[11px] font-medium border border-slate-200 dark:border-slate-700"
        >
          <Clock className="w-3 h-3 shrink-0 text-slate-500 dark:text-slate-400" />
          <span>
            Rel ≥ {f.minRelExp} {t.candidates.years}
          </span>
        </span>
      );
    }

    if (f.technicalSkill?.trim()) {
      chips.push(
        <span
          key="techSkill"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 text-[11px] font-medium border border-emerald-200/80 dark:border-emerald-500/30"
          title={`${t.filters.technicalSkills}: ${f.technicalSkill}`}
        >
          <Award className="w-3 h-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span className="truncate max-w-[110px]">{f.technicalSkill}</span>
        </span>
      );
    }

    if (f.softwareSkill?.trim()) {
      chips.push(
        <span
          key="softSkill"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-500/15 text-teal-800 dark:text-teal-300 text-[11px] font-medium border border-teal-200/80 dark:border-teal-500/30"
          title={`${t.filters.softwareProficiency}: ${f.softwareSkill}`}
        >
          <Sparkles className="w-3 h-3 shrink-0 text-teal-600 dark:text-teal-400" />
          <span className="truncate max-w-[110px]">{f.softwareSkill}</span>
        </span>
      );
    }

    if (f.location?.trim()) {
      chips.push(
        <span
          key="location"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-500/15 text-rose-800 dark:text-rose-300 text-[11px] font-medium border border-rose-200/80 dark:border-rose-500/30"
          title={`${t.filters.location}: ${f.location}`}
        >
          <MapPin className="w-3 h-3 shrink-0 text-rose-600 dark:text-rose-400" />
          <span className="truncate max-w-[100px]">{f.location}</span>
        </span>
      );
    }

    if (f.minScore !== '') {
      chips.push(
        <span
          key="score"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-50 dark:bg-violet-500/15 text-violet-800 dark:text-violet-300 text-[11px] font-medium border border-violet-200/80 dark:border-violet-500/30"
          title={`${t.filters.minScore}: ${f.minScore}%`}
        >
          <Sparkles className="w-3 h-3 shrink-0 text-violet-600 dark:text-violet-400" />
          <span>≥ {f.minScore}%</span>
        </span>
      );
    }

    return chips;
  };

  return (
    <div className="relative inline-block text-start" ref={dropdownRef}>
      {/* Dropdown Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        aria-haspopup="true"
        aria-expanded={isOpen}
        title={t.candidates.recentSearches}
        className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all border ${
          isOpen
            ? 'bg-[#0F2942] dark:bg-sky-600 text-white border-[#0F2942] dark:border-sky-500 shadow-sm'
            : recentSearches.length > 0
            ? 'bg-blue-50/70 dark:bg-sky-500/15 hover:bg-blue-100/80 dark:hover:bg-sky-500/25 text-[#0F2942] dark:text-sky-200 border-blue-200/90 dark:border-sky-500/30 shadow-2xs'
            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700 border-slate-200 dark:border-slate-700'
        }`}
      >
        <History className={`w-4 h-4 shrink-0 ${isOpen ? 'text-white' : 'text-[#0F2942] dark:text-sky-400'}`} />
        <span>{t.candidates.recentSearches}</span>
        {recentSearches.length > 0 && (
          <span
            className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
              isOpen ? 'bg-white/20 text-white' : 'bg-[#0F2942] dark:bg-sky-600 text-white'
            }`}
          >
            {recentSearches.length}
          </span>
        )}
        <ChevronDown
          className={`w-3.5 h-3.5 transition-transform duration-200 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {/* Popover Menu */}
      {isOpen && (
        <div
          className={`absolute mt-2 z-50 w-80 sm:w-96 rounded-2xl bg-white dark:bg-[#111B2E] border border-slate-200/90 dark:border-slate-700 shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 ${
            isRtl ? 'left-0 sm:left-0 origin-top-left' : 'right-0 sm:right-0 origin-top-right'
          }`}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 bg-slate-50 dark:bg-[#0D1627] border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-[#0F2942]/10 dark:bg-sky-500/15 flex items-center justify-center text-[#0F2942] dark:text-sky-400">
                <Clock className="w-3.5 h-3.5" />
              </div>
              <span className="text-xs font-bold text-[#0F2942] dark:text-white">
                {t.candidates.recentSearches}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium tabular-nums">
                ({recentSearches.length}/5)
              </span>
            </div>

            {recentSearches.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                }}
                className="inline-flex items-center gap-1 text-[11px] text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 font-semibold hover:underline"
              >
                <Trash2 className="w-3 h-3" />
                <span>{t.candidates.clearRecentSearches}</span>
              </button>
            )}
          </div>

          {/* List Content */}
          <div className="max-h-[380px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 scrollbar-thin">
            {recentSearches.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <div className="w-10 h-10 mx-auto rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                  <History className="w-5 h-5" />
                </div>
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {t.candidates.noRecentSearches}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed px-2">
                  {t.candidates.noRecentSearchesDesc}
                </p>
              </div>
            ) : (
              recentSearches.map((item, idx) => {
                const isActive = areFiltersEqual(
                  item.searchQuery,
                  item.filters,
                  currentQuery,
                  currentFilters
                );
                const chips = renderSearchSummaryChips(item);

                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      onApplySearch(item);
                      setIsOpen(false);
                    }}
                    className={`group relative p-3 transition-colors cursor-pointer text-start ${
                      isActive
                        ? 'bg-sky-50/70 dark:bg-sky-500/15 hover:bg-sky-50 dark:hover:bg-sky-500/20'
                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/50 bg-white dark:bg-[#111B2E]'
                    }`}
                  >
                    {/* Item Top row: Index, Time & Active indicator & Remove button */}
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-1.5">
                        <span className="w-4 h-4 rounded-full bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-200 text-[10px] font-bold flex items-center justify-center tabular-nums">
                          {idx + 1}
                        </span>
                        <span className="text-[11px] font-medium text-slate-400 flex items-center gap-1">
                          <Clock className="w-2.5 h-2.5" />
                          {formatRelativeTime(item.timestamp, language)}
                        </span>
                        {isActive && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
                            <Check className="w-2.5 h-2.5" />
                            {t.candidates.activeFilterCombo}
                          </span>
                        )}
                      </div>

                      {/* Remove single search button */}
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          onRemoveSearch(item.id);
                        }}
                        title={t.candidates.removeSearch}
                        className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 p-1 rounded-md hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Filter Combination Chips */}
                    <div className="flex flex-wrap gap-1.5 my-1">
                      {chips.length > 0 ? (
                        chips
                      ) : (
                        <span className="text-[11px] text-slate-400 italic">
                          {isRtl ? 'بحث عام' : 'General search'}
                        </span>
                      )}
                    </div>

                    {/* Action Hint on Hover */}
                    <div className="flex items-center justify-end gap-1 mt-1.5 pt-1 border-t border-slate-100/60 dark:border-slate-800 text-[10px] font-semibold text-[#0F2942] dark:text-sky-400 opacity-75 group-hover:opacity-100 transition-opacity">
                      <span>{t.candidates.reapplySearch}</span>
                      {isRtl ? (
                        <ArrowLeft className="w-3 h-3 group-hover:-translate-x-0.5 transition-transform" />
                      ) : (
                        <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer quick hint */}
          {recentSearches.length > 0 && (
            <div className="px-4 py-2 bg-slate-50/80 dark:bg-[#0D1627] border-t border-slate-100 dark:border-slate-800 text-[10px] text-slate-500 dark:text-slate-400 text-center">
              {isRtl
                ? 'يتم تحديث آخر 5 عمليات بحث تلقائياً وحفظها محلياً'
                : 'Last 5 searches are updated automatically and stored in local storage'}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
