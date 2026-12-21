import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { Candidate, CandidateCategory, JobVacancy, CandidateMatch, AuditLog, RecruitmentStatus, FilterCriteria, RecentSearchItem } from '../types';
import { CATEGORIES_CONFIG, detectCandidateCategory } from '../utils/categoryClassifier';
import {
  fetchCandidates,
  saveCandidateToFirestore,
  deleteCandidateFromFirestore,
  fetchJobVacancies,
  saveJobVacancyToFirestore,
  deleteJobVacancyFromFirestore,
  fetchCandidateMatches,
  saveCandidateMatchToFirestore,
  fetchAuditLogs,
  logAuditEvent,
} from '../services/firestoreService';
import { deleteCvFromR2 } from '../services/r2Service';
import { useAuth } from './AuthContext';
import {
  formatArabicCandidateName,
  translateArabicRole,
  translateArabicCompany,
  formatArabicLocation,
  translateArabicGrade,
  formatArabicRecruitmentStatus,
  normalizeArabicText,
} from '../utils/arabicTranslationUtils';
import {
  evaluateDynamicRule,
  matchesGradeFilter,
  parseNumericValue,
  sortCandidatesList,
} from '../utils/candidateFilterEngine';

export type { FilterCriteria, RecentSearchItem };

export interface FilterPreset {
  id: string;
  name: string;
  filters: FilterCriteria;
}

export const areFiltersEqual = (
  query1: string,
  f1: FilterCriteria,
  query2: string,
  f2: FilterCriteria
): boolean => {
  if ((query1 || '').trim().toLowerCase() !== (query2 || '').trim().toLowerCase()) return false;
  if ((f1.vacancyId || '') !== (f2.vacancyId || '')) return false;
  if ((f1.jobTitle || '').trim().toLowerCase() !== (f2.jobTitle || '').trim().toLowerCase()) return false;
  if (f1.minTotalExp !== f2.minTotalExp) return false;
  if (f1.maxTotalExp !== f2.maxTotalExp) return false;
  if (f1.minRelExp !== f2.minRelExp) return false;
  if (f1.maxRelExp !== f2.maxRelExp) return false;
  if ((f1.educationLevel || '') !== (f2.educationLevel || '')) return false;
  if ((f1.technicalSkill || '').trim().toLowerCase() !== (f2.technicalSkill || '').trim().toLowerCase()) return false;
  if ((f1.softwareSkill || '').trim().toLowerCase() !== (f2.softwareSkill || '').trim().toLowerCase()) return false;
  if ((f1.constructionExperience || '') !== (f2.constructionExperience || '')) return false;
  if ((f1.previousCompany || '').trim().toLowerCase() !== (f2.previousCompany || '').trim().toLowerCase()) return false;
  if ((f1.location || '').trim().toLowerCase() !== (f2.location || '').trim().toLowerCase()) return false;
  if ((f1.recruitmentStatus || '') !== (f2.recruitmentStatus || '')) return false;
  if (f1.minScore !== f2.minScore) return false;
  if ((f1.graduationGrade || '') !== (f2.graduationGrade || '')) return false;
  if ((f1.university || '').trim().toLowerCase() !== (f2.university || '').trim().toLowerCase()) return false;
  if ((f1.graduationYearFrom ?? '') !== (f2.graduationYearFrom ?? '')) return false;
  if ((f1.graduationYearTo ?? '') !== (f2.graduationYearTo ?? '')) return false;
  if ((f1.certification || '').trim().toLowerCase() !== (f2.certification || '').trim().toLowerCase()) return false;
  if ((f1.projectName || '').trim().toLowerCase() !== (f2.projectName || '').trim().toLowerCase()) return false;
  if ((f1.minInterviewerRating ?? '') !== (f2.minInterviewerRating ?? '')) return false;
  if ((f1.interviewerRecommendation || '') !== (f2.interviewerRecommendation || '')) return false;
  if ((f1.interviewerName || '').trim().toLowerCase() !== (f2.interviewerName || '').trim().toLowerCase()) return false;
  if ((f1.maxExpectedSalary ?? '') !== (f2.maxExpectedSalary ?? '')) return false;
  if (JSON.stringify(f1.dynamicRules || []) !== JSON.stringify(f2.dynamicRules || [])) return false;
  return true;
};

export const isFilterCombinationEmpty = (query: string, f: FilterCriteria): boolean => {
  if ((query || '').trim().length > 0) return false;
  if (f.vacancyId) return false;
  if ((f.jobTitle || '').trim().length > 0) return false;
  if (f.minTotalExp !== '') return false;
  if (f.maxTotalExp !== '') return false;
  if (f.minRelExp !== '') return false;
  if (f.maxRelExp !== '') return false;
  if (f.educationLevel) return false;
  if ((f.graduationGrade || '').trim().length > 0) return false;
  if ((f.university || '').trim().length > 0) return false;
  if (f.graduationYearFrom !== '' && f.graduationYearFrom !== undefined) return false;
  if (f.graduationYearTo !== '' && f.graduationYearTo !== undefined) return false;
  if ((f.technicalSkill || '').trim().length > 0) return false;
  if ((f.softwareSkill || '').trim().length > 0) return false;
  if ((f.certification || '').trim().length > 0) return false;
  if (f.constructionExperience) return false;
  if ((f.projectName || '').trim().length > 0) return false;
  if ((f.previousCompany || '').trim().length > 0) return false;
  if ((f.location || '').trim().length > 0) return false;
  if (f.recruitmentStatus) return false;
  if (f.minScore !== '') return false;
  if (f.minInterviewerRating !== '' && f.minInterviewerRating !== undefined) return false;
  if ((f.interviewerRecommendation || '').trim().length > 0) return false;
  if ((f.interviewerName || '').trim().length > 0) return false;
  if (f.maxExpectedSalary !== '' && f.maxExpectedSalary !== undefined) return false;
  if ((f.dynamicRules || []).some(r => (r.value || '').trim() !== '' || (r.valueTo || '').trim() !== '')) {
    return false;
  }
  return true;
};

interface RecruitmentContextType {
  candidates: Candidate[];
  pendingUploadRecords: Candidate[];
  allCandidateRecords: Candidate[];
  vacancies: JobVacancy[];
  matches: CandidateMatch[];
  auditLogs: AuditLog[];
  loading: boolean;
  error: string | null;
  refreshData: () => Promise<void>;
  
  // Selection
  selectedCandidateIds: string[];
  toggleSelectCandidate: (id: string) => void;
  selectAllCandidates: (ids: string[]) => void;
  clearSelection: () => void;

  // Search & Filtering
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  activeCategoryFilter: 'all' | CandidateCategory;
  setActiveCategoryFilter: (cat: 'all' | CandidateCategory) => void;
  filters: FilterCriteria;
  setFilters: React.Dispatch<React.SetStateAction<FilterCriteria>>;
  resetFilters: () => void;
  filteredCandidates: Candidate[];
  filterPresets: FilterPreset[];
  saveFilterPreset: (name: string) => void;
  applyFilterPreset: (preset: FilterPreset) => void;
  deleteFilterPreset: (id: string) => void;

  // Recent Searches
  recentSearches: RecentSearchItem[];
  applyRecentSearch: (search: RecentSearchItem) => void;
  removeRecentSearch: (id: string) => void;
  clearRecentSearches: () => void;
  logRecentSearch: (query: string, criteria: FilterCriteria) => void;

  // Candidate Operations
  saveCandidate: (
    candidate: Candidate,
    options?: { silent?: boolean; skipAuditLog?: boolean }
  ) => Promise<Candidate>;
  deleteCandidate: (candidateId: string, options?: { silent?: boolean }) => Promise<void>;
  bulkDeleteCandidates: (candidateIds: string[]) => Promise<void>;
  updateCandidateStatus: (
    candidateId: string,
    newStatus: RecruitmentStatus,
    notes?: string,
    interviewDetails?: {
      date?: string;
      interviewer?: string;
      feedback?: string;
      rating?: number | null;
      recommendation?: Candidate['interviewerRecommendation'];
    }
  ) => Promise<void>;
  reclassifyCandidate: (candidateId: string, newCategory: CandidateCategory) => Promise<void>;
  
  // Vacancy Operations
  saveVacancy: (vacancy: JobVacancy) => Promise<void>;
  deleteVacancy: (jobId: string) => Promise<void>;
  
  // Matching Operations
  evaluateMatch: (candidateId: string, vacancyId: string) => Promise<CandidateMatch>;
  getMatchScoreForCandidate: (candidateId: string) => number | null;
}

const defaultFilters: FilterCriteria = {
  vacancyId: '',
  jobTitle: '',
  minTotalExp: '',
  maxTotalExp: '',
  minRelExp: '',
  maxRelExp: '',
  educationLevel: '',
  graduationGrade: '',
  university: '',
  graduationYearFrom: '',
  graduationYearTo: '',
  technicalSkill: '',
  softwareSkill: '',
  certification: '',
  constructionExperience: '',
  projectName: '',
  previousCompany: '',
  location: '',
  recruitmentStatus: '',
  minScore: '',
  minInterviewerRating: '',
  interviewerRecommendation: '',
  interviewerName: '',
  maxExpectedSalary: '',
  dynamicRules: [],
  sortBy: 'newest',
};

const RecruitmentContext = createContext<RecruitmentContextType | undefined>(undefined);

export const RecruitmentProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, isAdmin } = useAuth();
  const [allCandidateRecords, setAllCandidateRecords] = useState<Candidate[]>([]);
  const [vacancies, setVacancies] = useState<JobVacancy[]>([]);
  const [matches, setMatches] = useState<CandidateMatch[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Only fully extracted candidates appear in Candidate Database, Pipeline, Matching, and Exports
  const candidates = useMemo(
    () =>
      allCandidateRecords.filter(
        c => !c.extractionStatus || c.extractionStatus === 'completed'
      ),
    [allCandidateRecords]
  );

  // Uploaded CVs saved in Cloudflare R2 & Firestore awaiting AI extraction — shown only in Upload Center & Dashboard
  const pendingUploadRecords = useMemo(
    () =>
      allCandidateRecords.filter(
        c => Boolean(c.extractionStatus) && c.extractionStatus !== 'completed'
      ),
    [allCandidateRecords]
  );

  const [selectedCandidateIds, setSelectedCandidateIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<'all' | CandidateCategory>('all');
  const [filters, setFilters] = useState<FilterCriteria>(defaultFilters);
  const [filterPresets, setFilterPresets] = useState<FilterPreset[]>(() => {
    try {
      const saved = localStorage.getItem('almasa_filter_presets');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [recentSearches, setRecentSearches] = useState<RecentSearchItem[]>(() => {
    try {
      const saved = localStorage.getItem('almasa_recent_candidate_searches');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const refreshData = async () => {
    if (!currentUser) {
      setAllCandidateRecords([]);
      setVacancies([]);
      setMatches([]);
      setAuditLogs([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [cands, vacs, matchData, logs] = await Promise.all([
        fetchCandidates(),
        fetchJobVacancies(),
        fetchCandidateMatches(),
        isAdmin ? fetchAuditLogs() : Promise.resolve([]),
      ]);
      // Sort newest first so recent uploads and extracted candidates appear in predictable order
      cands.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      setAllCandidateRecords(cands);
      setVacancies(vacs);
      setMatches(matchData);
      setAuditLogs(logs);
    } catch (err: any) {
      console.error('Failed to load recruitment data:', err);
      setError(err?.message || 'Failed to load data from Firestore');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser) {
      refreshData();
    } else {
      setAllCandidateRecords([]);
      setVacancies([]);
      setMatches([]);
      setAuditLogs([]);
      setLoading(false);
    }
  }, [currentUser?.uid, isAdmin]);

  const toggleSelectCandidate = (id: string) => {
    setSelectedCandidateIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const selectAllCandidates = (ids: string[]) => {
    setSelectedCandidateIds(ids);
  };

  const clearSelection = () => {
    setSelectedCandidateIds([]);
  };

  const resetFilters = () => {
    setFilters(defaultFilters);
    setSearchQuery('');
  };

  const saveFilterPreset = (name: string) => {
    const newPreset: FilterPreset = {
      id: `preset_${Date.now()}`,
      name,
      filters: {
        ...filters,
        dynamicRules: [...(filters.dynamicRules || [])],
      },
    };
    const updated = [...filterPresets, newPreset];
    setFilterPresets(updated);
    localStorage.setItem('almasa_filter_presets', JSON.stringify(updated));
  };

  const applyFilterPreset = (preset: FilterPreset) => {
    setFilters({
      ...defaultFilters,
      ...preset.filters,
      dynamicRules: [...(preset.filters.dynamicRules || [])],
    });
  };

  const deleteFilterPreset = (id: string) => {
    const updated = filterPresets.filter(p => p.id !== id);
    setFilterPresets(updated);
    localStorage.setItem('almasa_filter_presets', JSON.stringify(updated));
  };

  const logRecentSearch = (query: string, criteria: FilterCriteria) => {
    if (isFilterCombinationEmpty(query, criteria)) return;

    setRecentSearches(prev => {
      const existingIdx = prev.findIndex(item =>
        areFiltersEqual(item.searchQuery, item.filters, query, criteria)
      );

      let updated: RecentSearchItem[];
      if (existingIdx !== -1) {
        // Move existing to front and update timestamp
        const item = { ...prev[existingIdx], timestamp: Date.now() };
        updated = [item, ...prev.filter((_, idx) => idx !== existingIdx)].slice(0, 5);
      } else {
        const newItem: RecentSearchItem = {
          id: `search_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          timestamp: Date.now(),
          searchQuery: query,
          filters: { ...criteria },
        };
        updated = [newItem, ...prev].slice(0, 5);
      }

      try {
        localStorage.setItem('almasa_recent_candidate_searches', JSON.stringify(updated));
      } catch (err) {
        console.error('Failed to save recent searches:', err);
      }
      return updated;
    });
  };

  // Auto-log non-empty searches with a debounce
  useEffect(() => {
    if (isFilterCombinationEmpty(searchQuery, filters)) return;

    const timer = setTimeout(() => {
      logRecentSearch(searchQuery, filters);
    }, 900);

    return () => clearTimeout(timer);
  }, [searchQuery, filters]);

  const applyRecentSearch = (item: RecentSearchItem) => {
    setSearchQuery(item.searchQuery || '');
    setFilters({
      ...defaultFilters,
      ...item.filters,
      dynamicRules: [...(item.filters.dynamicRules || [])],
    });
    // Update timestamp and bring to top
    setRecentSearches(prev => {
      const other = prev.filter(s => s.id !== item.id);
      const updated = [{ ...item, timestamp: Date.now() }, ...other].slice(0, 5);
      try {
        localStorage.setItem('almasa_recent_candidate_searches', JSON.stringify(updated));
      } catch (err) {
        console.error('Failed to save recent searches:', err);
      }
      return updated;
    });
  };

  const removeRecentSearch = (id: string) => {
    setRecentSearches(prev => {
      const updated = prev.filter(s => s.id !== id);
      try {
        localStorage.setItem('almasa_recent_candidate_searches', JSON.stringify(updated));
      } catch (err) {
        console.error('Failed to remove recent search:', err);
      }
      return updated;
    });
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    try {
      localStorage.removeItem('almasa_recent_candidate_searches');
    } catch (err) {
      console.error('Failed to clear recent searches:', err);
    }
  };

  const matchScoreMap = useMemo(() => {
    const map: Record<string, number> = {};
    matches.forEach(m => {
      if (!map[m.candidateId] || m.overallMatchScore > map[m.candidateId]) {
        map[m.candidateId] = m.overallMatchScore;
      }
    });
    return map;
  }, [matches]);

  const getMatchScoreForCandidate = (candidateId: string): number | null => {
    return matchScoreMap[candidateId] ?? null;
  };

  // Filtered and Searched Candidates
  const filteredCandidates = useMemo(() => {
    const matched = candidates.filter(cand => {
      // Free-text search (bilingual Arabic & English with unified normalization, 100% in-memory)
      if (searchQuery.trim()) {
        const queryNorm = normalizeArabicText(searchQuery);
        const queryLower = searchQuery.toLowerCase().trim();

        const catMeta = CATEGORIES_CONFIG.find(c => c.id === (cand.category || detectCandidateCategory(cand)));
        const catTitlesNorm = catMeta
          ? normalizeArabicText(`${catMeta.titleAr} ${catMeta.titleEn} ${catMeta.id}`)
          : '';

        // Bilingual name & keyword fields (new + legacy fallback)
        const arNameNorm = normalizeArabicText(formatArabicCandidateName(cand));
        const explicitArNorm = normalizeArabicText(cand.fullNameAr || cand.fullNameArabic || '');
        const explicitEnNorm = normalizeArabicText(cand.fullNameEn || '');
        const rawNameNorm = normalizeArabicText(cand.fullName || '');
        const searchKeywordsNorm = normalizeArabicText((cand.searchKeywords || []).join(' '));
        const departmentNorm = normalizeArabicText(cand.department || '');
        const fileNameNorm = normalizeArabicText(`${cand.fileName || ''} ${cand.cvOriginalFileName || ''}`);

        // Translated Arabic representations
        const arRoleNorm = normalizeArabicText(translateArabicRole(cand.currentJobTitle));
        const arAppliedRoleNorm = normalizeArabicText(translateArabicRole(cand.appliedJobTitle));
        const arCompanyNorm = normalizeArabicText(translateArabicCompany(cand.currentCompany));
        const arLocationNorm = normalizeArabicText(formatArabicLocation(cand.currentLocation));
        const arGradeNorm = normalizeArabicText(translateArabicGrade(cand.graduationGrade));
        const arStatusNorm = normalizeArabicText(formatArabicRecruitmentStatus(cand.recruitmentStatus));

        // Raw fields normalized for Arabic/English matching
        const rawCompanyNorm = normalizeArabicText(cand.currentCompany || '');
        const rawRoleNorm = normalizeArabicText(cand.currentJobTitle || '');
        const rawAppliedNorm = normalizeArabicText(cand.appliedJobTitle || '');
        const rawLocationNorm = normalizeArabicText(cand.currentLocation || '');
        const skillsNorm = normalizeArabicText((cand.technicalSkills || []).join(' '));
        const softwareNorm = normalizeArabicText((cand.softwareSkills || []).join(' '));
        const companiesNorm = normalizeArabicText((cand.previousCompanies || []).join(' '));
        const projectsNorm = normalizeArabicText(
          (cand.projectExperience || [])
            .map(p => `${p.projectName || ''} ${p.clientOrLocation || ''} ${p.role || ''} ${p.description || ''}`)
            .join(' ')
        );
        const certsNorm = normalizeArabicText((cand.certifications || []).join(' '));

        const matchesQuery =
          arNameNorm.includes(queryNorm) ||
          explicitArNorm.includes(queryNorm) ||
          explicitEnNorm.includes(queryNorm) ||
          rawNameNorm.includes(queryNorm) ||
          searchKeywordsNorm.includes(queryNorm) ||
          departmentNorm.includes(queryNorm) ||
          catTitlesNorm.includes(queryNorm) ||
          fileNameNorm.includes(queryNorm) ||
          arRoleNorm.includes(queryNorm) ||
          arAppliedRoleNorm.includes(queryNorm) ||
          arCompanyNorm.includes(queryNorm) ||
          arLocationNorm.includes(queryNorm) ||
          arGradeNorm.includes(queryNorm) ||
          arStatusNorm.includes(queryNorm) ||
          rawCompanyNorm.includes(queryNorm) ||
          rawRoleNorm.includes(queryNorm) ||
          rawAppliedNorm.includes(queryNorm) ||
          rawLocationNorm.includes(queryNorm) ||
          normalizeArabicText(cand.university || '').includes(queryNorm) ||
          normalizeArabicText(cand.interviewerName || '').includes(queryNorm) ||
          skillsNorm.includes(queryNorm) ||
          softwareNorm.includes(queryNorm) ||
          companiesNorm.includes(queryNorm) ||
          projectsNorm.includes(queryNorm) ||
          certsNorm.includes(queryNorm) ||
          (cand.email || '').toLowerCase().includes(queryLower) ||
          (cand.phone || '').toLowerCase().includes(queryLower) ||
          (cand.graduationYear || '').toLowerCase().includes(queryLower);

        if (!matchesQuery) return false;
      }

      const candidateScore = matchScoreMap[cand.id] ?? cand.extractionConfidence ?? 0;

      // Vacancy filter
      if (filters.vacancyId) {
        if (cand.appliedJobId !== filters.vacancyId) return false;
      }

      // Job title (bilingual check)
      if (filters.jobTitle) {
        if (
          !evaluateDynamicRule(
            cand,
            { id: '_job', field: 'jobTitle', operator: 'contains', value: filters.jobTitle },
            candidateScore
          )
        ) {
          return false;
        }
      }

      // Experience filters
      if (filters.minTotalExp !== '') {
        if (cand.totalExperienceYears === null || cand.totalExperienceYears < Number(filters.minTotalExp)) {
          return false;
        }
      }
      if (filters.maxTotalExp !== '') {
        if (cand.totalExperienceYears === null || cand.totalExperienceYears > Number(filters.maxTotalExp)) {
          return false;
        }
      }

      if (filters.minRelExp !== '') {
        if (cand.relevantExperienceYears === null || cand.relevantExperienceYears < Number(filters.minRelExp)) {
          return false;
        }
      }
      if (filters.maxRelExp !== '') {
        if (cand.relevantExperienceYears === null || cand.relevantExperienceYears > Number(filters.maxRelExp)) {
          return false;
        }
      }

      // Education & Graduation Grade / Year / University
      if (filters.educationLevel) {
        if (
          !evaluateDynamicRule(
            cand,
            { id: '_edu', field: 'educationLevel', operator: 'contains', value: filters.educationLevel },
            candidateScore
          )
        ) {
          return false;
        }
      }

      if (filters.graduationGrade) {
        if (!matchesGradeFilter(cand.graduationGrade, filters.graduationGrade)) {
          return false;
        }
      }

      if (filters.university) {
        if (
          !evaluateDynamicRule(
            cand,
            { id: '_uni', field: 'university', operator: 'contains', value: filters.university },
            candidateScore
          )
        ) {
          return false;
        }
      }

      if (filters.graduationYearFrom !== '' && filters.graduationYearFrom !== undefined) {
        const y = parseNumericValue(cand.graduationYear);
        if (y === null || y < Number(filters.graduationYearFrom)) return false;
      }
      if (filters.graduationYearTo !== '' && filters.graduationYearTo !== undefined) {
        const y = parseNumericValue(cand.graduationYear);
        if (y === null || y > Number(filters.graduationYearTo)) return false;
      }

      // Technical & Software skills (combined search in quick filter)
      if (filters.technicalSkill) {
        if (
          !evaluateDynamicRule(
            cand,
            { id: '_skill', field: 'technicalSkill', operator: 'contains', value: filters.technicalSkill },
            candidateScore
          )
        ) {
          return false;
        }
      }

      if (filters.softwareSkill) {
        if (
          !evaluateDynamicRule(
            cand,
            { id: '_soft', field: 'softwareSkill', operator: 'contains', value: filters.softwareSkill },
            candidateScore
          )
        ) {
          return false;
        }
      }

      // Certifications
      if (filters.certification) {
        if (
          !evaluateDynamicRule(
            cand,
            { id: '_cert', field: 'certification', operator: 'contains', value: filters.certification },
            candidateScore
          )
        ) {
          return false;
        }
      }

      // Projects (bilingual check across projectExperience & constructionExperience)
      if (filters.projectName) {
        if (
          !evaluateDynamicRule(
            cand,
            { id: '_proj', field: 'project', operator: 'contains', value: filters.projectName },
            candidateScore
          )
        ) {
          return false;
        }
      }

      // Location (bilingual check)
      if (filters.location) {
        if (
          !evaluateDynamicRule(
            cand,
            { id: '_loc', field: 'location', operator: 'contains', value: filters.location },
            candidateScore
          )
        ) {
          return false;
        }
      }

      // Company (current & previous, bilingual check)
      if (filters.previousCompany) {
        if (
          !evaluateDynamicRule(
            cand,
            { id: '_comp', field: 'company', operator: 'contains', value: filters.previousCompany },
            candidateScore
          )
        ) {
          return false;
        }
      }

      // Recruitment status
      if (filters.recruitmentStatus) {
        if (cand.recruitmentStatus !== filters.recruitmentStatus) return false;
      }

      // Min AI match score
      if (filters.minScore !== '') {
        if (candidateScore < Number(filters.minScore)) return false;
      }

      // Interviewer Rating, Recommendation & Name
      if (filters.minInterviewerRating !== '' && filters.minInterviewerRating !== undefined) {
        if (
          typeof cand.interviewerRating !== 'number' ||
          cand.interviewerRating < Number(filters.minInterviewerRating)
        ) {
          return false;
        }
      }

      if (filters.interviewerRecommendation) {
        if ((cand.interviewerRecommendation || '') !== filters.interviewerRecommendation) {
          return false;
        }
      }

      if (filters.interviewerName) {
        if (
          !evaluateDynamicRule(
            cand,
            { id: '_int', field: 'interviewerName', operator: 'contains', value: filters.interviewerName },
            candidateScore
          )
        ) {
          return false;
        }
      }

      // Max Expected Salary
      if (filters.maxExpectedSalary !== '' && filters.maxExpectedSalary !== undefined) {
        const sal = parseNumericValue(cand.expectedSalary);
        if (sal === null || sal > Number(filters.maxExpectedSalary)) return false;
      }

      // Dynamic Custom Filter Rules (AND logic across all active rules)
      if (filters.dynamicRules && filters.dynamicRules.length > 0) {
        for (const rule of filters.dynamicRules) {
          if (!evaluateDynamicRule(cand, rule, candidateScore)) {
            return false;
          }
        }
      }

      return true;
    });

    return sortCandidatesList(matched, filters.sortBy, matchScoreMap);
  }, [candidates, searchQuery, filters, matchScoreMap]);

  // Operations
  const saveCandidate = async (
    candidate: Candidate,
    options?: { silent?: boolean; skipAuditLog?: boolean }
  ): Promise<Candidate> => {
    const existing = allCandidateRecords.find(
      c => c.id === candidate.id || c.candidateId === candidate.candidateId
    );
    let savedCandidate = candidate;
    try {
      savedCandidate = await saveCandidateToFirestore(
        candidate,
        undefined,
        existing?.totalChunks,
        { skipAuditLog: options?.skipAuditLog }
      );
    } catch (err) {
      console.error('Firestore write failed:', err);
      throw err;
    }
    setAllCandidateRecords(prev => {
      const idx = prev.findIndex(
        c => c.id === savedCandidate.id || c.candidateId === savedCandidate.candidateId
      );
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = savedCandidate;
        return copy;
      }
      return [savedCandidate, ...prev];
    });
    // refresh audit logs (admin only, skipped during high-volume batch uploads)
    if (isAdmin && !options?.silent) {
      try {
        const logs = await fetchAuditLogs();
        setAuditLogs(logs);
      } catch (e) {
        // ignore
      }
    }
    return savedCandidate;
  };

  const deleteCandidate = async (
    candidateId: string,
    options?: { silent?: boolean }
  ) => {
    const target = allCandidateRecords.find(
      c => c.id === candidateId || c.candidateId === candidateId
    );
    const totalChunks = typeof target?.totalChunks === 'number' ? target.totalChunks : 0;

    // Delete from Firestore FIRST and propagate any real error (permission, quota, timeout)
    await deleteCandidateFromFirestore(candidateId, totalChunks);

    setAllCandidateRecords(prev =>
      prev.filter(c => c.id !== candidateId && c.candidateId !== candidateId)
    );
    setSelectedCandidateIds(prev => prev.filter(id => id !== candidateId));

    // Clean up Cloudflare R2 object in the background so slow/missing R2 never stalls the UI
    if (target?.r2Key) {
      void deleteCvFromR2(target.r2Key).catch(r2Err => {
        console.warn('Error deleting CV file from Cloudflare R2:', r2Err);
      });
    }

    if (isAdmin && !options?.silent) {
      void fetchAuditLogs()
        .then(logs => setAuditLogs(logs))
        .catch(() => {
          // ignore
        });
    }
  };

  const bulkDeleteCandidates = async (candidateIds: string[]) => {
    const deletedIds: string[] = [];
    let firstError: Error | null = null;

    for (const id of candidateIds) {
      const target = allCandidateRecords.find(c => c.id === id || c.candidateId === id);
      const totalChunks = typeof target?.totalChunks === 'number' ? target.totalChunks : 0;
      try {
        await deleteCandidateFromFirestore(id, totalChunks);
        deletedIds.push(id);
        if (target?.r2Key) {
          void deleteCvFromR2(target.r2Key).catch(r2Err => {
            console.warn('Error deleting CV file from Cloudflare R2 in bulk:', r2Err);
          });
        }
      } catch (err) {
        console.error('Error deleting candidate in bulk:', id, err);
        if (!firstError) {
          firstError = err instanceof Error ? err : new Error(String(err));
        }
      }
    }

    if (deletedIds.length > 0) {
      const deletedSet = new Set(deletedIds);
      setAllCandidateRecords(prev =>
        prev.filter(c => !deletedSet.has(c.id) && !deletedSet.has(c.candidateId))
      );
      setSelectedCandidateIds(prev => prev.filter(id => !deletedSet.has(id)));
    }

    if (isAdmin && deletedIds.length > 0) {
      void fetchAuditLogs()
        .then(logs => setAuditLogs(logs))
        .catch(() => {
          // ignore
        });
    }

    if (firstError) {
      throw firstError;
    }
  };

  const updateCandidateStatus = async (
    candidateId: string,
    newStatus: RecruitmentStatus,
    notes?: string,
    interviewDetails?: {
      date?: string;
      interviewer?: string;
      feedback?: string;
      rating?: number | null;
      recommendation?: Candidate['interviewerRecommendation'];
    }
  ) => {
    const candidate = candidates.find(c => c.id === candidateId);
    if (!candidate) return;

    const updated: Candidate = {
      ...candidate,
      recruitmentStatus: newStatus,
      hrNotes: notes !== undefined ? notes : candidate.hrNotes,
      interviewDate: interviewDetails?.date ?? candidate.interviewDate,
      interviewerName: interviewDetails?.interviewer ?? candidate.interviewerName,
      interviewFeedback: interviewDetails?.feedback ?? candidate.interviewFeedback,
      interviewerRating:
        interviewDetails?.rating !== undefined
          ? interviewDetails.rating
          : candidate.interviewerRating,
      interviewerRecommendation:
        interviewDetails?.recommendation !== undefined
          ? interviewDetails.recommendation
          : candidate.interviewerRecommendation,
      updatedAt: new Date().toISOString(),
    };

    await saveCandidate(updated, { skipAuditLog: true });
    void logAuditEvent({
      action: 'CHANGE_STATUS',
      entityType: 'candidate',
      entityId: candidateId,
      relevantMetadata: {
        candidateName: candidate.fullName,
        previousStatus: candidate.recruitmentStatus,
        newStatus,
      },
    });
  };

  const reclassifyCandidate = async (candidateId: string, newCategory: CandidateCategory) => {
    const candidate = candidates.find(c => c.id === candidateId);
    if (!candidate) return;

    const previousCategory = candidate.category || detectCandidateCategory(candidate);
    const updated: Candidate = {
      ...candidate,
      category: newCategory,
      updatedAt: new Date().toISOString(),
    };

    await saveCandidate(updated, { skipAuditLog: true });
    void logAuditEvent({
      action: 'RECLASSIFY_CANDIDATE',
      entityType: 'candidate',
      entityId: candidateId,
      relevantMetadata: {
        candidateName: candidate.fullName,
        previousCategory,
        newCategory,
      },
    });
  };

  const saveVacancy = async (vacancy: JobVacancy) => {
    await saveJobVacancyToFirestore(vacancy);
    setVacancies(prev => {
      const idx = prev.findIndex(v => v.id === vacancy.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = vacancy;
        return copy;
      }
      return [vacancy, ...prev];
    });
  };

  const deleteVacancy = async (jobId: string) => {
    await deleteJobVacancyFromFirestore(jobId);
    setVacancies(prev => prev.filter(v => v.id !== jobId && v.jobId !== jobId));
  };

  const evaluateMatch = async (candidateId: string, vacancyId: string): Promise<CandidateMatch> => {
    const cand = candidates.find(c => c.id === candidateId);
    const vac = vacancies.find(v => v.id === vacancyId);
    if (!cand || !vac) {
      throw new Error('Candidate or Job Vacancy not found.');
    }

    const res = await fetch('/api/match-candidate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ candidate: cand, vacancy: vac }),
    });

    const data = await res.json();
    if (!data.success) {
      throw new Error(data.error || 'Evaluation failed');
    }

    const matchRecord: CandidateMatch = {
      id: `match_${Date.now()}_${candidateId.slice(-4)}`,
      matchId: `match_${Date.now()}_${candidateId.slice(-4)}`,
      candidateId,
      candidateName: cand.fullName,
      jobId: vacancyId,
      jobTitle: vac.jobTitle,
      overallMatchScore: data.data.overallMatchScore,
      skillsMatch: data.data.skillsMatch,
      experienceMatch: data.data.experienceMatch,
      qualificationMatch: data.data.qualificationMatch,
      mandatoryRequirementsMet: data.data.mandatoryRequirementsMet,
      mandatoryRequirementsNotes: data.data.mandatoryRequirementsNotes,
      missingRequirements: data.data.missingRequirements || [],
      supportingEvidence: data.data.supportingEvidence || '',
      matchExplanation: data.data.matchExplanation || '',
      suggestedInterviewQuestions: data.data.suggestedInterviewQuestions || [],
      modelVersion: 'gemini-3.8-flash',
      evaluatedAt: new Date().toISOString(),
      evaluatedBy: currentUser?.email || 'hr_staff',
    };

    await saveCandidateMatchToFirestore(matchRecord);
    setMatches(prev => [matchRecord, ...prev.filter(m => !(m.candidateId === candidateId && m.jobId === vacancyId))]);
    return matchRecord;
  };

  return (
    <RecruitmentContext.Provider
      value={{
        candidates,
        pendingUploadRecords,
        allCandidateRecords,
        vacancies,
        matches,
        auditLogs,
        loading,
        error,
        refreshData,
        selectedCandidateIds,
        toggleSelectCandidate,
        selectAllCandidates,
        clearSelection,
        searchQuery,
        setSearchQuery,
        activeCategoryFilter,
        setActiveCategoryFilter,
        filters,
        setFilters,
        resetFilters,
        filteredCandidates,
        filterPresets,
        saveFilterPreset,
        applyFilterPreset,
        deleteFilterPreset,
        recentSearches,
        applyRecentSearch,
        removeRecentSearch,
        clearRecentSearches,
        logRecentSearch,
        saveCandidate,
        deleteCandidate,
        bulkDeleteCandidates,
        updateCandidateStatus,
        reclassifyCandidate,
        saveVacancy,
        deleteVacancy,
        evaluateMatch,
        getMatchScoreForCandidate,
      }}
    >
      {children}
    </RecruitmentContext.Provider>
  );
};

export const useRecruitment = (): RecruitmentContextType => {
  const context = useContext(RecruitmentContext);
  if (!context) {
    throw new Error('useRecruitment must be used within a RecruitmentProvider');
  }
  return context;
};
