import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  Candidate,
  CandidateCategory,
  DepartmentEvalTemplate,
  Employee,
  MonthlyEvaluation,
} from '../types';
import { useAuth } from './AuthContext';
import {
  fetchEmployees,
  saveEmployeeToFirestore,
  bulkSaveEmployeesToFirestore,
  deleteEmployeeFromFirestore,
  fetchDepartmentTemplates,
  saveDepartmentTemplateToFirestore,
  fetchMonthlyEvaluations,
  saveMonthlyEvaluationToFirestore,
  batchSaveMonthlyEvaluations,
  deleteMonthlyEvaluationFromFirestore,
} from '../services/evaluationService';
import { buildDefaultTemplate } from '../utils/evaluationDefaults';
import { detectCandidateCategory } from '../utils/categoryClassifier';
import { formatArabicCandidateName } from '../utils/arabicTranslationUtils';

interface EvaluationContextType {
  employees: Employee[];
  templates: Partial<Record<CandidateCategory, DepartmentEvalTemplate>>;
  evaluations: MonthlyEvaluation[];
  loading: boolean;
  refreshEvaluationsData: () => Promise<void>;
  getTemplateForDepartment: (dept: CandidateCategory) => DepartmentEvalTemplate;
  saveEmployee: (employee: Employee) => Promise<Employee>;
  bulkImportEmployees: (newEmployees: Employee[]) => Promise<Employee[]>;
  deleteEmployee: (employeeId: string) => Promise<void>;
  convertCandidateToEmployee: (
    candidate: Candidate,
    overrides?: {
      employeeCode?: string;
      projectSite?: string;
      hireDate?: string;
      department?: CandidateCategory;
      jobTitle?: string;
      notes?: string;
    }
  ) => Promise<Employee>;
  saveDepartmentTemplate: (template: DepartmentEvalTemplate) => Promise<DepartmentEvalTemplate>;
  saveMonthlyEvaluation: (evaluation: MonthlyEvaluation) => Promise<MonthlyEvaluation>;
  batchMergeMonthlyEvaluations: (
    evaluationsToSave: MonthlyEvaluation[],
    sourceFileName: string,
    month: string
  ) => Promise<MonthlyEvaluation[]>;
  deleteMonthlyEvaluation: (evaluationId: string) => Promise<void>;
}

const EvaluationContext = createContext<EvaluationContextType | undefined>(undefined);

export const EvaluationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser } = useAuth();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [templates, setTemplates] = useState<
    Partial<Record<CandidateCategory, DepartmentEvalTemplate>>
  >({});
  const [evaluations, setEvaluations] = useState<MonthlyEvaluation[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  const refreshEvaluationsData = useCallback(async () => {
    if (!currentUser) {
      setEmployees([]);
      setTemplates({});
      setEvaluations([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [empList, tplMap, evalList] = await Promise.all([
        fetchEmployees(),
        fetchDepartmentTemplates(),
        fetchMonthlyEvaluations(),
      ]);
      setEmployees(empList);
      setTemplates(tplMap);
      setEvaluations(evalList);
    } catch (err) {
      console.error('Failed to load employee/evaluation data:', err);
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    refreshEvaluationsData();
  }, [currentUser?.uid, refreshEvaluationsData]);

  const getTemplateForDepartment = useCallback(
    (dept: CandidateCategory): DepartmentEvalTemplate => {
      return templates[dept] || buildDefaultTemplate(dept, currentUser?.email || 'system');
    },
    [templates, currentUser?.email]
  );

  const saveEmployee = async (employee: Employee): Promise<Employee> => {
    const saved = await saveEmployeeToFirestore(employee);
    setEmployees(prev => {
      const idx = prev.findIndex(e => e.id === saved.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = saved;
        return copy;
      }
      return [saved, ...prev];
    });
    return saved;
  };

  const bulkImportEmployees = async (newEmployees: Employee[]): Promise<Employee[]> => {
    const saved = await bulkSaveEmployeesToFirestore(newEmployees);
    setEmployees(prev => {
      const map = new Map<string, Employee>();
      prev.forEach(e => map.set(e.id, e));
      saved.forEach(e => map.set(e.id, e));
      return Array.from(map.values()).sort((a, b) =>
        (b.createdAt || '').localeCompare(a.createdAt || '')
      );
    });
    return saved;
  };

  const deleteEmployee = async (employeeId: string): Promise<void> => {
    await deleteEmployeeFromFirestore(employeeId);
    setEmployees(prev => prev.filter(e => e.id !== employeeId));
  };

  const convertCandidateToEmployee = async (
    candidate: Candidate,
    overrides?: {
      employeeCode?: string;
      projectSite?: string;
      hireDate?: string;
      department?: CandidateCategory;
      jobTitle?: string;
      notes?: string;
    }
  ): Promise<Employee> => {
    const now = new Date().toISOString();
    const empId = `emp_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const nextNumber = employees.length + 1001;
    const employeeCode = (overrides?.employeeCode || `EMP-${nextNumber}`).trim();
    const dept = overrides?.department || candidate.category || detectCandidateCategory(candidate);

    const newEmployee: Employee = {
      id: empId,
      employeeId: empId,
      employeeCode,
      fullName: candidate.fullName,
      fullNameArabic: candidate.fullNameArabic || formatArabicCandidateName(candidate),
      department: dept,
      jobTitle: overrides?.jobTitle || candidate.appliedJobTitle || candidate.currentJobTitle || 'موظف',
      projectSite: overrides?.projectSite || candidate.currentLocation || 'المقر الرئيسي',
      phone: candidate.phone || null,
      email: candidate.email || null,
      hireDate: overrides?.hireDate || now.slice(0, 10),
      status: 'active',
      sourceCandidateId: candidate.id,
      notes: overrides?.notes || `تم ترحيله تلقائياً من قاعدة المرشحين.`,
      createdAt: now,
      updatedAt: now,
      createdBy: currentUser?.email || 'elmassacloud@gmail.com',
    };

    return saveEmployee(newEmployee);
  };

  const saveDepartmentTemplate = async (
    template: DepartmentEvalTemplate
  ): Promise<DepartmentEvalTemplate> => {
    const saved = await saveDepartmentTemplateToFirestore(template);
    setTemplates(prev => ({
      ...prev,
      [saved.department]: saved,
    }));
    return saved;
  };

  const saveMonthlyEvaluation = async (
    evaluation: MonthlyEvaluation
  ): Promise<MonthlyEvaluation> => {
    const saved = await saveMonthlyEvaluationToFirestore(evaluation);
    setEvaluations(prev => {
      const idx = prev.findIndex(e => e.id === saved.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = saved;
        return copy;
      }
      return [saved, ...prev];
    });
    return saved;
  };

  const batchMergeMonthlyEvaluations = async (
    evaluationsToSave: MonthlyEvaluation[],
    sourceFileName: string,
    month: string
  ): Promise<MonthlyEvaluation[]> => {
    const saved = await batchSaveMonthlyEvaluations(evaluationsToSave, sourceFileName, month);
    setEvaluations(prev => {
      const map = new Map<string, MonthlyEvaluation>();
      prev.forEach(ev => map.set(ev.id, ev));
      saved.forEach(ev => map.set(ev.id, ev));
      return Array.from(map.values()).sort(
        (a, b) => b.month.localeCompare(a.month) || b.totalScore - a.totalScore
      );
    });
    return saved;
  };

  const deleteMonthlyEvaluation = async (evaluationId: string): Promise<void> => {
    await deleteMonthlyEvaluationFromFirestore(evaluationId);
    setEvaluations(prev => prev.filter(ev => ev.id !== evaluationId));
  };

  return (
    <EvaluationContext.Provider
      value={{
        employees,
        templates,
        evaluations,
        loading,
        refreshEvaluationsData,
        getTemplateForDepartment,
        saveEmployee,
        bulkImportEmployees,
        deleteEmployee,
        convertCandidateToEmployee,
        saveDepartmentTemplate,
        saveMonthlyEvaluation,
        batchMergeMonthlyEvaluations,
        deleteMonthlyEvaluation,
      }}
    >
      {children}
    </EvaluationContext.Provider>
  );
};

export const useEvaluation = () => {
  const ctx = useContext(EvaluationContext);
  if (!ctx) {
    throw new Error('useEvaluation must be used within EvaluationProvider');
  }
  return ctx;
};
