import { auth } from '../lib/firebase';

const HR_FILES_API_PREFIX = '/api/hr-files';
const ALLOWED_R2_PREFIX = 'hr/cvs/';

export interface R2UploadResult {
  r2Key: string;
  fileUrl: string;
  fileName: string;
  fileType: string;
  department: string;
  size: number;
  etag: string | null;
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
 * Encodes each segment of an R2 key safely for use inside `/api/hr-files/...`.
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

async function getFirebaseBearerToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('يجب تسجيل الدخول بحساب Firebase أولاً للوصول إلى ملفات السير الذاتية.');
  }
  return user.getIdToken();
}

async function parseErrorMessage(response: Response, fallbackAr: string): Promise<string> {
  try {
    const text = await response.text();
    if (text) {
      try {
        const parsed = JSON.parse(text) as { error?: string };
        if (parsed?.error) return parsed.error;
      } catch {
        // Non-JSON response (e.g. HTML error page from proxy or dev server)
      }
    }
  } catch {
    // ignore read error
  }
  return `${fallbackAr} (HTTP ${response.status})`;
}

/**
 * Uploads a CV file (PDF, DOC, DOCX, image, TXT) directly to Cloudflare R2 via
 * `PUT /api/hr-files/hr/cvs/{department}/{fileName}` with Firebase Bearer auth.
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

  const token = await getFirebaseBearerToken();

  const response = await fetch(fileUrl, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': contentType,
    },
    body: params.file,
  });

  if (!response.ok) {
    const errMsg = await parseErrorMessage(response, 'تعذر رفع ملف السيرة الذاتية إلى Cloudflare R2');
    throw new Error(errMsg);
  }

  let data: {
    key?: string;
    size?: number;
    etag?: string | null;
    contentType?: string;
  } = {};
  try {
    data = (await response.json()) as typeof data;
  } catch {
    // Fallback to client values if server returned empty body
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
}

/**
 * Fetches a CV file from Cloudflare R2 via `GET /api/hr-files/{r2Key}` using
 * the signed-in user's Firebase Bearer token.
 */
export async function fetchCvBlobFromR2(
  r2Key: string,
  fallbackMimeType?: string
): Promise<{ blob: Blob; mimeType: string }> {
  const url = buildR2ApiUrl(r2Key);
  const token = await getFirebaseBearerToken();

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    const errMsg = await parseErrorMessage(response, 'تعذر تحميل ملف السيرة الذاتية من Cloudflare R2');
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
 * Deletes a CV object from Cloudflare R2 via `DELETE /api/hr-files/{r2Key}`.
 * 404 responses are treated as success (already deleted).
 */
export async function deleteCvFromR2(r2Key: string): Promise<void> {
  const url = buildR2ApiUrl(r2Key);
  const token = await getFirebaseBearerToken();

  const response = await fetch(url, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok && response.status !== 404) {
    const errMsg = await parseErrorMessage(response, 'تعذر حذف ملف السيرة الذاتية من Cloudflare R2');
    throw new Error(errMsg);
  }
}
