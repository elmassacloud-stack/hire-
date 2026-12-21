import { auth } from '../lib/firebase';

const HR_FILES_API_PREFIX = '/api/hr-files';
const HR_FILES_LIST_ENDPOINT = '/api/hr-files-list';
const ALLOWED_R2_PREFIX = 'hr/cvs/';
const UPLOAD_TIMEOUT_MS = 30_000;
const REQUEST_TIMEOUT_MS = 30_000;
const TOKEN_TIMEOUT_MS = 10_000;

export interface R2UploadResult {
  r2Key: string;
  fileUrl: string;
  fileName: string;
  fileType: string;
  department: string;
  size: number;
  etag: string | null;
}

export interface R2FileListEntry {
  key: string;
  fileName: string;
  department: string;
  size: number;
  uploadedAt: string;
  contentType: string | null;
  etag: string | null;
}

export interface R2ListResult {
  prefix: string;
  count: number;
  truncated: boolean;
  files: R2FileListEntry[];
}

/**
 * Sanitizes a single R2 path segment (department or fileName) so it cannot
 * inject traversal sequences (`..`), slashes, backslashes, or control chars.
 */
export function sanitizeR2PathSegment(raw: string, fallback: string): string {
  const cleaned = (raw || '')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .replace(/[\\/]+/g, '_')
    .replace(/\.{2,}/g, '_')
    .trim();

  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return fallback;
  }
  return cleaned;
}

/**
 * Builds the confined R2 object key: `hr/cvs/{department}/{fileName}`.
 */
export function buildCvR2Key(department: string, fileName: string): string {
  const safeDepartment = sanitizeR2PathSegment(department, 'other').slice(0, 100);
  const safeFileName = sanitizeR2PathSegment(fileName, 'cv.pdf').slice(0, 200);
  return `${ALLOWED_R2_PREFIX}${safeDepartment}/${safeFileName}`;
}

/**
 * Builds a relative API URL `/api/hr-files/hr/cvs/...` with safe segment encoding.
 * Throws if the key attempts to escape the `hr/cvs/` prefix.
 */
export function buildR2ApiUrl(r2Key: string): string {
  const normalized = (r2Key || '').trim().replace(/^\/+/, '');
  if (
    !normalized.startsWith(ALLOWED_R2_PREFIX) ||
    normalized.length <= ALLOWED_R2_PREFIX.length ||
    normalized.includes('\\') ||
    normalized.includes('\0') ||
    normalized.split('/').some(seg => seg === '..' || seg === '.')
  ) {
    throw new Error('مسار الملف في R2 غير صالح أو خارج المجلد المسموح (hr/cvs/).');
  }

  const encodedPath = normalized
    .split('/')
    .map(segment => encodeURIComponent(segment))
    .join('/');
  return `${HR_FILES_API_PREFIX}/${encodedPath}`;
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(message));
    }, timeoutMs);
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

export async function getFirebaseBearerToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('يجب تسجيل الدخول بحساب Firebase أولاً للوصول إلى ملفات السير الذاتية.');
  }

  try {
    return await withTimeout(
      user.getIdToken(false),
      TOKEN_TIMEOUT_MS,
      'انتهت مهلة الحصول على رمز المصادقة من Firebase (10 ثوانٍ).'
    );
  } catch (err) {
    console.error('[R2Service] Failed to obtain Firebase ID token:', err);
    throw err instanceof Error
      ? err
      : new Error('تعذر الحصول على رمز المصادقة من Firebase.');
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  timeoutMessage: string
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error(timeoutMessage);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function parseErrorMessage(response: Response, fallbackAr: string): Promise<string> {
  let rawText = '';
  try {
    rawText = await response.text();
    if (rawText) {
      try {
        const parsed = JSON.parse(rawText) as { error?: string; message?: string };
        if (parsed?.error) return `${parsed.error} (HTTP ${response.status})`;
        if (parsed?.message) return `${parsed.message} (HTTP ${response.status})`;
      } catch {
        // Non-JSON response (e.g. HTML error page or plain text from proxy/Worker)
      }
    }
  } catch {
    // ignore body read error
  }

  const plainSnippet = rawText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
  if (plainSnippet) {
    return `${fallbackAr} (HTTP ${response.status}: ${plainSnippet})`;
  }
  return `${fallbackAr} (HTTP ${response.status})`;
}

/**
 * Uploads a CV file (PDF, DOC, DOCX, image, TXT) directly to Cloudflare R2 via
 * relative URL `PUT /api/hr-files/hr/cvs/{department}/{fileName}` with Firebase Bearer auth
 * and a 30-second timeout.
 */
export async function uploadCvToR2(params: {
  file: Blob;
  fileName: string;
  mimeType: string;
  department: string;
}): Promise<R2UploadResult> {
  const safeDepartment = sanitizeR2PathSegment(params.department, 'other').slice(0, 100);
  const safeFileName = sanitizeR2PathSegment(params.fileName, 'cv.pdf').slice(0, 200);
  const r2Key = buildCvR2Key(safeDepartment, safeFileName);
  const fileUrl = buildR2ApiUrl(r2Key);
  const contentType = (params.mimeType || params.file.type || 'application/octet-stream')
    .split(';')[0]
    .trim();

  try {
    const token = await getFirebaseBearerToken();

    const response = await fetchWithTimeout(
      fileUrl,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': contentType,
        },
        body: params.file,
      },
      UPLOAD_TIMEOUT_MS,
      'انتهت مهلة رفع الملف إلى Cloudflare R2 (30 ثانية). يرجى التحقق من الاتصال والمحاولة مجدداً.'
    );

    if (!response.ok) {
      const errMsg = await parseErrorMessage(
        response,
        'تعذر رفع ملف السيرة الذاتية إلى Cloudflare R2'
      );
      console.error('[R2Service] Upload returned non-2xx status:', {
        url: fileUrl,
        status: response.status,
        error: errMsg,
      });
      throw new Error(errMsg);
    }

    let data: {
      key?: string;
      size?: number;
      etag?: string | null;
      contentType?: string;
    } = {};
    try {
      const responseText = await response.text();
      if (responseText) {
        data = JSON.parse(responseText) as typeof data;
      }
    } catch {
      // Fallback to client values if server returned non-JSON or empty body on 2xx
    }

    return {
      r2Key: data.key || r2Key,
      fileUrl,
      fileName: safeFileName,
      fileType: data.contentType || contentType,
      department: safeDepartment,
      size: typeof data.size === 'number' ? data.size : params.file.size,
      etag: data.etag ?? null,
    };
  } catch (err) {
    console.error('[R2Service] Upload to Cloudflare R2 failed:', {
      url: fileUrl,
      fileName: safeFileName,
      error: err,
    });
    throw err instanceof Error
      ? err
      : new Error('فشل رفع الملف إلى Cloudflare R2 بسبب خطأ غير متوقع.');
  }
}

/**
 * Fetches a CV file from Cloudflare R2 via relative URL `GET /api/hr-files/{r2Key}` using
 * the signed-in user's Firebase Bearer token and a 30-second timeout.
 */
export async function fetchCvBlobFromR2(
  r2Key: string,
  fallbackMimeType?: string
): Promise<{ blob: Blob; mimeType: string }> {
  const url = buildR2ApiUrl(r2Key);
  try {
    const token = await getFirebaseBearerToken();

    const response = await fetchWithTimeout(
      url,
      {
        method: 'GET',
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
      REQUEST_TIMEOUT_MS,
      'انتهت مهلة تحميل الملف من Cloudflare R2 (30 ثانية).'
    );

    if (!response.ok) {
      const errMsg = await parseErrorMessage(
        response,
        'تعذر تحميل ملف السيرة الذاتية من Cloudflare R2'
      );
      console.error('[R2Service] Fetch returned non-2xx status:', {
        url,
        status: response.status,
        error: errMsg,
      });
      throw new Error(errMsg);
    }

    const rawBlob = await response.blob();
    const headerMime = (response.headers.get('Content-Type') || '').split(';')[0].trim();
    const resolvedMime =
      (headerMime && headerMime !== 'application/octet-stream' ? headerMime : '') ||
      rawBlob.type ||
      fallbackMimeType ||
      'application/pdf';

    const blob =
      rawBlob.type === resolvedMime ? rawBlob : new Blob([rawBlob], { type: resolvedMime });

    return { blob, mimeType: resolvedMime };
  } catch (err) {
    console.error('[R2Service] Fetch from Cloudflare R2 failed:', { url, error: err });
    throw err instanceof Error
      ? err
      : new Error('فشل تحميل الملف من Cloudflare R2.');
  }
}

/**
 * Converts a Blob fetched from R2 into a raw Base64 string (without data URI prefix)
 * for Gemini CV extraction.
 */
export async function fetchCvBase64FromR2(
  r2Key: string,
  fallbackMimeType?: string
): Promise<string> {
  const { blob } = await fetchCvBlobFromR2(r2Key, fallbackMimeType);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(blob);
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const cleanBase64 = result.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
      resolve(cleanBase64);
    };
    reader.onerror = err => reject(err);
  });
}

/**
 * Deletes a CV object from Cloudflare R2 via relative URL `DELETE /api/hr-files/{r2Key}`.
 * 404 responses are treated as success (already deleted).
 */
export async function deleteCvFromR2(r2Key: string): Promise<void> {
  const url = buildR2ApiUrl(r2Key);
  try {
    const token = await getFirebaseBearerToken();

    const response = await fetchWithTimeout(
      url,
      {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
      REQUEST_TIMEOUT_MS,
      'انتهت مهلة حذف الملف من Cloudflare R2 (30 ثانية).'
    );

    if (!response.ok && response.status !== 404) {
      const errMsg = await parseErrorMessage(
        response,
        'تعذر حذف ملف السيرة الذاتية من Cloudflare R2'
      );
      console.error('[R2Service] Delete returned non-2xx status:', {
        url,
        status: response.status,
        error: errMsg,
      });
      throw new Error(errMsg);
    }
  } catch (err) {
    console.error('[R2Service] Delete from Cloudflare R2 failed:', { url, error: err });
    throw err instanceof Error
      ? err
      : new Error('فشل حذف الملف من Cloudflare R2.');
  }
}

/**
 * Lists CV object metadata strictly confined to `hr/cvs/` via the authenticated
 * Worker endpoint `GET /api/hr-files-list`.
 */
export async function listCvFilesInR2(): Promise<R2ListResult> {
  try {
    const token = await getFirebaseBearerToken();

    const response = await fetchWithTimeout(
      HR_FILES_LIST_ENDPOINT,
      {
        method: 'GET',
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
      REQUEST_TIMEOUT_MS,
      'انتهت مهلة فحص ملفات Cloudflare R2 (30 ثانية).'
    );

    if (!response.ok) {
      const errMsg = await parseErrorMessage(
        response,
        'تعذر فحص الملفات المحفوظة في Cloudflare R2'
      );
      console.error('[R2Service] List returned non-2xx status:', {
        url: HR_FILES_LIST_ENDPOINT,
        status: response.status,
        error: errMsg,
      });
      throw new Error(errMsg);
    }

    const data = (await response.json()) as {
      success?: boolean;
      prefix?: string;
      count?: number;
      truncated?: boolean;
      files?: R2FileListEntry[];
      error?: string;
    };

    if (!data || data.success === false || !Array.isArray(data.files)) {
      throw new Error(data?.error || 'استجابة غير صالحة عند فحص ملفات Cloudflare R2.');
    }

    // Defensive client-side confinement check matching Worker rules
    const safeFiles = data.files.filter(
      entry =>
        entry &&
        typeof entry.key === 'string' &&
        entry.key.startsWith(ALLOWED_R2_PREFIX) &&
        entry.key.length > ALLOWED_R2_PREFIX.length &&
        !entry.key.endsWith('/') &&
        !entry.key.includes('\\') &&
        !entry.key.includes('\0') &&
        !entry.key.split('/').some(seg => seg === '..' || seg === '.')
    );

    return {
      prefix: data.prefix || ALLOWED_R2_PREFIX,
      count: safeFiles.length,
      truncated: Boolean(data.truncated),
      files: safeFiles,
    };
  } catch (err) {
    console.error('[R2Service] Listing Cloudflare R2 files failed:', err);
    throw err instanceof Error
      ? err
      : new Error('فشل فحص الملفات من Cloudflare R2.');
  }
}
