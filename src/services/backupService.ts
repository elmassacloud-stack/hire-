import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import { Candidate } from '../types';
import { detectCandidateCategory, getCategoryTitle } from '../utils/categoryClassifier';
import { fetchCvBlobFromR2 } from './r2Service';

const ALLOWED_R2_PREFIX = 'hr/cvs/';
const ZIP_FETCH_CONCURRENCY = 3;

export interface BackupProgress {
  phase: 'preparing' | 'downloading' | 'packing' | 'done';
  completed: number;
  total: number;
  currentFileName?: string;
}

export interface BackupZipResult {
  fileName: string;
  totalCandidates: number;
  totalR2Files: number;
  downloadedCount: number;
  failedFiles: Array<{ candidateName: string; r2Key: string; error: string }>;
  missingR2Count: number;
}

export function buildBackupDateStamp(date: Date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function isConfinedHrCvKey(r2Key: string | null | undefined): r2Key is string {
  if (!r2Key || typeof r2Key !== 'string') return false;
  const trimmed = r2Key.trim().replace(/^\/+/, '');
  if (!trimmed.startsWith(ALLOWED_R2_PREFIX) || trimmed.length <= ALLOWED_R2_PREFIX.length) {
    return false;
  }
  if (trimmed.includes('\\') || trimmed.includes('\0') || trimmed.endsWith('/')) {
    return false;
  }
  return !trimmed.split('/').some(seg => seg === '..' || seg === '.');
}

function sanitizeZipSegment(raw: string, fallback: string): string {
  const cleaned = (raw || '')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .replace(/[<>:"/\\|?*]+/g, '_')
    .replace(/\.{2,}/g, '_')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return fallback;
  }
  return cleaned.slice(0, 120);
}

function buildDepartmentFolderName(candidate: Candidate): string {
  const category = candidate.category || detectCandidateCategory(candidate);
  const arTitle = getCategoryTitle(category, 'ar').trim();
  const rawSlug = (candidate.department || category || 'other').trim();
  const safeSlug = sanitizeZipSegment(rawSlug, 'other');
  const safeAr = sanitizeZipSegment(arTitle, safeSlug);
  if (safeAr === safeSlug) return safeSlug;
  return `${safeAr} - ${safeSlug}`;
}

function deduplicateZipPath(usedPaths: Set<string>, folder: string, fileName: string): string {
  const candidatePath = `${folder}/${fileName}`;
  if (!usedPaths.has(candidatePath)) {
    usedPaths.add(candidatePath);
    return candidatePath;
  }

  const dotIdx = fileName.lastIndexOf('.');
  const base = dotIdx > 0 ? fileName.slice(0, dotIdx) : fileName;
  const ext = dotIdx > 0 ? fileName.slice(dotIdx) : '';

  let counter = 2;
  while (counter < 10_000) {
    const nextPath = `${folder}/${base}_${counter}${ext}`;
    if (!usedPaths.has(nextPath)) {
      usedPaths.add(nextPath);
      return nextPath;
    }
    counter++;
  }
  const fallbackPath = `${folder}/${Date.now()}_${fileName}`;
  usedPaths.add(fallbackPath);
  return fallbackPath;
}

function triggerBrowserDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function candidateToBackupRow(c: Candidate, index: number): Record<string, string | number> {
  const category = c.category || detectCandidateCategory(c);
  return {
    'م': index + 1,
    'معرّف المرشح (ID)': c.candidateId || c.id || '',
    'الاسم الكامل': c.fullName || '',
    'الاسم بالعربية': c.fullNameArabic || '',
    'القسم': getCategoryTitle(category, 'ar'),
    'رمز القسم (department)': c.department || category,
    'الوظيفة المتقدم لها': c.appliedJobTitle || '',
    'المسمى الوظيفي الحالي': c.currentJobTitle || '',
    'الشركة الحالية': c.currentCompany || '',
    'رقم الهاتف': c.phone || '',
    'البريد الإلكتروني': c.email || '',
    'الموقع الحالي': c.currentLocation || '',
    'سنوات الخبرة الكلية': c.totalExperienceYears ?? '',
    'سنوات الخبرة ذات الصلة': c.relevantExperienceYears ?? '',
    'المؤهل العلمي': c.educationLevel || '',
    'الجامعة': c.university || '',
    'سنة التخرج': c.graduationYear || '',
    'التقدير': c.graduationGrade || '',
    'المهارات التقنية': (c.technicalSkills || []).join('، '),
    'البرامج والمهارات': (c.softwareSkills || []).join('، '),
    'الشهادات والدورات': (c.certifications || []).join('، '),
    'الشركات السابقة': (c.previousCompanies || []).join('، '),
    'الراتب الحالي': c.currentSalary || '',
    'الراتب المتوقع': c.expectedSalary || '',
    'فترة الإشعار': c.noticePeriod || '',
    'حالة التوظيف': c.recruitmentStatus || '',
    'تقييم المقابلة': typeof c.interviewerRating === 'number' ? c.interviewerRating : '',
    'اسم القائم بالمقابلة': c.interviewerName || '',
    'ملاحظات HR': c.hrNotes || '',
    'مسار R2 (r2Key)': c.r2Key || '',
    'اسم الملف الأصلي': c.fileName || c.cvOriginalFileName || '',
    'نوع الملف': c.fileType || c.mimeType || c.cvMimeType || '',
    'رابط API الملف (fileUrl)': c.fileUrl || '',
    'حالة الاستخراج': c.extractionStatus || 'completed',
    'تاريخ الإضافة (createdAt)': c.createdAt || '',
    'آخر تحديث (updatedAt)': c.updatedAt || '',
    'أُضيف بواسطة': c.createdBy || '',
  };
}

function buildMetadataWorkbook(candidates: Candidate[], exportedBy: string): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const rows = candidates.map((c, idx) => candidateToBackupRow(c, idx));

  const wsCandidates = XLSX.utils.json_to_sheet(rows);
  wsCandidates['!views'] = [{ RTL: true }];
  wsCandidates['!cols'] = [
    { wch: 6 },  // index
    { wch: 28 }, // ID
    { wch: 26 }, // fullName
    { wch: 26 }, // fullNameArabic
    { wch: 22 }, // dept AR
    { wch: 18 }, // dept slug
    { wch: 24 }, // appliedJobTitle
    { wch: 24 }, // currentJobTitle
    { wch: 22 }, // currentCompany
    { wch: 16 }, // phone
    { wch: 26 }, // email
    { wch: 18 }, // location
    { wch: 12 }, // totalExp
    { wch: 12 }, // relExp
    { wch: 18 }, // education
    { wch: 24 }, // university
    { wch: 12 }, // grad year
    { wch: 14 }, // grade
    { wch: 30 }, // tech skills
    { wch: 30 }, // software
    { wch: 30 }, // certs
    { wch: 30 }, // prev companies
    { wch: 16 }, // current salary
    { wch: 16 }, // expected salary
    { wch: 16 }, // notice
    { wch: 18 }, // status
    { wch: 12 }, // rating
    { wch: 20 }, // interviewer
    { wch: 36 }, // notes
    { wch: 44 }, // r2Key
    { wch: 30 }, // fileName
    { wch: 20 }, // fileType
    { wch: 44 }, // fileUrl
    { wch: 14 }, // extractionStatus
    { wch: 24 }, // createdAt
    { wch: 24 }, // updatedAt
    { wch: 26 }, // createdBy
  ];
  XLSX.utils.book_append_sheet(wb, wsCandidates, 'بيانات المرشحين');

  const deptCounts = new Map<string, number>();
  let withR2Count = 0;
  for (const c of candidates) {
    const cat = c.category || detectCandidateCategory(c);
    const label = getCategoryTitle(cat, 'ar');
    deptCounts.set(label, (deptCounts.get(label) || 0) + 1);
    if (isConfinedHrCvKey(c.r2Key)) withR2Count++;
  }

  const summaryRows: Array<Record<string, string | number>> = [
    { 'البند': 'تاريخ النسخة الاحتياطية', 'القيمة': new Date().toISOString() },
    { 'البند': 'تم التصدير بواسطة (Admin)', 'القيمة': exportedBy },
    { 'البند': 'إجمالي عدد المرشحين', 'القيمة': candidates.length },
    { 'البند': 'ملفات مرتبطة بـ Cloudflare R2 (hr/cvs/)', 'القيمة': withR2Count },
    { 'البند': 'سجلات بدون ملف R2', 'القيمة': candidates.length - withR2Count },
    { 'البند': 'مصدر البيانات', 'القيمة': 'الذاكرة الحالية (0 قراءات إضافية من Firestore)' },
  ];
  deptCounts.forEach((count, deptLabel) => {
    summaryRows.push({ 'البند': `قسم: ${deptLabel}`, 'القيمة': count });
  });

  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  wsSummary['!views'] = [{ RTL: true }];
  wsSummary['!cols'] = [{ wch: 38 }, { wch: 36 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'ملخص النسخة الاحتياطية');

  return wb;
}

function buildMetadataJsonPayload(candidates: Candidate[], exportedBy: string): string {
  const sanitized = candidates.map(c => {
    const { cvBase64Data: _stripped, ...rest } = c;
    return rest;
  });

  return JSON.stringify(
    {
      backupVersion: 1,
      exportedAt: new Date().toISOString(),
      exportedBy,
      totalCandidates: sanitized.length,
      r2FilesCount: sanitized.filter(c => isConfinedHrCvKey(c.r2Key)).length,
      candidates: sanitized,
    },
    null,
    2
  );
}

/**
 * Exports all in-memory candidate metadata (including `r2Key`, department, and dates)
 * to an Excel workbook (`ALMASA_HR_Metadata_Backup_YYYY-MM-DD.xlsx`) with zero extra Firestore reads.
 */
export function exportCandidatesBackupExcel(
  candidates: Candidate[],
  exportedBy: string
): { fileName: string; count: number } {
  const dateStamp = buildBackupDateStamp();
  const fileName = `ALMASA_HR_Metadata_Backup_${dateStamp}.xlsx`;
  const wb = buildMetadataWorkbook(candidates, exportedBy);
  XLSX.writeFile(wb, fileName);
  return { fileName, count: candidates.length };
}

/**
 * Exports all in-memory candidate metadata (without any Base64 binary payloads)
 * to a JSON archive (`ALMASA_HR_Metadata_Backup_YYYY-MM-DD.json`) with zero extra Firestore reads.
 */
export function exportCandidatesBackupJson(
  candidates: Candidate[],
  exportedBy: string
): { fileName: string; count: number } {
  const dateStamp = buildBackupDateStamp();
  const fileName = `ALMASA_HR_Metadata_Backup_${dateStamp}.json`;
  const payload = buildMetadataJsonPayload(candidates, exportedBy);
  triggerBrowserDownload(new Blob([payload], { type: 'application/json;charset=utf-8' }), fileName);
  return { fileName, count: candidates.length };
}

/**
 * Downloads all CV files strictly confined to `hr/cvs/` from Cloudflare R2 via the
 * authenticated Worker endpoint (`/api/hr-files/hr/cvs/...`), organizes them into
 * department folders, bundles Excel + JSON metadata backups, and downloads
 * `ALMASA_HR_Backup_YYYY-MM-DD.zip`.
 */
export async function exportFullBackupZip(
  candidates: Candidate[],
  exportedBy: string,
  onProgress?: (progress: BackupProgress) => void
): Promise<BackupZipResult> {
  const dateStamp = buildBackupDateStamp();
  const zipFileName = `ALMASA_HR_Backup_${dateStamp}.zip`;
  const zip = new JSZip();

  onProgress?.({ phase: 'preparing', completed: 0, total: 0 });

  // Deduplicate R2 keys strictly inside `hr/cvs/`
  const uniqueTargets: Array<{ candidate: Candidate; r2Key: string; folder: string; fileName: string }> = [];
  const seenKeys = new Set<string>();
  let missingR2Count = 0;

  for (const candidate of candidates) {
    if (!isConfinedHrCvKey(candidate.r2Key)) {
      missingR2Count++;
      continue;
    }
    const cleanKey = candidate.r2Key.trim().replace(/^\/+/, '');
    if (seenKeys.has(cleanKey)) continue;
    seenKeys.add(cleanKey);

    const keyFileName = cleanKey.split('/').pop() || 'cv.pdf';
    const preferredName = candidate.fileName || candidate.cvOriginalFileName || keyFileName;
    uniqueTargets.push({
      candidate,
      r2Key: cleanKey,
      folder: buildDepartmentFolderName(candidate),
      fileName: sanitizeZipSegment(preferredName, sanitizeZipSegment(keyFileName, 'cv.pdf')),
    });
  }

  // Always bundle Excel + JSON metadata inside the ZIP root
  const wb = buildMetadataWorkbook(candidates, exportedBy);
  const excelArrayBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  zip.file(`ALMASA_HR_Metadata_Backup_${dateStamp}.xlsx`, excelArrayBuffer);
  zip.file(`ALMASA_HR_Metadata_Backup_${dateStamp}.json`, buildMetadataJsonPayload(candidates, exportedBy));

  const usedPaths = new Set<string>();
  const failedFiles: Array<{ candidateName: string; r2Key: string; error: string }> = [];
  let downloadedCount = 0;
  let completed = 0;
  const total = uniqueTargets.length;

  const queue = [...uniqueTargets];
  const worker = async () => {
    while (queue.length > 0) {
      const target = queue.shift();
      if (!target) break;

      onProgress?.({
        phase: 'downloading',
        completed,
        total,
        currentFileName: target.fileName,
      });

      try {
        const mimeType =
          target.candidate.fileType ||
          target.candidate.mimeType ||
          target.candidate.cvMimeType ||
          'application/pdf';
        const { blob } = await fetchCvBlobFromR2(target.r2Key, mimeType);
        const arrayBuffer = await blob.arrayBuffer();
        const zipEntryPath = deduplicateZipPath(usedPaths, target.folder, target.fileName);
        zip.file(zipEntryPath, arrayBuffer);
        downloadedCount++;
      } catch (err: any) {
        const message = err instanceof Error ? err.message : 'Download failed';
        console.error('[BackupService] Failed to download R2 file for ZIP backup:', target.r2Key, err);
        failedFiles.push({
          candidateName: target.candidate.fullName || target.fileName,
          r2Key: target.r2Key,
          error: message,
        });
      } finally {
        completed++;
        onProgress?.({
          phase: 'downloading',
          completed,
          total,
          currentFileName: target.fileName,
        });
      }
    }
  };

  if (total > 0) {
    const workerCount = Math.min(ZIP_FETCH_CONCURRENCY, total);
    await Promise.all(Array.from({ length: workerCount }, () => worker()));
  }

  const readmeLines = [
    'ALMASA CONTRACTING — HR FULL BACKUP',
    '====================================',
    `Backup Date: ${new Date().toISOString()}`,
    `Exported By (Admin): ${exportedBy}`,
    `Total Candidates in Metadata: ${candidates.length}`,
    `Total Unique R2 CV Files (hr/cvs/): ${total}`,
    `Successfully Packaged CV Files: ${downloadedCount}`,
    `Records Without R2 Key: ${missingR2Count}`,
    `Failed CV Downloads: ${failedFiles.length}`,
    '',
    'Contents:',
    `- ALMASA_HR_Metadata_Backup_${dateStamp}.xlsx (Excel metadata with r2Key, department & dates)`,
    `- ALMASA_HR_Metadata_Backup_${dateStamp}.json (JSON metadata backup)`,
    '- Department folders containing CV binaries from hr/cvs/',
  ];

  if (failedFiles.length > 0) {
    readmeLines.push('', 'Failed Files:');
    failedFiles.forEach(item => {
      readmeLines.push(`- ${item.candidateName} | ${item.r2Key} | ${item.error}`);
    });
  }

  zip.file('README_BACKUP.txt', readmeLines.join('\n'));

  onProgress?.({ phase: 'packing', completed: total, total });
  const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  triggerBrowserDownload(zipBlob, zipFileName);

  onProgress?.({ phase: 'done', completed: total, total });

  return {
    fileName: zipFileName,
    totalCandidates: candidates.length,
    totalR2Files: total,
    downloadedCount,
    failedFiles,
    missingR2Count,
  };
}
