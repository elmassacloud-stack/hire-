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
    const demoCandidatesToPurge: Candidate[] = [];

    snapshot.forEach(docSnap => {
      const candidate = { ...docSnap.data(), id: docSnap.id } as Candidate;
      if (isDemoCandidateRecord(candidate)) {
        demoCandidatesToPurge.push(candidate);
      } else {
        realCandidates.push(candidate);
      }
    });

    // Permanently purge any legacy demo CVs from Firestore in a single atomic batch (Admin only; safely ignored for non-admins)
    if (demoCandidatesToPurge.length > 0) {
      try {
        const batch = writeBatch(db);
        demoCandidatesToPurge.forEach(demoCand => {
          const docId = demoCand.id || demoCand.candidateId;
          if (!docId) return;
          batch.delete(doc(db, 'candidates', docId));
          const chunksCount = typeof demoCand.totalChunks === 'number' ? demoCand.totalChunks : 0;
          for (let i = 0; i < chunksCount; i++) {
            batch.delete(doc(db, 'candidateFiles', `${docId}_chunk_${i}`));
          }
        });
        await batch.commit();
      } catch (purgeErr) {
        console.warn('Skipped Firestore purge of demo candidates (requires admin permissions):', purgeErr);
      }
    }

    return realCandidates;
  } catch (error) {
    console.warn('Error reading candidates from Firestore:', error);
    return [];
  }
}

export async function saveCandidateToFirestore(
  candidate: Candidate,
  rawBase64Override?: string,
  previousTotalChunks?: number
): Promise<Candidate> {
  const candidateId = candidate.candidateId || candidate.id;
  const rawBase64 = cleanBase64String(rawBase64Override ?? candidate.cvBase64Data ?? '');
  const chunks = rawBase64 ? splitBase64IntoChunks(rawBase64, CV_CHUNK_MAX_LENGTH) : [];

  // Strip Base64 payload from candidate metadata so `candidates` collection stays lightweight
  const { cvBase64Data: _strippedBase64, ...metadataWithoutBase64 } = candidate;

  const resolvedFileName = (candidate.fileName || candidate.cvOriginalFileName || '').slice(0, 255);
  const resolvedMimeType = (candidate.mimeType || candidate.cvMimeType || 'application/pdf').slice(0, 100);
  const existingTotalChunks =
    typeof previousTotalChunks === 'number'
      ? previousTotalChunks
      : typeof candidate.totalChunks === 'number'
      ? candidate.totalChunks
      : 0;
  const resolvedTotalChunks = chunks.length > 0 ? chunks.length : existingTotalChunks;

  try {
    const cleanCandidate: Candidate = JSON.parse(
      JSON.stringify({
        ...metadataWithoutBase64,
        id: candidateId,
        candidateId,
        fileName: resolvedFileName,
        mimeType: resolvedMimeType,
        totalChunks: resolvedTotalChunks,
        updatedAt: new Date().toISOString(),
      })
    );

    // Atomically write lightweight candidate metadata + separated Base64 chunks
    const batch = writeBatch(db);
    batch.set(doc(db, 'candidates', candidateId), cleanCandidate);

    chunks.forEach((chunkData, index) => {
      const chunkDocId = `${candidateId}_chunk_${index}`;
      const chunkPayload: CandidateFileChunk = {
        candidateId,
        index,
        data: chunkData,
      };
      batch.set(doc(db, 'candidateFiles', chunkDocId), chunkPayload);
    });

    // When replacing an existing CV with fewer chunks, delete stale trailing chunks by direct ID
    if (chunks.length > 0 && existingTotalChunks > chunks.length) {
      for (let i = chunks.length; i < existingTotalChunks; i++) {
        batch.delete(doc(db, 'candidateFiles', `${candidateId}_chunk_${i}`));
      }
    }

    await batch.commit();

    await logAuditEvent({
      action: candidate.createdAt === candidate.updatedAt ? 'UPLOAD_CV' : 'EDIT_CANDIDATE',
      entityType: 'candidate',
      entityId: candidateId,
      relevantMetadata: {
        candidateName: candidate.fullName,
        jobTitle: candidate.appliedJobTitle,
        status: candidate.recruitmentStatus,
        totalChunks: resolvedTotalChunks,
      },
    });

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

export async function deleteCandidateFromFirestore(
  candidateId: string,
  totalChunks?: number
): Promise<void> {
  try {
    let resolvedTotalChunks = typeof totalChunks === 'number' ? totalChunks : 0;

    // Resolve totalChunks via direct document get if caller did not pass it
    if (typeof totalChunks !== 'number') {
      const candSnap = await getDoc(doc(db, 'candidates', candidateId));
      if (candSnap.exists()) {
        const data = candSnap.data() as Candidate;
        resolvedTotalChunks = typeof data.totalChunks === 'number' ? data.totalChunks : 0;
      }
    }

    // Always delete chunks by direct document ID `${candidateId}_chunk_${i}` (never via collection list query)
    const batch = writeBatch(db);
    batch.delete(doc(db, 'candidates', candidateId));
    for (let i = 0; i < resolvedTotalChunks; i++) {
      batch.delete(doc(db, 'candidateFiles', `${candidateId}_chunk_${i}`));
    }

    await batch.commit();

    await logAuditEvent({
      action: 'DELETE_CANDIDATE',
      entityType: 'candidate',
      entityId: candidateId,
      relevantMetadata: {
        deletedChunks: resolvedTotalChunks,
      },
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `candidates/${candidateId}`);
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
      for (const demoVac of DEMO_VACANCIES) {
        try {
          await setDoc(doc(db, 'jobVacancies', demoVac.id), demoVac);
        } catch {
          // ignore if viewer reads empty DB
        }
      }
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

// -------------------------------------------------------------
// Candidate Matches
// -------------------------------------------------------------
export async function fetchCandidateMatches(): Promise<CandidateMatch[]> {
  try {
    const snapshot = await getDocs(collection(db, 'candidateMatches'));
    const realMatches: CandidateMatch[] = [];
    const demoMatchDocIds: string[] = [];

    snapshot.forEach(docSnap => {
      const match = { ...docSnap.data(), id: docSnap.id } as CandidateMatch;
      if (isDemoCandidateId(match.candidateId)) {
        demoMatchDocIds.push(docSnap.id);
      } else {
        realMatches.push(match);
      }
    });

    if (demoMatchDocIds.length > 0) {
      try {
        const batch = writeBatch(db);
        demoMatchDocIds.forEach(matchDocId => {
          batch.delete(doc(db, 'candidateMatches', matchDocId));
        });
        await batch.commit();
      } catch (purgeErr) {
        console.warn('Skipped Firestore purge of demo candidate matches:', purgeErr);
      }
    }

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
