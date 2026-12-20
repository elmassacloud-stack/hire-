import { Candidate } from '../types';
import { normalizeArabicText } from './arabicTranslationUtils';
import { CATEGORIES_CONFIG, detectCandidateCategory } from './categoryClassifier';

export type DuplicateMatchReason = 'phone' | 'email' | 'name';

export interface DuplicateMatchResult {
  confidence: 'high' | 'possible'; // 'high' = phone/email match, 'possible' = name-only match
  primaryReason: DuplicateMatchReason;
  reasons: DuplicateMatchReason[];
  source: 'database' | 'queue';
  matchedCandidateId: string;
  matchedCandidateName: string;
  matchedCandidateNameAr?: string | null;
  matchedCandidateNameEn?: string | null;
  matchedDepartmentId: string;
  matchedDepartmentLabelAr: string;
  matchedDepartmentLabelEn: string;
  matchedPhone?: string | null;
  matchedEmail?: string | null;
  matchedCandidate: Candidate;
  matchedQueueItemId?: string;
}

const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

function toAsciiDigits(value: string): string {
  return value.replace(/[٠-٩]/g, d => String(ARABIC_INDIC_DIGITS.indexOf(d)));
}

/**
 * Normalizes a phone number for duplicate comparison:
 * - Converts Arabic-Indic digits to ASCII
 * - Strips spaces, symbols, and leading country prefixes like `+20`, `0020`, `20`, or leading `0`
 * - Compares the last 10 digits (returns null if fewer than 10 digits remain)
 */
export function normalizePhoneForComparison(raw?: string | null): string | null {
  if (!raw) return null;
  let digits = toAsciiDigits(raw).replace(/\D+/g, '');
  if (!digits) return null;

  // Strip common international Egyptian / double-zero prefixes when followed by full number
  if (digits.startsWith('0020') && digits.length >= 14) {
    digits = digits.slice(4);
  } else if (digits.startsWith('20') && digits.length >= 12) {
    digits = digits.slice(2);
  } else if (digits.startsWith('00') && digits.length > 12) {
    digits = digits.slice(2);
  }

  // Strip single leading trunk zero (e.g. 01012345678 -> 1012345678)
  if (digits.startsWith('0') && digits.length === 11) {
    digits = digits.slice(1);
  }

  if (digits.length < 10) return null;
  return digits.slice(-10);
}

/**
 * Normalizes an email address for duplicate comparison (trim + lowercase).
 */
export function normalizeEmailForComparison(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned || !cleaned.includes('@') || cleaned.length < 5) return null;
  return cleaned;
}

/**
 * Extracts normalized bilingual names (Arabic & English) for secondary name similarity checks.
 */
export function getCandidateNormalizedNames(
  cand: Pick<Candidate, 'fullName' | 'fullNameAr' | 'fullNameArabic' | 'fullNameEn'>
): string[] {
  const rawNames = [cand.fullName, cand.fullNameAr, cand.fullNameArabic, cand.fullNameEn];
  const unique = new Set<string>();
  for (const name of rawNames) {
    if (!name) continue;
    const norm = normalizeArabicText(name);
    if (norm.length >= 4) {
      unique.add(norm);
    }
  }
  return Array.from(unique);
}

function getReasonPriority(reasons: DuplicateMatchReason[]): number {
  const hasPhone = reasons.includes('phone');
  const hasEmail = reasons.includes('email');
  const hasName = reasons.includes('name');
  if (hasPhone && hasEmail) return 4;
  if (hasPhone) return 3;
  if (hasEmail) return 2;
  if (hasName) return 1;
  return 0;
}

function resolveDepartmentLabels(cand: Candidate): {
  id: string;
  titleAr: string;
  titleEn: string;
} {
  const catId = cand.category || detectCandidateCategory(cand);
  const meta = CATEGORIES_CONFIG.find(c => c.id === catId);
  if (meta) {
    return { id: meta.id, titleAr: meta.titleAr, titleEn: meta.titleEn };
  }
  const fallback = cand.department || catId || 'other';
  return { id: fallback, titleAr: fallback, titleEn: fallback };
}

function evaluatePair(
  incomingPhone: string | null,
  incomingEmail: string | null,
  incomingNames: string[],
  existing: Candidate
): DuplicateMatchReason[] {
  const reasons: DuplicateMatchReason[] = [];

  if (incomingPhone) {
    const existingPhone = normalizePhoneForComparison(existing.phone);
    if (existingPhone && existingPhone === incomingPhone) {
      reasons.push('phone');
    }
  }

  if (incomingEmail) {
    const existingEmail = normalizeEmailForComparison(existing.email);
    if (existingEmail && existingEmail === incomingEmail) {
      reasons.push('email');
    }
  }

  if (incomingNames.length > 0) {
    const existingNames = getCandidateNormalizedNames(existing);
    if (existingNames.some(en => incomingNames.includes(en))) {
      reasons.push('name');
    }
  }

  return reasons;
}

/**
 * Pure in-memory duplicate detector (0 Firestore reads).
 * Compares a newly extracted candidate against already loaded database candidates
 * and other extracted items in the active upload queue batch.
 *
 * Priority order:
 * 1. Phone number (last 10 digits after stripping symbols and `+20` / `0020` prefixes)
 * 2. Email (lowercase trimmed)
 * 3. Normalized Arabic/English name (secondary warning)
 */
export function detectDuplicateCandidate(
  incoming: Candidate,
  existingDatabaseCandidates: Candidate[],
  otherQueueCandidates: Array<{ queueItemId: string; candidate: Candidate }> = []
): DuplicateMatchResult | null {
  const incomingId = incoming.candidateId || incoming.id;
  const incomingPhone = normalizePhoneForComparison(incoming.phone);
  const incomingEmail = normalizeEmailForComparison(incoming.email);
  const incomingNames = getCandidateNormalizedNames(incoming);

  interface BestMatchCandidate {
    priority: number;
    reasons: DuplicateMatchReason[];
    source: 'database' | 'queue';
    candidate: Candidate;
    queueItemId?: string;
  }

  let bestMatch: BestMatchCandidate | null = null;

  const isBetterMatch = (next: BestMatchCandidate, current: BestMatchCandidate | null): boolean => {
    if (!current) return true;
    if (next.priority > current.priority) return true;
    if (next.priority === current.priority && next.source === 'database' && current.source === 'queue') {
      return true;
    }
    return false;
  };

  const evaluateTarget = (
    candidate: Candidate,
    source: 'database' | 'queue',
    queueItemId?: string
  ): BestMatchCandidate | null => {
    const existingId = candidate.candidateId || candidate.id;
    if (existingId && existingId === incomingId) return null;

    const reasons = evaluatePair(incomingPhone, incomingEmail, incomingNames, candidate);
    if (reasons.length === 0) return null;

    return {
      priority: getReasonPriority(reasons),
      reasons,
      source,
      candidate,
      queueItemId,
    };
  };

  for (const existing of existingDatabaseCandidates) {
    // Only compare against real completed candidates (ignore legacy unextracted placeholder rows)
    if (existing.extractionStatus && existing.extractionStatus !== 'completed') continue;
    const match = evaluateTarget(existing, 'database');
    if (match && isBetterMatch(match, bestMatch)) {
      bestMatch = match;
    }
  }

  for (const item of otherQueueCandidates) {
    if (!item?.candidate) continue;
    const match = evaluateTarget(item.candidate, 'queue', item.queueItemId);
    if (match && isBetterMatch(match, bestMatch)) {
      bestMatch = match;
    }
  }

  if (!bestMatch) return null;

  const matched = bestMatch.candidate;
  const dept = resolveDepartmentLabels(matched);
  const primaryReason: DuplicateMatchReason = bestMatch.reasons.includes('phone')
    ? 'phone'
    : bestMatch.reasons.includes('email')
    ? 'email'
    : 'name';

  return {
    confidence: primaryReason === 'name' ? 'possible' : 'high',
    primaryReason,
    reasons: bestMatch.reasons,
    source: bestMatch.source,
    matchedCandidateId: matched.candidateId || matched.id,
    matchedCandidateName: matched.fullName || '—',
    matchedCandidateNameAr: matched.fullNameAr || matched.fullNameArabic || null,
    matchedCandidateNameEn: matched.fullNameEn || null,
    matchedDepartmentId: dept.id,
    matchedDepartmentLabelAr: dept.titleAr,
    matchedDepartmentLabelEn: dept.titleEn,
    matchedPhone: matched.phone || null,
    matchedEmail: matched.email || null,
    matchedCandidate: matched,
    matchedQueueItemId: bestMatch.queueItemId,
  };
}

/**
 * Returns a concise human-readable duplicate reason badge label in Arabic or English.
 */
export function getDuplicateReasonLabel(
  dup: Pick<DuplicateMatchResult, 'reasons'>,
  isAr: boolean
): string {
  const hasPhone = dup.reasons.includes('phone');
  const hasEmail = dup.reasons.includes('email');

  if (hasPhone && hasEmail) {
    return isAr
      ? 'مكرر — مطابق برقم الهاتف والبريد الإلكتروني'
      : 'Duplicate — Phone & Email Match';
  }
  if (hasPhone) {
    return isAr ? 'مكرر — مطابق برقم الهاتف' : 'Duplicate — Phone Match';
  }
  if (hasEmail) {
    return isAr ? 'مكرر — مطابق بالبريد الإلكتروني' : 'Duplicate — Email Match';
  }
  return isAr ? 'احتمال تشابه بالاسم' : 'Possible Name Match';
}
