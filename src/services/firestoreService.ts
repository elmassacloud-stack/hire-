import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  updateDoc,
  writeBatch,
  query,
  orderBy,
  limit,
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firebaseErrors';
import {
  Candidate,
  CandidateFileChunk,
  JobVacancy,
  CandidateMatch,
  AuditLog,
  AppUser,
  AuthorizedEmail,
  DepartmentConfig,
} from '../types';
import { KNOWN_DEMO_CANDIDATE_IDS, DEMO_VACANCIES } from '../data/demoData';

const KNOWN_DEMO_CANDIDATE_ID_SET = new Set<string>(KNOWN_DEMO_CANDIDATE_IDS);

export function isDemoCandidateRecord(candidate: Partial<Candidate> | null | undefined): boolean {
  if (!candidate) return false;
  const id = typeof candidate.id === 'string' ? candidate.id : '';
  const candId = typeof candidate.candidateId === 'string' ? candidate.candidateId : '';
  return Boolean(
    candidate.isDemo === true ||
      candidate.createdBy === 'system_demo' ||
      KNOWN_DEMO_CANDIDATE_ID_SET.has(id) ||
      KNOWN_DEMO_CANDIDATE_ID_SET.has(candId) ||
      id.startsWith('cand_demo_') ||
      candId.startsWith('cand_demo_')
  );
}

function isDemoCandidateId(candidateId?: string | null): boolean {
  if (!candidateId) return false;
  return KNOWN_DEMO_CANDIDATE_ID_SET.has(candidateId) || candidateId.startsWith('cand_demo_');
}

// Legacy constant kept only for read/delete compatibility with pre-R2 records.
// New CV binaries are stored exclusively in Cloudflare R2 (`/api/hr-files/hr/cvs/...`).
export const CV_CHUNK_MAX_LENGTH = 700_000;

/**
 * Strips any `data:...;base64,` URI prefix, removes whitespace/newlines,
 * normalizes URL-safe Base64 characters, and ensures valid 4-char padding.
 */
export function cleanBase64String(input: string): string {
  if (!input) return '';
  let cleaned = input
    .replace(/^data:[^;]+;base64,/i, '')
    .replace(/\s+/g, '')
    .replace(/-/g, '+')
    .replace(/_/g, '/');

  const remainder = cleaned.length % 4;
  if (remainder > 0) {
    cleaned += '='.repeat(4 - remainder);
  }
  return cleaned;
}

/**
 * Safely decodes a Base64 string (with or without `data:...;base64,` prefix)
 * into a binary Blob, validating magic bytes so corrupted or mismatched files
 * never trigger a silent "Failed to load PDF document." browser error.
 */
export function base64ToBlob(fullBase64: string, mimeType?: string): Blob {
  const cleanBase64 = cleanBase64String(fullBase64);
  if (!cleanBase64) {
    throw new Error('محتوى ملف السيرة الذاتية فارغ أو غير صالح.');
  }

  let binaryString: string;
  try {
    binaryString = atob(cleanBase64);
  } catch {
    throw new Error('تعذر فك تشفير بيانات السيرة الذاتية (Base64 غير صالح).');
  }

  const len = binaryString.length;
  if (len === 0) {
    throw new Error('ملف السيرة الذاتية فارغ (0 بايت).');
  }

  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }

  let resolvedMime = (mimeType || '').trim() || 'application/pdf';

  // Sniff magic bytes to protect Chrome PDF viewer from wrong MIME types or corrupted PDFs
  if (len >= 5) {
    const isPdf =
      bytes[0] === 0x25 && // %
      bytes[1] === 0x50 && // P
      bytes[2] === 0x44 && // D
      bytes[3] === 0x46 && // F
      bytes[4] === 0x2d;   // -
    const isPng =
      bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const isZipOrDocx =
      bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;

    if (isPdf) {
      resolvedMime = 'application/pdf';
    } else if (resolvedMime === 'application/pdf') {
      if (isPng) {
        resolvedMime = 'image/png';
      } else if (isJpeg) {
        resolvedMime = 'image/jpeg';
      } else if (isZipOrDocx) {
        resolvedMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      } else {
        throw new Error(
          'تعذر عرض ملف PDF لأن البيانات المسترجعة تالفة أو غير مكتملة. يرجى إعادة رفع السيرة الذاتية.'
        );
      }
    }
  }

  return new Blob([bytes], { type: resolvedMime });
}

export function splitBase64IntoChunks(
  base64: string,
  chunkSize: number = CV_CHUNK_MAX_LENGTH
): string[] {
  const cleaned = cleanBase64String(base64);
  if (!cleaned) return [];
  const chunks: string[] = [];
  for (let offset = 0; offset < cleaned.length; offset += chunkSize) {
    chunks.push(cleaned.slice(offset, offset + chunkSize));
  }
  return chunks;
}

export const PRIMARY_ADMIN_EMAIL = 'elmassacloud@gmail.com';

export function normalizeEmailKey(email: string): string {
  return email.trim().toLowerCase();
}

function stripUndefined<T extends Record<string, any>>(obj: T): T {
  const clean: Record<string, any> = {};
  Object.keys(obj).forEach(key => {
    if (obj[key] !== undefined) {
      clean[key] = obj[key];
    }
  });
  return clean as T;
}

// -------------------------------------------------------------
// Audit Logs
// -------------------------------------------------------------
export async function logAuditEvent(params: {
  action: AuditLog['action'];
  entityType: AuditLog['entityType'];
  entityId: string;
  relevantMetadata?: Record<string, any>;
}): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.email) return;

  const logId = `log_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const auditData: AuditLog = stripUndefined({
    id: logId,
    eventId: logId,
    actorUid: currentUser.uid,
    actorEmail: normalizeEmailKey(currentUser.email),
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId,
    timestamp: new Date().toISOString(),
    relevantMetadata: params.relevantMetadata,
  });

  try {
    await setDoc(doc(db, 'auditLogs', logId), auditData);
  } catch (error) {
    console.warn('Audit log write warning:', error);
  }
}

export async function fetchAuditLogs(): Promise<AuditLog[]> {
  try {
    const q = query(collection(db, 'auditLogs'), orderBy('timestamp', 'desc'), limit(50));
    const snapshot = await getDocs(q);
    const logs: AuditLog[] = [];
    snapshot.forEach(docSnap => {
      logs.push(docSnap.data() as AuditLog);
    });
    return logs;
  } catch (error) {
    console.warn('Could not fetch audit logs from Firestore:', error);
    return [];
  }
}

// -------------------------------------------------------------
// Authorized Emails Allowlist (Admin-Only Provisioning)
// -------------------------------------------------------------
export async function fetchAuthorizedEmailByEmail(email: string): Promise<AuthorizedEmail | null> {
  const emailKey = normalizeEmailKey(email);
  if (!emailKey) return null;
  try {
    const snap = await getDoc(doc(db, 'authorizedEmails', emailKey));
    if (!snap.exists()) return null;
    return snap.data() as AuthorizedEmail;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `authorizedEmails/${emailKey}`);
    return null;
  }
}

export async function fetchAuthorizedEmails(): Promise<AuthorizedEmail[]> {
  try {
    const snapshot = await getDocs(collection(db, 'authorizedEmails'));
    const list: AuthorizedEmail[] = [];
    snapshot.forEach(docSnap => {
      list.push(docSnap.data() as AuthorizedEmail);
    });

    // Ensure primary admin record exists in the allowlist
    const hasPrimary = list.some(item => normalizeEmailKey(item.email) === PRIMARY_ADMIN_EMAIL);
    if (!hasPrimary) {
      const now = new Date().toISOString();
      const primaryAdminDoc: AuthorizedEmail = {
        email: PRIMARY_ADMIN_EMAIL,
        displayName: 'مدير النظام الرئيسي (Primary Admin)',
        role: 'admin',
        department: 'الإدارة العامة والموارد البشرية',
        phone: '',
        active: true,
        addedBy: 'system',
        uid: auth.currentUser?.email?.toLowerCase() === PRIMARY_ADMIN_EMAIL ? auth.currentUser.uid : null,
        createdAt: now,
        updatedAt: now,
        lastLogin: auth.currentUser?.email?.toLowerCase() === PRIMARY_ADMIN_EMAIL ? now : null,
      };
      try {
        await setDoc(doc(db, 'authorizedEmails', PRIMARY_ADMIN_EMAIL), primaryAdminDoc);
        list.unshift(primaryAdminDoc);
      } catch (seedErr) {
        console.warn('Could not seed primary admin doc:', seedErr);
      }
    }

    // Sort: Primary admin first, then admins, then newest first
    list.sort((a, b) => {
      if (a.email === PRIMARY_ADMIN_EMAIL) return -1;
      if (b.email === PRIMARY_ADMIN_EMAIL) return 1;
      if (a.role === 'admin' && b.role !== 'admin') return -1;
      if (b.role === 'admin' && a.role !== 'admin') return 1;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });

    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'authorizedEmails');
    return [];
  }
}

export async function saveAuthorizedEmail(record: AuthorizedEmail): Promise<void> {
  const emailKey = normalizeEmailKey(record.email);
  const payload: AuthorizedEmail = stripUndefined({
    email: emailKey,
    displayName: record.displayName.trim().slice(0, 150),
    role: emailKey === PRIMARY_ADMIN_EMAIL ? 'admin' : record.role,
    department: (record.department || 'الموارد البشرية والتوظيف').trim().slice(0, 100),
    phone: (record.phone || '').trim().slice(0, 50),
    active: emailKey === PRIMARY_ADMIN_EMAIL ? true : Boolean(record.active),
    addedBy: (record.addedBy || auth.currentUser?.email || PRIMARY_ADMIN_EMAIL).slice(0, 150),
    uid: record.uid ?? null,
    createdAt: record.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    lastLogin: record.lastLogin ?? null,
  });

  try {
    await setDoc(doc(db, 'authorizedEmails', emailKey), payload);
    await logAuditEvent({
      action: 'UPDATE_VACANCY',
      entityType: 'user',
      entityId: emailKey,
      relevantMetadata: {
        type: 'AUTHORIZED_EMAIL_SAVED',
        displayName: payload.displayName,
        email: payload.email,
        role: payload.role,
        active: payload.active,
      },
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `authorizedEmails/${emailKey}`);
  }
}

export async function updateAuthorizedEmailLoginMeta(email: string, uid: string): Promise<void> {
  const emailKey = normalizeEmailKey(email);
  const now = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'authorizedEmails', emailKey), {
      uid,
      lastLogin: now,
      updatedAt: now,
    });
  } catch (error) {
    console.warn('Could not sync authorizedEmail login meta:', error);
  }
}

export async function deleteAuthorizedEmail(email: string): Promise<void> {
  const emailKey = normalizeEmailKey(email);
  if (emailKey === PRIMARY_ADMIN_EMAIL) {
    throw new Error('لا يمكن حذف حساب الأدمن الرئيسي للنظام.');
  }
  try {
    await deleteDoc(doc(db, 'authorizedEmails', emailKey));
    await logAuditEvent({
      action: 'DELETE_CANDIDATE',
      entityType: 'user',
      entityId: emailKey,
      relevantMetadata: { type: 'AUTHORIZED_EMAIL_DELETED', email: emailKey },
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `authorizedEmails/${emailKey}`);
  }
}

// -------------------------------------------------------------
// Candidates
// -------------------------------------------------------------
export async function fetchCandidates(): Promise<Candidate[]> {
  try {
    const snapshot = await getDocs(collection(db, 'candidates'));
    const realCandidates: Candidate[] = [];

    snapshot.forEach(docSnap => {
      const candidate = { ...docSnap.data(), id: docSnap.id } as Candidate;
      if (!isDemoCandidateRecord(candidate)) {
        realCandidates.push(candidate);
      }
    });

    return realCandidates;
  } catch (error) {
    console.warn('Error reading candidates from Firestore:', error);
    return [];
  }
}

export interface SaveCandidateOptions {
  skipAuditLog?: boolean;
}

/**
 * Persists lightweight candidate metadata (text fields + Cloudflare R2 `r2Key`) in a SINGLE
 * Firestore document write (`candidates/{candidateId}`).
 *
 * Binary CV files (PDF/DOCX/Images/Base64) are NEVER stored or chunked in Firestore;
 * they live exclusively in Cloudflare R2 (`/api/hr-files/hr/cvs/...`).
 */
export async function saveCandidateToFirestore(
  candidate: Candidate,
  _legacyUnusedBase64?: string,
  previousTotalChunks?: number,
  options?: SaveCandidateOptions
): Promise<Candidate> {
  const candidateId = candidate.candidateId || candidate.id;

  // Always strip any Base64 payload before writing to Firestore
  const { cvBase64Data: _strippedBase64, ...metadataWithoutBase64 } = candidate;

  const resolvedFileName = (candidate.fileName || candidate.cvOriginalFileName || '').slice(0, 255);
  const resolvedMimeType = (candidate.mimeType || candidate.cvMimeType || 'application/pdf').slice(0, 100);
  // Preserve legacy chunk pointer only when editing an older pre-R2 record that has no r2Key
  const legacyChunks = candidate.r2Key
    ? 0
    : typeof previousTotalChunks === 'number'
    ? previousTotalChunks
    : typeof candidate.totalChunks === 'number'
    ? candidate.totalChunks
    : 0;

  try {
    const cleanCandidate: Candidate = JSON.parse(
      JSON.stringify({
        ...metadataWithoutBase64,
        id: candidateId,
        candidateId,
        fileName: resolvedFileName,
        mimeType: resolvedMimeType,
        totalChunks: legacyChunks,
        updatedAt: new Date().toISOString(),
      })
    );

    // Exactly ONE Firestore write per candidate save (no `candidateFiles` chunks)
    await setDoc(doc(db, 'candidates', candidateId), cleanCandidate);

    if (!options?.skipAuditLog) {
      void logAuditEvent({
        action: candidate.createdAt === candidate.updatedAt ? 'UPLOAD_CV' : 'EDIT_CANDIDATE',
        entityType: 'candidate',
        entityId: candidateId,
        relevantMetadata: {
          candidateName: candidate.fullName,
          jobTitle: candidate.appliedJobTitle,
          status: candidate.recruitmentStatus,
        },
      });
    }

    return cleanCandidate;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `candidates/${candidateId}`);
    throw error;
  }
}

/**
 * On-demand CV file assembly:
 * - When `totalChunks > 0`: fetches chunks `0` to `totalChunks - 1` strictly in order
 *   using direct `getDoc` references (`${candidateId}_chunk_${i}`) and validates that
 *   every single chunk exists and has non-empty `data`.
 * - Backward compatible: when `totalChunks` is missing or `0`, returns legacy
 *   `candidate.cvBase64Data` directly if present.
 */
export async function fetchCandidateCvBase64(
  candidate: Pick<Candidate, 'id' | 'candidateId' | 'cvBase64Data' | 'totalChunks'>
): Promise<string | null> {
  const candidateId = candidate.candidateId || candidate.id;
  const totalChunks = typeof candidate.totalChunks === 'number' ? candidate.totalChunks : 0;

  // Chunked storage path (`candidateFiles/{candidateId}_chunk_{i}`)
  if (totalChunks > 0) {
    if (!candidateId) {
      throw new Error('معرّف المرشح غير موجود لجلب ملف السيرة الذاتية.');
    }

    try {
      const chunkPromises = Array.from({ length: totalChunks }, (_, index) =>
        getDoc(doc(db, 'candidateFiles', `${candidateId}_chunk_${index}`))
      );
      const chunkSnaps = await Promise.all(chunkPromises);

      const orderedChunks: string[] = new Array(totalChunks);
      for (let i = 0; i < totalChunks; i++) {
        const snap = chunkSnaps[i];
        if (!snap || !snap.exists()) {
          throw new Error(
            `تعذر تجميع السيرة الذاتية: الجزء رقم ${i + 1} من ${totalChunks} غير موجود في قاعدة البيانات.`
          );
        }

        const chunkDoc = snap.data() as Partial<CandidateFileChunk> | undefined;
        if (typeof chunkDoc?.data !== 'string' || chunkDoc.data.trim().length === 0) {
          throw new Error(
            `تعذر تجميع السيرة الذاتية: الجزء رقم ${i + 1} من ${totalChunks} فارغ أو تالف.`
          );
        }

        if (typeof chunkDoc.index === 'number' && chunkDoc.index !== i) {
          throw new Error(
            `تعذر تجميع السيرة الذاتية: عدم تطابق ترتيب الجزء رقم ${i + 1}.`
          );
        }

        orderedChunks[i] = chunkDoc.data;
      }

      const fullBase64 = orderedChunks.join('');
      if (!fullBase64.trim()) {
        throw new Error('ملف السيرة الذاتية المُجمَّع فارغ.');
      }

      return fullBase64;
    } catch (error: any) {
      // Preserve our clear validation error messages; wrap unexpected Firestore permission/network errors
      if (error instanceof Error && error.message.includes('تعذر تجميع السيرة الذاتية')) {
        throw error;
      }
      handleFirestoreError(error, OperationType.GET, `candidateFiles/${candidateId}`);
      throw new Error(
        'فشل الاتصال بقاعدة البيانات لتحميل أجزاء السيرة الذاتية. يرجى المحاولة مرة أخرى.'
      );
    }
  }

  // Backward compatibility: legacy records storing `cvBase64Data` directly on `candidates`
  if (typeof candidate.cvBase64Data === 'string' && candidate.cvBase64Data.trim().length > 0) {
    return candidate.cvBase64Data;
  }

  return null;
}

const FIRESTORE_DELETE_TIMEOUT_MS = 15_000;

function withFirestoreTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), timeoutMs);
    promise.then(
      value => {
        clearTimeout(timer);
        resolve(value);
      },
      err => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function formatDeleteErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  if (/resource-exhausted|quota/i.test(raw)) {
    return 'تم تجاوز الحصة اليومية لـ Firestore مؤقتاً (Quota Exceeded). يرجى المحاولة لاحقاً بعد إعادة تعيين الحصة.';
  }
  if (/permission-denied|insufficient permissions/i.test(raw)) {
    return 'لا تملك صلاحية الحذف في Firestore. تأكد من أن حسابك يمتلك صلاحية مدير النظام (Admin).';
  }
  if (/انتهت مهلة/.test(raw)) {
    return raw;
  }
  return raw || 'تعذر حذف المرشح من قاعدة بيانات Firebase.';
}

export async function deleteCandidateFromFirestore(
  candidateId: string,
  totalChunks?: number
): Promise<void> {
  try {
    let resolvedTotalChunks = typeof totalChunks === 'number' ? totalChunks : 0;

    // Resolve totalChunks via direct document get if caller did not pass it
    if (typeof totalChunks !== 'number') {
      const candSnap = await withFirestoreTimeout(
        getDoc(doc(db, 'candidates', candidateId)),
        FIRESTORE_DELETE_TIMEOUT_MS,
        'انتهت مهلة الاتصال بـ Firebase أثناء قراءة بيانات المرشح قبل الحذف (15 ثانية).'
      );
      if (candSnap.exists()) {
        const data = candSnap.data() as Candidate;
        resolvedTotalChunks = typeof data.totalChunks === 'number' ? data.totalChunks : 0;
      }
    }

    if (resolvedTotalChunks > 0) {
      // Legacy pre-R2 record: delete candidate + existing chunk documents in one batch
      const batch = writeBatch(db);
      batch.delete(doc(db, 'candidates', candidateId));
      for (let i = 0; i < resolvedTotalChunks; i++) {
        batch.delete(doc(db, 'candidateFiles', `${candidateId}_chunk_${i}`));
      }
      await withFirestoreTimeout(
        batch.commit(),
        FIRESTORE_DELETE_TIMEOUT_MS,
        'انتهت مهلة الحذف في Firebase (15 ثانية). غالباً بسبب بطء الشبكة أو تجاوز حصة Firestore اليومية.'
      );
    } else {
      // Standard R2-backed record: single document delete
      await withFirestoreTimeout(
        deleteDoc(doc(db, 'candidates', candidateId)),
        FIRESTORE_DELETE_TIMEOUT_MS,
        'انتهت مهلة الحذف في Firebase (15 ثانية). غالباً بسبب بطء الشبكة أو تجاوز حصة Firestore اليومية.'
      );
    }

    // Fire-and-forget audit log so it never delays or hangs the delete modal
    void logAuditEvent({
      action: 'DELETE_CANDIDATE',
      entityType: 'candidate',
      entityId: candidateId,
      relevantMetadata: {
        deletedChunks: resolvedTotalChunks,
      },
    }).catch(auditErr => {
      console.warn('Non-blocking audit log write warning on delete:', auditErr);
    });
  } catch (error) {
    console.error('Error in deleteCandidateFromFirestore:', error);
    try {
      handleFirestoreError(error, OperationType.DELETE, `candidates/${candidateId}`);
    } catch {
      // handleFirestoreError always throws JSON; replace with readable message for UI
    }
    throw new Error(formatDeleteErrorMessage(error));
  }
}

// -------------------------------------------------------------
// Job Vacancies
// -------------------------------------------------------------
export async function fetchJobVacancies(): Promise<JobVacancy[]> {
  try {
    const snapshot = await getDocs(collection(db, 'jobVacancies'));
    const vacancies: JobVacancy[] = [];
    snapshot.forEach(docSnap => {
      vacancies.push({ ...docSnap.data(), id: docSnap.id } as JobVacancy);
    });

    if (vacancies.length === 0) {
      // Return in-memory defaults without triggering automatic Firestore writes on read
      return DEMO_VACANCIES;
    }

    return vacancies;
  } catch (error) {
    console.warn('Error reading vacancies from Firestore:', error);
    return [];
  }
}

export async function saveJobVacancyToFirestore(vacancy: JobVacancy): Promise<void> {
  const jobId = vacancy.jobId || vacancy.id;
  try {
    const cleanVacancy = JSON.parse(
      JSON.stringify({
        ...vacancy,
        jobId,
        updatedAt: new Date().toISOString(),
      })
    );

    await setDoc(doc(db, 'jobVacancies', jobId), cleanVacancy);

    await logAuditEvent({
      action: vacancy.createdAt === vacancy.updatedAt ? 'CREATE_VACANCY' : 'UPDATE_VACANCY',
      entityType: 'vacancy',
      entityId: jobId,
      relevantMetadata: { jobTitle: vacancy.jobTitle, department: vacancy.department },
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `jobVacancies/${jobId}`);
  }
}

export async function deleteJobVacancyFromFirestore(jobId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'jobVacancies', jobId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `jobVacancies/${jobId}`);
  }
}

// -------------------------------------------------------------
// Departments & Sub-Departments Configuration
// -------------------------------------------------------------
export async function fetchDepartments(): Promise<DepartmentConfig[]> {
  try {
    const q = query(collection(db, 'departments'), limit(100));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(d => {
      const data = d.data() as Partial<DepartmentConfig>;
      return {
        id: d.id,
        deptId: data.deptId || d.id,
        titleAr: data.titleAr || d.id,
        titleEn: data.titleEn || '',
        descriptionAr: data.descriptionAr || '',
        isBuiltInOverride: Boolean(data.isBuiltInOverride),
        sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : undefined,
        subDepartments: Array.isArray(data.subDepartments) ? data.subDepartments : [],
        createdAt: data.createdAt || '',
        updatedAt: data.updatedAt || '',
        updatedBy: data.updatedBy || '',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'departments');
    return [];
  }
}

export async function saveDepartmentConfigToFirestore(
  config: DepartmentConfig
): Promise<DepartmentConfig> {
  const deptId = (config.deptId || config.id).trim().slice(0, 50);
  const nowIso = new Date().toISOString();
  const safeSubs = (config.subDepartments || [])
    .slice(0, 40)
    .filter(s => s && typeof s.id === 'string' && typeof s.titleAr === 'string' && s.titleAr.trim())
    .map(s => ({
      id: s.id.trim().slice(0, 50),
      titleAr: s.titleAr.trim().slice(0, 100),
      titleEn: (s.titleEn || '').trim().slice(0, 100),
    }));

  const payload: DepartmentConfig = {
    id: deptId,
    deptId,
    titleAr: config.titleAr.trim().slice(0, 100),
    titleEn: (config.titleEn || '').trim().slice(0, 100),
    descriptionAr: (config.descriptionAr || '').trim().slice(0, 500),
    isBuiltInOverride: Boolean(config.isBuiltInOverride),
    ...(typeof config.sortOrder === 'number'
      ? { sortOrder: Math.max(0, Math.min(1000, config.sortOrder)) }
      : {}),
    subDepartments: safeSubs,
    createdAt: config.createdAt || nowIso,
    updatedAt: nowIso,
    updatedBy: (config.updatedBy || auth.currentUser?.email || 'hr_staff').slice(0, 150),
  };

  try {
    await setDoc(doc(db, 'departments', deptId), payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `departments/${deptId}`);
    return payload;
  }
}

export async function deleteDepartmentConfigFromFirestore(deptId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'departments', deptId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `departments/${deptId}`);
  }
}

// -------------------------------------------------------------
// Candidate Matches
// -------------------------------------------------------------
export async function fetchCandidateMatches(): Promise<CandidateMatch[]> {
  try {
    const snapshot = await getDocs(collection(db, 'candidateMatches'));
    const realMatches: CandidateMatch[] = [];
    snapshot.forEach(docSnap => {
      const match = { ...docSnap.data(), id: docSnap.id } as CandidateMatch;
      if (!isDemoCandidateId(match.candidateId)) {
        realMatches.push(match);
      }
    });

    return realMatches;
  } catch (error) {
    console.warn('Error fetching candidate matches:', error);
    return [];
  }
}

export async function saveCandidateMatchToFirestore(match: CandidateMatch): Promise<void> {
  const matchId = match.matchId || match.id;
  try {
    const cleanMatch = JSON.parse(JSON.stringify({ ...match, matchId }));
    await setDoc(doc(db, 'candidateMatches', matchId), cleanMatch);
    await logAuditEvent({
      action: 'MATCH_VACANCY',
      entityType: 'match',
      entityId: matchId,
      relevantMetadata: {
        candidateId: match.candidateId,
        jobId: match.jobId,
        overallScore: match.overallMatchScore,
      },
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `candidateMatches/${matchId}`);
  }
}

// -------------------------------------------------------------
// User Profile Sync (Firestore `users/{uid}`)
// -------------------------------------------------------------
export async function saveUserToFirestore(user: AppUser): Promise<void> {
  const cleanUser: AppUser = stripUndefined({
    uid: user.uid,
    displayName: (user.displayName || '').slice(0, 150),
    email: normalizeEmailKey(user.email),
    role: user.role,
    department: (user.department || 'الموارد البشرية والتوظيف').slice(0, 100),
    phone: (user.phone || '').slice(0, 50),
    active: Boolean(user.active),
    createdAt: user.createdAt || new Date().toISOString(),
    lastLogin: user.lastLogin || new Date().toISOString(),
  });
  try {
    await setDoc(doc(db, 'users', cleanUser.uid), cleanUser, { merge: true });
  } catch (error) {
    console.warn('User profile sync warning:', error);
  }
}

export async function deleteUserFromFirestore(uid: string): Promise<void> {
  if (!uid) return;
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    console.warn('Could not delete user profile doc:', error);
  }
}
