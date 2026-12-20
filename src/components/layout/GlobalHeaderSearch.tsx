import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  Search,
  X,
  Eye,
  Download,
  Loader2,
  Phone,
  Briefcase,
  Building2,
  FileText,
  AlertCircle,
} from 'lucide-react';
import { Candidate } from '../../types';
import { useRecruitment } from '../../context/RecruitmentContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  getCandidateDisplayNames,
  normalizeArabicText,
  translateArabicRole,
} from '../../utils/arabicTranslationUtils';
import {
  CATEGORIES_CONFIG,
  detectCandidateCategory,
  getCategoryMeta,
} from '../../utils/categoryClassifier';
import { fetchCvBlobFromR2 } from '../../services/r2Service';
import { fetchCandidateCvBase64 } from '../../services/firestoreService';

interface GlobalHeaderSearchProps {
  onSelectCandidate: (candidate: Candidate) => void;
  onViewCandidateCv: (candidate: Candidate) => void;
}

const MAX_DROPDOWN_RESULTS = 8;

function base64ToBlob(base64Data: string, mimeType: string): Blob {
  const cleaned = base64Data.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'application/pdf' });
}

function getDigitsOnly(value: string): string {
  return (value || '').replace(/\D+/g, '');
}

function scoreCandidateMatch(
  cand: Candidate,
  queryNorm: string,
  queryLower: string,
  queryDigits: string
): number {
  const rawNameNorm = normalizeArabicText(cand.fullName || '');
  const arNameNorm = normalizeArabicText(cand.fullNameAr || cand.fullNameArabic || '');
  const enNameNorm = normalizeArabicText(cand.fullNameEn || '');

  const catId = cand.category || detectCandidateCategory(cand);
  const catMeta = CATEGORIES_CONFIG.find(c => c.id === catId);
  const deptNorm = normalizeArabicText(
    `${cand.department || ''} ${catMeta?.titleAr || ''} ${catMeta?.titleEn || ''} ${catId}`
  );
  const jobTitleNorm = normalizeArabicText(
    `${cand.appliedJobTitle || ''} ${cand.currentJobTitle || ''} ${translateArabicRole(
      cand.currentJobTitle
    )} ${translateArabicRole(cand.appliedJobTitle)}`
  );
  const keywordsNorm = normalizeArabicText((cand.searchKeywords || []).join(' '));
  const fileNameNorm = normalizeArabicText(`${cand.cvOriginalFileName || ''} ${cand.fileName || ''}`);
  const emailLower = (cand.email || '').toLowerCase();
  const phoneRaw = (cand.phone || '').toLowerCase();
  const phoneDigits = getDigitsOnly(cand.phone || '');

  let score = 0;

  // Name matches (highest priority)
  if (arNameNorm === queryNorm || enNameNorm === queryNorm || rawNameNorm === queryNorm) {
    score = Math.max(score, 120);
  } else if (
    arNameNorm.startsWith(queryNorm) ||
    enNameNorm.startsWith(queryNorm) ||
    rawNameNorm.startsWith(queryNorm)
  ) {
    score = Math.max(score, 100);
  } else if (
    arNameNorm.includes(queryNorm) ||
    enNameNorm.includes(queryNorm) ||
    rawNameNorm.includes(queryNorm)
  ) {
    score = Math.max(score, 85);
  }

  // Contact matches
  if (phoneRaw.includes(queryLower) || (queryDigits.length >= 3 && phoneDigits.includes(queryDigits))) {
    score = Math.max(score, 80);
  }
  if (emailLower.includes(queryLower)) {
    score = Math.max(score, 78);
  }

  // Job title & department matches
  if (jobTitleNorm.includes(queryNorm)) {
    score = Math.max(score, 70);
  }
  if (deptNorm.includes(queryNorm)) {
    score = Math.max(score, 60);
  }

  // Original file name match
  if (fileNameNorm.includes(queryNorm)) {
    score = Math.max(score, 58);
  }

  // Bilingual searchKeywords match
  if (keywordsNorm.includes(queryNorm)) {
    score = Math.max(score, 50);
  }

  return score;
}

export const GlobalHeaderSearch: React.FC<GlobalHeaderSearchProps> = ({
  onSelectCandidate,
  onViewCandidateCv,
}) => {
  const { candidates } = useRecruitment();
  const { language, isRtl } = useLanguage();
  const isAr = language === 'ar';

  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [isMobileModalOpen, setIsMobileModalOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const desktopInputRef = useRef<HTMLInputElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);

  // Instant in-memory bilingual search (0 extra Firestore reads)
  const { topResults, totalMatches } = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) return { topResults: [] as Candidate[], totalMatches: 0 };

    const queryNorm = normalizeArabicText(trimmed);
    const queryLower = trimmed.toLowerCase();
    const queryDigits = getDigitsOnly(trimmed);

    const scored: { candidate: Candidate; score: number }[] = [];
    for (const cand of candidates) {
      const score = scoreCandidateMatch(cand, queryNorm, queryLower, queryDigits);
      if (score > 0) {
        scored.push({ candidate: cand, score });
      }
    }

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return (b.candidate.createdAt || '').localeCompare(a.candidate.createdAt || '');
    });

    return {
      topResults: scored.slice(0, MAX_DROPDOWN_RESULTS).map(s => s.candidate),
      totalMatches: scored.length,
    };
  }, [candidates, query]);

  // Reset active highlight whenever query changes
  useEffect(() => {
    setActiveIndex(-1);
    setActionError(null);
  }, [query]);

  // Global keyboard shortcuts: Ctrl+K / Cmd+K / `/` to focus; Escape to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        !target
          ? false
          : target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (window.innerWidth < 768) {
          setIsMobileModalOpen(true);
          setIsOpen(true);
          setTimeout(() => mobileInputRef.current?.focus(), 40);
        } else {
          desktopInputRef.current?.focus();
          setIsOpen(true);
        }
        return;
      }

      if (e.key === '/' && !isEditable && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        if (window.innerWidth < 768) {
          setIsMobileModalOpen(true);
          setIsOpen(true);
          setTimeout(() => mobileInputRef.current?.focus(), 40);
        } else {
          desktopInputRef.current?.focus();
          setIsOpen(true);
        }
        return;
      }

      if (e.key === 'Escape' && (isOpen || isMobileModalOpen)) {
        setIsOpen(false);
        setIsMobileModalOpen(false);
        setActiveIndex(-1);
        setActionError(null);
        desktopInputRef.current?.blur();
        mobileInputRef.current?.blur();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isMobileModalOpen]);

  // Close desktop dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (isMobileModalOpen) return;
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isMobileModalOpen]);

  const closeAll = useCallback(() => {
    setIsOpen(false);
    setIsMobileModalOpen(false);
    setActiveIndex(-1);
    setActionError(null);
  }, []);

  const handleClear = useCallback((focusInput?: boolean) => {
    setQuery('');
    setActiveIndex(-1);
    setActionError(null);
    if (focusInput) {
      if (isMobileModalOpen) {
        mobileInputRef.current?.focus();
      } else {
        desktopInputRef.current?.focus();
      }
    }
  }, [isMobileModalOpen]);

  const handleRowSelect = useCallback(
    (cand: Candidate) => {
      onSelectCandidate(cand);
      closeAll();
    },
    [closeAll, onSelectCandidate]
  );

  const handleViewCv = useCallback(
    (e: React.MouseEvent, cand: Candidate) => {
      e.stopPropagation();
      setActionError(null);
      onViewCandidateCv(cand);
      closeAll();
    },
    [closeAll, onViewCandidateCv]
  );

  const handleDownloadCv = useCallback(
    async (e: React.MouseEvent, cand: Candidate) => {
      e.stopPropagation();
      setActionError(null);
      const cid = cand.candidateId || cand.id;
      const resolvedFileName =
        cand.fileName || cand.cvOriginalFileName || `${cand.fullName || 'Candidate'}_CV.pdf`;
      const resolvedMimeType =
        cand.fileType || cand.mimeType || cand.cvMimeType || 'application/pdf';

      setDownloadingId(cid);
      try {
        let blob: Blob | null = null;
        if (cand.r2Key) {
          const result = await fetchCvBlobFromR2(cand.r2Key, resolvedMimeType);
          blob = result.blob;
        } else {
          const base64 = await fetchCandidateCvBase64(cand);
          if (base64) {
            blob = base64ToBlob(base64, resolvedMimeType);
          }
        }

        if (!blob) {
          throw new Error(
            isAr
              ? 'ملف السيرة الذاتية غير متوفر للتنزيل لهذا المرشح.'
              : 'No CV file is available to download for this candidate.'
          );
        }

        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = resolvedFileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
      } catch (err: any) {
        console.error('[GlobalHeaderSearch] Failed to download CV:', err);
        setActionError(
          err?.message ||
            (isAr
              ? 'تعذر تحميل ملف السيرة الذاتية من Cloudflare R2.'
              : 'Failed to download CV file from Cloudflare R2.')
        );
      } finally {
        setDownloadingId(null);
      }
    },
    [isAr]
  );

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!query.trim()) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) setIsOpen(true);
      if (topResults.length > 0) {
        setActiveIndex(prev => (prev + 1) % topResults.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (topResults.length > 0) {
        setActiveIndex(prev => (prev <= 0 ? topResults.length - 1 : prev - 1));
      }
    } else if (e.key === 'Enter' && topResults.length > 0) {
      e.preventDefault();
      const target = topResults[activeIndex >= 0 ? activeIndex : 0];
      if (target) handleRowSelect(target);
    }
  };

  const showDropdown = isOpen && query.trim().length > 0;

  const renderResultsList = () => (
    <div className="bg-white dark:bg-[#111B2E] text-slate-900 dark:text-slate-100 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700/90 overflow-hidden">
      {/* Header Count Bar */}
      <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px]">
        <span className="font-bold text-[#0F2942] dark:text-sky-300">
          {totalMatches === 0
            ? isAr
              ? 'لا توجد نتائج مطابقة'
              : 'No matching candidates'
            : totalMatches > MAX_DROPDOWN_RESULTS
            ? isAr
              ? `عرض أول ${MAX_DROPDOWN_RESULTS} من أصل ${totalMatches} نتيجة`
              : `Showing top ${MAX_DROPDOWN_RESULTS} of ${totalMatches} matches`
            : isAr
            ? `تم العثور على ${totalMatches} ${totalMatches === 1 ? 'مرشح' : 'نتائج'}`
            : `${totalMatches} ${totalMatches === 1 ? 'match' : 'matches'} found`}
        </span>
        <span className="text-[10px] text-slate-400 dark:text-slate-500 hidden sm:inline">
          {isAr ? 'بحث فوري في الذاكرة (0 قراءات Firestore)' : 'Instant in-memory search'}
        </span>
      </div>

      {/* Download / Action Error Banner */}
      {actionError && (
        <div className="px-4 py-2 bg-rose-50 dark:bg-rose-500/15 border-b border-rose-200 dark:border-rose-500/30 flex items-center gap-2 text-[11px] text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span className="flex-1">{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="p-0.5 hover:opacity-75"
            aria-label={isAr ? 'إغلاق التنبيه' : 'Dismiss error'}
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Results Body */}
      {topResults.length === 0 ? (
        <div className="px-6 py-8 text-center">
          <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 flex items-center justify-center mx-auto mb-2.5">
            <Search className="w-5 h-5" />
          </div>
          <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
            {isAr
              ? `لم يتم العثور على نتائج لـ "${query.trim()}"`
              : `No results found for "${query.trim()}"`}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {isAr
              ? 'جرّب البحث بالاسم بالعربية أو الإنجليزية، المسمى الوظيفي، القسم، رقم الهاتف، أو اسم الملف.'
              : 'Try searching by Arabic/English name, job title, department, phone, or CV file name.'}
          </p>
        </div>
      ) : (
        <ul className="max-h-[60vh] md:max-h-[420px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
          {topResults.map((cand, index) => {
            const cid = cand.candidateId || cand.id;
            const { primaryName, secondaryName } = getCandidateDisplayNames(cand, isRtl);
            const catMeta = getCategoryMeta(cand.category || detectCandidateCategory(cand));
            const roleText = isRtl
              ? translateArabicRole(cand.currentJobTitle || cand.appliedJobTitle)
              : cand.currentJobTitle || cand.appliedJobTitle || '';
            const hasCvFile = Boolean(cand.r2Key || (cand.totalChunks && cand.totalChunks > 0) || cand.cvBase64Data);
            const isHighlighted = index === activeIndex;
            const isDownloading = downloadingId === cid;

            return (
              <li
                key={cid}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => handleRowSelect(cand)}
                className={`px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                  isHighlighted
                    ? 'bg-sky-50 dark:bg-sky-500/15'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                {/* Candidate Info */}
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <div className="w-9 h-9 rounded-xl bg-[#0F2942]/10 dark:bg-sky-400/15 text-[#0F2942] dark:text-[#8CCCF0] flex items-center justify-center shrink-0 mt-0.5 border border-[#0F2942]/10 dark:border-sky-400/20">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate max-w-[260px]">
                        {primaryName}
                      </span>
                    </div>
                    {secondaryName && (
                      <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate leading-tight">
                        {secondaryName}
                      </p>
                    )}
                    <div className="flex items-center flex-wrap gap-x-3 gap-y-1 mt-1 text-[10px] sm:text-[11px] text-slate-600 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1 font-semibold text-[#173B5E] dark:text-sky-300 bg-sky-50 dark:bg-sky-500/15 border border-sky-200/70 dark:border-sky-500/25 px-1.5 py-0.5 rounded-md">
                        <Building2 className="w-2.5 h-2.5 shrink-0" />
                        {isAr ? catMeta.titleAr : catMeta.titleEn}
                      </span>
                      {roleText && (
                        <span className="inline-flex items-center gap-1 truncate max-w-[180px]">
                          <Briefcase className="w-2.5 h-2.5 shrink-0 text-slate-400" />
                          <span className="truncate">{roleText}</span>
                        </span>
                      )}
                      {cand.phone && (
                        <span
                          dir="ltr"
                          className="inline-flex items-center gap-1 font-mono text-slate-500 dark:text-slate-400"
                        >
                          <Phone className="w-2.5 h-2.5 shrink-0 text-slate-400" />
                          {cand.phone}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Quick Actions: View CV & Download */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={e => handleViewCv(e, cand)}
                    title={isAr ? 'عرض السيرة الذاتية' : 'View CV'}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0F2942] hover:bg-[#173B5E] dark:bg-sky-500/20 dark:hover:bg-sky-500/30 text-white dark:text-sky-200 text-[11px] font-semibold transition-colors border border-transparent dark:border-sky-400/30"
                  >
                    <Eye className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">{isAr ? 'عرض CV' : 'View CV'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isDownloading || !hasCvFile}
                    onClick={e => handleDownloadCv(e, cand)}
                    title={
                      !hasCvFile
                        ? isAr
                          ? 'لا يوجد ملف مرفق'
                          : 'No CV file attached'
                        : isAr
                        ? 'تحميل السيرة الذاتية'
                        : 'Download CV'
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold transition-colors border border-slate-200 dark:border-slate-700 disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    {isDownloading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    ) : (
                      <Download className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span className="hidden sm:inline">{isAr ? 'تحميل' : 'Download'}</span>
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Footer Keyboard Hints */}
      <div className="px-4 py-2 bg-slate-50 dark:bg-slate-900/70 border-t border-slate-200/80 dark:border-slate-800 hidden sm:flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-3">
          <span>
            <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[10px]">
              ↑↓
            </kbd>{' '}
            {isAr ? 'للتنقل' : 'Navigate'}
          </span>
          <span>
            <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[10px]">
              Enter
            </kbd>{' '}
            {isAr ? 'لفتح الملف' : 'Open'}
          </span>
          <span>
            <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[10px]">
              Esc
            </kbd>{' '}
            {isAr ? 'للإغلاق' : 'Close'}
          </span>
        </div>
        <span>
          {isAr ? 'اضغط على النتيجة لفتح تفاصيل المرشح' : 'Click a result to open dossier'}
        </span>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop / Tablet Persistent Search Bar */}
      <div
        ref={containerRef}
        className="hidden md:block relative flex-1 max-w-xl mx-2 lg:mx-4"
      >
        <div className="relative flex items-center h-10 rounded-xl bg-white/10 hover:bg-white/15 focus-within:bg-white/20 dark:bg-slate-800/80 dark:hover:bg-slate-800 dark:focus-within:bg-slate-800 border border-white/15 focus-within:border-[#8CCCF0]/80 focus-within:ring-2 focus-within:ring-sky-400/30 transition-all">
          <Search
            className={`w-4 h-4 text-[#8CCCF0] shrink-0 pointer-events-none ${
              isRtl ? 'mr-3 ml-2' : 'ml-3 mr-2'
            }`}
          />
          <input
            ref={desktopInputRef}
            type="text"
            value={query}
            onFocus={() => setIsOpen(true)}
            onChange={e => {
              setQuery(e.target.value);
              if (!isOpen) setIsOpen(true);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder={
              isAr
                ? 'ابحث عن مرشح أو سيرة ذاتية (عربي / English)...'
                : 'Search candidates or CVs (English / عربي)...'
            }
            aria-label={isAr ? 'بحث سريع في المرشحين والسير الذاتية' : 'Global candidate search'}
            className="flex-1 min-w-0 bg-transparent text-white placeholder-slate-300/80 text-xs sm:text-[13px] font-medium focus:outline-none py-2"
          />

          {query ? (
            <button
              type="button"
              onClick={() => handleClear(true)}
              aria-label={isAr ? 'مسح البحث' : 'Clear search'}
              className={`p-1 rounded-lg text-slate-300 hover:text-white hover:bg-white/15 transition-colors shrink-0 ${
                isRtl ? 'ml-2' : 'mr-2'
              }`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <div
              className={`hidden lg:flex items-center gap-1 pointer-events-none shrink-0 ${
                isRtl ? 'ml-2.5' : 'mr-2.5'
              }`}
            >
              <kbd className="px-1.5 py-0.5 rounded-md bg-white/10 border border-white/15 text-[10px] font-mono text-slate-200/90 leading-none">
                Ctrl+K
              </kbd>
              <span className="text-[10px] text-slate-300/60">/</span>
              <kbd className="px-1.5 py-0.5 rounded-md bg-white/10 border border-white/15 text-[10px] font-mono text-slate-200/90 leading-none">
                /
              </kbd>
            </div>
          )}
        </div>

        {/* Instant Dropdown Results */}
        {showDropdown && (
          <div className="absolute left-0 right-0 top-full mt-2 z-50">
            {renderResultsList()}
          </div>
        )}
      </div>

      {/* Mobile Search Trigger Button */}
      <button
        type="button"
        onClick={() => {
          setIsMobileModalOpen(true);
          setIsOpen(true);
          setTimeout(() => mobileInputRef.current?.focus(), 40);
        }}
        className="md:hidden p-2 rounded-xl bg-white/10 hover:bg-white/15 dark:bg-slate-800/80 dark:hover:bg-slate-700/80 text-white transition-colors border border-white/15 dark:border-slate-700 shrink-0"
        aria-label={isAr ? 'فتح البحث السريع' : 'Open global search'}
        title={isAr ? 'بحث سريع' : 'Quick Search'}
      >
        <Search className="w-4 h-4 text-[#8CCCF0]" />
      </button>

      {/* Mobile Quick Search Overlay */}
      {isMobileModalOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex flex-col">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm"
            onClick={closeAll}
          />

          {/* Search Sheet */}
          <div className="relative z-10 p-3 bg-[#0F2942] dark:bg-[#0B1526] border-b border-white/10 shadow-xl">
            <div className="flex items-center gap-2">
              <div className="relative flex-1 flex items-center h-11 rounded-xl bg-white/12 border border-[#8CCCF0]/60 ring-2 ring-sky-400/20">
                <Search
                  className={`w-4 h-4 text-[#8CCCF0] shrink-0 ${
                    isRtl ? 'mr-3 ml-2' : 'ml-3 mr-2'
                  }`}
                />
                <input
                  ref={mobileInputRef}
                  type="text"
                  value={query}
                  onChange={e => {
                    setQuery(e.target.value);
                    if (!isOpen) setIsOpen(true);
                  }}
                  onKeyDown={handleInputKeyDown}
                  placeholder={
                    isAr
                      ? 'ابحث عن مرشح أو سيرة ذاتية...'
                      : 'Search candidates or CVs...'
                  }
                  className="flex-1 min-w-0 bg-transparent text-white placeholder-slate-300/80 text-sm font-medium focus:outline-none py-2"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => handleClear(true)}
                    aria-label={isAr ? 'مسح البحث' : 'Clear search'}
                    className={`p-1.5 rounded-lg text-slate-200 hover:bg-white/15 shrink-0 ${
                      isRtl ? 'ml-1.5' : 'mr-1.5'
                    }`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={closeAll}
                className="px-3 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white border border-white/15 shrink-0"
              >
                {isAr ? 'إلغاء' : 'Close'}
              </button>
            </div>
          </div>

          {/* Mobile Results Area */}
          {query.trim().length > 0 && (
            <div className="relative z-10 p-3 overflow-y-auto">
              {renderResultsList()}
            </div>
          )}
        </div>
      )}
    </>
  );
};
