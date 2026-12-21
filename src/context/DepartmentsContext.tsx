import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import { CandidateCategory, DepartmentConfig, SubDepartmentItem } from '../types';
import {
  CATEGORIES_CONFIG,
  DEPARTMENT_SUB_SPECIALIZATIONS,
} from '../utils/categoryClassifier';
import {
  fetchDepartments,
  saveDepartmentConfigToFirestore,
  deleteDepartmentConfigFromFirestore,
} from '../services/firestoreService';
import { useAuth } from './AuthContext';

export interface MergedDepartment {
  id: CandidateCategory;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  isBuiltIn: boolean;
  hasFirestoreOverride: boolean;
  subDepartments: SubDepartmentItem[];
  createdAt?: string;
}

interface DepartmentsContextType {
  departmentConfigs: DepartmentConfig[];
  allDepartments: MergedDepartment[];
  loadingDepartments: boolean;
  getSubDepartments: (deptId: CandidateCategory) => SubDepartmentItem[];
  getDepartmentDisplayTitle: (deptId: CandidateCategory, lang: 'ar' | 'en') => string;
  saveCustomDepartment: (params: {
    deptId?: string;
    titleAr: string;
    titleEn?: string;
    descriptionAr?: string;
    subDepartments?: SubDepartmentItem[];
  }) => Promise<DepartmentConfig>;
  saveSubDepartmentsForDepartment: (
    deptId: CandidateCategory,
    subDepartments: SubDepartmentItem[]
  ) => Promise<DepartmentConfig>;
  deleteOrResetDepartment: (deptId: CandidateCategory) => Promise<void>;
}

const DepartmentsContext = createContext<DepartmentsContextType | undefined>(undefined);

function makeSafeDeptId(rawName: string): string {
  const ascii = (rawName || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  const suffix = Date.now().toString(36).slice(-5);
  return ascii ? `dept_${ascii}_${suffix}` : `dept_${Date.now().toString(36)}`;
}

export function makeSafeSubId(rawName: string): string {
  const ascii = (rawName || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 28);
  const suffix = Math.random().toString(36).slice(2, 6);
  return ascii ? `${ascii}_${suffix}` : `sub_${Date.now().toString(36)}_${suffix}`;
}

export const DepartmentsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser } = useAuth();
  const [departmentConfigs, setDepartmentConfigs] = useState<DepartmentConfig[]>([]);
  const [loadingDepartments, setLoadingDepartments] = useState<boolean>(false);

  // Fetch departments once per signed-in session (bounded limit(100), 0 extra reads during navigation)
  useEffect(() => {
    if (!currentUser) {
      setDepartmentConfigs([]);
      return;
    }

    let cancelled = false;
    setLoadingDepartments(true);
    fetchDepartments()
      .then(list => {
        if (!cancelled) {
          setDepartmentConfigs(list);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingDepartments(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [currentUser?.uid]);

  const configById = useMemo(() => {
    const map = new Map<string, DepartmentConfig>();
    for (const cfg of departmentConfigs) {
      map.set(cfg.deptId || cfg.id, cfg);
    }
    return map;
  }, [departmentConfigs]);

  const allDepartments = useMemo<MergedDepartment[]>(() => {
    const builtInIds = new Set<string>();
    const builtIns: MergedDepartment[] = CATEGORIES_CONFIG.map(cat => {
      builtInIds.add(cat.id);
      const override = configById.get(cat.id);
      const defaultSubs: SubDepartmentItem[] = (
        DEPARTMENT_SUB_SPECIALIZATIONS[cat.id] || []
      ).map(s => ({
        id: s.id,
        titleAr: s.titleAr,
        titleEn: s.titleEn,
      }));

      return {
        id: cat.id,
        titleAr: override?.titleAr?.trim() || cat.titleAr.trim(),
        titleEn: override?.titleEn?.trim() || cat.titleEn.trim(),
        descriptionAr: override?.descriptionAr?.trim() || cat.descriptionAr,
        isBuiltIn: true,
        hasFirestoreOverride: Boolean(override),
        subDepartments: override ? override.subDepartments : defaultSubs,
        createdAt: override?.createdAt,
      };
    });

    const customs: MergedDepartment[] = departmentConfigs
      .filter(cfg => !cfg.isBuiltInOverride && !builtInIds.has(cfg.deptId || cfg.id))
      .sort((a, b) => {
        const orderA = typeof a.sortOrder === 'number' ? a.sortOrder : 500;
        const orderB = typeof b.sortOrder === 'number' ? b.sortOrder : 500;
        if (orderA !== orderB) return orderA - orderB;
        return (a.createdAt || '').localeCompare(b.createdAt || '');
      })
      .map(cfg => ({
        id: cfg.deptId || cfg.id,
        titleAr: cfg.titleAr,
        titleEn: cfg.titleEn || cfg.titleAr,
        descriptionAr: cfg.descriptionAr || '',
        isBuiltIn: false,
        hasFirestoreOverride: true,
        subDepartments: cfg.subDepartments || [],
        createdAt: cfg.createdAt,
      }));

    return [...builtIns, ...customs];
  }, [departmentConfigs, configById]);

  const getSubDepartments = useCallback(
    (deptId: CandidateCategory): SubDepartmentItem[] => {
      const found = allDepartments.find(d => d.id === deptId);
      return found ? found.subDepartments : [];
    },
    [allDepartments]
  );

  const getDepartmentDisplayTitle = useCallback(
    (deptId: CandidateCategory, lang: 'ar' | 'en'): string => {
      const found = allDepartments.find(d => d.id === deptId);
      if (!found) return deptId;
      return lang === 'ar' ? found.titleAr : found.titleEn || found.titleAr;
    },
    [allDepartments]
  );

  const saveCustomDepartment = useCallback(
    async (params: {
      deptId?: string;
      titleAr: string;
      titleEn?: string;
      descriptionAr?: string;
      subDepartments?: SubDepartmentItem[];
    }): Promise<DepartmentConfig> => {
      const existing = params.deptId ? configById.get(params.deptId) : undefined;
      const isBuiltIn = CATEGORIES_CONFIG.some(c => c.id === params.deptId);
      const deptId = params.deptId || makeSafeDeptId(params.titleEn || params.titleAr);
      const nowIso = new Date().toISOString();

      const saved = await saveDepartmentConfigToFirestore({
        id: deptId,
        deptId,
        titleAr: params.titleAr.trim(),
        titleEn: (params.titleEn || '').trim(),
        descriptionAr: (params.descriptionAr || '').trim(),
        isBuiltInOverride: isBuiltIn ? true : Boolean(existing?.isBuiltInOverride),
        sortOrder: existing?.sortOrder ?? 100 + departmentConfigs.length,
        subDepartments:
          params.subDepartments ??
          existing?.subDepartments ??
          (isBuiltIn
            ? (DEPARTMENT_SUB_SPECIALIZATIONS[deptId] || []).map(s => ({
                id: s.id,
                titleAr: s.titleAr,
                titleEn: s.titleEn,
              }))
            : []),
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
        updatedBy: currentUser?.email || 'hr_staff',
      });

      setDepartmentConfigs(prev => {
        const idx = prev.findIndex(d => (d.deptId || d.id) === deptId);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = saved;
          return copy;
        }
        return [...prev, saved];
      });

      return saved;
    },
    [configById, currentUser?.email, departmentConfigs.length]
  );

  const saveSubDepartmentsForDepartment = useCallback(
    async (
      deptId: CandidateCategory,
      subDepartments: SubDepartmentItem[]
    ): Promise<DepartmentConfig> => {
      const builtInMeta = CATEGORIES_CONFIG.find(c => c.id === deptId);
      const existing = configById.get(deptId);
      const nowIso = new Date().toISOString();

      const saved = await saveDepartmentConfigToFirestore({
        id: deptId,
        deptId,
        titleAr: existing?.titleAr || builtInMeta?.titleAr.trim() || deptId,
        titleEn: existing?.titleEn || builtInMeta?.titleEn.trim() || '',
        descriptionAr: existing?.descriptionAr || builtInMeta?.descriptionAr || '',
        isBuiltInOverride: Boolean(builtInMeta),
        sortOrder: existing?.sortOrder,
        subDepartments,
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
        updatedBy: currentUser?.email || 'hr_staff',
      });

      setDepartmentConfigs(prev => {
        const idx = prev.findIndex(d => (d.deptId || d.id) === deptId);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = saved;
          return copy;
        }
        return [...prev, saved];
      });

      return saved;
    },
    [configById, currentUser?.email]
  );

  const deleteOrResetDepartment = useCallback(async (deptId: CandidateCategory): Promise<void> => {
    await deleteDepartmentConfigFromFirestore(deptId);
    setDepartmentConfigs(prev => prev.filter(d => (d.deptId || d.id) !== deptId));
  }, []);

  return (
    <DepartmentsContext.Provider
      value={{
        departmentConfigs,
        allDepartments,
        loadingDepartments,
        getSubDepartments,
        getDepartmentDisplayTitle,
        saveCustomDepartment,
        saveSubDepartmentsForDepartment,
        deleteOrResetDepartment,
      }}
    >
      {children}
    </DepartmentsContext.Provider>
  );
};

export const useDepartments = (): DepartmentsContextType => {
  const context = useContext(DepartmentsContext);
  if (!context) {
    throw new Error('useDepartments must be used within a DepartmentsProvider');
  }
  return context;
};
