import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas-pro';
import {
  Candidate,
  CandidateMatch,
  DepartmentPlacementResult,
  Employee,
  InterviewQuestionCategory,
  InterviewQuestionsGuide,
  JobVacancy,
  Language,
  MonthlyEvaluation,
} from '../types';
import { detectCandidateCategory, getCategoryTitle } from '../utils/categoryClassifier';
import {
  EXECUTIVE_RESUME_ANALYSIS_COLUMNS,
  formatArabicCandidateName,
  formatArabicTotalExperience,
  formatArabicGraduationYearAndGrade,
  formatArabicQualificationAndUniversity,
  formatArabicCurrentJobAndCompany,
  formatArabicCoursesAndCertifications,
  formatArabicCareerHistoryWithPeriods,
  parseCareerHistoryEntries,
  formatArabicAppliedJobTitle,
  formatArabicRecruitmentStatus,
  translateArabicRole,
  translateArabicCompany,
  formatArabicLocation,
  translateArabicSalary,
  translateArabicNotice,
  getInterviewerRatingGradeAr,
  getInterviewerRecommendationAr,
} from './excelService';
import almasaSquareLogo from '../assets/images/almasa_square_icon_1796899592236.jpg';

function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function cleanDisplayText(value?: string | null, fallback = 'غير مذكور'): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  if (!trimmed || /^(null|undefined|n\/a|none)$/i.test(trimmed)) return fallback;
  return trimmed;
}

function renderPdfBrandLogo(sizePx = 38): string {
  const boxSize = Math.max(sizePx + 8, 36);
  return `<div style="width:${boxSize}px;height:${boxSize}px;border-radius:10px;overflow:hidden;background:#ffffff;display:flex;align-items:center;justify-content:center;flex-shrink:0;box-shadow:0 2px 8px rgba(0,0,0,0.22);border:1px solid rgba(255,255,255,0.35);"><img src="${almasaSquareLogo}" alt="AL MASA" style="width:100%;height:100%;display:block;object-fit:cover;" /></div>`;
}

/**
 * Renders an off-screen HTML container to a high-DPI A4 PDF and downloads it.
 * When `fitSinglePage` is true, scales proportionally so the entire document fits on exactly 1 A4 page.
 */
async function renderHtmlToPdf(
  htmlContent: string,
  filename: string,
  orientation: 'portrait' | 'landscape',
  fitSinglePage = false,
  customPxWidth?: number
): Promise<void> {
  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed even if font readiness check fails
    }
  }

  const container = document.createElement('div');
  const pxWidth = customPxWidth || (orientation === 'portrait' ? 794 : 1123);

  container.id = 'almasa-pdf-root';
  container.style.position = 'fixed';
  container.style.left = '-12000px';
  container.style.top = '0';
  container.style.width = `${pxWidth}px`;
  container.style.backgroundColor = '#ffffff';
  container.style.color = '#0f172a';
  container.style.fontFamily = "'Cairo', 'Inter', system-ui, -apple-system, sans-serif";
  container.style.letterSpacing = 'normal';
  container.style.wordSpacing = 'normal';
  container.style.boxSizing = 'border-box';
  container.style.zIndex = '-1';
  container.innerHTML = `<style>#almasa-pdf-root, #almasa-pdf-root * { letter-spacing: normal !important; font-variant-ligatures: normal !important; }</style>${htmlContent}`;

  document.body.appendChild(container);

  try {
    // Ensure any embedded brand logo images finish loading before capture
    const images = Array.from(container.querySelectorAll('img'));
    if (images.length > 0) {
      await Promise.all(
        images.map(
          img =>
            new Promise<void>(resolve => {
              if (img.complete && img.naturalWidth > 0) {
                resolve();
                return;
              }
              const timer = window.setTimeout(resolve, 2500);
              const finish = () => {
                window.clearTimeout(timer);
                resolve();
              };
              img.addEventListener('load', finish, { once: true });
              img.addEventListener('error', finish, { once: true });
            })
        )
      );
    }

    // Allow browser layout to settle
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

    const pdf = new jsPDF({
      orientation,
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const pageWidthMm = pdf.internal.pageSize.getWidth();
    const pageHeightMm = pdf.internal.pageSize.getHeight();
    const marginX = fitSinglePage ? 6 : 8;
    const marginTop = fitSinglePage ? 6 : 8;
    const marginBottom = fitSinglePage ? 8 : 10;
    const printableWidthMm = pageWidthMm - marginX * 2;
    const printableHeightMm = pageHeightMm - marginTop - marginBottom;

    // Smart DOM-aware A4 page break protection for multi-page documents
    // Pushes [data-pdf-block] elements cleanly to the next page instead of slicing text/cards mid-line
    if (!fitSinglePage) {
      const domPageHeightPx = (printableHeightMm / printableWidthMm) * pxWidth;
      const blocks = Array.from(container.querySelectorAll<HTMLElement>('[data-pdf-block]'));
      for (const block of blocks) {
        const containerTop = container.getBoundingClientRect().top;
        const rect = block.getBoundingClientRect();
        const relTop = rect.top - containerTop;
        const height = rect.height;
        if (height <= 0 || height > domPageHeightPx * 0.9) continue;

        const startPage = Math.floor(relTop / domPageHeightPx);
        const endPage = Math.floor((relTop + height - 1) / domPageHeightPx);
        if (endPage > startPage) {
          const nextPageStart = (startPage + 1) * domPageHeightPx;
          const pushPx = Math.ceil(nextPageStart - relTop) + 6;
          const currentMarginTop = parseFloat(window.getComputedStyle(block).marginTop) || 0;
          block.style.marginTop = `${currentMarginTop + pushPx}px`;
        }
      }
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }

    const canvas = await html2canvas(container, {
      scale: fitSinglePage ? 2.4 : 2.2,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false,
      width: pxWidth,
      windowWidth: pxWidth,
    });

    if (fitSinglePage) {
      // Guarantee single A4 page with proportional aspect-ratio preservation
      const naturalHeightMm = (canvas.height / canvas.width) * printableWidthMm;
      let drawWidthMm = printableWidthMm;
      let drawHeightMm = naturalHeightMm;

      if (naturalHeightMm > printableHeightMm) {
        const fitScale = printableHeightMm / naturalHeightMm;
        drawWidthMm = printableWidthMm * fitScale;
        drawHeightMm = printableHeightMm;
      }

      const drawX = marginX + (printableWidthMm - drawWidthMm) / 2;
      const imgData = canvas.toDataURL('image/jpeg', 0.96);
      pdf.addImage(imgData, 'JPEG', drawX, marginTop, drawWidthMm, drawHeightMm);
    } else {
      // How many canvas pixels correspond to one A4 printable page height
      const pxPerMm = canvas.width / printableWidthMm;
      const pageHeightPx = Math.floor(printableHeightMm * pxPerMm);

      let offsetY = 0;
      let pageIndex = 0;

      while (offsetY < canvas.height) {
        const sliceHeightPx = Math.min(pageHeightPx, canvas.height - offsetY);

        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = canvas.width;
        pageCanvas.height = sliceHeightPx;

        const ctx = pageCanvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
          ctx.drawImage(
            canvas,
            0,
            offsetY,
            canvas.width,
            sliceHeightPx,
            0,
            0,
            canvas.width,
            sliceHeightPx
          );
        }

        if (pageIndex > 0) {
          pdf.addPage();
        }

        const sliceHeightMm = sliceHeightPx / pxPerMm;
        const imgData = pageCanvas.toDataURL('image/jpeg', 0.94);
        pdf.addImage(imgData, 'JPEG', marginX, marginTop, printableWidthMm, sliceHeightMm);

        offsetY += sliceHeightPx;
        pageIndex += 1;
      }
    }

    // Add clean page numbering footer on every page
    const totalPages = pdf.getNumberOfPages();
    pdf.setFontSize(8);
    pdf.setTextColor(148, 163, 184);
    for (let i = 1; i <= totalPages; i++) {
      pdf.setPage(i);
      pdf.text(
        `ALMASA HIRING  •  ${i} / ${totalPages}`,
        pageWidthMm / 2,
        pageHeightMm - 3.5,
        { align: 'center' }
      );
    }

    pdf.save(filename);
  } finally {
    if (container.parentNode) {
      container.parentNode.removeChild(container);
    }
  }
}

export interface CandidateProfilePdfOptions {
  language?: Language;
  matchScore?: number | null;
}

/**
 * Exports a single candidate's complete executive Arabic/English dossier to an A4 Portrait PDF.
 */
export async function downloadCandidateProfilePdf(
  candidate: Candidate,
  options: CandidateProfilePdfOptions = {}
): Promise<{ success: boolean; filename: string }> {
  const isAr = options.language !== 'en';
  const dir = isAr ? 'rtl' : 'ltr';
  const align = isAr ? 'right' : 'left';
  const dateStr = new Date().toISOString().slice(0, 10);

  const arabicName = formatArabicCandidateName(candidate);
  const displayName = isAr ? arabicName : candidate.fullName;
  const hasEnglishOriginal =
    isAr && candidate.fullName && !/[\u0600-\u06FF]/.test(candidate.fullName);

  const categoryId = candidate.category || detectCandidateCategory(candidate);
  const categoryLabel = getCategoryTitle(categoryId, isAr ? 'ar' : 'en');
  const currentRole = isAr
    ? translateArabicRole(candidate.currentJobTitle)
    : cleanDisplayText(candidate.currentJobTitle, 'Not stated');
  const currentCompany = isAr
    ? translateArabicCompany(candidate.currentCompany)
    : cleanDisplayText(candidate.currentCompany, 'Not stated');
  const location = isAr
    ? formatArabicLocation(candidate.currentLocation)
    : cleanDisplayText(candidate.currentLocation, 'Not stated');
  const expectedSalary = isAr
    ? translateArabicSalary(candidate.expectedSalary)
    : cleanDisplayText(candidate.expectedSalary, 'Not stated');
  const noticePeriod = isAr
    ? translateArabicNotice(candidate.noticePeriod)
    : cleanDisplayText(candidate.noticePeriod, 'Not stated');
  const statusLabel = isAr
    ? formatArabicRecruitmentStatus(candidate.recruitmentStatus)
    : candidate.recruitmentStatus;

  const totalExpText = isAr
    ? formatArabicTotalExperience(candidate)
    : candidate.totalExperienceYears !== null
    ? `${candidate.totalExperienceYears} yrs`
    : 'N/A';
  const relExpText =
    candidate.relevantExperienceYears !== null
      ? isAr
        ? `${candidate.relevantExperienceYears} سنوات`
        : `${candidate.relevantExperienceYears} yrs`
      : isAr
      ? 'غير مذكور'
      : 'N/A';

  const scoreValue = options.matchScore ?? candidate.extractionConfidence ?? 95;
  const qualificationText = formatArabicQualificationAndUniversity(candidate);
  const gradText = formatArabicGraduationYearAndGrade(candidate);
  const latestJobText = formatArabicCurrentJobAndCompany(candidate);
  const coursesText = formatArabicCoursesAndCertifications(candidate);
  const careerEntries = parseCareerHistoryEntries(candidate);
  const careerHistoryLinesHtml = careerEntries
    .map(
      entry =>
        `<div style="margin-bottom:3.5px;"><span style="color:#059669;font-weight:800;">•</span> <strong style="color:#0f172a;">${escapeHtml(entry.jobTitle)}</strong> <span style="color:#64748b;font-weight:700;">/</span> <span style="color:#1e293b;">${escapeHtml(entry.company)}</span> <span style="color:#64748b;font-weight:700;">/</span> <span style="color:#047857;font-weight:600;">${escapeHtml(entry.period)}</span></div>`
    )
    .join('');
  const appliedJobText = isAr
    ? formatArabicAppliedJobTitle(candidate.appliedJobTitle)
    : cleanDisplayText(candidate.appliedJobTitle, 'General Application');

  const technicalSkillsHtml =
    candidate.technicalSkills && candidate.technicalSkills.length > 0
      ? candidate.technicalSkills
          .map(
            s =>
              `<span dir="auto" style="display:inline-block;padding:3.5px 9px;border-radius:6px;background:#e8f1f8;color:#173B5E;border:1px solid #d4e4f2;font-size:10.5px;font-weight:700;margin:2.5px;">${escapeHtml(s)}</span>`
          )
          .join('')
      : `<span style="color:#64748b;font-size:11px;">${isAr ? 'غير مذكور' : 'Not provided'}</span>`;

  const softwareSkillsHtml =
    candidate.softwareSkills && candidate.softwareSkills.length > 0
      ? candidate.softwareSkills
          .map(
            s =>
              `<span dir="auto" style="display:inline-block;padding:3.5px 9px;border-radius:6px;background:#ecfeff;color:#155e75;border:1px solid #bae6fd;font-size:10.5px;font-weight:700;margin:2.5px;">${escapeHtml(s)}</span>`
          )
          .join('')
      : '';

  const projectsHtml =
    candidate.projectExperience && candidate.projectExperience.length > 0
      ? candidate.projectExperience
          .map(
            p => `
            <div data-pdf-block="true" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:9px;padding:9px 12px;margin-bottom:7px;">
              <div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;">
                <strong dir="auto" style="color:#173B5E;font-size:12px;">${escapeHtml(p.projectName)}</strong>
                <span dir="auto" style="color:#475569;font-size:10.5px;font-weight:600;flex-shrink:0;">${escapeHtml(p.duration || '')}</span>
              </div>
              ${p.role ? `<div dir="auto" style="color:#1d4ed8;font-size:11px;font-weight:700;margin-top:2px;">${escapeHtml(p.role)}</div>` : ''}
              ${p.description ? `<div dir="auto" style="color:#334155;font-size:11px;line-height:1.58;margin-top:3px;">${escapeHtml(p.description)}</div>` : ''}
            </div>
          `
          )
          .join('')
      : '';

  const hasHrSection = Boolean(
    candidate.hrNotes ||
      candidate.interviewDate ||
      candidate.interviewerName ||
      candidate.interviewFeedback ||
      (typeof candidate.interviewerRating === 'number' && !Number.isNaN(candidate.interviewerRating)) ||
      candidate.interviewerRecommendation
  );

  const html = `
    <div dir="${dir}" style="padding:6px 4px;background:#ffffff;color:#0f172a;text-align:${align};line-height:1.55;">
      <!-- Corporate Header -->
      <div data-pdf-block="true" style="background:#173B5E;color:#ffffff;border-radius:12px;padding:15px 18px;border-bottom:4px solid #8CCCF0;margin-bottom:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;border-bottom:1px solid rgba(255,255,255,0.16);padding-bottom:9px;">
          <div style="display:flex;align-items:center;gap:10px;">
            ${renderPdfBrandLogo(32)}
            <div>
              <div style="font-size:14.5px;font-weight:800;line-height:1.3;">
                ${isAr ? 'شركة الماسة للمقاولات العامة' : 'ALMASA CONTRACTING COMPANY'}
              </div>
              <div style="font-size:10.5px;color:#bae6fd;margin-top:1px;">
                ${isAr ? 'تقرير بطاقة وتقييم المرشح — نظام التوظيف الذكي' : 'Candidate Executive Dossier — ALMASA Hiring'}
              </div>
            </div>
          </div>
          <div style="text-align:${isAr ? 'left' : 'right'};font-size:10.5px;color:#cbd5e1;">
            <div style="font-weight:700;color:#ffffff;">${isAr ? 'تاريخ الإصدار' : 'Issued Date'}</div>
            <div dir="ltr">${escapeHtml(dateStr)}</div>
          </div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:12px;">
          <div>
            <div style="font-size:20px;font-weight:800;color:#ffffff;line-height:1.25;">
              <bdi>${escapeHtml(displayName)}</bdi>
            </div>
            ${
              hasEnglishOriginal
                ? `<div dir="ltr" style="font-size:11px;color:#cbd5e1;margin-top:2px;text-align:${align};">${escapeHtml(candidate.fullName)}</div>`
                : ''
            }
            <div style="font-size:12px;color:#8CCCF0;font-weight:600;margin-top:4px;">
              <bdi>${escapeHtml(currentRole)}</bdi> &nbsp;•&nbsp; <bdi>${escapeHtml(location)}</bdi>
            </div>
          </div>
          <div style="background:rgba(255,255,255,0.12);border:1px solid rgba(140,204,240,0.45);border-radius:9px;padding:5px 12px;text-align:center;flex-shrink:0;">
            <div style="font-size:9.5px;color:#bae6fd;">${isAr ? 'القسم' : 'Department'}</div>
            <div style="font-size:12px;font-weight:800;color:#ffffff;">${escapeHtml(categoryLabel)}</div>
          </div>
        </div>
      </div>

      <!-- KPI Metrics Row -->
      <div data-pdf-block="true" style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:12px;">
        <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:9px;padding:9px 12px;">
          <div style="font-size:10px;color:#64748b;font-weight:700;">${isAr ? 'إجمالي الخبرة' : 'Total Exp.'}</div>
          <div style="font-size:15px;font-weight:800;color:#173B5E;margin-top:2px;">${escapeHtml(totalExpText)}</div>
        </div>
        <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:9px;padding:9px 12px;">
          <div style="font-size:10px;color:#64748b;font-weight:700;">${isAr ? 'الخبرة ذات الصلة' : 'Relevant Exp.'}</div>
          <div style="font-size:15px;font-weight:800;color:#1d4ed8;margin-top:2px;">${escapeHtml(relExpText)}</div>
        </div>
        <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:9px;padding:9px 12px;">
          <div style="font-size:10px;color:#64748b;font-weight:700;">${isAr ? 'التقييم / الدقة' : 'Score / Accuracy'}</div>
          <div style="font-size:15px;font-weight:800;color:#059669;margin-top:2px;">${escapeHtml(scoreValue)}%</div>
        </div>
        <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:9px;padding:9px 12px;">
          <div style="font-size:10px;color:#64748b;font-weight:700;">${isAr ? 'حالة التوظيف' : 'Status'}</div>
          <div style="font-size:13px;font-weight:800;color:#0f172a;margin-top:3px;">${escapeHtml(statusLabel)}</div>
        </div>
      </div>

      <!-- Section 1: Personal, Contact & Executive Summary Table -->
      <div data-pdf-block="true" style="border:1px solid #cbd5e1;border-radius:10px;overflow:hidden;margin-bottom:13px;">
        <div style="background:#f1f5f9;padding:8px 14px;border-bottom:1px solid #cbd5e1;font-size:12px;font-weight:800;color:#173B5E;">
          ${isAr ? '1. البيانات الشخصية وملخص التحليل التنفيذي' : '1. Personal Details & Executive Summary'}
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:11.5px;">
          <tbody>
            <tr style="border-bottom:1px solid #e2e8f0;">
              <td style="width:21%;padding:7px 12px;background:#f8fafc;color:#475569;font-weight:700;">${isAr ? 'رقم الهاتف' : 'Phone'}</td>
              <td style="width:29%;padding:7px 12px;color:#0f172a;font-weight:600;direction:ltr;text-align:${align};">${escapeHtml(cleanDisplayText(candidate.phone))}</td>
              <td style="width:21%;padding:7px 12px;background:#f8fafc;color:#475569;font-weight:700;">${isAr ? 'البريد الإلكتروني' : 'Email'}</td>
              <td style="width:29%;padding:7px 12px;color:#0f172a;font-weight:600;word-break:break-all;direction:ltr;text-align:${align};">${escapeHtml(cleanDisplayText(candidate.email))}</td>
            </tr>
            <tr style="border-bottom:1px solid #e2e8f0;">
              <td style="padding:7px 12px;background:#f8fafc;color:#475569;font-weight:700;">${isAr ? 'الشركة الحالية' : 'Current Company'}</td>
              <td style="padding:7px 12px;color:#0f172a;font-weight:600;">${escapeHtml(currentCompany)}</td>
              <td style="padding:7px 12px;background:#f8fafc;color:#475569;font-weight:700;">${isAr ? 'الوظيفة المتقدم لها' : 'Applied Job'}</td>
              <td style="padding:7px 12px;color:#173B5E;font-weight:700;">${escapeHtml(appliedJobText)}</td>
            </tr>
            <tr style="border-bottom:1px solid #e2e8f0;">
              <td style="padding:7px 12px;background:#f8fafc;color:#475569;font-weight:700;">${isAr ? 'الراتب المتوقع' : 'Expected Salary'}</td>
              <td style="padding:7px 12px;color:#0f172a;font-weight:600;">${escapeHtml(expectedSalary)}</td>
              <td style="padding:7px 12px;background:#f8fafc;color:#475569;font-weight:700;">${isAr ? 'فترة الإشعار' : 'Notice Period'}</td>
              <td style="padding:7px 12px;color:#0f172a;font-weight:600;">${escapeHtml(noticePeriod)}</td>
            </tr>
            <tr style="border-bottom:1px solid #e2e8f0;">
              <td style="padding:7px 12px;background:#f8fafc;color:#475569;font-weight:700;">${isAr ? 'المؤهل والجامعة' : 'Qualification'}</td>
              <td colspan="3" style="padding:7px 12px;color:#0f172a;font-weight:700;">${escapeHtml(qualificationText)}</td>
            </tr>
            <tr style="border-bottom:1px solid #e2e8f0;">
              <td style="padding:7px 12px;background:#f8fafc;color:#475569;font-weight:700;">${isAr ? 'سنة التخرج والتقدير' : 'Graduation & Grade'}</td>
              <td colspan="3" style="padding:7px 12px;color:#047857;font-weight:700;">${escapeHtml(gradText)}</td>
            </tr>
            <tr>
              <td style="padding:7px 12px;background:#f8fafc;color:#475569;font-weight:700;">${isAr ? 'أحدث شركة ومسمى وظيفي' : 'Latest Role & Company'}</td>
              <td colspan="3" style="padding:7px 12px;color:#0f172a;font-weight:700;">${escapeHtml(latestJobText)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Section 2: Career History & Projects (open flow for crisp multi-page A4 breaks) -->
      <div style="margin-bottom:13px;">
        <div data-pdf-block="true" style="border:1px solid #cbd5e1;border-radius:10px;overflow:hidden;margin-bottom:${projectsHtml ? '9px' : '0'};">
          <div style="background:#f1f5f9;padding:8px 14px;border-bottom:1px solid #cbd5e1;font-size:12px;font-weight:800;color:#173B5E;">
            ${isAr ? '2. السجل الوظيفي والخبرات العملية والمشاريع' : '2. Career History & Project Experience'}
          </div>
          <div style="padding:10px 14px;">
            ${
              candidate.constructionExperience
                ? `<div dir="auto" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:8px 12px;font-size:11.5px;color:#334155;margin-bottom:9px;line-height:1.6;">
                     ${escapeHtml(candidate.constructionExperience)}
                   </div>`
                : ''
            }
            <div>
              <div style="font-size:11px;font-weight:800;color:#475569;margin-bottom:5px;">
                ${isAr ? 'السجل الوظيفي والشركات السابقة (المسمى الوظيفي / الشركة / الفترة):' : 'Career History (Job Title / Company / Period):'}
              </div>
              <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:9px 12px;font-size:11.5px;color:#1e293b;line-height:1.65;">
                ${careerHistoryLinesHtml}
              </div>
            </div>
          </div>
        </div>

        ${
          projectsHtml
            ? `<div>
                 <div data-pdf-block="true" style="font-size:11.5px;font-weight:800;color:#173B5E;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:8px;padding:6px 12px;margin-bottom:7px;">
                   ${isAr ? 'تفاصيل المشاريع والإنجازات:' : 'Project Highlights:'}
                 </div>
                 ${projectsHtml}
               </div>`
            : ''
        }
      </div>

      <!-- Section 3: Courses, Certifications & Skills -->
      <div data-pdf-block="true" style="border:1px solid #cbd5e1;border-radius:10px;overflow:hidden;margin-bottom:${hasHrSection ? '13px' : '10px'};">
        <div style="background:#f1f5f9;padding:8px 14px;border-bottom:1px solid #cbd5e1;font-size:12px;font-weight:800;color:#173B5E;">
          ${isAr ? '3. الكورسات والشهادات والمهارات الفنية' : '3. Certifications, Courses & Technical Skills'}
        </div>
        <div style="padding:10px 14px;">
          <div style="margin-bottom:9px;">
            <div style="font-size:11px;font-weight:800;color:#475569;margin-bottom:4px;">
              ${isAr ? 'أهم الكورسات والشهادات المهنية:' : 'Key Courses & Certifications:'}
            </div>
            <div style="font-size:11.5px;color:#1e293b;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:8px 12px;line-height:1.6;">
              ${escapeHtml(coursesText)}
            </div>
          </div>

          <div style="margin-bottom:${softwareSkillsHtml ? '9px' : '0'};">
            <div style="font-size:11px;font-weight:800;color:#475569;margin-bottom:4px;">
              ${isAr ? 'المهارات الفنية والهندسية:' : 'Technical Skills:'}
            </div>
            <div>${technicalSkillsHtml}</div>
          </div>

          ${
            softwareSkillsHtml
              ? `<div>
                   <div style="font-size:11px;font-weight:800;color:#475569;margin-bottom:4px;">
                     ${isAr ? 'البرامج والأنظمة (Software / CAD / BIM):' : 'Software & Tools:'}
                   </div>
                   <div>${softwareSkillsHtml}</div>
                 </div>`
              : ''
          }
        </div>
      </div>

      <!-- Section 4: HR Notes & Interview Feedback (if any) -->
      ${
        hasHrSection
          ? `
        <div data-pdf-block="true" style="border:1px solid #cbd5e1;border-radius:10px;overflow:hidden;margin-bottom:10px;">
          <div style="background:#f1f5f9;padding:8px 14px;border-bottom:1px solid #cbd5e1;font-size:12px;font-weight:800;color:#173B5E;">
            ${isAr ? '4. تقييم المقابلة وملاحظات الموارد البشرية' : '4. Interview & HR Evaluation Notes'}
          </div>
          <div style="padding:10px 14px;font-size:11.5px;color:#334155;">
            ${
              candidate.interviewDate || candidate.interviewerName
                ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:6px;">
                    ${
                      candidate.interviewDate
                        ? `<div><strong>${isAr ? 'تاريخ المقابلة:' : 'Interview Date:'}</strong> ${escapeHtml(candidate.interviewDate.slice(0, 10))}</div>`
                        : ''
                    }
                    ${
                      candidate.interviewerName
                        ? `<div><strong>${isAr ? 'اسم القائم بالمقابلة:' : 'Interviewer Name:'}</strong> ${escapeHtml(candidate.interviewerName)}</div>`
                        : ''
                    }
                  </div>`
                : ''
            }
            ${
              (typeof candidate.interviewerRating === 'number' && !Number.isNaN(candidate.interviewerRating)) ||
              candidate.interviewerRecommendation
                ? `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-bottom:8px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:8px 12px;">
                    ${
                      typeof candidate.interviewerRating === 'number' && !Number.isNaN(candidate.interviewerRating)
                        ? `<div><strong>${isAr ? 'تقييم القائم بالمقابلة:' : 'Interviewer Score:'}</strong> <span style="display:inline-block;padding:2px 8px;border-radius:6px;background:#173B5E;color:#ffffff;font-weight:800;">${escapeHtml(candidate.interviewerRating)}%${isAr ? ` (${escapeHtml(getInterviewerRatingGradeAr(candidate.interviewerRating))})` : ''}</span></div>`
                        : ''
                    }
                    ${
                      candidate.interviewerRecommendation
                        ? `<div><strong>${isAr ? 'القرار / التوصية:' : 'Decision:'}</strong> <span style="display:inline-block;padding:2px 8px;border-radius:6px;background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0;font-weight:800;">${escapeHtml(isAr ? getInterviewerRecommendationAr(candidate.interviewerRecommendation) : candidate.interviewerRecommendation.replace(/_/g, ' '))}</span></div>`
                        : ''
                    }
                  </div>`
                : ''
            }
            ${
              candidate.interviewFeedback
                ? `<div style="margin-bottom:6px;"><strong>${isAr ? 'ملاحظات وتقييم المقابلة:' : 'Feedback:'}</strong> ${escapeHtml(candidate.interviewFeedback)}</div>`
                : ''
            }
            ${
              candidate.hrNotes
                ? `<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:8px 11px;white-space:pre-line;"><strong>${isAr ? 'ملاحظات الموارد البشرية:' : 'HR Notes:'}</strong> ${escapeHtml(candidate.hrNotes)}</div>`
                : ''
            }
          </div>
        </div>
      `
          : ''
      }

      <!-- Footer Stamp -->
      <div data-pdf-block="true" style="margin-top:10px;padding-top:8px;border-top:1px solid #cbd5e1;display:flex;justify-content:space-between;font-size:10px;color:#64748b;">
        <span>${isAr ? 'تم إصدار هذا التقرير من نظام توظيف شركة الماسة للمقاولات العامة' : 'Generated by ALMASA Contracting Recruitment System'}</span>
        <span>${isAr ? 'سري — للاستخدام الداخلي' : 'Confidential — Internal HR Use'}</span>
      </div>
    </div>
  `;

  const sanitizedName = (displayName || candidate.fullName || 'مرشح')
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, '_');
  const filename = isAr
    ? `تقرير_مرشح_${sanitizedName}_${dateStr}.pdf`
    : `Candidate_Profile_${sanitizedName}_${dateStr}.pdf`;

  await renderHtmlToPdf(html, filename, 'portrait', false);
  return { success: true, filename };
}

/**
 * Exports a single candidate's CV analysis as a wide 17-column Arabic Executive Horizontal Table
 * fitted cleanly onto a single A4 Landscape page (Option 2 PDF format).
 */
export async function downloadCandidateArabicTablePdf(
  candidate: Candidate,
  options: CandidateProfilePdfOptions = {}
): Promise<{ success: boolean; filename: string }> {
  const dateStr = new Date().toISOString().slice(0, 10);
  const arabicName = formatArabicCandidateName(candidate);
  const matchScoreMap: Record<string, number> = {};
  if (options.matchScore !== null && options.matchScore !== undefined) {
    matchScoreMap[candidate.id] = options.matchScore;
  }

  const EXCLUDED_ARABIC_TABLE_KEYS = new Set(['phone', 'email', 'recruitmentStatus']);
  const cols = EXECUTIVE_RESUME_ANALYSIS_COLUMNS.filter(
    col => !EXCLUDED_ARABIC_TABLE_KEYS.has(col.key)
  );

  const colWidthPercents: Record<string, string> = {
    serialNumber: '1.8%',
    fullName: '5.3%',
    totalExperienceYears: '3.8%',
    qualificationAndUniversity: '6.6%',
    graduationYear: '4.2%',
    currentRoleAndCompany: '6.6%',
    coursesAndCertifications: '9.8%',
    careerHistoryWithPeriods: '10.8%',
    projectsWithPeriods: '11.5%',
    appliedJobTitle: '4.8%',
    aiScore: '3.8%',
    category: '4.2%',
    expectedSalary: '4.6%',
    noticePeriod: '3.6%',
    interviewerName: '5.4%',
    interviewerEvaluation: '6.8%',
    hrNotes: '6.4%',
  };

  const colGroupHtml = cols
    .map(col => {
      const w = colWidthPercents[col.key] || '6%';
      return `<col style="width:${w};" />`;
    })
    .join('');

  const headerCellsHtml = cols
    .map(
      col => `
      <th style="padding:12px 7px;background:#173B5E;color:#ffffff;font-weight:800;font-size:11.5px;line-height:1.45;border:1px solid #28527a;text-align:center;vertical-align:middle;">
        ${escapeHtml(col.headerAr)}
      </th>`
    )
    .join('');

  const bodyCellsHtml = cols
    .map(col => {
      const rawVal = col.getValue(candidate, 0, matchScoreMap);
      const strVal =
        rawVal !== null && rawVal !== undefined && String(rawVal).trim() !== ''
          ? String(rawVal)
          : '—';
      const isCenteredCell =
        col.key === 'serialNumber' ||
        col.key === 'totalExperienceYears' ||
        col.key === 'graduationYear' ||
        col.key === 'aiScore' ||
        col.key === 'category' ||
        col.key === 'expectedSalary' ||
        col.key === 'noticePeriod' ||
        col.key === 'interviewerName';

      const textAlign = isCenteredCell ? 'center' : 'right';
      const cellExtraStyle =
        col.key === 'fullName'
          ? 'font-weight:800;color:#173B5E;'
          : col.key === 'aiScore'
          ? 'font-weight:800;color:#059669;'
          : col.key === 'expectedSalary'
          ? 'font-weight:800;color:#173B5E;background:#f0f9ff;'
          : col.key === 'interviewerName'
          ? 'font-weight:700;color:#173B5E;background:#fffbeb;'
          : col.key === 'interviewerEvaluation'
          ? 'font-weight:700;color:#92400e;background:#fffbeb;'
          : col.key === 'serialNumber'
          ? 'font-weight:800;color:#173B5E;background:#f8fafc;'
          : '';

      return `
        <td style="padding:11px 7px;border:1px solid #cbd5e1;color:#1e293b;font-size:11px;line-height:1.65;text-align:${textAlign};vertical-align:top;white-space:pre-line;word-break:break-word;${cellExtraStyle}">
          ${escapeHtml(strVal)}
        </td>`;
    })
    .join('');

  const html = `
    <div dir="rtl" style="padding:18px 20px;background:#ffffff;color:#0f172a;text-align:right;">
      <!-- Corporate Landscape Header -->
      <div style="background:#173B5E;color:#ffffff;border-radius:12px;padding:14px 20px;border-bottom:4px solid #8CCCF0;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;">
        <div style="display:flex;align-items:center;gap:12px;">
          ${renderPdfBrandLogo(32)}
          <div>
            <div style="font-size:17px;font-weight:800;line-height:1.3;">
              تقرير تحليل السيرة الذاتية باللغة العربية — ${escapeHtml(arabicName)}
            </div>
            <div style="font-size:11.5px;color:#bae6fd;margin-top:2px;">
              شركة الماسة للمقاولات العامة — النموذج الجدولي التنفيذي المعتمد لتقييم المرشحين
            </div>
          </div>
        </div>
        <div style="text-align:left;font-size:11px;color:#cbd5e1;">
          <div style="font-weight:800;color:#ffffff;">تاريخ الإصدار</div>
          <div dir="ltr" style="margin-top:2px;">${escapeHtml(dateStr)}</div>
        </div>
      </div>

      <!-- 17-Column Arabic Executive Analysis Table -->
      <table style="width:100%;border-collapse:collapse;table-layout:fixed;background:#ffffff;border-radius:8px;overflow:hidden;">
        <colgroup>${colGroupHtml}</colgroup>
        <thead>
          <tr>${headerCellsHtml}</tr>
        </thead>
        <tbody>
          <tr style="background:#ffffff;">${bodyCellsHtml}</tr>
        </tbody>
      </table>

      <!-- Footer Stamp -->
      <div style="margin-top:12px;padding-top:8px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;font-size:10.5px;color:#64748b;">
        <span>تم إصدار هذا التحليل آلياً باللغة العربية من نظام توظيف شركة الماسة للمقاولات العامة</span>
        <span>سري — للاستخدام الداخلي لقسم الموارد البشرية</span>
      </div>
    </div>
  `;

  const sanitizedName = (arabicName || candidate.fullName || 'مرشح')
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, '_');
  const filename = `تحليل_جدولي_عربي_${sanitizedName}_${dateStr}.pdf`;

  await renderHtmlToPdf(html, filename, 'landscape', true, 1800);
  return { success: true, filename };
}

export interface CandidatesListPdfOptions {
  candidates: Candidate[];
  selectedColumnKeys?: string[];
  language?: Language;
  matchScoreMap?: Record<string, number>;
  title?: string;
}

const DEFAULT_EXECUTIVE_PDF_KEYS = [
  'serialNumber',
  'fullName',
  'totalExperienceYears',
  'qualificationAndUniversity',
  'graduationYear',
  'currentRoleAndCompany',
  'coursesAndCertifications',
  'careerHistoryWithPeriods',
  'projectsWithPeriods',
  'expectedSalary',
  'interviewerName',
  'interviewerEvaluation',
];

/**
 * Exports multiple candidates to a clean A4 Landscape Arabic/English executive report PDF.
 */
export async function downloadCandidatesListPdf(
  options: CandidatesListPdfOptions
): Promise<{ success: boolean; count: number; filename: string }> {
  const {
    candidates,
    selectedColumnKeys,
    language = 'ar',
    matchScoreMap = {},
    title,
  } = options;

  const isAr = language !== 'en';
  const dir = isAr ? 'rtl' : 'ltr';
  const align = isAr ? 'right' : 'left';
  const dateStr = new Date().toISOString().slice(0, 10);

  const keysToUse =
    selectedColumnKeys && selectedColumnKeys.length > 0
      ? selectedColumnKeys
      : DEFAULT_EXECUTIVE_PDF_KEYS;

  let activeColumns = EXECUTIVE_RESUME_ANALYSIS_COLUMNS.filter(col =>
    keysToUse.includes(col.key)
  );
  if (activeColumns.length === 0) {
    activeColumns = EXECUTIVE_RESUME_ANALYSIS_COLUMNS.filter(col =>
      DEFAULT_EXECUTIVE_PDF_KEYS.includes(col.key)
    );
  }

  // Cap column count nicely for legible landscape font scaling
  const fontSize = activeColumns.length > 10 ? '9px' : activeColumns.length > 8 ? '9.8px' : '10.5px';

  const headerCells = activeColumns
    .map(
      col =>
        `<th style="padding:8px 7px;background:#173B5E;color:#ffffff;font-weight:800;border:1px solid #234c73;text-align:${align};vertical-align:middle;">${escapeHtml(
          isAr ? col.headerAr : col.headerEn
        )}</th>`
    )
    .join('');

  const bodyRows = candidates
    .map((cand, idx) => {
      const bg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
      const cells = activeColumns
        .map(col => {
          const val = col.getValue(cand, idx, matchScoreMap);
          return `<td style="padding:7px;border:1px solid #e2e8f0;color:#1e293b;vertical-align:top;white-space:pre-line;line-height:1.55;word-break:break-word;">${escapeHtml(
            val
          )}</td>`;
        })
        .join('');
      return `<tr style="background:${bg};">${cells}</tr>`;
    })
    .join('');

  const reportTitle =
    title ||
    (isAr
      ? 'تقرير تحليل وتصنيف السير الذاتية للمرشحين'
      : 'ALMASA Candidates Resumes Analysis Report');

  const html = `
    <div dir="${dir}" style="padding:16px 20px;background:#ffffff;color:#0f172a;text-align:${align};">
      <!-- Landscape Corporate Header -->
      <div style="background:#173B5E;color:#ffffff;border-radius:12px;padding:14px 18px;border-bottom:4px solid #8CCCF0;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;">
        <div style="display:flex;align-items:center;gap:12px;">
          ${renderPdfBrandLogo(30)}
          <div>
            <div style="font-size:15px;font-weight:800;">${escapeHtml(reportTitle)}</div>
            <div style="font-size:11px;color:#bae6fd;margin-top:2px;">
              ${isAr ? 'شركة الماسة للمقاولات العامة — قسم الموارد البشرية والتوظيف' : 'ALMASA Contracting Co. — Human Resources & Talent Acquisition'}
            </div>
          </div>
        </div>
        <div style="text-align:${isAr ? 'left' : 'right'};font-size:11px;">
          <div style="background:rgba(255,255,255,0.14);padding:4px 10px;border-radius:8px;font-weight:800;color:#8CCCF0;margin-bottom:4px;">
            ${isAr ? `إجمالي المرشحين: ${candidates.length}` : `Total Candidates: ${candidates.length}`}
          </div>
          <div style="color:#cbd5e1;font-size:10px;">${isAr ? 'التاريخ:' : 'Date:'} ${escapeHtml(dateStr)}</div>
        </div>
      </div>

      <!-- Candidates Table -->
      <table style="width:100%;border-collapse:collapse;font-size:${fontSize};">
        <thead>
          <tr>${headerCells}</tr>
        </thead>
        <tbody>
          ${bodyRows}
        </tbody>
      </table>

      <div style="margin-top:12px;padding-top:8px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;font-size:9.5px;color:#64748b;">
        <span>${isAr ? 'تم إصدار التقرير آلياً من منصة توظيف الماسة' : 'Generated by ALMASA Hiring Platform'}</span>
        <span>${isAr ? 'جميع البيانات مترجمة ومصنفة باللغة العربية' : 'Executive Resumes Summary'}</span>
      </div>
    </div>
  `;

  const filename = isAr
    ? `تقرير_تحليل_السير_الذاتية_${dateStr}.pdf`
    : `ALMASA_Resumes_Analysis_${dateStr}.pdf`;

  await renderHtmlToPdf(html, filename, 'landscape');
  return { success: true, count: candidates.length, filename };
}

/**
 * Exports a clean, print-ready A4 portrait Interview Preparation & Evaluation Guide PDF
 * tailored specifically to a candidate's CV and generated interview questions.
 */
export async function downloadInterviewGuidePdf(
  candidate: Candidate,
  guide: InterviewQuestionsGuide,
  outputLanguage?: Language
) {
  const isAr = (outputLanguage || guide.language) !== 'en';
  const dir = isAr ? 'rtl' : 'ltr';
  const align = isAr ? 'right' : 'left';
  const dateStr = new Date().toISOString().slice(0, 10);

  const categoryMeta: Record<
    InterviewQuestionCategory,
    { ar: string; en: string; color: string; bg: string; border: string }
  > = {
    projects: {
      ar: 'مناقشة المشاريع والخبرات العملية',
      en: 'Project Experience Deep-Dive',
      color: '#1e40af',
      bg: '#eff6ff',
      border: '#bfdbfe',
    },
    technical: {
      ar: 'المهارات الفنية والبرامج التخصصية',
      en: 'Technical & Software Mastery',
      color: '#0f766e',
      bg: '#f0fdfa',
      border: '#99f6e4',
    },
    gaps: {
      ar: 'استيضاح الفجوات والبيانات',
      en: 'CV Gaps & Clarifications',
      color: '#b45309',
      bg: '#fffbeb',
      border: '#fde68a',
    },
    behavioral: {
      ar: 'الأسئلة السلوكية والقيادية',
      en: 'Behavioral & Management',
      color: '#6d28d9',
      bg: '#f5f3ff',
      border: '#ddd6fe',
    },
  };

  const focusLabels: Record<string, { ar: string; en: string }> = {
    comprehensive: { ar: 'مقابلة شاملة (فنية + مشاريع + سلوكية)', en: 'Comprehensive Interview' },
    technical_projects: { ar: 'مقابلة فنية ومشاريع متعمقة', en: 'Technical & Projects Deep-Dive' },
    hr_behavioral: { ar: 'مقابلة موارد بشرية وسلوكية', en: 'HR & Behavioral Focus' },
    leadership: { ar: 'مقابلة قيادية وإدارية', en: 'Leadership & Management Focus' },
  };

  const ratingLabelMap: Record<string, { ar: string; en: string; color: string; bg: string }> = {
    strong: { ar: 'إجابة قوية', en: 'Strong', color: '#047857', bg: '#d1fae5' },
    acceptable: { ar: 'إجابة مقبولة', en: 'Acceptable', color: '#b45309', bg: '#fef3c7' },
    weak: { ar: 'إجابة ضعيفة', en: 'Weak', color: '#be123c', bg: '#ffe4e6' },
  };

  const displayName = isAr ? formatArabicCandidateName(candidate) : candidate.fullName;
  const displayRole = isAr
    ? formatArabicAppliedJobTitle(candidate.appliedJobTitle || candidate.currentJobTitle)
    : candidate.appliedJobTitle || candidate.currentJobTitle || 'Engineering Applicant';
  const displayExp = isAr
    ? formatArabicTotalExperience(candidate)
    : candidate.totalExperienceYears !== null
    ? `${candidate.totalExperienceYears} Years`
    : 'N/A';
  const displayDept = getCategoryTitle(detectCandidateCategory(candidate), isAr ? 'ar' : 'en');
  const focusLabel = isAr
    ? focusLabels[guide.focus]?.ar || focusLabels.comprehensive.ar
    : focusLabels[guide.focus]?.en || focusLabels.comprehensive.en;

  const categoryOrder: InterviewQuestionCategory[] = ['projects', 'technical', 'gaps', 'behavioral'];
  let qNumber = 0;

  const groupedSectionsHtml = categoryOrder
    .map(cat => {
      const items = guide.questions.filter(q => q.category === cat);
      if (items.length === 0) return '';
      const meta = categoryMeta[cat];

      const cardsHtml = items
        .map(item => {
          qNumber += 1;
          const rated = item.answerRating && ratingLabelMap[item.answerRating];
          const ratingBadge = rated
            ? `<span style="padding:2px 8px;border-radius:6px;font-size:10px;font-weight:800;background:${rated.bg};color:${rated.color};">${escapeHtml(
                isAr ? rated.ar : rated.en
              )}</span>`
            : `<span style="font-size:10px;color:#64748b;font-weight:700;">${
                isAr ? '☐ قوية   ☐ مقبولة   ☐ ضعيفة' : '☐ Strong   ☐ Acceptable   ☐ Weak'
              }</span>`;

          return `
            <div style="border:1px solid #e2e8f0;border-radius:10px;padding:11px 13px;margin-bottom:9px;background:#ffffff;page-break-inside:avoid;">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:6px;">
                <div style="font-size:12px;font-weight:800;color:#0f172a;line-height:1.55;">
                  <span style="display:inline-block;background:#173B5E;color:#ffffff;padding:1px 7px;border-radius:6px;font-size:10.5px;margin-${isAr ? 'left' : 'right'}:6px;">${qNumber}</span>
                  ${escapeHtml(item.question)}
                </div>
                <div style="shrink:0;white-space:nowrap;">${ratingBadge}</div>
              </div>
              ${
                item.cvAnchor
                  ? `<div style="font-size:10.5px;color:#334155;background:#f8fafc;border-radius:6px;padding:5px 8px;margin-bottom:5px;border-${isAr ? 'right' : 'left'}:3px solid #8CCCF0;">
                      <strong style="color:#173B5E;">${isAr ? 'مرجع السيرة الذاتية:' : 'CV Reference:'}</strong>
                      ${escapeHtml(item.cvAnchor)}
                    </div>`
                  : ''
              }
              ${
                item.whatToLookFor
                  ? `<div style="font-size:10.5px;color:#065f46;background:#ecfdf5;border-radius:6px;padding:5px 8px;margin-bottom:6px;">
                      <strong>${isAr ? 'مؤشر الإجابة القوية:' : 'What to Look For:'}</strong>
                      ${escapeHtml(item.whatToLookFor)}
                    </div>`
                  : ''
              }
              <div style="margin-top:6px;padding-top:6px;border-top:1px dashed #cbd5e1;font-size:10.5px;color:#475569;">
                <strong style="color:#173B5E;">${isAr ? 'ملاحظات المُحاور:' : 'Interviewer Notes:'}</strong>
                ${
                  item.interviewerNote && item.interviewerNote.trim()
                    ? `<span style="color:#0f172a;"> ${escapeHtml(item.interviewerNote)}</span>`
                    : `<div style="height:22px;border-bottom:1px dotted #cbd5e1;margin-top:4px;"></div>`
                }
              </div>
            </div>
          `;
        })
        .join('');

      return `
        <div style="margin-bottom:14px;">
          <div style="display:flex;align-items:center;justify-content:space-between;background:${meta.bg};border:1px solid ${meta.border};color:${meta.color};padding:7px 12px;border-radius:9px;margin-bottom:8px;">
            <span style="font-size:12px;font-weight:800;">${escapeHtml(isAr ? meta.ar : meta.en)}</span>
            <span style="font-size:10.5px;font-weight:800;">${items.length} ${isAr ? 'أسئلة' : 'Questions'}</span>
          </div>
          ${cardsHtml}
        </div>
      `;
    })
    .join('');

  const html = `
    <div dir="${dir}" style="padding:20px 24px;background:#ffffff;color:#0f172a;text-align:${align};">
      <!-- Corporate Header -->
      <div style="background:#173B5E;color:#ffffff;border-radius:14px;padding:16px 20px;border-bottom:4px solid #8CCCF0;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;">
        <div style="display:flex;align-items:center;gap:12px;">
          ${renderPdfBrandLogo(32)}
          <div>
            <div style="font-size:16px;font-weight:800;">
              ${isAr ? 'دليل أسئلة المقابلة الشخصية وتقييم المرشح' : 'ALMASA Candidate Interview Guide & Scorecard'}
            </div>
            <div style="font-size:11px;color:#bae6fd;margin-top:2px;">
              ${isAr ? 'شركة الماسة للمقاولات العامة — إعداد مخصص بناءً على السيرة الذاتية' : 'ALMASA Contracting Co. — Tailored CV-Based Interview Sheet'}
            </div>
          </div>
        </div>
        <div style="text-align:${isAr ? 'left' : 'right'};font-size:10.5px;">
          <div style="background:rgba(255,255,255,0.14);padding:4px 10px;border-radius:8px;font-weight:800;color:#8CCCF0;margin-bottom:4px;">
            ${escapeHtml(focusLabel)}
          </div>
          <div style="color:#cbd5e1;">${isAr ? 'التاريخ:' : 'Date:'} ${escapeHtml(dateStr)}</div>
        </div>
      </div>

      <!-- Candidate Snapshot Box -->
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:11px;padding:11px 14px;margin-bottom:14px;font-size:11px;">
        <div>
          <div style="color:#64748b;font-size:10px;font-weight:700;">${isAr ? 'اسم المرشح' : 'Candidate Name'}</div>
          <div style="font-weight:800;color:#173B5E;margin-top:2px;">${escapeHtml(displayName)}</div>
        </div>
        <div>
          <div style="color:#64748b;font-size:10px;font-weight:700;">${isAr ? 'الوظيفة المستهدفة' : 'Target Role'}</div>
          <div style="font-weight:700;color:#0f172a;margin-top:2px;">${escapeHtml(guide.targetRoleTitle || displayRole)}</div>
        </div>
        <div>
          <div style="color:#64748b;font-size:10px;font-weight:700;">${isAr ? 'القسم / التخصص' : 'Department'}</div>
          <div style="font-weight:700;color:#0f172a;margin-top:2px;">${escapeHtml(displayDept)}</div>
        </div>
        <div>
          <div style="color:#64748b;font-size:10px;font-weight:700;">${isAr ? 'سنوات الخبرة' : 'Experience'}</div>
          <div style="font-weight:700;color:#0f172a;margin-top:2px;">${escapeHtml(displayExp)}</div>
        </div>
      </div>

      ${
        guide.candidateSnapshotNote
          ? `<div style="background:#f0f9ff;border:1px solid #bae6fd;border-radius:10px;padding:10px 14px;margin-bottom:14px;font-size:11px;color:#0c4a6e;line-height:1.6;">
              <strong style="color:#173B5E;">${isAr ? 'ملخص توجيهي للمُحاور:' : 'Interviewer Briefing:'}</strong>
              ${escapeHtml(guide.candidateSnapshotNote)}
            </div>`
          : ''
      }

      <!-- Questions Grouped by Category -->
      ${groupedSectionsHtml}

      <!-- Final Decision & Signature Box -->
      <div style="margin-top:16px;border:1px solid #cbd5e1;border-radius:11px;padding:12px 15px;background:#f8fafc;page-break-inside:avoid;">
        <div style="font-size:12px;font-weight:800;color:#173B5E;margin-bottom:8px;">
          ${isAr ? 'التوصية النهائية واعتماد لجنة المقابلة' : 'Final Recommendation & Interviewer Sign-Off'}
        </div>
        <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;font-size:11px;color:#334155;margin-bottom:10px;">
          <span>${isAr ? '☐ موصى به بشدة' : '☐ Strongly Recommended'}</span>
          <span>${isAr ? '☐ موصى به للتعيين' : '☐ Recommended'}</span>
          <span>${isAr ? '☐ احتياطي / قيد المفاضلة' : '☐ Hold / Consider'}</span>
          <span>${isAr ? '☐ غير مناسب' : '☐ Not Recommended'}</span>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;padding-top:8px;border-top:1px solid #e2e8f0;font-size:10.5px;color:#475569;">
          <div><strong>${isAr ? 'اسم المُحاور:' : 'Interviewer:'}</strong> ${escapeHtml(candidate.interviewerName || '____________________')}</div>
          <div><strong>${isAr ? 'الدرجة النهائية (%):' : 'Final Score (%):'}</strong> ${
            typeof candidate.interviewerRating === 'number' ? `${candidate.interviewerRating}%` : '________ / 100'
          }</div>
          <div><strong>${isAr ? 'التوقيع:' : 'Signature:'}</strong> ____________________</div>
        </div>
      </div>
    </div>
  `;

  const safeName = (displayName || 'candidate').replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 40);
  const filename = isAr
    ? `دليل_اسئلة_المقابلة_${safeName}_${dateStr}.pdf`
    : `ALMASA_Interview_Guide_${safeName}_${dateStr}.pdf`;

  await renderHtmlToPdf(html, filename, 'portrait');
  return { success: true, filename };
}

/**
 * Exports Mode 1 AI Smart Department Placement evaluation to a clean A4 Portrait PDF.
 */
export async function downloadDepartmentPlacementPdf(
  candidate: Candidate,
  placement: DepartmentPlacementResult,
  vacancies: JobVacancy[],
  language: Language = 'ar'
) {
  const isAr = language !== 'en';
  const dir = isAr ? 'rtl' : 'ltr';
  const align = isAr ? 'right' : 'left';
  const dateStr = new Date().toISOString().slice(0, 10);
  const displayName = isAr ? formatArabicCandidateName(candidate) : candidate.fullName;
  const bestDeptTitle = getCategoryTitle(placement.bestDepartmentId, isAr ? 'ar' : 'en');

  const cardsHtml = (placement.recommendations || [])
    .map((rec, idx) => {
      const deptTitle = getCategoryTitle(rec.departmentId, isAr ? 'ar' : 'en');
      const roleTitle = isAr ? rec.recommendedRoleTitleAr : rec.recommendedRoleTitleEn;
      const reason = isAr ? rec.reasoningAr : rec.reasoningEn;
      const matchedVac = rec.matchingVacancyId
        ? vacancies.find(v => v.id === rec.matchingVacancyId)
        : undefined;
      const isTop = idx === 0;
      const rankLabel = isTop
        ? isAr
          ? 'التوصية الأولى #1'
          : '#1 Top Recommendation'
        : idx === 1
        ? isAr
          ? 'البديل الثاني #2'
          : '#2 Strong Alternative'
        : isAr
        ? 'الخيار الثالث #3'
        : '#3 Secondary Option';

      return `
        <div style="border:${isTop ? '2px solid #10b981' : '1px solid #cbd5e1'};border-radius:12px;padding:13px 15px;margin-bottom:11px;background:${isTop ? '#f0fdf4' : '#ffffff'};page-break-inside:avoid;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:7px;">
            <div>
              <span style="display:inline-block;padding:2px 9px;border-radius:999px;font-size:10px;font-weight:800;background:${isTop ? '#d1fae5' : '#e0f2fe'};color:${isTop ? '#065f46' : '#0369a1'};margin-${isAr ? 'left' : 'right'}:8px;">${escapeHtml(rankLabel)}</span>
              <span style="font-size:13.5px;font-weight:800;color:#173B5E;">${escapeHtml(deptTitle)}</span>
              <span style="font-size:11px;color:#0e7490;font-weight:700;margin-${isAr ? 'right' : 'left'}:8px;">— ${escapeHtml(roleTitle)}</span>
            </div>
            <div style="font-size:18px;font-weight:900;color:${rec.score >= 80 ? '#047857' : '#173B5E'};">${rec.score}%</div>
          </div>

          ${
            matchedVac
              ? `<div style="font-size:10.5px;color:#3730a3;background:#eef2ff;border:1px solid #c7d2fe;border-radius:7px;padding:4px 9px;margin-bottom:7px;font-weight:700;">
                  ${isAr ? 'يطابق شاغر مفتوح:' : 'Matches Open Vacancy:'} ${escapeHtml(matchedVac.jobTitle)}
                </div>`
              : ''
          }

          <div style="font-size:11px;color:#334155;line-height:1.65;margin-bottom:8px;">${escapeHtml(reason)}</div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:10.5px;">
            <div style="background:#ffffff;border:1px solid #d1fae5;border-radius:8px;padding:7px 9px;">
              <div style="font-weight:800;color:#047857;margin-bottom:4px;">${isAr ? 'نقاط القوة الموثقة' : 'Verified Strengths'}</div>
              ${(rec.strengths || []).map(s => `<div style="color:#1e293b;margin-bottom:2px;">• ${escapeHtml(s)}</div>`).join('')}
            </div>
            <div style="background:#ffffff;border:1px solid #fde68a;border-radius:8px;padding:7px 9px;">
              <div style="font-weight:800;color:#b45309;margin-bottom:4px;">${isAr ? 'نقاط التحقق والفجوات' : 'Gaps to Verify'}</div>
              ${
                (rec.gaps || []).length > 0
                  ? rec.gaps.map(g => `<div style="color:#1e293b;margin-bottom:2px;">• ${escapeHtml(g)}</div>`).join('')
                  : `<div style="color:#64748b;">${isAr ? 'لا توجد فجوات جوهرية' : 'No critical gaps'}</div>`
              }
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  const topQuestions = placement.recommendations?.[0]?.suggestedQuestions || [];
  const questionsHtml =
    topQuestions.length > 0
      ? `
        <div style="margin-top:12px;border:1px solid #cbd5e1;border-radius:11px;padding:12px 15px;background:#f8fafc;page-break-inside:avoid;">
          <div style="font-size:12px;font-weight:800;color:#173B5E;margin-bottom:7px;">
            ${isAr ? `أسئلة مقابلة مقترحة لقسم «${bestDeptTitle}»` : `Suggested Interview Questions for ${bestDeptTitle}`}
          </div>
          ${topQuestions
            .map(
              (q, i) =>
                `<div style="font-size:11px;color:#1e293b;margin-bottom:5px;line-height:1.55;"><strong>${i + 1}.</strong> ${escapeHtml(q)}</div>`
            )
            .join('')}
        </div>
      `
      : '';

  const html = `
    <div dir="${dir}" style="padding:20px 24px;background:#ffffff;color:#0f172a;text-align:${align};">
      <div style="background:#173B5E;color:#ffffff;border-radius:14px;padding:16px 20px;border-bottom:4px solid #8CCCF0;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;">
        <div style="display:flex;align-items:center;gap:12px;">
          ${renderPdfBrandLogo(32)}
          <div>
            <div style="font-size:15.5px;font-weight:800;">
              ${isAr ? 'تقرير التقييم الذكي وترشيح أنسب قسم للتوظيف' : 'AI Smart Department Placement Report'}
            </div>
            <div style="font-size:11px;color:#bae6fd;margin-top:2px;">
              ${isAr ? 'شركة الماسة للمقاولات العامة — المطابقة الذكية بالذكاء الاصطناعي' : 'ALMASA Contracting Co. — AI Talent Placement Assessment'}
            </div>
          </div>
        </div>
        <div style="text-align:${isAr ? 'left' : 'right'};font-size:10.5px;">
          <div style="background:rgba(255,255,255,0.16);padding:4px 11px;border-radius:8px;font-weight:900;color:#8CCCF0;font-size:13px;">
            ${isAr ? `الجاهزية: ${placement.overallReadinessScore}%` : `Readiness: ${placement.overallReadinessScore}%`}
          </div>
          <div style="color:#cbd5e1;margin-top:3px;">${escapeHtml(dateStr)}</div>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:11px;padding:10px 14px;margin-bottom:12px;font-size:11px;">
        <div>
          <div style="color:#64748b;font-size:10px;font-weight:700;">${isAr ? 'اسم المرشح' : 'Candidate'}</div>
          <div style="font-weight:800;color:#173B5E;margin-top:2px;">${escapeHtml(displayName)}</div>
        </div>
        <div>
          <div style="color:#64748b;font-size:10px;font-weight:700;">${isAr ? 'القسم الأنسب (التوصية الأولى)' : 'Top Recommended Dept'}</div>
          <div style="font-weight:800;color:#047857;margin-top:2px;">${escapeHtml(bestDeptTitle)}</div>
        </div>
        <div>
          <div style="color:#64748b;font-size:10px;font-weight:700;">${isAr ? 'سنوات الخبرة' : 'Experience'}</div>
          <div style="font-weight:700;color:#0f172a;margin-top:2px;">${escapeHtml(
            isAr
              ? formatArabicTotalExperience(candidate)
              : candidate.totalExperienceYears !== null
              ? `${candidate.totalExperienceYears} Years`
              : 'N/A'
          )}</div>
        </div>
      </div>

      <div style="background:#f0f9ff;border:1px solid #bae6fd;border-radius:10px;padding:11px 14px;margin-bottom:14px;font-size:11.5px;color:#0c4a6e;line-height:1.65;">
        <strong style="color:#173B5E;">${isAr ? 'الملخص التنفيذي:' : 'Executive Summary:'}</strong>
        ${escapeHtml(isAr ? placement.executiveSummaryAr : placement.executiveSummaryEn)}
      </div>

      ${cardsHtml}
      ${questionsHtml}
    </div>
  `;

  const safeName = (displayName || 'candidate').replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 40);
  const filename = isAr
    ? `تقرير_ترشيح_القسم_${safeName}_${dateStr}.pdf`
    : `ALMASA_Dept_Placement_${safeName}_${dateStr}.pdf`;

  await renderHtmlToPdf(html, filename, 'portrait');
  return { success: true, filename };
}

/**
 * Exports Mode 2 Specific Vacancy AI Match evaluation to a clean A4 Portrait PDF.
 */
export async function downloadVacancyMatchPdf(
  candidate: Candidate,
  vacancy: JobVacancy,
  match: CandidateMatch,
  language: Language = 'ar'
) {
  const isAr = language !== 'en';
  const dir = isAr ? 'rtl' : 'ltr';
  const align = isAr ? 'right' : 'left';
  const dateStr = new Date().toISOString().slice(0, 10);
  const displayName = isAr ? formatArabicCandidateName(candidate) : candidate.fullName;

  const html = `
    <div dir="${dir}" style="padding:20px 24px;background:#ffffff;color:#0f172a;text-align:${align};">
      <div style="background:#173B5E;color:#ffffff;border-radius:14px;padding:16px 20px;border-bottom:4px solid #8CCCF0;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;">
        <div style="display:flex;align-items:center;gap:12px;">
          ${renderPdfBrandLogo(32)}
          <div>
            <div style="font-size:15.5px;font-weight:800;">
              ${isAr ? 'تقرير المطابقة الذكية مع الوظيفة الشاغرة' : 'AI Vacancy Match Assessment Report'}
            </div>
            <div style="font-size:11px;color:#bae6fd;margin-top:2px;">
              ${escapeHtml(displayName)} — ${escapeHtml(vacancy.jobTitle)} (${escapeHtml(vacancy.department)})
            </div>
          </div>
        </div>
        <div style="text-align:${isAr ? 'left' : 'right'};">
          <div style="background:rgba(255,255,255,0.16);padding:5px 12px;border-radius:9px;font-weight:900;color:#8CCCF0;font-size:17px;">
            ${match.overallMatchScore}%
          </div>
          <div style="color:#cbd5e1;font-size:10px;margin-top:3px;">${escapeHtml(dateStr)}</div>
        </div>
      </div>

      <!-- Score Breakdown Grid -->
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:14px;">
        <div style="border:1px solid #cbd5e1;border-radius:11px;padding:11px;background:#f8fafc;text-align:center;">
          <div style="font-size:10px;color:#64748b;font-weight:700;">${isAr ? 'التوافق الإجمالي' : 'Overall Fit'}</div>
          <div style="font-size:20px;font-weight:900;color:#173B5E;margin-top:3px;">${match.overallMatchScore}%</div>
        </div>
        <div style="border:1px solid #bae6fd;border-radius:11px;padding:11px;background:#f0f9ff;text-align:center;">
          <div style="font-size:10px;color:#0369a1;font-weight:700;">${isAr ? 'مطابقة المهارات' : 'Skills Match'}</div>
          <div style="font-size:20px;font-weight:900;color:#0e7490;margin-top:3px;">${match.skillsMatch}%</div>
        </div>
        <div style="border:1px solid #c7d2fe;border-radius:11px;padding:11px;background:#eef2ff;text-align:center;">
          <div style="font-size:10px;color:#4338ca;font-weight:700;">${isAr ? 'مطابقة الخبرة' : 'Experience'}</div>
          <div style="font-size:20px;font-weight:900;color:#4338ca;margin-top:3px;">${match.experienceMatch}%</div>
        </div>
        <div style="border:1px solid #99f6e4;border-radius:11px;padding:11px;background:#f0fdfa;text-align:center;">
          <div style="font-size:10px;color:#0f766e;font-weight:700;">${isAr ? 'المؤهل والشهادات' : 'Qualifications'}</div>
          <div style="font-size:20px;font-weight:900;color:#0f766e;margin-top:3px;">${match.qualificationMatch}%</div>
        </div>
      </div>

      <!-- Mandatory Requirements Banner -->
      <div style="border:1px solid ${match.mandatoryRequirementsMet ? '#a7f3d0' : '#fecdd3'};background:${match.mandatoryRequirementsMet ? '#ecfdf5' : '#fff1f2'};border-radius:11px;padding:11px 14px;margin-bottom:12px;">
        <div style="font-size:12px;font-weight:800;color:${match.mandatoryRequirementsMet ? '#065f46' : '#9f1239'};margin-bottom:4px;">
          ${
            match.mandatoryRequirementsMet
              ? isAr
                ? '✓ استوفى المتطلبات الإلزامية للوظيفة'
                : '✓ Mandatory Requirements Met'
              : isAr
              ? '✕ توجد متطلبات إلزامية غير مستوفاة'
              : '✕ Mandatory Requirements Gap Detected'
          }
        </div>
        <div style="font-size:11px;color:#334155;line-height:1.6;">${escapeHtml(match.mandatoryRequirementsNotes || '')}</div>
      </div>

      <!-- Explanation & Evidence -->
      <div style="border:1px solid #e2e8f0;border-radius:11px;padding:12px 14px;margin-bottom:12px;background:#ffffff;">
        <div style="font-size:12px;font-weight:800;color:#173B5E;margin-bottom:5px;">
          ${isAr ? 'التحليل التنفيذي للمطابقة' : 'Match Explanation'}
        </div>
        <div style="font-size:11px;color:#334155;line-height:1.65;margin-bottom:10px;">${escapeHtml(match.matchExplanation || '')}</div>

        <div style="font-size:12px;font-weight:800;color:#173B5E;margin-bottom:5px;">
          ${isAr ? 'الأدلة الداعمة من السيرة الذاتية' : 'Supporting Evidence'}
        </div>
        <div style="font-size:11px;color:#334155;line-height:1.65;">${escapeHtml(match.supportingEvidence || '')}</div>
      </div>

      ${
        (match.missingRequirements || []).length > 0
          ? `<div style="border:1px solid #fde68a;background:#fffbeb;border-radius:11px;padding:11px 14px;margin-bottom:12px;">
              <div style="font-size:12px;font-weight:800;color:#b45309;margin-bottom:5px;">
                ${isAr ? 'المتطلبات المفقودة أو التي تحتاج استيضاحاً' : 'Missing Requirements'}
              </div>
              ${match.missingRequirements
                .map(r => `<div style="font-size:11px;color:#78350f;margin-bottom:3px;">• ${escapeHtml(r)}</div>`)
                .join('')}
            </div>`
          : ''
      }

      ${
        (match.suggestedInterviewQuestions || []).length > 0
          ? `<div style="border:1px solid #cbd5e1;background:#f8fafc;border-radius:11px;padding:12px 14px;page-break-inside:avoid;">
              <div style="font-size:12px;font-weight:800;color:#173B5E;margin-bottom:6px;">
                ${isAr ? 'أسئلة المقابلة المقترحة لهذه الوظيفة' : 'Suggested Interview Questions'}
              </div>
              ${match.suggestedInterviewQuestions
                .map(
                  (q, idx) =>
                    `<div style="font-size:11px;color:#1e293b;margin-bottom:4px;line-height:1.55;"><strong>${idx + 1}.</strong> ${escapeHtml(q)}</div>`
                )
                .join('')}
            </div>`
          : ''
      }
    </div>
  `;

  const safeName = (displayName || 'candidate').replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 35);
  const filename = isAr
    ? `تقرير_مطابقة_وظيفة_${safeName}_${dateStr}.pdf`
    : `ALMASA_Vacancy_Match_${safeName}_${dateStr}.pdf`;

  await renderHtmlToPdf(html, filename, 'portrait');
  return { success: true, filename };
}

/**
 * Exports Recruitment Pipeline (مراحل التوظيف) summary & table to an A4 Landscape PDF.
 */
export async function downloadPipelineReportPdf(
  candidates: Candidate[],
  matchScoreMap: Record<string, number | null>,
  language: Language = 'ar'
) {
  const isAr = language !== 'en';
  const dir = isAr ? 'rtl' : 'ltr';
  const align = isAr ? 'right' : 'left';
  const dateStr = new Date().toISOString().slice(0, 10);

  const stageOrder = [
    'New Application',
    'Under Review',
    'Shortlisted',
    'Interview Scheduled',
    'Interviewed',
    'Offer Sent',
    'Hired',
    'Rejected',
  ];

  const stageCountsHtml = stageOrder
    .map(st => {
      const count = candidates.filter(c => c.recruitmentStatus === st).length;
      const label = isAr ? formatArabicRecruitmentStatus(st) : st;
      return `
        <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:9px;padding:7px 8px;text-align:center;">
          <div style="font-size:9.5px;color:#475569;font-weight:700;">${escapeHtml(label)}</div>
          <div style="font-size:15px;font-weight:900;color:#173B5E;margin-top:2px;">${count}</div>
        </div>
      `;
    })
    .join('');

  const sorted = [...candidates].sort((a, b) => {
    const ia = stageOrder.indexOf(a.recruitmentStatus);
    const ib = stageOrder.indexOf(b.recruitmentStatus);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });

  const rowsHtml = sorted
    .map((cand, idx) => {
      const bg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
      const score = matchScoreMap[cand.id] ?? cand.extractionConfidence;
      const qCount = cand.interviewQuestionsGuide?.questions?.length || 0;
      const ratingStr =
        typeof cand.interviewerRating === 'number'
          ? isAr
            ? `${cand.interviewerRating}% (${getInterviewerRatingGradeAr(cand.interviewerRating)})`
            : `${cand.interviewerRating}%`
          : '—';

      return `
        <tr style="background:${bg};">
          <td style="padding:7px;border:1px solid #e2e8f0;text-align:center;font-weight:700;">${idx + 1}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;font-weight:800;color:#173B5E;">${escapeHtml(
            isAr ? formatArabicCandidateName(cand) : cand.fullName
          )}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;">${escapeHtml(
            isAr
              ? formatArabicAppliedJobTitle(cand.appliedJobTitle || cand.currentJobTitle)
              : cand.appliedJobTitle || cand.currentJobTitle || '—'
          )}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;">${escapeHtml(
            getCategoryTitle(detectCandidateCategory(cand), isAr ? 'ar' : 'en')
          )}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;font-weight:700;color:#0369a1;">${escapeHtml(
            isAr ? formatArabicRecruitmentStatus(cand.recruitmentStatus) : cand.recruitmentStatus
          )}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;text-align:center;">${score !== null ? `${score}%` : '—'}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;">${escapeHtml(
            cand.interviewDate ? cand.interviewDate.slice(0, 10) : '—'
          )}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;">${escapeHtml(cand.interviewerName || '—')}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;font-weight:700;">${escapeHtml(ratingStr)}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;text-align:center;">${
            qCount > 0 ? (isAr ? `جاهزة (${qCount})` : `Ready (${qCount})`) : '—'
          }</td>
        </tr>
      `;
    })
    .join('');

  const html = `
    <div dir="${dir}" style="padding:16px 20px;background:#ffffff;color:#0f172a;text-align:${align};">
      <div style="background:#173B5E;color:#ffffff;border-radius:12px;padding:14px 18px;border-bottom:4px solid #8CCCF0;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;">
        <div style="display:flex;align-items:center;gap:12px;">
          ${renderPdfBrandLogo(30)}
          <div>
            <div style="font-size:15px;font-weight:800;">
              ${isAr ? 'تقرير متابعة مراحل التوظيف والمقابلات' : 'ALMASA Recruitment Pipeline & Interviews Report'}
            </div>
            <div style="font-size:11px;color:#bae6fd;margin-top:2px;">
              ${isAr ? 'شركة الماسة للمقاولات العامة — الموارد البشرية والتوظيف' : 'ALMASA Contracting Co. — Talent Acquisition Pipeline'}
            </div>
          </div>
        </div>
        <div style="text-align:${isAr ? 'left' : 'right'};font-size:11px;">
          <div style="background:rgba(255,255,255,0.14);padding:4px 10px;border-radius:8px;font-weight:800;color:#8CCCF0;margin-bottom:3px;">
            ${isAr ? `إجمالي المرشحين: ${candidates.length}` : `Total Candidates: ${candidates.length}`}
          </div>
          <div style="color:#cbd5e1;font-size:10px;">${escapeHtml(dateStr)}</div>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(8,1fr);gap:6px;margin-bottom:12px;">
        ${stageCountsHtml}
      </div>

      <table style="width:100%;border-collapse:collapse;font-size:10px;">
        <thead>
          <tr style="background:#173B5E;color:#ffffff;">
            <th style="padding:7px;border:1px solid #234c73;text-align:center;">#</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:${align};">${isAr ? 'المرشح' : 'Candidate'}</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:${align};">${isAr ? 'الوظيفة' : 'Role'}</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:${align};">${isAr ? 'القسم' : 'Department'}</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:${align};">${isAr ? 'المرحلة الحالية' : 'Stage'}</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:center;">${isAr ? 'التقييم الذكي' : 'AI Score'}</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:${align};">${isAr ? 'تاريخ المقابلة' : 'Interview Date'}</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:${align};">${isAr ? 'القائم بالمقابلة' : 'Interviewer'}</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:${align};">${isAr ? 'تقييم المقابلة' : 'Interview Rating'}</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:center;">${isAr ? 'أسئلة المقابلة' : 'Interview Qs'}</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;

  const filename = isAr
    ? `تقرير_مراحل_التوظيف_${dateStr}.pdf`
    : `ALMASA_Pipeline_Report_${dateStr}.pdf`;

  await renderHtmlToPdf(html, filename, 'landscape');
  return { success: true, filename };
}

/**
 * Exports Monthly Employee Performance Evaluations to a clean A4 Landscape PDF.
 */
export async function downloadMonthlyEvaluationsPdf(options: {
  monthLabel: string;
  monthKey: string;
  departmentLabel?: string;
  rows: {
    employee: Employee;
    evaluation: MonthlyEvaluation | null;
  }[];
  averageScore: number;
  evaluatedCount: number;
  language?: Language;
}) {
  const { monthLabel, monthKey, departmentLabel, rows, averageScore, evaluatedCount, language = 'ar' } = options;
  const isAr = language !== 'en';
  const dir = isAr ? 'rtl' : 'ltr';
  const align = isAr ? 'right' : 'left';
  const dateStr = new Date().toISOString().slice(0, 10);

  const bodyRows = rows
    .map((row, idx) => {
      const bg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
      const ev = row.evaluation;
      const criteriaSummary = ev
        ? Object.values(ev.criteriaScores || {})
            .map(c => `${c.criterionNameAr}: ${Math.round(c.score)}%`)
            .join(' • ')
        : isAr
        ? 'لم يتم التقييم بعد'
        : 'Not evaluated yet';

      const scoreBadge = ev
        ? `<span style="font-weight:900;color:${ev.totalScore >= 85 ? '#047857' : ev.totalScore >= 70 ? '#173B5E' : '#be123c'};">${ev.totalScore}%</span>`
        : '—';

      return `
        <tr style="background:${bg};">
          <td style="padding:7px;border:1px solid #e2e8f0;text-align:center;font-weight:700;">${idx + 1}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;font-weight:700;color:#334155;">${escapeHtml(row.employee.employeeCode)}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;font-weight:800;color:#173B5E;">${escapeHtml(
            row.employee.fullNameArabic || row.employee.fullName
          )}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;">${escapeHtml(
            getCategoryTitle(row.employee.department, isAr ? 'ar' : 'en')
          )}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;">${escapeHtml(row.employee.jobTitle || '—')}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;font-size:9.5px;color:#334155;line-height:1.5;">${escapeHtml(criteriaSummary)}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;text-align:center;">${scoreBadge}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;text-align:center;font-weight:700;">${escapeHtml(
            ev ? ev.gradeAr : '—'
          )}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;font-size:9.5px;">${escapeHtml(ev?.notes || '—')}</td>
        </tr>
      `;
    })
    .join('');

  const html = `
    <div dir="${dir}" style="padding:16px 20px;background:#ffffff;color:#0f172a;text-align:${align};">
      <div style="background:#173B5E;color:#ffffff;border-radius:12px;padding:14px 18px;border-bottom:4px solid #8CCCF0;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;">
        <div style="display:flex;align-items:center;gap:12px;">
          ${renderPdfBrandLogo(30)}
          <div>
            <div style="font-size:15px;font-weight:800;">
              ${isAr ? `تقرير تقييم الأداء الشهري للموظفين — ${monthLabel}` : `Monthly Performance Evaluation Report — ${monthLabel}`}
            </div>
            <div style="font-size:11px;color:#bae6fd;margin-top:2px;">
              ${isAr ? 'شركة الماسة للمقاولات العامة' : 'ALMASA Contracting Co.'}
              ${departmentLabel ? ` • ${escapeHtml(departmentLabel)}` : ''}
            </div>
          </div>
        </div>
        <div style="text-align:${isAr ? 'left' : 'right'};font-size:10.5px;">
          <div style="background:rgba(255,255,255,0.14);padding:4px 10px;border-radius:8px;font-weight:800;color:#8CCCF0;margin-bottom:3px;">
            ${isAr ? `المتوسط العام: ${averageScore}% (${evaluatedCount}/${rows.length})` : `Avg Score: ${averageScore}% (${evaluatedCount}/${rows.length})`}
          </div>
          <div style="color:#cbd5e1;">${escapeHtml(dateStr)}</div>
        </div>
      </div>

      <table style="width:100%;border-collapse:collapse;font-size:10px;">
        <thead>
          <tr style="background:#173B5E;color:#ffffff;">
            <th style="padding:7px;border:1px solid #234c73;text-align:center;">#</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:${align};">${isAr ? 'الكود' : 'Code'}</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:${align};">${isAr ? 'اسم الموظف' : 'Employee'}</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:${align};">${isAr ? 'القسم' : 'Department'}</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:${align};">${isAr ? 'المسمى الوظيفي' : 'Title'}</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:${align};">${isAr ? 'تفاصيل البنود' : 'Criteria Breakdown'}</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:center;">${isAr ? 'الدرجة' : 'Score'}</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:center;">${isAr ? 'التقدير' : 'Grade'}</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:${align};">${isAr ? 'ملاحظات' : 'Notes'}</th>
          </tr>
        </thead>
        <tbody>${bodyRows}</tbody>
      </table>
    </div>
  `;

  const filename = isAr
    ? `تقرير_تقييم_الاداء_الشهري_${monthKey}.pdf`
    : `ALMASA_Monthly_Evaluation_${monthKey}.pdf`;

  await renderHtmlToPdf(html, filename, 'landscape');
  return { success: true, filename };
}

/**
 * Exports Annual / Quarterly Employee Performance Rollup to a clean A4 Landscape PDF.
 */
export async function downloadAnnualEvaluationsPdf(options: {
  periodLabel: string;
  departmentLabel?: string;
  rows: {
    employee: Employee;
    monthsCount: number;
    avgScore: number | null;
    bestScore: number | null;
    lowestScore: number | null;
  }[];
  language?: Language;
}) {
  const { periodLabel, departmentLabel, rows, language = 'ar' } = options;
  const isAr = language !== 'en';
  const dir = isAr ? 'rtl' : 'ltr';
  const align = isAr ? 'right' : 'left';
  const dateStr = new Date().toISOString().slice(0, 10);

  const bodyRows = rows
    .map((r, idx) => {
      const bg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
      const grade =
        r.avgScore !== null ? getInterviewerRatingGradeAr(r.avgScore) : '—';
      return `
        <tr style="background:${bg};">
          <td style="padding:7px;border:1px solid #e2e8f0;text-align:center;font-weight:700;">${idx + 1}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;font-weight:700;">${escapeHtml(r.employee.employeeCode)}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;font-weight:800;color:#173B5E;">${escapeHtml(
            r.employee.fullNameArabic || r.employee.fullName
          )}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;">${escapeHtml(
            getCategoryTitle(r.employee.department, isAr ? 'ar' : 'en')
          )}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;">${escapeHtml(r.employee.jobTitle || '—')}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;text-align:center;">${r.monthsCount}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;text-align:center;font-weight:900;color:#173B5E;">${
            r.avgScore !== null ? `${r.avgScore}%` : '—'
          }</td>
          <td style="padding:7px;border:1px solid #e2e8f0;text-align:center;color:#047857;font-weight:700;">${
            r.bestScore !== null ? `${r.bestScore}%` : '—'
          }</td>
          <td style="padding:7px;border:1px solid #e2e8f0;text-align:center;color:#be123c;font-weight:700;">${
            r.lowestScore !== null ? `${r.lowestScore}%` : '—'
          }</td>
          <td style="padding:7px;border:1px solid #e2e8f0;text-align:center;font-weight:700;">${escapeHtml(grade)}</td>
        </tr>
      `;
    })
    .join('');

  const html = `
    <div dir="${dir}" style="padding:16px 20px;background:#ffffff;color:#0f172a;text-align:${align};">
      <div style="background:#173B5E;color:#ffffff;border-radius:12px;padding:14px 18px;border-bottom:4px solid #8CCCF0;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;">
        <div style="display:flex;align-items:center;gap:12px;">
          ${renderPdfBrandLogo(30)}
          <div>
            <div style="font-size:15px;font-weight:800;">
              ${isAr ? `التقرير التراكمي لتقييم الأداء — ${periodLabel}` : `Performance Rollup Report — ${periodLabel}`}
            </div>
            <div style="font-size:11px;color:#bae6fd;margin-top:2px;">
              ${isAr ? 'شركة الماسة للمقاولات العامة' : 'ALMASA Contracting Co.'}
              ${departmentLabel ? ` • ${escapeHtml(departmentLabel)}` : ''}
            </div>
          </div>
        </div>
        <div style="text-align:${isAr ? 'left' : 'right'};font-size:10.5px;color:#cbd5e1;">${escapeHtml(dateStr)}</div>
      </div>

      <table style="width:100%;border-collapse:collapse;font-size:10px;">
        <thead>
          <tr style="background:#173B5E;color:#ffffff;">
            <th style="padding:7px;border:1px solid #234c73;text-align:center;">#</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:${align};">${isAr ? 'الكود' : 'Code'}</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:${align};">${isAr ? 'الموظف' : 'Employee'}</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:${align};">${isAr ? 'القسم' : 'Department'}</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:${align};">${isAr ? 'المسمى' : 'Title'}</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:center;">${isAr ? 'أشهر مُقيّمة' : 'Months'}</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:center;">${isAr ? 'المتوسط' : 'Average'}</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:center;">${isAr ? 'الأعلى' : 'Best'}</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:center;">${isAr ? 'الأدنى' : 'Lowest'}</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:center;">${isAr ? 'التقدير' : 'Grade'}</th>
          </tr>
        </thead>
        <tbody>${bodyRows}</tbody>
      </table>
    </div>
  `;

  const filename = isAr
    ? `التقرير_السنوي_لتقييم_الاداء_${dateStr}.pdf`
    : `ALMASA_Annual_Evaluations_${dateStr}.pdf`;

  await renderHtmlToPdf(html, filename, 'landscape');
  return { success: true, filename };
}

/**
 * Exports Employee Registry Directory (سجل الموظفين) to a clean A4 Landscape PDF.
 */
export async function downloadEmployeesDirectoryPdf(
  employees: Employee[],
  departmentLabel?: string,
  language: Language = 'ar'
) {
  const isAr = language !== 'en';
  const dir = isAr ? 'rtl' : 'ltr';
  const align = isAr ? 'right' : 'left';
  const dateStr = new Date().toISOString().slice(0, 10);

  const statusAr: Record<string, string> = {
    active: 'على رأس العمل',
    on_leave: 'في إجازة',
    suspended: 'موقوف مؤقتاً',
    terminated: 'منتهي الخدمة',
  };

  const bodyRows = employees
    .map((emp, idx) => {
      const bg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
      return `
        <tr style="background:${bg};">
          <td style="padding:7px;border:1px solid #e2e8f0;text-align:center;font-weight:700;">${idx + 1}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;font-weight:800;color:#173B5E;">${escapeHtml(emp.employeeCode)}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;font-weight:800;">${escapeHtml(
            emp.fullNameArabic || emp.fullName
          )}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;">${escapeHtml(
            getCategoryTitle(emp.department, isAr ? 'ar' : 'en')
          )}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;">${escapeHtml(emp.jobTitle || '—')}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;">${escapeHtml(emp.projectSite || '—')}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;">${escapeHtml(emp.hireDate || '—')}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;">${escapeHtml(emp.phone || emp.email || '—')}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;text-align:center;font-weight:700;">${escapeHtml(
            isAr ? statusAr[emp.status] || emp.status : emp.status
          )}</td>
        </tr>
      `;
    })
    .join('');

  const html = `
    <div dir="${dir}" style="padding:16px 20px;background:#ffffff;color:#0f172a;text-align:${align};">
      <div style="background:#173B5E;color:#ffffff;border-radius:12px;padding:14px 18px;border-bottom:4px solid #8CCCF0;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;">
        <div style="display:flex;align-items:center;gap:12px;">
          ${renderPdfBrandLogo(30)}
          <div>
            <div style="font-size:15px;font-weight:800;">
              ${isAr ? 'سجل الموظفين وكشوف البصمة المعتمد' : 'ALMASA Employee Registry Directory'}
            </div>
            <div style="font-size:11px;color:#bae6fd;margin-top:2px;">
              ${isAr ? 'شركة الماسة للمقاولات العامة — شؤون الموظفين' : 'ALMASA Contracting Co. — HR Directory'}
              ${departmentLabel ? ` • ${escapeHtml(departmentLabel)}` : ''}
            </div>
          </div>
        </div>
        <div style="text-align:${isAr ? 'left' : 'right'};font-size:10.5px;">
          <div style="background:rgba(255,255,255,0.14);padding:4px 10px;border-radius:8px;font-weight:800;color:#8CCCF0;margin-bottom:3px;">
            ${isAr ? `إجمالي الموظفين: ${employees.length}` : `Total Employees: ${employees.length}`}
          </div>
          <div style="color:#cbd5e1;">${escapeHtml(dateStr)}</div>
        </div>
      </div>

      <table style="width:100%;border-collapse:collapse;font-size:10px;">
        <thead>
          <tr style="background:#173B5E;color:#ffffff;">
            <th style="padding:7px;border:1px solid #234c73;text-align:center;">#</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:${align};">${isAr ? 'كود البصمة' : 'Code'}</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:${align};">${isAr ? 'اسم الموظف' : 'Name'}</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:${align};">${isAr ? 'القسم' : 'Department'}</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:${align};">${isAr ? 'المسمى الوظيفي' : 'Job Title'}</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:${align};">${isAr ? 'المشروع / الموقع' : 'Project Site'}</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:${align};">${isAr ? 'تاريخ التعيين' : 'Hire Date'}</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:${align};">${isAr ? 'التواصل' : 'Contact'}</th>
            <th style="padding:7px;border:1px solid #234c73;text-align:center;">${isAr ? 'الحالة' : 'Status'}</th>
          </tr>
        </thead>
        <tbody>${bodyRows}</tbody>
      </table>
    </div>
  `;

  const filename = isAr
    ? `سجل_الموظفين_الماسة_${dateStr}.pdf`
    : `ALMASA_Employees_Directory_${dateStr}.pdf`;

  await renderHtmlToPdf(html, filename, 'landscape');
  return { success: true, filename };
}

/**
 * Exports a comprehensive Executive Interview Questions Analysis PDF (تحليل أسئلة المقابلة)
 * including KPI scorecards, category-by-category performance bars, strengths & red flags
 * extracted from rated answers, detailed question-by-question evaluation table, and sign-off.
 */
export async function downloadInterviewAnalysisPdf(
  candidate: Candidate,
  guide: InterviewQuestionsGuide,
  outputLanguage?: Language
) {
  const isAr = (outputLanguage || guide.language) !== 'en';
  const dir = isAr ? 'rtl' : 'ltr';
  const align = isAr ? 'right' : 'left';
  const dateStr = new Date().toISOString().slice(0, 10);

  const questions = guide.questions || [];
  const totalCount = questions.length;
  const strongList = questions.filter(q => q.answerRating === 'strong');
  const acceptableList = questions.filter(q => q.answerRating === 'acceptable');
  const weakList = questions.filter(q => q.answerRating === 'weak');
  const ratedList = [...strongList, ...acceptableList, ...weakList];
  const pendingCount = totalCount - ratedList.length;

  const scoreForRating = (r?: string) =>
    r === 'strong' ? 95 : r === 'acceptable' ? 72 : r === 'weak' ? 38 : null;

  const computedScore =
    ratedList.length > 0
      ? Math.round(
          ratedList.reduce((sum, q) => sum + (scoreForRating(q.answerRating) || 0), 0) /
            ratedList.length
        )
      : null;

  const officialRating =
    typeof candidate.interviewerRating === 'number' ? candidate.interviewerRating : null;
  const headlineScore = officialRating ?? computedScore;

  const headlineGrade =
    headlineScore !== null
      ? isAr
        ? getInterviewerRatingGradeAr(headlineScore)
        : headlineScore >= 85
        ? 'Excellent'
        : headlineScore >= 75
        ? 'Very Good'
        : headlineScore >= 65
        ? 'Good'
        : 'Needs Review'
      : isAr
      ? 'قيد التقييم'
      : 'Pending Evaluation';

  const recommendationText = candidate.interviewerRecommendation
    ? isAr
      ? getInterviewerRecommendationAr(candidate.interviewerRecommendation)
      : candidate.interviewerRecommendation.replace(/_/g, ' ')
    : headlineScore !== null
    ? headlineScore >= 85
      ? isAr
        ? 'موصى به بشدة للتعيين'
        : 'Strongly Recommended'
      : headlineScore >= 70
      ? isAr
        ? 'موصى به للتعيين'
        : 'Recommended'
      : headlineScore >= 55
      ? isAr
        ? 'احتياطي / يحتاج مراجعة إضافية'
        : 'Hold / Further Review'
      : isAr
      ? 'غير مناسب للوظيفة'
      : 'Not Recommended'
    : isAr
    ? 'لم يتم اتخاذ قرار نهائي بعد'
    : 'Decision Pending';

  const displayName = isAr ? formatArabicCandidateName(candidate) : candidate.fullName;
  const displayRole = isAr
    ? formatArabicAppliedJobTitle(guide.targetRoleTitle || candidate.appliedJobTitle || candidate.currentJobTitle)
    : guide.targetRoleTitle || candidate.appliedJobTitle || candidate.currentJobTitle || 'Applicant';
  const displayDept = getCategoryTitle(detectCandidateCategory(candidate), isAr ? 'ar' : 'en');
  const displayExp = isAr
    ? formatArabicTotalExperience(candidate)
    : candidate.totalExperienceYears !== null
    ? `${candidate.totalExperienceYears} Years`
    : 'N/A';

  const categoryMeta: Record<
    InterviewQuestionCategory,
    { ar: string; en: string; barColor: string; badgeBg: string; badgeColor: string }
  > = {
    projects: {
      ar: 'مناقشة المشاريع والخبرات العملية',
      en: 'CV Projects Deep-Dive',
      barColor: '#2563eb',
      badgeBg: '#eff6ff',
      badgeColor: '#1e40af',
    },
    technical: {
      ar: 'المهارات الفنية والبرامج التخصصية',
      en: 'Technical & Software Mastery',
      barColor: '#0d9488',
      badgeBg: '#f0fdfa',
      badgeColor: '#0f766e',
    },
    gaps: {
      ar: 'استيضاح الفجوات والبيانات',
      en: 'CV Gaps & Clarifications',
      barColor: '#d97706',
      badgeBg: '#fffbeb',
      badgeColor: '#b45309',
    },
    behavioral: {
      ar: 'الأسئلة السلوكية والقيادية',
      en: 'Behavioral & Leadership',
      barColor: '#7c3aed',
      badgeBg: '#f5f3ff',
      badgeColor: '#6d28d9',
    },
  };

  const categoryOrder: InterviewQuestionCategory[] = ['projects', 'technical', 'gaps', 'behavioral'];

  const categoryRowsHtml = categoryOrder
    .map(cat => {
      const items = questions.filter(q => q.category === cat);
      if (items.length === 0) return '';
      const meta = categoryMeta[cat];
      const cStrong = items.filter(q => q.answerRating === 'strong').length;
      const cAcc = items.filter(q => q.answerRating === 'acceptable').length;
      const cWeak = items.filter(q => q.answerRating === 'weak').length;
      const cRated = cStrong + cAcc + cWeak;
      const cScore =
        cRated > 0
          ? Math.round((cStrong * 95 + cAcc * 72 + cWeak * 38) / cRated)
          : null;
      const verdict =
        cScore === null
          ? isAr
            ? 'لم يُقيَّم'
            : 'Pending'
          : cScore >= 85
          ? isAr
            ? 'أداء ممتاز'
            : 'Strong'
          : cScore >= 68
          ? isAr
            ? 'أداء جيد'
            : 'Acceptable'
          : isAr
          ? 'نقطة ضعف'
          : 'Needs Review';

      return `
        <tr>
          <td style="padding:7px 9px;border:1px solid #e2e8f0;font-weight:800;color:${meta.badgeColor};background:${meta.badgeBg};">
            ${escapeHtml(isAr ? meta.ar : meta.en)}
          </td>
          <td style="padding:7px;border:1px solid #e2e8f0;text-align:center;font-weight:700;">${items.length}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;text-align:center;color:#047857;font-weight:800;">${cStrong}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;text-align:center;color:#b45309;font-weight:800;">${cAcc}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;text-align:center;color:#be123c;font-weight:800;">${cWeak}</td>
          <td style="padding:7px 10px;border:1px solid #e2e8f0;min-width:130px;">
            <div style="display:flex;align-items:center;gap:8px;">
              <div style="flex:1;height:8px;background:#e2e8f0;border-radius:999px;overflow:hidden;">
                <div style="height:100%;width:${cScore ?? 0}%;background:${meta.barColor};border-radius:999px;"></div>
              </div>
              <span style="font-weight:900;color:#173B5E;min-width:34px;text-align:center;">${
                cScore !== null ? `${cScore}%` : '—'
              }</span>
            </div>
          </td>
          <td style="padding:7px;border:1px solid #e2e8f0;text-align:center;font-weight:700;color:#334155;">${escapeHtml(
            verdict
          )}</td>
        </tr>
      `;
    })
    .join('');

  const ratingBadgeHtml = (r?: string) => {
    if (r === 'strong') {
      return `<span style="padding:2px 8px;border-radius:6px;background:#d1fae5;color:#047857;font-weight:800;font-size:9.5px;">${
        isAr ? 'قوية (95%)' : 'Strong (95%)'
      }</span>`;
    }
    if (r === 'acceptable') {
      return `<span style="padding:2px 8px;border-radius:6px;background:#fef3c7;color:#b45309;font-weight:800;font-size:9.5px;">${
        isAr ? 'مقبولة (72%)' : 'Fair (72%)'
      }</span>`;
    }
    if (r === 'weak') {
      return `<span style="padding:2px 8px;border-radius:6px;background:#ffe4e6;color:#be123c;font-weight:800;font-size:9.5px;">${
        isAr ? 'ضعيفة (38%)' : 'Weak (38%)'
      }</span>`;
    }
    return `<span style="padding:2px 8px;border-radius:6px;background:#f1f5f9;color:#64748b;font-weight:700;font-size:9.5px;">${
      isAr ? 'لم يُقيَّم' : 'Pending'
    }</span>`;
  };

  const detailRowsHtml = questions
    .map((q, idx) => {
      const bg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
      const meta = categoryMeta[q.category] || categoryMeta.technical;
      return `
        <tr style="background:${bg};page-break-inside:avoid;">
          <td style="padding:7px;border:1px solid #e2e8f0;text-align:center;font-weight:800;color:#173B5E;">${idx + 1}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;font-size:9.5px;font-weight:700;color:${meta.badgeColor};">${escapeHtml(
            isAr ? meta.ar : meta.en
          )}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;line-height:1.5;">
            <div style="font-weight:800;color:#0f172a;margin-bottom:3px;">${escapeHtml(q.question)}</div>
            ${
              q.cvAnchor
                ? `<div style="font-size:9px;color:#475569;"><strong>${isAr ? 'مرجع CV:' : 'CV:'}</strong> ${escapeHtml(
                    q.cvAnchor
                  )}</div>`
                : ''
            }
          </td>
          <td style="padding:7px;border:1px solid #e2e8f0;text-align:center;white-space:nowrap;">${ratingBadgeHtml(
            q.answerRating
          )}</td>
          <td style="padding:7px;border:1px solid #e2e8f0;font-size:9.5px;color:#334155;line-height:1.5;">${escapeHtml(
            q.interviewerNote && q.interviewerNote.trim() ? q.interviewerNote : q.whatToLookFor || '—'
          )}</td>
        </tr>
      `;
    })
    .join('');

  const html = `
    <div dir="${dir}" style="padding:18px 22px;background:#ffffff;color:#0f172a;text-align:${align};">
      <!-- Corporate Header -->
      <div style="background:#173B5E;color:#ffffff;border-radius:14px;padding:15px 20px;border-bottom:4px solid #8CCCF0;margin-bottom:13px;display:flex;justify-content:space-between;align-items:center;">
        <div style="display:flex;align-items:center;gap:12px;">
          ${renderPdfBrandLogo(32)}
          <div>
            <div style="font-size:16px;font-weight:800;">
              ${isAr ? 'تقرير تحليل نتائج أسئلة المقابلة الشخصية' : 'Executive Interview Questions Analysis Report'}
            </div>
            <div style="font-size:11px;color:#bae6fd;margin-top:2px;">
              ${isAr ? 'شركة الماسة للمقاولات العامة — تحليل تفصيلي لأداء المرشح في المقابلة' : 'ALMASA Contracting Co. — Structured Interview Performance Analytics'}
            </div>
          </div>
        </div>
        <div style="text-align:${isAr ? 'left' : 'right'};">
          <div style="background:rgba(255,255,255,0.16);padding:4px 12px;border-radius:9px;font-weight:900;color:#8CCCF0;font-size:15px;">
            ${headlineScore !== null ? `${headlineScore}% — ${escapeHtml(headlineGrade)}` : escapeHtml(headlineGrade)}
          </div>
          <div style="color:#cbd5e1;font-size:10px;margin-top:3px;">${escapeHtml(dateStr)}</div>
        </div>
      </div>

      <!-- Candidate & Interview Metadata -->
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:11px;padding:10px 14px;margin-bottom:12px;font-size:10.5px;">
        <div>
          <div style="color:#64748b;font-size:9.5px;font-weight:700;">${isAr ? 'اسم المرشح' : 'Candidate'}</div>
          <div style="font-weight:800;color:#173B5E;margin-top:2px;">${escapeHtml(displayName)}</div>
        </div>
        <div>
          <div style="color:#64748b;font-size:9.5px;font-weight:700;">${isAr ? 'الوظيفة / القسم' : 'Role / Dept'}</div>
          <div style="font-weight:700;color:#0f172a;margin-top:2px;">${escapeHtml(displayRole)} • ${escapeHtml(displayDept)}</div>
        </div>
        <div>
          <div style="color:#64748b;font-size:9.5px;font-weight:700;">${isAr ? 'سنوات الخبرة' : 'Experience'}</div>
          <div style="font-weight:700;color:#0f172a;margin-top:2px;">${escapeHtml(displayExp)}</div>
        </div>
        <div>
          <div style="color:#64748b;font-size:9.5px;font-weight:700;">${isAr ? 'القائم بالمقابلة / التوصية' : 'Interviewer / Verdict'}</div>
          <div style="font-weight:800;color:#047857;margin-top:2px;">${escapeHtml(recommendationText)}</div>
        </div>
      </div>

      <!-- KPI Scorecards Row -->
      <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-bottom:13px;">
        <div style="border:1px solid #cbd5e1;border-radius:10px;padding:9px;background:#f8fafc;text-align:center;">
          <div style="font-size:9.5px;color:#64748b;font-weight:700;">${isAr ? 'إجمالي الأسئلة' : 'Total Questions'}</div>
          <div style="font-size:17px;font-weight:900;color:#173B5E;margin-top:2px;">${totalCount}</div>
          <div style="font-size:9px;color:#64748b;">${isAr ? `مُقيَّم: ${ratedList.length}` : `Rated: ${ratedList.length}`}</div>
        </div>
        <div style="border:1px solid #a7f3d0;border-radius:10px;padding:9px;background:#ecfdf5;text-align:center;">
          <div style="font-size:9.5px;color:#065f46;font-weight:700;">${isAr ? 'إجابات قوية' : 'Strong'}</div>
          <div style="font-size:17px;font-weight:900;color:#047857;margin-top:2px;">${strongList.length}</div>
          <div style="font-size:9px;color:#047857;">${totalCount > 0 ? Math.round((strongList.length / totalCount) * 100) : 0}%</div>
        </div>
        <div style="border:1px solid #fde68a;border-radius:10px;padding:9px;background:#fffbeb;text-align:center;">
          <div style="font-size:9.5px;color:#92400e;font-weight:700;">${isAr ? 'إجابات مقبولة' : 'Acceptable'}</div>
          <div style="font-size:17px;font-weight:900;color:#b45309;margin-top:2px;">${acceptableList.length}</div>
          <div style="font-size:9px;color:#b45309;">${totalCount > 0 ? Math.round((acceptableList.length / totalCount) * 100) : 0}%</div>
        </div>
        <div style="border:1px solid #fecdd3;border-radius:10px;padding:9px;background:#fff1f2;text-align:center;">
          <div style="font-size:9.5px;color:#9f1239;font-weight:700;">${isAr ? 'إجابات ضعيفة' : 'Weak'}</div>
          <div style="font-size:17px;font-weight:900;color:#be123c;margin-top:2px;">${weakList.length}</div>
          <div style="font-size:9px;color:#be123c;">${totalCount > 0 ? Math.round((weakList.length / totalCount) * 100) : 0}%</div>
        </div>
        <div style="border:1px solid #bae6fd;border-radius:10px;padding:9px;background:#f0f9ff;text-align:center;">
          <div style="font-size:9.5px;color:#0369a1;font-weight:700;">${isAr ? 'متوسط الأسئلة' : 'Avg Score'}</div>
          <div style="font-size:17px;font-weight:900;color:#173B5E;margin-top:2px;">${
            computedScore !== null ? `${computedScore}%` : '—'
          }</div>
          <div style="font-size:9px;color:#0369a1;">${isAr ? `متبقي: ${pendingCount}` : `Pending: ${pendingCount}`}</div>
        </div>
      </div>

      <!-- Category Performance Matrix -->
      <div style="margin-bottom:13px;">
        <div style="font-size:12px;font-weight:800;color:#173B5E;margin-bottom:6px;">
          ${isAr ? 'أولاً: تحليل الأداء حسب محاور المقابلة الأربعة' : '1. Performance Breakdown by Interview Dimension'}
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:10px;">
          <thead>
            <tr style="background:#173B5E;color:#ffffff;">
              <th style="padding:7px 9px;border:1px solid #234c73;text-align:${align};">${isAr ? 'المحور' : 'Dimension'}</th>
              <th style="padding:7px;border:1px solid #234c73;text-align:center;">${isAr ? 'الأسئلة' : 'Total'}</th>
              <th style="padding:7px;border:1px solid #234c73;text-align:center;">${isAr ? 'قوية' : 'Strong'}</th>
              <th style="padding:7px;border:1px solid #234c73;text-align:center;">${isAr ? 'مقبولة' : 'Fair'}</th>
              <th style="padding:7px;border:1px solid #234c73;text-align:center;">${isAr ? 'ضعيفة' : 'Weak'}</th>
              <th style="padding:7px;border:1px solid #234c73;text-align:center;">${isAr ? 'مؤشر الإجادة' : 'Score Bar'}</th>
              <th style="padding:7px;border:1px solid #234c73;text-align:center;">${isAr ? 'الحكم' : 'Verdict'}</th>
            </tr>
          </thead>
          <tbody>${categoryRowsHtml}</tbody>
        </table>
      </div>

      <!-- Strengths vs Red Flags Summary -->
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:13px;page-break-inside:avoid;">
        <div style="border:1px solid #a7f3d0;background:#ecfdf5;border-radius:10px;padding:10px 12px;">
          <div style="font-size:11.5px;font-weight:800;color:#065f46;margin-bottom:5px;">
            ${isAr ? '✓ أبرز نقاط القوة المُثبتة في المقابلة' : '✓ Verified Strengths Demonstrated'}
          </div>
          ${
            strongList.length > 0
              ? strongList
                  .slice(0, 5)
                  .map(
                    q =>
                      `<div style="font-size:10px;color:#1e293b;margin-bottom:4px;line-height:1.5;">• <strong>${escapeHtml(
                        q.cvAnchor || (isAr ? categoryMeta[q.category].ar : categoryMeta[q.category].en)
                      )}:</strong> ${escapeHtml(q.interviewerNote?.trim() || q.question)}</div>`
                  )
                  .join('')
              : `<div style="font-size:10px;color:#64748b;">${
                  isAr ? 'لم يتم تسجيل إجابات بتقييم «قوية» بعد.' : 'No Strong-rated answers recorded yet.'
                }</div>`
          }
        </div>

        <div style="border:1px solid #fecdd3;background:#fff1f2;border-radius:10px;padding:10px 12px;">
          <div style="font-size:11.5px;font-weight:800;color:#9f1239;margin-bottom:5px;">
            ${isAr ? '⚠ نقاط الضعف والملاحظات الجوهرية' : '⚠ Weaknesses & Areas of Concern'}
          </div>
          ${
            weakList.length > 0
              ? weakList
                  .slice(0, 5)
                  .map(
                    q =>
                      `<div style="font-size:10px;color:#1e293b;margin-bottom:4px;line-height:1.5;">• <strong>${escapeHtml(
                        q.cvAnchor || (isAr ? categoryMeta[q.category].ar : categoryMeta[q.category].en)
                      )}:</strong> ${escapeHtml(q.interviewerNote?.trim() || q.question)}</div>`
                  )
                  .join('')
              : `<div style="font-size:10px;color:#64748b;">${
                  isAr ? 'لا توجد نقاط ضعف حرجة مسجلة حتى الآن.' : 'No critical weaknesses recorded.'
                }</div>`
          }
        </div>
      </div>

      <!-- Detailed Question-by-Question Analysis Table -->
      <div style="margin-bottom:13px;">
        <div style="font-size:12px;font-weight:800;color:#173B5E;margin-bottom:6px;">
          ${isAr ? 'ثانياً: جدول التحليل التفصيلي لأسئلة وإجابات المقابلة' : '2. Question-by-Question Evaluation Matrix'}
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:9.8px;">
          <thead>
            <tr style="background:#173B5E;color:#ffffff;">
              <th style="padding:7px;border:1px solid #234c73;text-align:center;width:28px;">#</th>
              <th style="padding:7px;border:1px solid #234c73;text-align:${align};width:130px;">${isAr ? 'المحور' : 'Category'}</th>
              <th style="padding:7px;border:1px solid #234c73;text-align:${align};">${isAr ? 'السؤال ومرجع السيرة الذاتية' : 'Question & CV Anchor'}</th>
              <th style="padding:7px;border:1px solid #234c73;text-align:center;width:95px;">${isAr ? 'التقييم' : 'Rating'}</th>
              <th style="padding:7px;border:1px solid #234c73;text-align:${align};width:185px;">${isAr ? 'ملاحظات المُحاور / المؤشر' : 'Notes / Indicator'}</th>
            </tr>
          </thead>
          <tbody>${detailRowsHtml}</tbody>
        </table>
      </div>

      <!-- Final Feedback & Sign-Off -->
      <div style="border:1px solid #cbd5e1;border-radius:11px;padding:11px 14px;background:#f8fafc;page-break-inside:avoid;">
        <div style="font-size:11.5px;font-weight:800;color:#173B5E;margin-bottom:5px;">
          ${isAr ? 'الخلاصة والتوصية النهائية للجنة المقابلة' : 'Final Summary & Committee Sign-Off'}
        </div>
        ${
          candidate.interviewFeedback
            ? `<div style="font-size:10.5px;color:#334155;margin-bottom:8px;line-height:1.6;"><strong>${
                isAr ? 'رأي القائم بالمقابلة:' : 'Interviewer Feedback:'
              }</strong> ${escapeHtml(candidate.interviewFeedback)}</div>`
            : ''
        }
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;padding-top:7px;border-top:1px solid #e2e8f0;font-size:10px;color:#475569;">
          <div><strong>${isAr ? 'القائم بالمقابلة:' : 'Interviewer:'}</strong> ${escapeHtml(
            candidate.interviewerName || '____________________'
          )}</div>
          <div><strong>${isAr ? 'التقييم النهائي:' : 'Final Rating:'}</strong> ${
            headlineScore !== null ? `${headlineScore}% (${escapeHtml(headlineGrade)})` : '________'
          }</div>
          <div><strong>${isAr ? 'توقيع الاعتماد:' : 'Approval Signature:'}</strong> ____________________</div>
        </div>
      </div>
    </div>
  `;

  const safeName = (displayName || 'candidate').replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 40);
  const filename = isAr
    ? `تحليل_اسئلة_المقابلة_${safeName}_${dateStr}.pdf`
    : `ALMASA_Interview_Analysis_${safeName}_${dateStr}.pdf`;

  await renderHtmlToPdf(html, filename, 'portrait');
  return { success: true, filename };
}
