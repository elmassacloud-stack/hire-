import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useRecruitment } from '../../context/RecruitmentContext';
import { useAuth } from '../../context/AuthContext';
import {
  FileSpreadsheet,
  Download,
  CheckSquare,
  Square,
  CheckCircle2,
  FileCheck,
  Sparkles,
  Layers,
  FileDown,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { downloadCandidatesExcel } from '../../services/excelService';
import { downloadCandidatesListPdf } from '../../services/pdfService';
import { AdminBackupPanel } from '../common/AdminBackupModal';

export const ExportView: React.FC = () => {
  const { t, language } = useLanguage();
  const { filteredCandidates, candidates, selectedCandidateIds } = useRecruitment();
  const { canExportExcel, isAdmin } = useAuth();

  const [exportScope, setExportScope] = useState<'filtered' | 'selected'>('filtered');
  const [includeSummary, setIncludeSummary] = useState<boolean>(true);
  const [exportLanguage, setExportLanguage] = useState<'ar' | 'en'>('ar'); // Default to Arabic as requested
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);
  const [exportSuccessInfo, setExportSuccessInfo] = useState<{ count: number; format: 'excel' | 'pdf' } | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const allColumnKeys = Object.keys(t.exports.columns);
  const [selectedColumns, setSelectedColumns] = useState<string[]>(allColumnKeys);

  const executiveReportKeys = [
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

  const toggleColumn = (key: string) => {
    setSelectedColumns(prev =>
      prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
    );
  };

  const selectAll = () => setSelectedColumns(allColumnKeys);
  const deselectAll = () => setSelectedColumns([]);
  const selectExecutivePreset = () => setSelectedColumns(executiveReportKeys);

  const getTargetCandidates = () => {
    return exportScope === 'selected'
      ? candidates.filter(c => selectedCandidateIds.includes(c.id))
      : filteredCandidates;
  };

  const handleExport = () => {
    setExportError(null);
    if (!canExportExcel) {
      setExportError(t.auth.unauthorized);
      return;
    }

    if (selectedColumns.length === 0) {
      setExportError(language === 'ar' ? 'يرجى تحديد عمود واحد على الأقل للتصدير.' : 'Please select at least one column for export.');
      return;
    }

    setIsExporting(true);

    try {
      const targetCandidates = getTargetCandidates();

      if (targetCandidates.length === 0) {
        setExportError(language === 'ar' ? 'لا يوجد مرشحون ضمن النطاق المحدد للتصدير.' : 'No candidates found in the chosen export scope.');
        setIsExporting(false);
        return;
      }

      const result = downloadCandidatesExcel({
        candidates: targetCandidates,
        selectedColumnKeys: selectedColumns,
        includeVacancySummarySheet: includeSummary,
        language: exportLanguage,
      });

      setExportSuccessInfo({ count: result.count, format: 'excel' });
      setTimeout(() => setExportSuccessInfo(null), 4000);
    } catch (err) {
      console.error('Failed to export XLSX:', err);
      setExportError(language === 'ar' ? 'فشل توليد ملف Excel.' : 'Failed to generate Excel file.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportPdf = async () => {
    setExportError(null);
    if (!canExportExcel) {
      setExportError(t.auth.unauthorized);
      return;
    }

    if (selectedColumns.length === 0) {
      setExportError(language === 'ar' ? 'يرجى تحديد عمود واحد على الأقل للتصدير.' : 'Please select at least one column for export.');
      return;
    }

    const targetCandidates = getTargetCandidates();
    if (targetCandidates.length === 0) {
      setExportError(language === 'ar' ? 'لا يوجد مرشحون ضمن النطاق المحدد للتصدير.' : 'No candidates found in the chosen export scope.');
      return;
    }

    setIsExportingPdf(true);
    try {
      const result = await downloadCandidatesListPdf({
        candidates: targetCandidates,
        selectedColumnKeys: selectedColumns,
        language: exportLanguage,
      });
      setExportSuccessInfo({ count: result.count, format: 'pdf' });
      setTimeout(() => setExportSuccessInfo(null), 4000);
    } catch (err) {
      console.error('Failed to export PDF:', err);
      setExportError(language === 'ar' ? 'فشل إصدار ملف PDF. يرجى المحاولة مرة أخرى.' : 'Failed to generate PDF file.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header Banner */}
      <div className="almasa-card rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-emerald-100 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/25 flex items-center justify-center font-bold shadow-xs shrink-0">
              <FileSpreadsheet className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F2942] dark:text-white tracking-tight">
                {t.exports.title}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                {t.exports.subtitle}
              </p>
            </div>
          </div>

          {/* Arabic Assurance Badge */}
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200/80 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-semibold self-start sm:self-center">
            <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>ترجمة وتنسيق كامل بالعربية (حتى لو كانت السيرة الذاتية بالإنجليزية)</span>
          </div>
        </div>
      </div>

      {exportError && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-900 dark:text-rose-200 text-xs flex items-center gap-2 animate-in fade-in">
          <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
          <p className="font-bold">{exportError}</p>
        </div>
      )}

      {exportSuccessInfo !== null && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-900 dark:text-emerald-200 text-xs flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <div>
            <p className="font-bold">{t.exports.downloadSuccess}</p>
            <p className="text-[11px] text-emerald-700 dark:text-emerald-300 mt-0.5">
              {exportSuccessInfo.format === 'pdf'
                ? `تم إصدار تقرير PDF بنجاح لعدد ${exportSuccessInfo.count} مرشح بتنسيق عربي احترافي جاهز للطباعة والمشاركة.`
                : `تم تصدير مصنف Excel بنجاح لعدد ${exportSuccessInfo.count} مرشح باللغة العربية مع دعم RTL وتنسيق الأعمدة التنفيذية.`}
            </p>
          </div>
        </div>
      )}

      {/* Configuration Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Left Column: Scope & Worksheets */}
        <div className="space-y-6">
          {/* Scope Card */}
          <div className="almasa-card rounded-2xl p-5 space-y-4">
            <h2 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              {t.exports.filterScope}
            </h2>

            <div className="space-y-2.5 text-xs">
              <label
                className={`flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                  exportScope === 'filtered'
                    ? 'border-[#0F2942] dark:border-sky-500 bg-sky-50/50 dark:bg-sky-500/10'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                <input
                  type="radio"
                  name="scope"
                  checked={exportScope === 'filtered'}
                  onChange={() => setExportScope('filtered')}
                  className="text-[#0F2942] dark:text-sky-500 accent-[#0F2942] dark:accent-sky-500"
                />
                <div>
                  <span className="font-bold text-slate-800 dark:text-slate-100 block">
                    {t.exports.allFiltered}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {filteredCandidates.length} مرشح مطابق للتصفية
                  </span>
                </div>
              </label>

              <label
                className={`flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                  exportScope === 'selected'
                    ? 'border-[#0F2942] dark:border-sky-500 bg-sky-50/50 dark:bg-sky-500/10'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                <input
                  type="radio"
                  name="scope"
                  checked={exportScope === 'selected'}
                  onChange={() => setExportScope('selected')}
                  className="text-[#0F2942] dark:text-sky-500 accent-[#0F2942] dark:accent-sky-500"
                />
                <div>
                  <span className="font-bold text-slate-800 dark:text-slate-100 block">
                    {t.exports.selectedOnly}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {selectedCandidateIds.length} مرشح محدد حالياً
                  </span>
                </div>
              </label>
            </div>
          </div>

          {/* Options Card */}
          <div className="almasa-card rounded-2xl p-5 space-y-4">
            <h2 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              إعدادات مصنف Excel
            </h2>

            <div className="space-y-3 text-xs">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeSummary}
                  onChange={e => setIncludeSummary(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-600 text-[#0F2942] dark:text-sky-500 accent-[#0F2942] dark:accent-sky-500"
                />
                <span className="text-slate-800 dark:text-slate-200 font-medium">
                  {t.exports.includeSummarySheet}
                </span>
              </label>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1.5">
                  لغة رؤوس وتنسيق التقرير
                </label>
                <select
                  value={exportLanguage}
                  onChange={e => setExportLanguage(e.target.value as any)}
                  className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-[#131F35] text-slate-800 dark:text-slate-100 text-xs font-semibold outline-none focus:border-[#0F2942] dark:focus:border-sky-400"
                >
                  <option value="ar">العربية (RTL - معتمد لشركات المقاولات)</option>
                  <option value="en">English (LTR Headers)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Download Buttons Card (Excel + PDF) */}
          <div className="bg-gradient-to-br from-[#0F2942] via-[#173B5E] to-[#254f7a] dark:from-[#0B172A] dark:via-[#112440] dark:to-[#18355E] text-white p-5 rounded-2xl shadow-md border border-white/10 space-y-3">
            <div className="flex items-center gap-2">
              <FileCheck className="w-5 h-5 text-[#8CCCF0]" />
              <span className="font-bold text-sm">إصدار التقارير التنفيذية (Excel & PDF)</span>
            </div>
            <p className="text-[11px] text-slate-200 leading-relaxed">
              تصدير فوري لملف Excel (XLSX) أو تقرير PDF عربي منسّق وجاهز للطباعة باتجاه RTL مع الأعمدة المختارة.
            </p>
            <button
              disabled={isExporting || isExportingPdf}
              onClick={handleExport}
              className="w-full py-2.5 rounded-xl bg-[#8CCCF0] hover:bg-[#a0d7f5] disabled:opacity-60 text-[#0F2942] font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-md"
            >
              <Download className="w-4 h-4" />
              <span>{isExporting ? t.exports.generating : t.exports.downloadBtn}</span>
            </button>
            <button
              disabled={isExportingPdf || isExporting}
              onClick={handleExportPdf}
              className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-md border border-rose-400/30"
            >
              {isExportingPdf ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileDown className="w-4 h-4" />
              )}
              <span>
                {isExportingPdf
                  ? language === 'ar'
                    ? 'جارٍ إصدار PDF...'
                    : 'Generating PDF...'
                  : language === 'ar'
                  ? 'إصدار وتحميل تقرير PDF'
                  : 'Download PDF Report'}
              </span>
            </button>
          </div>
        </div>

        {/* Right Column: Column Selector & Presets */}
        <div className="md:col-span-2 almasa-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 gap-3">
            <div>
              <h2 className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider tabular-nums">
                {t.exports.chooseColumns} ({selectedColumns.length} / {allColumnKeys.length})
              </h2>
            </div>
            <div className="flex items-center gap-2 text-xs flex-wrap">
              <button
                onClick={selectExecutivePreset}
                className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 font-bold hover:bg-emerald-100 dark:hover:bg-emerald-500/25 transition-colors flex items-center gap-1 tabular-nums"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>النموذج التنفيذي ({executiveReportKeys.length} عمود)</span>
              </button>
              <button
                onClick={selectAll}
                className="text-blue-600 dark:text-sky-400 font-semibold hover:underline"
              >
                {t.exports.selectAll}
              </button>
              <span className="text-slate-300 dark:text-slate-600">•</span>
              <button
                onClick={deselectAll}
                className="text-slate-500 dark:text-slate-400 font-semibold hover:underline"
              >
                {t.exports.deselectAll}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {allColumnKeys.map(key => {
              const isChecked = selectedColumns.includes(key);
              const label = (t.exports.columns as any)[key] || key;
              const isExecutive = executiveReportKeys.includes(key);

              return (
                <div
                  key={key}
                  onClick={() => toggleColumn(key)}
                  className={`p-2.5 rounded-xl border flex items-center justify-between cursor-pointer transition-colors ${
                    isChecked
                      ? 'border-blue-200 dark:border-sky-500/40 bg-blue-50/50 dark:bg-sky-500/10 text-blue-900 dark:text-sky-200 font-semibold'
                      : 'border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {isChecked ? (
                      <CheckSquare className="w-4 h-4 text-[#0F2942] dark:text-sky-400 shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
                    )}
                    <span className="truncate">{label}</span>
                  </div>
                  {isExecutive && (
                    <span className="text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-1.5 py-0.5 rounded font-normal shrink-0">
                      أساسي
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          <div className="p-3.5 bg-slate-50 dark:bg-[#0D1627] rounded-xl border border-slate-200/70 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
            <span className="font-bold text-slate-800 dark:text-slate-200">الأعمدة الأساسية المعتمدة لتحليل السير الذاتية والتقييم:</span>{' '}
            (1) م • (2) اسم المرشح • (3) الخبرة الكلية • (4) المؤهل والجامعة • (5) سنة التخرج والتقدير • (6) أحدث شركة ومسمى وظيفي • (7) أهم الكورسات والشهادات • (8) السجل الوظيفي والشركات السابقة (مع الفترات) • (9) المشاريع بفتراتها • (10) الراتب المتوقع • (11) اسم القائم بالمقابلة • (12) تقييم القائم بالمقابلة.
          </div>
        </div>
      </div>

      {/* Admin-Only Full Backup Card (Excel + JSON + R2 ZIP) */}
      {isAdmin && <AdminBackupPanel variant="card" />}
    </div>
  );
};
