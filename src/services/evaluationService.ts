import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firebaseErrors';
import {
  CandidateCategory,
  DepartmentEvalTemplate,
  Employee,
  MonthlyEvaluation,
} from '../types';
import { logAuditEvent, PRIMARY_ADMIN_EMAIL } from './firestoreService';

// -------------------------------------------------------------
// 1. Employees Registry (`employees/{employeeId}`)
// -------------------------------------------------------------
export async function fetchEmployees(): Promise<Employee[]> {
  try {
    const snapshot = await getDocs(collection(db, 'employees'));
    const list: Employee[] = [];
    snapshot.forEach(docSnap => {
      list.push({ ...docSnap.data(), id: docSnap.id } as Employee);
    });
    list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    return list;
  } catch (error) {
    console.warn('Error fetching employees from Firestore:', error);
    return [];
  }
}

export async function saveEmployeeToFirestore(employee: Employee): Promise<Employee> {
  const employeeId = employee.employeeId || employee.id;
  const now = new Date().toISOString();
  const payload: Employee = JSON.parse(
    JSON.stringify({
      id: employeeId,
      employeeId,
      employeeCode: employee.employeeCode.trim().slice(0, 64),
      fullName: employee.fullName.trim().slice(0, 200),
      fullNameArabic: employee.fullNameArabic ? employee.fullNameArabic.trim().slice(0, 200) : null,
      department: employee.department,
      jobTitle: employee.jobTitle.trim().slice(0, 150),
      projectSite: employee.projectSite ? employee.projectSite.trim().slice(0, 150) : null,
      phone: employee.phone ? employee.phone.trim().slice(0, 50) : null,
      email: employee.email ? employee.email.trim().slice(0, 150) : null,
      hireDate: (employee.hireDate || now.slice(0, 10)).slice(0, 30),
      status: employee.status || 'active',
      sourceCandidateId: employee.sourceCandidateId || null,
      notes: employee.notes ? employee.notes.trim().slice(0, 2000) : null,
      createdAt: employee.createdAt || now,
      updatedAt: now,
      createdBy: (employee.createdBy || auth.currentUser?.email || PRIMARY_ADMIN_EMAIL).slice(0, 150),
    })
  );

  try {
    await setDoc(doc(db, 'employees', employeeId), payload);
    await logAuditEvent({
      action: 'SAVE_EMPLOYEE',
      entityType: 'employee',
      entityId: employeeId,
      relevantMetadata: {
        employeeCode: payload.employeeCode,
        fullName: payload.fullName,
        department: payload.department,
      },
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `employees/${employeeId}`);
    throw error;
  }
}

export async function bulkSaveEmployeesToFirestore(employees: Employee[]): Promise<Employee[]> {
  if (employees.length === 0) return [];
  const now = new Date().toISOString();
  const savedList: Employee[] = [];

  try {
    // Firestore writeBatch supports up to 500 ops; chunk at 400 for safety
    for (let start = 0; start < employees.length; start += 400) {
      const slice = employees.slice(start, start + 400);
      const batch = writeBatch(db);

      slice.forEach(emp => {
        const employeeId = emp.employeeId || emp.id;
        const payload: Employee = JSON.parse(
          JSON.stringify({
            id: employeeId,
            employeeId,
            employeeCode: emp.employeeCode.trim().slice(0, 64),
            fullName: emp.fullName.trim().slice(0, 200),
            fullNameArabic: emp.fullNameArabic ? emp.fullNameArabic.trim().slice(0, 200) : null,
            department: emp.department,
            jobTitle: emp.jobTitle.trim().slice(0, 150),
            projectSite: emp.projectSite ? emp.projectSite.trim().slice(0, 150) : null,
            phone: emp.phone ? emp.phone.trim().slice(0, 50) : null,
            email: emp.email ? emp.email.trim().slice(0, 150) : null,
            hireDate: (emp.hireDate || now.slice(0, 10)).slice(0, 30),
            status: emp.status || 'active',
            sourceCandidateId: emp.sourceCandidateId || null,
            notes: emp.notes ? emp.notes.trim().slice(0, 2000) : null,
            createdAt: emp.createdAt || now,
            updatedAt: now,
            createdBy: (emp.createdBy || auth.currentUser?.email || PRIMARY_ADMIN_EMAIL).slice(0, 150),
          })
        );
        batch.set(doc(db, 'employees', employeeId), payload);
        savedList.push(payload);
      });

      await batch.commit();
    }

    await logAuditEvent({
      action: 'SAVE_EMPLOYEE',
      entityType: 'employee',
      entityId: `bulk_${savedList.length}`,
      relevantMetadata: { importedCount: savedList.length },
    });

    return savedList;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'employees/bulk');
    throw error;
  }
}

export async function deleteEmployeeFromFirestore(employeeId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'employees', employeeId));
    await logAuditEvent({
      action: 'DELETE_EMPLOYEE',
      entityType: 'employee',
      entityId: employeeId,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `employees/${employeeId}`);
    throw error;
  }
}

// -------------------------------------------------------------
// 2. Department Evaluation Templates (`departmentEvalTemplates/{dept}`)
// -------------------------------------------------------------
export async function fetchDepartmentTemplates(): Promise<
  Partial<Record<CandidateCategory, DepartmentEvalTemplate>>
> {
  try {
    const snapshot = await getDocs(collection(db, 'departmentEvalTemplates'));
    const map: Partial<Record<CandidateCategory, DepartmentEvalTemplate>> = {};
    snapshot.forEach(docSnap => {
      const data = docSnap.data() as DepartmentEvalTemplate;
      map[docSnap.id as CandidateCategory] = data;
    });
    return map;
  } catch (error) {
    console.warn('Error fetching department evaluation templates:', error);
    return {};
  }
}

export async function saveDepartmentTemplateToFirestore(
  template: DepartmentEvalTemplate
): Promise<DepartmentEvalTemplate> {
  const weightSum = template.criteria.reduce((sum, c) => sum + Number(c.weight || 0), 0);
  if (Math.round(weightSum * 10) / 10 !== 100) {
    throw new Error(`يجب أن يكون مجموع أوزان البنود 100% بالضبط (الحالي: ${weightSum}%).`);
  }
  if (template.criteria.length === 0) {
    throw new Error('يجب إضافة بند تقييم واحد على الأقل.');
  }

  const now = new Date().toISOString();
  const payload: DepartmentEvalTemplate = JSON.parse(
    JSON.stringify({
      department: template.department,
      criteria: template.criteria.slice(0, 30),
      updatedAt: now,
      updatedBy: (auth.currentUser?.email || template.updatedBy || PRIMARY_ADMIN_EMAIL).slice(0, 150),
    })
  );

  try {
    await setDoc(doc(db, 'departmentEvalTemplates', template.department), payload);
    await logAuditEvent({
      action: 'UPDATE_EVAL_TEMPLATE',
      entityType: 'evaluation',
      entityId: template.department,
      relevantMetadata: {
        department: template.department,
        criteriaCount: payload.criteria.length,
      },
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `departmentEvalTemplates/${template.department}`);
    throw error;
  }
}

// -------------------------------------------------------------
// 3. Monthly Employee Evaluations (`monthlyEvaluations/{employeeId}_{YYYY-MM}`)
// -------------------------------------------------------------
export async function fetchMonthlyEvaluations(): Promise<MonthlyEvaluation[]> {
  try {
    const snapshot = await getDocs(collection(db, 'monthlyEvaluations'));
    const list: MonthlyEvaluation[] = [];
    snapshot.forEach(docSnap => {
      list.push({ ...docSnap.data(), id: docSnap.id } as MonthlyEvaluation);
    });
    list.sort((a, b) => b.month.localeCompare(a.month) || b.totalScore - a.totalScore);
    return list;
  } catch (error) {
    console.warn('Error fetching monthly evaluations:', error);
    return [];
  }
}

export async function saveMonthlyEvaluationToFirestore(
  evaluation: MonthlyEvaluation
): Promise<MonthlyEvaluation> {
  const evalId = `${evaluation.employeeId}_${evaluation.month}`;
  const now = new Date().toISOString();
  const payload: MonthlyEvaluation = JSON.parse(
    JSON.stringify({
      id: evalId,
      evaluationId: evalId,
      employeeId: evaluation.employeeId,
      employeeCode: evaluation.employeeCode.trim().slice(0, 64),
      employeeName: evaluation.employeeName.trim().slice(0, 200),
      department: evaluation.department,
      month: evaluation.month,
      criteriaScores: evaluation.criteriaScores || {},
      totalScore: Math.max(0, Math.min(100, Number(evaluation.totalScore || 0))),
      evaluatedWeightPercent: Math.max(0, Math.min(100, Number(evaluation.evaluatedWeightPercent || 0))),
      gradeAr: (evaluation.gradeAr || 'غير مُقيَّم').slice(0, 40),
      uploadedSources: (evaluation.uploadedSources || []).slice(0, 30),
      notes: evaluation.notes ? evaluation.notes.trim().slice(0, 2000) : null,
      createdAt: evaluation.createdAt || now,
      updatedAt: now,
      updatedBy: (auth.currentUser?.email || evaluation.updatedBy || PRIMARY_ADMIN_EMAIL).slice(0, 150),
    })
  );

  try {
    await setDoc(doc(db, 'monthlyEvaluations', evalId), payload);
    await logAuditEvent({
      action: 'SAVE_EVALUATION',
      entityType: 'evaluation',
      entityId: evalId,
      relevantMetadata: {
        employeeName: payload.employeeName,
        month: payload.month,
        totalScore: payload.totalScore,
        evaluatedWeightPercent: payload.evaluatedWeightPercent,
      },
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `monthlyEvaluations/${evalId}`);
    throw error;
  }
}

export async function batchSaveMonthlyEvaluations(
  evaluations: MonthlyEvaluation[],
  sourceFileName: string,
  month: string
): Promise<MonthlyEvaluation[]> {
  if (evaluations.length === 0) return [];
  const now = new Date().toISOString();
  const saved: MonthlyEvaluation[] = [];

  try {
    for (let start = 0; start < evaluations.length; start += 400) {
      const slice = evaluations.slice(start, start + 400);
      const batch = writeBatch(db);

      slice.forEach(ev => {
        const evalId = `${ev.employeeId}_${ev.month}`;
        const payload: MonthlyEvaluation = JSON.parse(
          JSON.stringify({
            id: evalId,
            evaluationId: evalId,
            employeeId: ev.employeeId,
            employeeCode: ev.employeeCode.trim().slice(0, 64),
            employeeName: ev.employeeName.trim().slice(0, 200),
            department: ev.department,
            month: ev.month,
            criteriaScores: ev.criteriaScores || {},
            totalScore: Math.max(0, Math.min(100, Number(ev.totalScore || 0))),
            evaluatedWeightPercent: Math.max(
              0,
              Math.min(100, Number(ev.evaluatedWeightPercent || 0))
            ),
            gradeAr: (ev.gradeAr || 'غير مُقيَّم').slice(0, 40),
            uploadedSources: (ev.uploadedSources || []).slice(0, 30),
            notes: ev.notes ? ev.notes.trim().slice(0, 2000) : null,
            createdAt: ev.createdAt || now,
            updatedAt: now,
            updatedBy: (auth.currentUser?.email || ev.updatedBy || PRIMARY_ADMIN_EMAIL).slice(0, 150),
          })
        );
        batch.set(doc(db, 'monthlyEvaluations', evalId), payload);
        saved.push(payload);
      });

      await batch.commit();
    }

    await logAuditEvent({
      action: 'UPLOAD_EVALUATION_SHEET',
      entityType: 'evaluation',
      entityId: `sheet_${month}_${saved.length}`,
      relevantMetadata: {
        sourceFileName,
        month,
        employeesUpdated: saved.length,
      },
    });

    return saved;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `monthlyEvaluations/batch_${month}`);
    throw error;
  }
}

export async function deleteMonthlyEvaluationFromFirestore(evaluationId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'monthlyEvaluations', evaluationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `monthlyEvaluations/${evaluationId}`);
    throw error;
  }
}
