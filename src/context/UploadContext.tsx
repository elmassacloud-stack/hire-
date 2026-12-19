import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
} from 'react';
import { Candidate, CandidateCategory, ExtractionResultJSON } from '../types';
import { CATEGORIES_CONFIG, detectCandidateCategory } from '../utils/categoryClassifier';
import { formatArabicCandidateName } from '../utils/arabicTranslationUtils';
import { fetchCandidateCvBase64 } from '../services/firestoreService';
import { uploadCvToR2, fetchCvBase64FromR2 } from '../services/r2Service';
import { useRecruitment } from './RecruitmentContext';
import { useAuth } from './AuthContext';
import { useLanguage } from './LanguageContext';

export type CloudSaveStatus = 'saving' | 'saved' | 'save_failed';

export interface UploadQueueItem {
  id: string; // Always equals candidateId for 1:1 sync with Firestore
  candidateId: string;
  file?: File;
  fileName: string;
  fileSize: number;
  mimeType: string;
  totalChunks: number;
  r2Key?: string | null;
  fileUrl?: string | null;
  fileType?: string | null;
  department?: string | null;
  cloudStatus: CloudSaveStatus;
  cloudErrorMessage?: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  errorMessage?: string;
  progress: number;
  extractedCandidate?: Candidate;
  extractedCandidateName?: string;
  extractedAppliedJobTitle?: string;
  createdAt: string;
  // Target Assignment per CV
  targetJobId?: string | null;
  targetJobTitle?: string | null;
  targetJobDepartment?: string | null;
  targetCategory?: CandidateCategory | null;
}

interface UploadContextType {
  queue: UploadQueueItem[];
  isSavingToCloud: boolean;
  isProcessingQueue: boolean;
  selectedCategory: CandidateCategory;
  setSelectedCategory: (cat: CandidateCategory) => void;
  uploadNotice: string | null;
  clearUploadNotice: () => void;

  // Derived real-time counts
  savingToCloudCount: number;
  savedInCloudPendingCount: number;
  queuedCount: number;
  processingCount: number;
  completedInQueueCount: number;
  failedCount: number;
  unextractedInQueueCount: number;
  currentlyProcessingItems: UploadQueueItem[];
  currentlyProcessingItem: UploadQueueItem | null;

  // Actions
  addFilesToQueue: (files: FileList | File[]) => void;
  applyCurrentTargetToAllPending: () => Promise<void>;
  updateItemTarget: (itemId: string, targetKey: string) => Promise<void>;
  processQueueItem: (item: UploadQueueItem) => Promise<void>;
  startBatchProcessing: () => Promise<void>;
  retryFailedItems: () => Promise<void>;
  retryCloudUpload: (candidateId: string) => void;
  removeFromQueue: (id: string) => Promise<void>;
  clearCompletedFromQueue: () => void;
  deleteAllPendingFromCloud: () => Promise<void>;
}

const UploadContext = createContext<UploadContextType | undefined>(undefined);

const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024;
const CLOUD_SAVE_CONCURRENCY = 2;
const EXTRACT_CONCURRENCY = 1;
const INTER_FILE_PACING_MS = 700;
const TRANSIENT_RETRY_COOLDOWN_MS = 4000;

function isTransientExtractionError(status: number, message: string): boolean {
  if ([408, 429, 500, 502, 503, 504].includes(status)) return true;
  return /503|504|502|429|timeout|gateway|UNAVAILABLE|high demand|overloaded|ضغطاً مرتفعاً|مهلة انتظار|Failed to fetch/i.test(
    message
  );
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const cleanBase64 = result.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
      resolve(cleanBase64);
    };
    reader.onerror = error => reject(error);
  });
}

function derivePlaceholderNameFromFile(fileName: string): string {
  const withoutExt = (fileName || '').replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
  return (withoutExt || 'سيرة ذاتية قيد الاستخراج').slice(0, 180);
}

function buildPendingCandidateDoc(params: {
  candidateId: string;
  fileName: string;
  fileType: string;
  r2Key: string;
  fileUrl: string;
  department: string;
  createdAt: string;
  targetJobId?: string | null;
  targetJobTitle?: string | null;
  targetCategory?: CandidateCategory | null;
  recruiterUid: string;
  recruiterEmail: string;
}): Candidate {
  return {
    id: params.candidateId,
    candidateId: params.candidateId,
    fullName: derivePlaceholderNameFromFile(params.fileName),
    phone: null,
    email: null,
    currentLocation: null,
    appliedJobId: params.targetJobId || null,
    appliedJobTitle: (params.targetJobTitle || 'طلب عام').slice(0, 150),
    currentJobTitle: null,
    category: params.targetCategory || 'technical_office',
    totalExperienceYears: null,
    relevantExperienceYears: null,
    currentCompany: null,
    previousCompanies: [],
    educationLevel: null,
    university: null,
    graduationYear: null,
    graduationGrade: null,
    technicalSkills: [],
    softwareSkills: [],
    constructionExperience: null,
    projectExperience: [],
    certifications: [],
    languages: [],
    currentSalary: null,
    expectedSalary: null,
    noticePeriod: null,
    fullNameArabic: null,
    totalExperienceFormattedArabic: null,
    qualificationAndUniversityArabic: null,
    currentRoleAndCompanyArabic: null,
    coursesAndCertificationsArabic: null,
    careerHistoryWithPeriodsArabic: null,
    r2Key: params.r2Key.slice(0, 500),
    fileUrl: params.fileUrl.slice(0, 1000),
    fileType: params.fileType.slice(0, 100),
    department: params.department.slice(0, 100),
    cvStoragePath: params.r2Key.slice(0, 500),
    cvOriginalFileName: params.fileName.slice(0, 255),
    cvMimeType: params.fileType.slice(0, 100),
    fileName: params.fileName.slice(0, 255),
    mimeType: params.fileType.slice(0, 100),
    totalChunks: 0,
    extractionStatus: 'pending',
    extractionConfidence: null,
    extractionErrorMessage: null,
    missingFields: [],
    duplicateStatus: 'unique',
    recruitmentStatus: 'New Application',
    hrNotes: '',
    assignedRecruiterId: params.recruiterUid,
    createdAt: params.createdAt,
    updatedAt: params.createdAt,
    createdBy: params.recruiterEmail,
    isDemo: false,
  };
}

function pendingRecordToQueueItem(rec: Candidate, isAr: boolean): UploadQueueItem {
  const catMeta = CATEGORIES_CONFIG.find(c => c.id === rec.category);
  const resolvedTitle =
    rec.appliedJobTitle ||
    (catMeta ? (isAr ? catMeta.titleAr : catMeta.titleEn) : undefined) ||
    null;
  const candidateId = rec.candidateId || rec.id;

  return {
    id: candidateId,
    candidateId,
    fileName: rec.fileName || rec.cvOriginalFileName || rec.fullName || 'CV.pdf',
    fileSize: 0,
    mimeType: rec.fileType || rec.mimeType || rec.cvMimeType || 'application/pdf',
    totalChunks: typeof rec.totalChunks === 'number' ? rec.totalChunks : 0,
    r2Key: rec.r2Key || null,
    fileUrl: rec.fileUrl || null,
    fileType: rec.fileType || rec.mimeType || rec.cvMimeType || null,
    department: rec.department || rec.category || null,
    cloudStatus: 'saved',
    status: rec.extractionStatus === 'failed' ? 'failed' : 'queued',
    errorMessage: rec.extractionErrorMessage || undefined,
    progress: 0,
    createdAt: rec.createdAt || new Date().toISOString(),
    targetJobId: rec.appliedJobId || null,
    targetJobTitle: resolvedTitle,
    targetJobDepartment: resolvedTitle,
    targetCategory: rec.category || 'technical_office',
  };
}

export const UploadProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    pendingUploadRecords,
    allCandidateRecords,
    saveCandidate,
    deleteCandidate,
  } = useRecruitment();
  const { currentUser } = useAuth();
  const { language } = useLanguage();
  const isAr = language === 'ar';

  const [selectedCategory, setSelectedCategory] = useState<CandidateCategory>('technical_office');
  const [queue, setQueue] = useState<UploadQueueItem[]>([]);
  const [isSavingToCloud, setIsSavingToCloud] = useState<boolean>(false);
  const [isProcessingQueue, setIsProcessingQueue] = useState<boolean>(false);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);

  const queueRef = useRef<UploadQueueItem[]>(queue);
  const allRecordsRef = useRef<Candidate[]>(allCandidateRecords);
  const savingLockRef = useRef<boolean>(false);
  const processingLockRef = useRef<boolean>(false);
  const pendingCloudSaveIdsRef = useRef<Set<string>>(new Set());
  // Synchronous store for newly added items/files so drainCloudSaveQueue never waits on React 19 render batching
  const pendingUploadItemsRef = useRef<Map<string, UploadQueueItem>>(new Map());
  const inFlightExtractIdsRef = useRef<Set<string>>(new Set());
  const dismissedCompletedIdsRef = useRef<Set<string>>(new Set());
  const lastUserUidRef = useRef<string | null>(null);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  useEffect(() => {
    allRecordsRef.current = allCandidateRecords;
  }, [allCandidateRecords]);

  // Reset local session state on sign-out or user switch
  useEffect(() => {
    const uid = currentUser?.uid || null;
    if (lastUserUidRef.current !== uid) {
      lastUserUidRef.current = uid;
      setQueue([]);
      queueRef.current = [];
      setIsSavingToCloud(false);
      setIsProcessingQueue(false);
      savingLockRef.current = false;
      processingLockRef.current = false;
      pendingCloudSaveIdsRef.current.clear();
      pendingUploadItemsRef.current.clear();
      inFlightExtractIdsRef.current.clear();
      dismissedCompletedIdsRef.current.clear();
    }
  }, [currentUser?.uid]);

  // Sync Firestore-persisted pending/failed uploads into the active queue (survives refresh & cross-device login)
  useEffect(() => {
    if (!currentUser) return;

    setQueue(prev => {
      const existingById = new Map<string, UploadQueueItem>();
      prev.forEach(item => existingById.set(item.candidateId, item));

      const firestorePendingIds = new Set<string>();
      const merged: UploadQueueItem[] = [...prev];

      for (const rec of pendingUploadRecords) {
        const cid = rec.candidateId || rec.id;
        firestorePendingIds.add(cid);
        const existing = existingById.get(cid);
        if (!existing) {
          merged.push(pendingRecordToQueueItem(rec, isAr));
        } else if (
          existing.status !== 'processing' &&
          existing.cloudStatus === 'saved' &&
          !inFlightExtractIdsRef.current.has(cid)
        ) {
          const idx = merged.findIndex(m => m.candidateId === cid);
          if (idx >= 0) {
            merged[idx] = {
              ...merged[idx],
              r2Key: rec.r2Key ?? merged[idx].r2Key,
              fileUrl: rec.fileUrl ?? merged[idx].fileUrl,
              fileType: rec.fileType ?? merged[idx].fileType,
              department: rec.department ?? merged[idx].department,
              totalChunks:
                typeof rec.totalChunks === 'number' ? rec.totalChunks : merged[idx].totalChunks,
              createdAt: rec.createdAt || merged[idx].createdAt,
            };
          }
        }
      }

      // Drop stale cloud-only items deleted remotely (never drop locally saving, processing, or completed items)
      const cleaned = merged.filter(item => {
        if (item.status === 'completed') return !dismissedCompletedIdsRef.current.has(item.candidateId);
        if (item.status === 'processing') return true;
        if (item.cloudStatus === 'saving' || item.cloudStatus === 'save_failed') return true;
        return firestorePendingIds.has(item.candidateId);
      });

      queueRef.current = cleaned;
      return cleaned;
    });
  }, [pendingUploadRecords, currentUser, isAr]);

  const clearUploadNotice = useCallback(() => {
    setUploadNotice(null);
  }, []);

  const getCurrentDefaultTarget = useCallback(() => {
    const meta = CATEGORIES_CONFIG.find(c => c.id === selectedCategory);
    return {
      targetJobId: null,
      targetJobTitle: meta ? (isAr ? meta.titleAr : meta.titleEn) : 'Department Assignment',
      targetJobDepartment: meta ? (isAr ? meta.titleAr : meta.titleEn) : undefined,
      targetCategory: selectedCategory,
    };
  }, [selectedCategory, isAr]);

  // Background pool that immediately uploads newly added files to Cloudflare R2
  // and stores lightweight metadata (`r2Key`, `fileUrl`, `fileName`, `fileType`, `department`) in Firestore.
  const drainCloudSaveQueue = useCallback(async () => {
    if (savingLockRef.current) return;
    savingLockRef.current = true;
    setIsSavingToCloud(true);

    const saveOne = async (candidateId: string) => {
      const item =
        pendingUploadItemsRef.current.get(candidateId) ||
        queueRef.current.find(q => q.candidateId === candidateId);

      if (!item) {
        console.error('[UploadContext] Queued upload item not found for id:', candidateId);
        return;
      }
      if (item.cloudStatus === 'saved') {
        pendingUploadItemsRef.current.delete(candidateId);
        return;
      }
      if (!item.file && !item.r2Key) {
        const missingFileMsg = isAr
          ? 'تعذر العثور على الملف المحلي لإتمام الرفع إلى Cloudflare R2.'
          : 'Local file handle is missing for Cloudflare R2 upload.';
        console.error('[UploadContext] Missing file handle for upload:', candidateId, item.fileName);
        pendingUploadItemsRef.current.delete(candidateId);
        setQueue(prev => {
          const next = prev.map(q =>
            q.candidateId === candidateId
              ? { ...q, cloudStatus: 'save_failed' as const, cloudErrorMessage: missingFileMsg }
              : q
          );
          queueRef.current = next;
          return next;
        });
        return;
      }

      let uploadedR2Key = item.r2Key || null;
      let uploadedFileUrl = item.fileUrl || null;
      let uploadedFileType = item.fileType || item.mimeType;
      let uploadedFileName = item.fileName;
      let uploadedDepartment = item.department || item.targetCategory || selectedCategory || 'technical_office';

      try {
        if (!uploadedR2Key && item.file) {
          const uploadResult = await uploadCvToR2({
            file: item.file,
            fileName: item.fileName,
            mimeType: item.mimeType,
            department: uploadedDepartment,
          });
          uploadedR2Key = uploadResult.r2Key;
          uploadedFileUrl = uploadResult.fileUrl;
          uploadedFileType = uploadResult.fileType;
          uploadedFileName = uploadResult.fileName;
          uploadedDepartment = uploadResult.department;

          // Keep R2 metadata attached even if the subsequent Firestore write fails
          pendingUploadItemsRef.current.set(candidateId, {
            ...item,
            r2Key: uploadedR2Key,
            fileUrl: uploadedFileUrl,
            fileType: uploadedFileType,
            fileName: uploadedFileName,
            department: uploadedDepartment,
          });
        }

        if (!uploadedR2Key || !uploadedFileUrl) {
          throw new Error(
            isAr
              ? 'لم يرجع خادم Cloudflare R2 مسار الملف بعد الرفع.'
              : 'Cloudflare R2 did not return a file key after upload.'
          );
        }

        const pendingDoc = buildPendingCandidateDoc({
          candidateId: item.candidateId,
          fileName: uploadedFileName,
          fileType: uploadedFileType,
          r2Key: uploadedR2Key,
          fileUrl: uploadedFileUrl,
          department: uploadedDepartment,
          createdAt: item.createdAt,
          targetJobId: item.targetJobId,
          targetJobTitle: item.targetJobTitle,
          targetCategory: item.targetCategory,
          recruiterUid: currentUser?.uid || 'hr_admin',
          recruiterEmail: currentUser?.email || 'elmassacloud@gmail.com',
        });

        const saved = await saveCandidate(pendingDoc, { silent: true });
        pendingUploadItemsRef.current.delete(candidateId);

        setQueue(prev => {
          const next = prev.map(q =>
            q.candidateId === candidateId
              ? {
                  ...q,
                  cloudStatus: 'saved' as const,
                  cloudErrorMessage: undefined,
                  r2Key: uploadedR2Key,
                  fileUrl: uploadedFileUrl,
                  fileType: uploadedFileType,
                  department: uploadedDepartment,
                  fileName: uploadedFileName,
                  totalChunks: saved.totalChunks ?? 0,
                  createdAt: saved.createdAt || q.createdAt,
                }
              : q
          );
          queueRef.current = next;
          return next;
        });
      } catch (err: any) {
        const errorText =
          err?.message ||
          (isAr
            ? 'تعذر الرفع إلى Cloudflare R2 — يرجى إعادة المحاولة.'
            : 'Cloudflare R2 upload failed — please retry.');
        console.error(`[UploadContext] Failed to save ${item.fileName} to R2/Firestore:`, err);
        setQueue(prev => {
          const next = prev.map(q =>
            q.candidateId === candidateId
              ? {
                  ...q,
                  cloudStatus: 'save_failed' as const,
                  cloudErrorMessage: errorText,
                  r2Key: uploadedR2Key ?? q.r2Key,
                  fileUrl: uploadedFileUrl ?? q.fileUrl,
                  fileType: uploadedFileType ?? q.fileType,
                  department: uploadedDepartment ?? q.department,
                  fileName: uploadedFileName ?? q.fileName,
                }
              : q
          );
          queueRef.current = next;
          return next;
        });
      }
    };

    try {
      const worker = async () => {
        while (pendingCloudSaveIdsRef.current.size > 0) {
          const nextId = pendingCloudSaveIdsRef.current.values().next().value as string | undefined;
          if (!nextId) break;
          pendingCloudSaveIdsRef.current.delete(nextId);
          await saveOne(nextId);
        }
      };

      const workers = Array.from({ length: CLOUD_SAVE_CONCURRENCY }, () => worker());
      await Promise.all(workers);
    } finally {
      savingLockRef.current = false;
      setIsSavingToCloud(false);
    }
  }, [currentUser?.email, currentUser?.uid, isAr, saveCandidate, selectedCategory]);

  const addFilesToQueue = useCallback(
    (files: FileList | File[]) => {
      const defaultTarget = getCurrentDefaultTarget();
      const newItems: UploadQueueItem[] = [];
      const rejectedReasons: string[] = [];

      const validTypes = [
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/msword',
        'image/png',
        'image/jpeg',
        'image/webp',
        'text/plain',
      ];

      const extMimeMap: Record<string, string> = {
        pdf: 'application/pdf',
        docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        doc: 'application/msword',
        png: 'image/png',
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        webp: 'image/webp',
        txt: 'text/plain',
      };

      const baseTimestamp = Date.now();
      for (let i = 0; i < files.length; i++) {
        const file = files[i];

        if (file.size > MAX_FILE_SIZE_BYTES) {
          rejectedReasons.push(
            isAr
              ? `${file.name}: يتجاوز الحد الأقصى المسموح به (25 ميجابايت)`
              : `${file.name}: exceeds 25MB limit`
          );
          continue;
        }

        const ext = file.name.split('.').pop()?.toLowerCase();
        const isValidExt = ['pdf', 'docx', 'doc', 'png', 'jpg', 'jpeg', 'webp', 'txt'].includes(
          ext || ''
        );

        if (!validTypes.includes(file.type) && !isValidExt) {
          rejectedReasons.push(
            isAr
              ? `${file.name}: تنسيق غير مدعوم (المدعوم: PDF, DOCX, PNG, JPG, TXT)`
              : `${file.name}: unsupported file format`
          );
          continue;
        }

        const candidateId = `cand_${baseTimestamp}_${i}_${Math.random().toString(36).slice(2, 7)}`;
        const createdAt = new Date(baseTimestamp + i).toISOString();

        const item: UploadQueueItem = {
          id: candidateId,
          candidateId,
          file,
          fileName: file.name,
          fileSize: file.size,
          mimeType: file.type || (ext && extMimeMap[ext]) || 'application/octet-stream',
          totalChunks: 0,
          department: defaultTarget.targetCategory,
          cloudStatus: 'saving',
          status: 'queued',
          progress: 0,
          createdAt,
          ...defaultTarget,
        };

        newItems.push(item);
        // Populate synchronous maps BEFORE triggering drainCloudSaveQueue (React 19 defers setQueue updaters)
        pendingUploadItemsRef.current.set(candidateId, item);
        pendingCloudSaveIdsRef.current.add(candidateId);
      }

      if (rejectedReasons.length > 0) {
        setUploadNotice(rejectedReasons.join(' • '));
      } else {
        setUploadNotice(null);
      }

      if (newItems.length > 0) {
        const nextQueue = [...newItems, ...queueRef.current];
        queueRef.current = nextQueue;
        setQueue(nextQueue);
        void drainCloudSaveQueue();
      }
    },
    [drainCloudSaveQueue, getCurrentDefaultTarget, isAr]
  );

  const retryCloudUpload = useCallback(
    (candidateId: string) => {
      const target =
        pendingUploadItemsRef.current.get(candidateId) ||
        queueRef.current.find(q => q.candidateId === candidateId);
      if (!target || target.cloudStatus === 'saved' || target.cloudStatus === 'saving') return;

      const updated: UploadQueueItem = {
        ...target,
        cloudStatus: 'saving',
        cloudErrorMessage: undefined,
      };
      pendingUploadItemsRef.current.set(candidateId, updated);
      pendingCloudSaveIdsRef.current.add(candidateId);

      setQueue(prev => {
        const next = prev.map(q => (q.candidateId === candidateId ? updated : q));
        queueRef.current = next;
        return next;
      });
      void drainCloudSaveQueue();
    },
    [drainCloudSaveQueue]
  );

  const syncPendingTargetToFirestore = useCallback(
    async (
      candidateId: string,
      targetCategory: CandidateCategory,
      targetJobTitle: string
    ) => {
      const existing = allRecordsRef.current.find(
        c => c.id === candidateId || c.candidateId === candidateId
      );
      if (!existing || existing.extractionStatus === 'completed') return;
      try {
        await saveCandidate(
          {
            ...existing,
            category: targetCategory,
            department: targetCategory,
            appliedJobId: null,
            appliedJobTitle: targetJobTitle.slice(0, 150),
            updatedAt: new Date().toISOString(),
          },
          { silent: true }
        );
      } catch (err) {
        console.warn('Could not sync updated target category to Firestore:', err);
      }
    },
    [saveCandidate]
  );

  const applyCurrentTargetToAllPending = useCallback(async () => {
    const defaultTarget = getCurrentDefaultTarget();
    const affectedIds: string[] = [];
    const nextQueue = queueRef.current.map(q => {
      if (q.status === 'queued') {
        affectedIds.push(q.candidateId);
        const updated = { ...q, ...defaultTarget, department: defaultTarget.targetCategory };
        if (pendingUploadItemsRef.current.has(q.candidateId)) {
          pendingUploadItemsRef.current.set(q.candidateId, updated);
        }
        return updated;
      }
      return q;
    });
    queueRef.current = nextQueue;
    setQueue(nextQueue);

    const pendingToUpdate = [...affectedIds];
    const worker = async () => {
      while (pendingToUpdate.length > 0) {
        const cid = pendingToUpdate.shift();
        if (!cid) break;
        await syncPendingTargetToFirestore(
          cid,
          defaultTarget.targetCategory,
          defaultTarget.targetJobTitle
        );
      }
    };
    await Promise.all(Array.from({ length: 4 }, () => worker()));
  }, [getCurrentDefaultTarget, syncPendingTargetToFirestore]);

  const updateItemTarget = useCallback(
    async (itemId: string, targetKey: string) => {
      if (!targetKey.startsWith('cat_')) return;
      const catId = targetKey.replace('cat_', '') as CandidateCategory;
      const meta = CATEGORIES_CONFIG.find(c => c.id === catId);
      const targetJobTitle = meta ? (isAr ? meta.titleAr : meta.titleEn) : 'Department';

      setQueue(prev => {
        const next = prev.map(item =>
          item.id === itemId
            ? {
                ...item,
                targetJobId: null,
                targetJobTitle,
                targetJobDepartment: targetJobTitle,
                targetCategory: catId,
                department: catId,
              }
            : item
        );
        queueRef.current = next;
        return next;
      });

      await syncPendingTargetToFirestore(itemId, catId, targetJobTitle);
    },
    [isAr, syncPendingTargetToFirestore]
  );

  const processQueueItem = useCallback(
    async (item: UploadQueueItem) => {
      const candidateId = item.candidateId || item.id;
      if (inFlightExtractIdsRef.current.has(candidateId)) return;
      inFlightExtractIdsRef.current.add(candidateId);

      // Wait briefly if this specific item is still finishing its initial R2 upload
      for (let waitAttempt = 0; waitAttempt < 30; waitAttempt++) {
        const live = queueRef.current.find(q => q.candidateId === candidateId);
        if (!live || live.cloudStatus !== 'saving') break;
        await new Promise(resolve => setTimeout(resolve, 200));
      }

      const latestItem = queueRef.current.find(q => q.candidateId === candidateId) || item;

      setQueue(prev => {
        const next = prev.map(q =>
          q.candidateId === candidateId
            ? { ...q, status: 'processing' as const, progress: 25, errorMessage: undefined }
            : q
        );
        queueRef.current = next;
        return next;
      });

      try {
        const existingRecord = allRecordsRef.current.find(
          c => c.id === candidateId || c.candidateId === candidateId
        );

        let r2Key = latestItem.r2Key || existingRecord?.r2Key || null;
        let fileUrl = latestItem.fileUrl || existingRecord?.fileUrl || null;
        let fileType =
          latestItem.fileType ||
          existingRecord?.fileType ||
          latestItem.mimeType ||
          existingRecord?.mimeType ||
          'application/pdf';
        let department =
          latestItem.department ||
          existingRecord?.department ||
          latestItem.targetCategory ||
          existingRecord?.category ||
          selectedCategory;
        let resolvedFileName = latestItem.fileName;

        // If initial R2 upload failed earlier and we still hold the File handle, retry uploading to R2
        if (!r2Key && latestItem.file) {
          try {
            const uploaded = await uploadCvToR2({
              file: latestItem.file,
              fileName: latestItem.fileName,
              mimeType: latestItem.mimeType,
              department,
            });
            r2Key = uploaded.r2Key;
            fileUrl = uploaded.fileUrl;
            fileType = uploaded.fileType;
            department = uploaded.department;
            resolvedFileName = uploaded.fileName;
          } catch (r2RetryErr) {
            console.warn('R2 upload retry failed during extraction:', r2RetryErr);
          }
        }

        // Prefer local in-memory File handle (0 network round-trip);
        // otherwise fetch from Cloudflare R2 (or fall back to legacy Firestore chunks for older records).
        let base64: string | null = null;
        if (latestItem.file) {
          base64 = await fileToBase64(latestItem.file);
        } else if (r2Key) {
          base64 = await fetchCvBase64FromR2(r2Key, fileType);
        } else {
          base64 = await fetchCandidateCvBase64({
            id: candidateId,
            candidateId,
            totalChunks: existingRecord?.totalChunks ?? latestItem.totalChunks,
            cvBase64Data: existingRecord?.cvBase64Data,
          });
        }

        if (!base64) {
          throw new Error(
            isAr
              ? 'تعذر العثور على ملف السيرة الذاتية الأصلي في Cloudflare R2.'
              : 'Original CV file could not be retrieved from Cloudflare R2.'
          );
        }

        setQueue(prev => {
          const next = prev.map(q => (q.candidateId === candidateId ? { ...q, progress: 55 } : q));
          queueRef.current = next;
          return next;
        });

        let resData: any = null;
        let lastRequestError: Error | null = null;

        for (let attempt = 0; attempt < 2; attempt++) {
          if (attempt > 0) {
            await new Promise(resolve => setTimeout(resolve, TRANSIENT_RETRY_COOLDOWN_MS));
          }

          try {
            const response = await fetch('/api/extract-cv', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                fileBase64: base64,
                mimeType: fileType,
                fileName: resolvedFileName,
                targetJobTitle: latestItem.targetJobTitle || undefined,
                targetJobDepartment: latestItem.targetJobDepartment || undefined,
              }),
            });

            const rawText = await response.text();
            let parsed: any = null;
            try {
              parsed = rawText ? JSON.parse(rawText) : null;
            } catch {
              const isGatewayOrTimeout =
                [502, 503, 504].includes(response.status) ||
                /timeout|gateway|504|502|503|<html/i.test(rawText);
              const friendlyMsg = isGatewayOrTimeout
                ? isAr
                  ? 'انتهت مهلة انتظار الخادم مؤقتاً بسبب ضغط الطلبات على Gemini. يرجى إعادة المحاولة.'
                  : 'Server gateway timeout due to temporary high demand on Gemini. Please retry.'
                : isAr
                ? `استجابة غير متوقعة من الخادم (HTTP ${response.status}). يرجى إعادة المحاولة.`
                : `Unexpected server response (HTTP ${response.status}). Please retry.`;
              const err = new Error(friendlyMsg);
              if (attempt === 0 && isTransientExtractionError(response.status, friendlyMsg)) {
                lastRequestError = err;
                continue;
              }
              throw err;
            }

            if (!response.ok || !parsed?.success) {
              const msg = parsed?.error || `Gemini extraction failed (HTTP ${response.status})`;
              const err = new Error(msg);
              if (attempt === 0 && isTransientExtractionError(response.status, msg)) {
                lastRequestError = err;
                continue;
              }
              throw err;
            }

            resData = parsed;
            lastRequestError = null;
            break;
          } catch (fetchErr: any) {
            const msg = fetchErr?.message || 'Network error during extraction';
            if (attempt === 0 && isTransientExtractionError(0, msg)) {
              lastRequestError = fetchErr instanceof Error ? fetchErr : new Error(msg);
              continue;
            }
            throw fetchErr;
          }
        }

        if (!resData) {
          throw lastRequestError || new Error('Gemini extraction failed');
        }

        const data: ExtractionResultJSON = resData.data;

        const assignedJobId = latestItem.targetJobId || existingRecord?.appliedJobId || null;
        const assignedJobTitle = (
          latestItem.targetJobTitle ||
          data.appliedJobTitle ||
          existingRecord?.appliedJobTitle ||
          (isAr ? 'طلب عام' : 'General Application')
        ).slice(0, 150);
        const assignedCategory =
          latestItem.targetCategory ||
          existingRecord?.category ||
          detectCandidateCategory(data as any);

        const resolvedFullName = (
          data.fullName || derivePlaceholderNameFromFile(resolvedFileName)
        ).slice(0, 200);
        const originalCreatedAt = existingRecord?.createdAt || latestItem.createdAt;
        const preservedLegacyChunks = r2Key
          ? 0
          : existingRecord?.totalChunks ?? latestItem.totalChunks ?? 0;

        const completedCandidate: Candidate = {
          id: candidateId,
          candidateId,
          fullName: resolvedFullName,
          phone: data.phone,
          email: data.email,
          currentLocation: data.currentLocation,
          appliedJobId: assignedJobId,
          appliedJobTitle: assignedJobTitle,
          currentJobTitle: data.currentJobTitle,
          category: assignedCategory,
          totalExperienceYears: data.totalExperienceYears,
          relevantExperienceYears: data.relevantExperienceYears,
          currentCompany: data.currentCompany,
          previousCompanies: (data.previousCompanies || []).slice(0, 50),
          educationLevel: data.educationLevel,
          university: data.university,
          graduationYear: data.graduationYear,
          graduationGrade: data.graduationGrade || null,
          technicalSkills: (data.technicalSkills || []).slice(0, 100),
          softwareSkills: (data.softwareSkills || []).slice(0, 100),
          constructionExperience: data.constructionExperience,
          projectExperience: data.projectExperience || [],
          certifications: (data.certifications || []).slice(0, 100),
          languages: data.languages || [],
          currentSalary: data.currentSalary,
          expectedSalary: data.expectedSalary,
          noticePeriod: data.noticePeriod,
          fullNameArabic:
            data.fullNameArabic || formatArabicCandidateName({ fullName: resolvedFullName }),
          totalExperienceFormattedArabic:
            data.totalExperienceFormattedArabic ||
            (data.totalExperienceYears ? `${data.totalExperienceYears} سنة` : null),
          qualificationAndUniversityArabic: data.qualificationAndUniversityArabic || null,
          currentRoleAndCompanyArabic: data.currentRoleAndCompanyArabic || null,
          coursesAndCertificationsArabic: data.coursesAndCertificationsArabic || null,
          careerHistoryWithPeriodsArabic: data.careerHistoryWithPeriodsArabic || null,
          r2Key: r2Key ? r2Key.slice(0, 500) : null,
          fileUrl: fileUrl ? fileUrl.slice(0, 1000) : null,
          fileType: fileType.slice(0, 100),
          department: department.slice(0, 100),
          cvStoragePath: (r2Key || existingRecord?.cvStoragePath || `hr/cvs/${department}/${resolvedFileName}`).slice(
            0,
            500
          ),
          cvOriginalFileName: resolvedFileName.slice(0, 255),
          cvMimeType: fileType.slice(0, 100),
          fileName: resolvedFileName.slice(0, 255),
          mimeType: fileType.slice(0, 100),
          totalChunks: preservedLegacyChunks,
          cvTextExcerpt: data.evidenceSummary,
          extractionStatus: 'completed',
          extractionConfidence: data.extractionConfidence || 90,
          extractionErrorMessage: null,
          missingFields: data.missingFields || [],
          duplicateStatus: 'unique',
          recruitmentStatus: existingRecord?.recruitmentStatus || 'New Application',
          hrNotes: (
            latestItem.targetJobTitle
              ? `تم التعيين مباشرة لوظيفة/قسم: ${latestItem.targetJobTitle}. مستخرج بواسطة Gemini.`
              : `Extracted via Gemini. Evidence: ${data.evidenceSummary?.slice(0, 200) || ''}`
          ).slice(0, 4000),
          assignedRecruiterId: existingRecord?.assignedRecruiterId || currentUser?.uid || 'hr_admin',
          createdAt: originalCreatedAt,
          updatedAt: new Date().toISOString(),
          createdBy: existingRecord?.createdBy || currentUser?.email || 'elmassacloud@gmail.com',
          isDemo: false,
        };

        const savedCandidate = await saveCandidate(completedCandidate, { silent: true });

        setQueue(prev => {
          const next = prev.map(q =>
            q.candidateId === candidateId
              ? {
                  ...q,
                  cloudStatus: r2Key ? ('saved' as const) : q.cloudStatus,
                  cloudErrorMessage: r2Key ? undefined : q.cloudErrorMessage,
                  r2Key: savedCandidate.r2Key ?? r2Key,
                  fileUrl: savedCandidate.fileUrl ?? fileUrl,
                  fileType: savedCandidate.fileType ?? fileType,
                  department: savedCandidate.department ?? department,
                  status: 'completed' as const,
                  progress: 100,
                  errorMessage: undefined,
                  totalChunks: savedCandidate.totalChunks ?? preservedLegacyChunks,
                  extractedCandidate: savedCandidate,
                  extractedCandidateName: savedCandidate.fullName,
                  extractedAppliedJobTitle: savedCandidate.appliedJobTitle || undefined,
                }
              : q
          );
          queueRef.current = next;
          return next;
        });
      } catch (err: any) {
        const errMsg = (err?.message || 'Extraction failed').slice(0, 800);
        console.error(`Failed to process ${latestItem.fileName}:`, err);

        const existingRecord = allRecordsRef.current.find(
          c => c.id === candidateId || c.candidateId === candidateId
        );
        if (existingRecord && existingRecord.extractionStatus !== 'completed') {
          try {
            await saveCandidate(
              {
                ...existingRecord,
                extractionStatus: 'failed',
                extractionErrorMessage: errMsg,
                updatedAt: new Date().toISOString(),
              },
              { silent: true }
            );
          } catch (saveErr) {
            console.warn('Could not persist failed status to Firestore:', saveErr);
          }
        }

        setQueue(prev => {
          const next = prev.map(q =>
            q.candidateId === candidateId
              ? {
                  ...q,
                  status: 'failed' as const,
                  progress: 0,
                  errorMessage: errMsg,
                }
              : q
          );
          queueRef.current = next;
          return next;
        });
      } finally {
        inFlightExtractIdsRef.current.delete(candidateId);
      }
    },
    [currentUser?.email, currentUser?.uid, isAr, saveCandidate, selectedCategory]
  );

  const runBatch = useCallback(
    async (includeQueued: boolean, includeFailed: boolean) => {
      if (processingLockRef.current) return;
      processingLockRef.current = true;
      setIsProcessingQueue(true);

      const claimedIds = new Set<string>();

      const pickNextItem = (): UploadQueueItem | undefined => {
        return queueRef.current.find(item => {
          if (claimedIds.has(item.candidateId)) return false;
          if (inFlightExtractIdsRef.current.has(item.candidateId)) return false;
          if (includeQueued && item.status === 'queued') return true;
          if (includeFailed && item.status === 'failed') return true;
          return false;
        });
      };

      const worker = async () => {
        let processedCount = 0;
        while (true) {
          const nextItem = pickNextItem();
          if (!nextItem) break;
          if (processedCount > 0) {
            await new Promise(resolve => setTimeout(resolve, INTER_FILE_PACING_MS));
          }
          claimedIds.add(nextItem.candidateId);
          await processQueueItem(nextItem);
          processedCount++;
        }
      };

      try {
        const workers = Array.from({ length: EXTRACT_CONCURRENCY }, () => worker());
        await Promise.all(workers);
      } finally {
        processingLockRef.current = false;
        setIsProcessingQueue(false);
      }
    },
    [processQueueItem]
  );

  const startBatchProcessing = useCallback(async () => {
    await runBatch(true, true);
  }, [runBatch]);

  const retryFailedItems = useCallback(async () => {
    await runBatch(false, true);
  }, [runBatch]);

  const removeFromQueue = useCallback(
    async (id: string) => {
      const target = queueRef.current.find(item => item.id === id || item.candidateId === id);
      if (!target || target.status === 'processing') return;

      pendingCloudSaveIdsRef.current.delete(target.candidateId);
      pendingUploadItemsRef.current.delete(target.candidateId);

      // Completed items stay safely in Candidate Database — only hide from visual queue
      if (target.status === 'completed') {
        dismissedCompletedIdsRef.current.add(target.candidateId);
        setQueue(prev => {
          const next = prev.filter(item => item.candidateId !== target.candidateId);
          queueRef.current = next;
          return next;
        });
        return;
      }

      // Unextracted item: remove locally and delete from R2 + Firestore if saved
      setQueue(prev => {
        const next = prev.filter(item => item.candidateId !== target.candidateId);
        queueRef.current = next;
        return next;
      });

      if (target.cloudStatus === 'saved') {
        await deleteCandidate(target.candidateId, { silent: true });
      }
    },
    [deleteCandidate]
  );

  const clearCompletedFromQueue = useCallback(() => {
    setQueue(prev => {
      prev.forEach(item => {
        if (item.status === 'completed') {
          dismissedCompletedIdsRef.current.add(item.candidateId);
        }
      });
      const next = prev.filter(item => item.status !== 'completed');
      queueRef.current = next;
      return next;
    });
  }, []);

  const deleteAllPendingFromCloud = useCallback(async () => {
    if (processingLockRef.current) return;

    const pendingItems = queueRef.current.filter(item => item.status !== 'completed');
    pendingItems.forEach(item => {
      pendingCloudSaveIdsRef.current.delete(item.candidateId);
      pendingUploadItemsRef.current.delete(item.candidateId);
    });

    setQueue(prev => {
      const next = prev.filter(item => item.status === 'completed');
      queueRef.current = next;
      return next;
    });

    const savedPending = pendingItems.filter(item => item.cloudStatus === 'saved');
    const pool = [...savedPending];
    const worker = async () => {
      while (pool.length > 0) {
        const next = pool.shift();
        if (!next) break;
        await deleteCandidate(next.candidateId, { silent: true });
      }
    };
    await Promise.all(Array.from({ length: 4 }, () => worker()));
  }, [deleteCandidate]);

  const stats = useMemo(() => {
    let savingToCloudCount = 0;
    let savedInCloudPendingCount = 0;
    let queuedCount = 0;
    let processingCount = 0;
    let completedInQueueCount = 0;
    let failedCount = 0;
    const currentlyProcessingItems: UploadQueueItem[] = [];

    for (const item of queue) {
      if (item.status !== 'completed') {
        if (item.cloudStatus === 'saving') savingToCloudCount++;
        else if (item.cloudStatus === 'saved') savedInCloudPendingCount++;
      }

      if (item.status === 'queued') queuedCount++;
      else if (item.status === 'processing') {
        processingCount++;
        currentlyProcessingItems.push(item);
      } else if (item.status === 'completed') completedInQueueCount++;
      else if (item.status === 'failed') failedCount++;
    }

    return {
      savingToCloudCount,
      savedInCloudPendingCount,
      queuedCount,
      processingCount,
      completedInQueueCount,
      failedCount,
      unextractedInQueueCount: queuedCount + processingCount + failedCount,
      currentlyProcessingItems,
      currentlyProcessingItem: currentlyProcessingItems[0] || null,
    };
  }, [queue]);

  return (
    <UploadContext.Provider
      value={{
        queue,
        isSavingToCloud,
        isProcessingQueue,
        selectedCategory,
        setSelectedCategory,
        uploadNotice,
        clearUploadNotice,
        ...stats,
        addFilesToQueue,
        applyCurrentTargetToAllPending,
        updateItemTarget,
        processQueueItem,
        startBatchProcessing,
        retryFailedItems,
        retryCloudUpload,
        removeFromQueue,
        clearCompletedFromQueue,
        deleteAllPendingFromCloud,
      }}
    >
      {children}
    </UploadContext.Provider>
  );
};

export const useUpload = (): UploadContextType => {
  const context = useContext(UploadContext);
  if (!context) {
    throw new Error('useUpload must be used within an UploadProvider');
  }
  return context;
};
