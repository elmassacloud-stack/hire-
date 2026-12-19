/**
 * Cloudflare Worker backend for serving SPA static assets and managing HR CV files in R2.
 * All file operations under /api/hr-files/ are strictly confined to the `hr/cvs/` prefix.
 */

export interface R2HTTPMetadata {
  contentType?: string;
  contentLanguage?: string;
  contentDisposition?: string;
  contentEncoding?: string;
  cacheControl?: string;
}

export interface R2ObjectLike {
  key: string;
  size: number;
  etag: string;
  httpEtag: string;
  uploaded: Date;
  httpMetadata?: R2HTTPMetadata;
  writeHttpMetadata(headers: Headers): void;
}

export interface R2ObjectBodyLike extends R2ObjectLike {
  body: ReadableStream<Uint8Array> | null;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export interface R2PutOptionsLike {
  httpMetadata?: R2HTTPMetadata;
  customMetadata?: Record<string, string>;
}

export interface R2BucketLike {
  get(key: string): Promise<R2ObjectBodyLike | null>;
  head(key: string): Promise<R2ObjectLike | null>;
  put(
    key: string,
    value: ReadableStream<Uint8Array> | ArrayBuffer | ArrayBufferView | string | Blob,
    options?: R2PutOptionsLike
  ): Promise<R2ObjectLike | null>;
  delete(key: string | string[]): Promise<void>;
}

export interface AssetsBindingLike {
  fetch(input: Request | URL | string, init?: RequestInit): Promise<Response>;
}

export interface Env {
  ASSETS: AssetsBindingLike;
  R2_BUCKET: R2BucketLike;
  /** Comma-separated extra allowed origins for CORS (same-origin is always allowed). */
  ALLOWED_ORIGINS?: string;
  /** Firebase project ID used to verify RS256 Bearer ID tokens. */
  FIREBASE_PROJECT_ID?: string;
}

interface GoogleJwk extends JsonWebKey {
  kid?: string;
}

interface FirebaseJwtHeader {
  alg?: string;
  kid?: string;
}

interface FirebaseJwtPayload {
  iss?: string;
  aud?: string;
  sub?: string;
  exp?: number;
  iat?: number;
  email?: string;
  user_id?: string;
}

const API_PREFIX = '/api/hr-files';
const ALLOWED_R2_PREFIX = 'hr/cvs/';
const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB
const DEFAULT_FIREBASE_PROJECT_ID = 'arcane-anagram-vxtlg';
const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const JWKS_CACHE_TTL_MS = 60 * 60 * 1000;

const ALLOWED_CONTENT_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
]);

const INLINE_SAFE_CONTENT_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

let cachedJwks: { keys: GoogleJwk[]; expiresAt: number } | null = null;

function isAllowedOrigin(origin: string | null, requestOrigin: string, env: Env): origin is string {
  if (!origin) return false;
  if (origin === requestOrigin) return true;

  if (!env.ALLOWED_ORIGINS) return false;
  const allowlist = env.ALLOWED_ORIGINS.split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return allowlist.includes(origin);
}

function buildCorsHeaders(request: Request, env: Env): Headers {
  const headers = new Headers();
  headers.set('Vary', 'Origin');

  const origin = request.headers.get('Origin');
  const requestOrigin = new URL(request.url).origin;

  if (isAllowedOrigin(origin, requestOrigin, env)) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Methods', 'GET, HEAD, PUT, POST, DELETE, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
    headers.set('Access-Control-Expose-Headers', 'ETag, Content-Length, Content-Type');
    headers.set('Access-Control-Max-Age', '86400');
  }

  return headers;
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  corsHeaders: Headers
): Response {
  const headers = new Headers(corsHeaders);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('X-Content-Type-Options', 'nosniff');
  return new Response(JSON.stringify(body), { status, headers });
}

type KeyResolution =
  | { ok: true; key: string }
  | { ok: false; status: 400 | 403; error: string };

/**
 * Decodes and canonically normalizes the requested R2 key, rejecting traversal
 * attempts, control characters, backslashes, and anything outside `hr/cvs/`.
 */
function resolveConfinedCvKey(pathname: string): KeyResolution {
  if (pathname === API_PREFIX || pathname === `${API_PREFIX}/`) {
    return {
      ok: false,
      status: 403,
      error: 'Access denied: file path must be inside hr/cvs/.',
    };
  }

  const rawRemainder = pathname.slice(API_PREFIX.length + 1);
  if (!rawRemainder) {
    return {
      ok: false,
      status: 403,
      error: 'Access denied: file path must be inside hr/cvs/.',
    };
  }

  let decoded: string;
  try {
    decoded = decodeURIComponent(rawRemainder);
  } catch {
    return {
      ok: false,
      status: 400,
      error: 'Invalid URL encoding in file path.',
    };
  }

  // Catch double-encoded traversal sequences while still allowing literal '%' in filenames
  try {
    const twice = decodeURIComponent(decoded);
    if (decoded !== twice && (twice.includes('..') || twice.includes('\\') || twice.includes('\0'))) {
      return {
        ok: false,
        status: 403,
        error: 'Access denied: encoded path traversal is not allowed.',
      };
    }
  } catch {
    // Literal '%' in a decoded filename is not valid percent-encoding; keep single-decoded path
  }

  // Block null bytes, backslashes, and ASCII control characters
  if (decoded.includes('\0') || decoded.includes('\\') || /[\x00-\x1f\x7f]/.test(decoded)) {
    return {
      ok: false,
      status: 403,
      error: 'Access denied: invalid characters in file path.',
    };
  }

  // Normalize path segments using a stack so `..` and `.` cannot escape `hr/cvs/`
  const segments = decoded.split('/');
  const resolvedSegments: string[] = [];

  for (const segment of segments) {
    if (!segment || segment === '.') continue;
    if (segment === '..') {
      if (resolvedSegments.length === 0) {
        return {
          ok: false,
          status: 403,
          error: 'Access denied: path traversal outside hr/cvs/ is forbidden.',
        };
      }
      resolvedSegments.pop();
      continue;
    }
    resolvedSegments.push(segment);
  }

  const normalizedKey = resolvedSegments.join('/');

  if (
    !normalizedKey.startsWith(ALLOWED_R2_PREFIX) ||
    normalizedKey.length <= ALLOWED_R2_PREFIX.length
  ) {
    return {
      ok: false,
      status: 403,
      error: 'Access denied: only paths inside hr/cvs/ are permitted.',
    };
  }

  return { ok: true, key: normalizedKey };
}

function base64UrlToBytes(input: string): Uint8Array<ArrayBuffer> {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLength = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLength));
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeBase64UrlJson<T>(segment: string): T | null {
  try {
    const bytes = base64UrlToBytes(segment);
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

async function fetchFirebaseJwks(forceRefresh = false): Promise<GoogleJwk[]> {
  const now = Date.now();
  if (!forceRefresh && cachedJwks && now < cachedJwks.expiresAt) {
    return cachedJwks.keys;
  }

  const res = await fetch(FIREBASE_JWKS_URL);
  if (!res.ok) {
    throw new Error('Failed to fetch Firebase public keys.');
  }

  const data = (await res.json()) as { keys?: GoogleJwk[] };
  if (!Array.isArray(data.keys)) {
    throw new Error('Invalid JWKS payload.');
  }

  cachedJwks = {
    keys: data.keys,
    expiresAt: now + JWKS_CACHE_TTL_MS,
  };
  return data.keys;
}

async function verifyFirebaseBearerToken(
  request: Request,
  env: Env
): Promise<{ ok: true; uid: string } | { ok: false; error: string }> {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, error: 'Missing or invalid Authorization Bearer token.' };
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const parts = token.split('.');
  if (parts.length !== 3) {
    return { ok: false, error: 'Malformed authentication token.' };
  }

  const [headerPart, payloadPart, signaturePart] = parts;
  const header = decodeBase64UrlJson<FirebaseJwtHeader>(headerPart);
  const payload = decodeBase64UrlJson<FirebaseJwtPayload>(payloadPart);

  if (!header || !payload || header.alg !== 'RS256' || !header.kid) {
    return { ok: false, error: 'Unsupported or invalid authentication token header.' };
  }

  const projectId = env.FIREBASE_PROJECT_ID?.trim() || DEFAULT_FIREBASE_PROJECT_ID;
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  const nowSeconds = Math.floor(Date.now() / 1000);

  if (
    payload.iss !== expectedIssuer ||
    payload.aud !== projectId ||
    typeof payload.sub !== 'string' ||
    payload.sub.length === 0 ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSeconds ||
    typeof payload.iat !== 'number' ||
    payload.iat > nowSeconds + 60
  ) {
    return { ok: false, error: 'Authentication token is invalid or expired.' };
  }

  let keys = await fetchFirebaseJwks(false);
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    keys = await fetchFirebaseJwks(true);
    jwk = keys.find((k) => k.kid === header.kid);
  }
  if (!jwk) {
    return { ok: false, error: 'Authentication token signing key not found.' };
  }

  const cryptoKey = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify']
  );

  const signingInput = new TextEncoder().encode(`${headerPart}.${payloadPart}`);
  const signature = base64UrlToBytes(signaturePart);
  const isValid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    signature,
    signingInput
  );

  if (!isValid) {
    return { ok: false, error: 'Authentication token signature verification failed.' };
  }

  return { ok: true, uid: payload.sub };
}

function sanitizeContentType(rawType: string | null | undefined): string | null {
  if (!rawType) return null;
  const baseType = rawType.split(';')[0]?.trim().toLowerCase() ?? '';
  return ALLOWED_CONTENT_TYPES.has(baseType) ? baseType : null;
}

function extractSafeFileName(key: string): string {
  const rawName = key.split('/').pop() ?? 'cv-file';
  return rawName.replace(/["\\\r\n]/g, '_');
}

function buildFileHeaders(
  object: R2ObjectLike,
  key: string,
  corsHeaders: Headers
): Headers {
  const headers = new Headers(corsHeaders);
  object.writeHttpMetadata(headers);

  const resolvedType =
    sanitizeContentType(headers.get('Content-Type')) ?? 'application/octet-stream';
  headers.set('Content-Type', resolvedType);
  headers.set('ETag', object.httpEtag);
  headers.set('Content-Length', String(object.size));
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Cache-Control', 'private, no-store');

  const safeName = extractSafeFileName(key);
  const asciiFallback = safeName.replace(/[^\x20-\x7e]/g, '_') || 'cv-file';
  const encodedUtf8 = encodeURIComponent(safeName).replace(/['()*]/g, (c) =>
    `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
  const disposition = INLINE_SAFE_CONTENT_TYPES.has(resolvedType) ? 'inline' : 'attachment';
  headers.set(
    'Content-Disposition',
    `${disposition}; filename="${asciiFallback}"; filename*=UTF-8''${encodedUtf8}`
  );

  return headers;
}

async function handleReadRequest(
  method: 'GET' | 'HEAD',
  key: string,
  env: Env,
  corsHeaders: Headers
): Promise<Response> {
  if (method === 'HEAD') {
    const object = await env.R2_BUCKET.head(key);
    if (!object) {
      return jsonResponse({ error: 'File not found.' }, 404, corsHeaders);
    }
    return new Response(null, {
      status: 200,
      headers: buildFileHeaders(object, key, corsHeaders),
    });
  }

  const object = await env.R2_BUCKET.get(key);
  if (!object || !object.body) {
    return jsonResponse({ error: 'File not found.' }, 404, corsHeaders);
  }

  return new Response(object.body, {
    status: 200,
    headers: buildFileHeaders(object, key, corsHeaders),
  });
}

async function handleUploadRequest(
  request: Request,
  key: string,
  uid: string,
  env: Env,
  corsHeaders: Headers
): Promise<Response> {
  const contentLengthHeader = request.headers.get('Content-Length');
  if (contentLengthHeader) {
    const declaredSize = Number(contentLengthHeader);
    if (Number.isFinite(declaredSize) && declaredSize > MAX_FILE_SIZE_BYTES) {
      return jsonResponse(
        { error: 'File exceeds maximum allowed size of 25 MB.' },
        413,
        corsHeaders
      );
    }
  }

  const rawRequestType = request.headers.get('Content-Type') ?? '';
  let fileBuffer: ArrayBuffer;
  let contentType: string | null;

  if (rawRequestType.toLowerCase().includes('multipart/form-data')) {
    const formData = await request.formData();
    const uploaded = formData.get('file');
    if (!(uploaded instanceof File)) {
      return jsonResponse(
        { error: 'Expected a file field in multipart/form-data body.' },
        400,
        corsHeaders
      );
    }
    if (uploaded.size > MAX_FILE_SIZE_BYTES) {
      return jsonResponse(
        { error: 'File exceeds maximum allowed size of 25 MB.' },
        413,
        corsHeaders
      );
    }
    contentType = sanitizeContentType(uploaded.type);
    fileBuffer = await uploaded.arrayBuffer();
  } else {
    contentType = sanitizeContentType(rawRequestType);
    fileBuffer = await request.arrayBuffer();
  }

  if (!contentType) {
    return jsonResponse(
      { error: 'Unsupported file type. Allowed: PDF, DOC, DOCX, PNG, JPEG, WEBP, TXT.' },
      415,
      corsHeaders
    );
  }

  if (fileBuffer.byteLength === 0) {
    return jsonResponse({ error: 'Uploaded file body is empty.' }, 400, corsHeaders);
  }

  if (fileBuffer.byteLength > MAX_FILE_SIZE_BYTES) {
    return jsonResponse(
      { error: 'File exceeds maximum allowed size of 25 MB.' },
      413,
      corsHeaders
    );
  }

  const stored = await env.R2_BUCKET.put(key, fileBuffer, {
    httpMetadata: { contentType },
    customMetadata: {
      uploadedBy: uid,
      uploadedAt: new Date().toISOString(),
    },
  });

  return jsonResponse(
    {
      success: true,
      key,
      size: stored?.size ?? fileBuffer.byteLength,
      etag: stored?.httpEtag ?? null,
      contentType,
    },
    201,
    corsHeaders
  );
}

async function handleHrFilesRequest(request: Request, env: Env): Promise<Response> {
  const corsHeaders = buildCorsHeaders(request, env);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const url = new URL(request.url);
  const keyResult = resolveConfinedCvKey(url.pathname);
  if (!keyResult.ok) {
    return jsonResponse({ error: keyResult.error }, keyResult.status, corsHeaders);
  }

  let authResult: { ok: true; uid: string } | { ok: false; error: string };
  try {
    authResult = await verifyFirebaseBearerToken(request, env);
  } catch {
    return jsonResponse(
      { error: 'Unable to verify authentication credentials.' },
      503,
      corsHeaders
    );
  }

  if (!authResult.ok) {
    return jsonResponse({ error: authResult.error }, 401, corsHeaders);
  }

  try {
    switch (request.method) {
      case 'GET':
      case 'HEAD':
        return await handleReadRequest(request.method, keyResult.key, env, corsHeaders);
      case 'PUT':
      case 'POST':
        return await handleUploadRequest(request, keyResult.key, authResult.uid, env, corsHeaders);
      case 'DELETE':
        await env.R2_BUCKET.delete(keyResult.key);
        return jsonResponse({ success: true, key: keyResult.key }, 200, corsHeaders);
      default:
        return jsonResponse(
          { error: `Method ${request.method} not allowed.` },
          405,
          corsHeaders
        );
    }
  } catch (err) {
    console.error('R2 operation failed:', err);
    return jsonResponse({ error: 'Storage operation failed.' }, 500, corsHeaders);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === API_PREFIX || url.pathname.startsWith(`${API_PREFIX}/`)) {
      return handleHrFilesRequest(request, env);
    }

    return env.ASSETS.fetch(request);
  },
};
