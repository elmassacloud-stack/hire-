import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Globe,
  KeyRound,
  ShieldAlert,
  Sun,
  Moon,
  FileSpreadsheet,
  FolderKanban,
  ClipboardCheck,
} from 'lucide-react';
import almasaSquareLogo from '../../assets/images/almasa_square_icon_1796899592236.jpg';

export const LoginView: React.FC = () => {
  const { language, setLanguage, t, isRtl } = useLanguage();
  const {
    signInWithEmail,
    resetPassword,
    authError,
    authNotice,
    clearAuthError,
    clearAuthNotice,
  } = useAuth();

  const { isDark, toggleTheme } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const isAr = language === 'ar';
  const displayedError = localError || authError;

  const resetMessages = () => {
    setLocalError(null);
    clearAuthError();
    clearAuthNotice();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    if (!email.trim() || !email.includes('@')) {
      setLocalError(t.auth.invalidEmail);
      return;
    }

    if (!password) {
      setLocalError(isAr ? 'يرجى إدخال كلمة المرور' : 'Please enter your password');
      return;
    }

    try {
      setLoading(true);
      await signInWithEmail(email, password);
    } catch (err: any) {
      setLocalError(err?.message || t.auth.errorSignIn);
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    resetMessages();
    if (!email.trim() || !email.includes('@')) {
      setLocalError(
        isAr
          ? 'يرجى إدخال بريدك الإلكتروني المؤسسي أولاً ثم الضغط على "نسيت كلمة المرور؟"'
          : 'Please enter your registered email address first, then click Forgot Password.'
      );
      return;
    }

    try {
      setResetting(true);
      await resetPassword(email);
    } catch (err: any) {
      setLocalError(err?.message || (isAr ? 'تعذر إرسال رابط إعادة التعيين' : 'Failed to send reset link'));
    } finally {
      setResetting(false);
    }
  };

  return (
    <div
      className={`min-h-screen flex flex-col justify-between p-4 sm:p-6 lg:p-8 font-sans transition-colors duration-300 relative overflow-hidden ${
        isDark
          ? 'bg-gradient-to-br from-[#050d1a] via-[#09182d] to-[#05101f] text-slate-100'
          : 'bg-gradient-to-br from-slate-100 via-sky-50/40 to-slate-100 text-slate-900'
      }`}
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      {/* Subtle Ambient Background Glow */}
      <div
        className={`pointer-events-none absolute -top-32 end-1/4 w-96 h-96 rounded-full blur-3xl ${
          isDark ? 'bg-sky-500/10' : 'bg-sky-400/15'
        }`}
      />
      <div
        className={`pointer-events-none absolute -bottom-32 start-1/4 w-96 h-96 rounded-full blur-3xl ${
          isDark ? 'bg-blue-600/10' : 'bg-blue-400/10'
        }`}
      />

      {/* Top Navigation Bar matching ALMASA Corporate Header */}
      <div className="max-w-6xl w-full mx-auto flex items-center justify-between py-1 relative z-10">
        {/* Brand Identity */}
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl overflow-hidden bg-white shadow-lg shadow-slate-900/15 dark:shadow-black/40 ring-1 ring-slate-200/90 dark:ring-white/20 shrink-0">
            <img
              src={almasaSquareLogo}
              alt="AL MASA Construction & Design"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover select-none"
            />
          </div>

          <div>
            <span
              className={`font-extrabold text-sm sm:text-base tracking-tight block ${
                isDark ? 'text-white' : 'text-[#173B5E]'
              }`}
            >
              {isAr ? 'شركة الماسة للمقاولات' : 'ALMASA Contracting'}
            </span>
            <span
              className={`text-[11px] font-semibold block ${
                isDark ? 'text-sky-400/90' : 'text-sky-700'
              }`}
            >
              {isAr
                ? 'منظومة التوظيف الذكي — إدارة السير الذاتية (HR)'
                : 'AI Recruitment Portal — CV Management (HR)'}
            </span>
          </div>
        </div>

        {/* Theme & Language Controls */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
              isDark
                ? 'bg-[#101f36] hover:bg-[#172b4a] border-slate-700/80 text-slate-200'
                : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700 shadow-2xs'
            }`}
          >
            {isDark ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400" />
                <span>{isAr ? 'الوضع النهاري' : 'Light Mode'}</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-[#173B5E]" />
                <span>{isAr ? 'الوضع الليلي' : 'Dark Mode'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setLanguage(isAr ? 'en' : 'ar')}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
              isDark
                ? 'bg-[#101f36] hover:bg-[#172b4a] border-slate-700/80 text-slate-200'
                : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700 shadow-2xs'
            }`}
          >
            <Globe className="w-3.5 h-3.5 text-sky-400" />
            <span>{isAr ? 'English' : 'العربية'}</span>
          </button>
        </div>
      </div>

      {/* Main Two-Card Portal Layout */}
      <div className="max-w-5xl w-full mx-auto my-auto py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch relative z-10">
        {/* Info / Value Card (Right in RTL) */}
        <div
          className={`lg:col-span-5 rounded-3xl p-7 sm:p-8 border flex flex-col justify-between shadow-2xl ${
            isDark
              ? 'bg-[#0c1a2e]/95 border-slate-700/60'
              : 'bg-white border-slate-200/90'
          }`}
        >
          <div>
            {/* Top Tag */}
            <div
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold border mb-6 ${
                isDark
                  ? 'bg-[#132642] border-slate-700 text-sky-300'
                  : 'bg-sky-50 border-sky-200 text-[#173B5E]'
              }`}
            >
              <FolderKanban className="w-3.5 h-3.5 text-sky-400" />
              <span>
                {isAr
                  ? 'منظومة إدارة السير الذاتية (HR)'
                  : 'HR CV Intelligence System'}
              </span>
            </div>

            <h1
              className={`text-2xl sm:text-3xl font-black leading-snug mb-4 ${
                isDark ? 'text-white' : 'text-[#173B5E]'
              }`}
            >
              {isAr
                ? 'منظومة فرز الكفاءات والتوظيف الذكي'
                : 'Smart Talent Screening & Recruitment'}
            </h1>

            <p
              className={`text-xs sm:text-sm leading-relaxed mb-7 ${
                isDark ? 'text-slate-300' : 'text-slate-600'
              }`}
            >
              {isAr
                ? 'تحليل فوري للسير الذاتية بالذكاء الاصطناعي، تصنيف آلي حسب الأقسام الهندسية والإدارية، ومطابقة دقيقة مع الوظائف الشاغرة مع سجل حوكمة كامل وفق أعلى معايير الدقة والأمان.'
                : 'Instant AI CV parsing, automatic department classification, semantic vacancy matching, and full audit governance built to enterprise security standards.'}
            </p>

            {/* 3 Highlight Features */}
            <div className="space-y-4">
              {[
                {
                  icon: ClipboardCheck,
                  textAr: 'استخراج آلي للبيانات باللغة العربية وتصنيف الأقسام الهندسية',
                  textEn: 'Automated Arabic data extraction & engineering classification',
                },
                {
                  icon: FileSpreadsheet,
                  textAr: 'إصدار تقارير تنفيذية معتمدة (PDF / Excel) وسجل مطابقة ذكي',
                  textEn: 'Executive Arabic PDF & Excel reports with AI match scoring',
                },
                {
                  icon: ShieldCheck,
                  textAr: 'صلاحيات مخصصة لكل دور ودخول محصور بالحسابات المسجلة على Firebase فقط',
                  textEn: 'Role-based permissions restricted strictly to Firebase-registered emails',
                },
              ].map((item, idx) => (
                <div key={idx} className="flex items-center gap-3.5">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                      isDark
                        ? 'bg-[#122643] border-sky-400/20 text-sky-400'
                        : 'bg-sky-50 border-sky-200 text-[#173B5E]'
                    }`}
                  >
                    <item.icon className="w-4 h-4" />
                  </div>
                  <span
                    className={`text-xs font-medium leading-relaxed ${
                      isDark ? 'text-slate-200' : 'text-slate-700'
                    }`}
                  >
                    {isAr ? item.textAr : item.textEn}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div
            className={`pt-6 mt-8 border-t flex items-center justify-between text-[11px] font-semibold ${
              isDark ? 'border-slate-800 text-slate-400' : 'border-slate-100 text-slate-500'
            }`}
          >
            <span className="text-emerald-400 font-bold">
              {isAr ? 'دخول آمن ومصرح به فقط' : 'Authorized Access Only'}
            </span>
            <span dir="ltr" className="font-mono">
              ALMASA HR v2.5
            </span>
          </div>
        </div>

        {/* Firebase Email/Password Login Card (Left in RTL) */}
        <div
          className={`lg:col-span-7 rounded-3xl p-7 sm:p-8 border flex flex-col justify-between shadow-2xl ${
            isDark
              ? 'bg-[#0c1a2e]/95 border-slate-700/60'
              : 'bg-white border-slate-200/90'
          }`}
        >
          <div>
            {/* Card Header */}
            <div className="flex items-start justify-between gap-4 mb-6">
              <div>
                <div
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-bold border mb-2.5 ${
                    isDark
                      ? 'bg-[#132642] border-slate-700 text-slate-300'
                      : 'bg-slate-100 border-slate-200 text-[#173B5E]'
                  }`}
                >
                  <Lock className="w-3 h-3 text-sky-400" />
                  <span>
                    {isAr ? 'بوابة الدخول المصرح بها فقط' : 'Authorized Access Portal'}
                  </span>
                </div>

                <h2
                  className={`text-xl sm:text-2xl font-black ${
                    isDark ? 'text-white' : 'text-[#173B5E]'
                  }`}
                >
                  {isAr ? 'تسجيل الدخول للنظام' : 'System Sign In'}
                </h2>
                <p
                  className={`text-xs mt-1 ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  {isAr
                    ? 'سجّل الدخول باستخدام بريدك الإلكتروني المسجل على Firebase والمضاف من قِبل مدير النظام (الأدمن)'
                    : 'Sign in using your Firebase-registered email authorized by the System Admin'}
                </p>
              </div>

              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border ${
                  isDark
                    ? 'bg-[#122643] border-sky-400/25 text-sky-400'
                    : 'bg-sky-50 border-sky-200 text-[#173B5E]'
                }`}
              >
                <KeyRound className="w-5 h-5" />
              </div>
            </div>

            {/* Invite-Only Firebase Notice Box */}
            <div
              className={`mb-6 p-4 rounded-2xl border flex items-start gap-3 ${
                isDark
                  ? 'bg-[#102138] border-slate-700/70'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 border ${
                  isDark
                    ? 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                    : 'bg-amber-100 border-amber-200 text-amber-700'
                }`}
              >
                <ShieldAlert className="w-4 h-4" />
              </div>
              <div className="text-xs leading-relaxed space-y-1">
                <p className={`font-bold ${isDark ? 'text-white' : 'text-slate-800'}`}>
                  {isAr
                    ? 'الدخول مقصور على الإيميلات المسجلة على Firebase والمضافة من قِبل الأدمن'
                    : 'Restricted to Firebase-Registered & Admin-Approved Emails'}
                </p>
                <p className={isDark ? 'text-slate-400' : 'text-slate-600'}>
                  {isAr
                    ? 'تم إيقاف التسجيل العام والدخول التجريبي. فقط الإيميلات المسجلة في Firebase Authentication والمعتمدة من الأدمن يُسمح لها بالدخول، وأي بريد غير مسجل سيتم رفض دخوله تلقائياً.'
                    : 'Public registration and demo logins are disabled. Only accounts registered in Firebase Authentication and approved by the Admin can access this portal.'}
                </p>
              </div>
            </div>

            {/* Error Banner */}
            {displayedError && (
              <div
                className={`mb-5 p-3.5 rounded-xl border text-xs flex items-start gap-2.5 animate-in fade-in ${
                  isDark
                    ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div className="flex-1 font-semibold leading-relaxed">{displayedError}</div>
              </div>
            )}

            {/* Verification / Reset Notice Banner */}
            {authNotice && (
              <div
                className={`mb-5 p-3.5 rounded-xl border text-xs flex items-start gap-2.5 animate-in fade-in ${
                  isDark
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div className="flex-1 font-semibold leading-relaxed">{authNotice}</div>
              </div>
            )}

            {/* Firebase Email & Password Login Form ONLY */}
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Institutional Email */}
              <div>
                <label
                  className={`block text-xs font-bold mb-1.5 ${
                    isDark ? 'text-slate-200' : 'text-slate-700'
                  }`}
                >
                  {isAr ? 'البريد الإلكتروني المؤسسي' : 'Corporate Email'}{' '}
                  <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <div
                    className={`absolute inset-y-0 start-0 ps-3.5 flex items-center pointer-events-none ${
                      isDark ? 'text-slate-400' : 'text-slate-400'
                    }`}
                  >
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    type="email"
                    dir="ltr"
                    value={email}
                    onChange={e => {
                      setEmail(e.target.value);
                      if (displayedError || authNotice) resetMessages();
                    }}
                    placeholder="user@company.com"
                    autoComplete="email"
                    className={`w-full ps-10 pe-4 py-3 text-xs sm:text-sm rounded-xl border outline-none transition-all text-left font-medium ${
                      isDark
                        ? 'bg-[#16253b] border-slate-700/80 text-white placeholder-slate-400 focus:border-sky-400 focus:ring-2 focus:ring-sky-400/20'
                        : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:bg-white focus:border-[#173B5E] focus:ring-2 focus:ring-sky-500/20'
                    }`}
                    required
                  />
                </div>
              </div>

              {/* Password + Forgot Password */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    className={`block text-xs font-bold ${
                      isDark ? 'text-slate-200' : 'text-slate-700'
                    }`}
                  >
                    {t.auth.password} <span className="text-rose-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleForgotPassword}
                    disabled={resetting || loading}
                    className="text-xs font-bold text-sky-400 hover:text-sky-300 transition-colors disabled:opacity-50"
                  >
                    {resetting
                      ? isAr
                        ? 'جارٍ الإرسال...'
                        : 'Sending...'
                      : isAr
                      ? 'نسيت كلمة المرور؟'
                      : 'Forgot password?'}
                  </button>
                </div>

                <div className="relative">
                  <div className="absolute inset-y-0 start-0 ps-3.5 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    value={password}
                    onChange={e => {
                      setPassword(e.target.value);
                      if (displayedError || authNotice) resetMessages();
                    }}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    className={`w-full ps-10 pe-11 py-3 text-xs sm:text-sm rounded-xl border outline-none transition-all text-left font-medium ${
                      isDark
                        ? 'bg-[#16253b] border-slate-700/80 text-white placeholder-slate-400 focus:border-sky-400 focus:ring-2 focus:ring-sky-400/20'
                        : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:bg-white focus:border-[#173B5E] focus:ring-2 focus:ring-sky-500/20'
                    }`}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(prev => !prev)}
                    className="absolute inset-y-0 end-0 pe-3.5 flex items-center text-slate-400 hover:text-slate-200 transition-colors"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Primary Sky-Blue Submit Button */}
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 px-4 rounded-xl bg-[#0ea5e9] hover:bg-[#0284c7] text-white text-sm font-extrabold flex items-center justify-center gap-2.5 shadow-lg shadow-sky-500/25 transition-all hover:shadow-sky-500/35 disabled:opacity-60 disabled:cursor-not-allowed mt-2"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                ) : (
                  <>
                    <span>{isAr ? 'تسجيل الدخول للنظام' : 'Sign In to System'}</span>
                    {isRtl ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Bottom Governance Strip inside Login Card */}
          <div
            className={`mt-7 pt-4 border-t flex items-center justify-between text-[11px] font-semibold ${
              isDark ? 'border-slate-800 text-slate-400' : 'border-slate-100 text-slate-500'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>
                {isAr
                  ? 'التحقق من الصلاحيات محمي بقواعد الحوكمة و Firebase Auth'
                  : 'Protected by Governance Rules & Firebase Auth'}
              </span>
            </span>
            <span className="font-mono tracking-wider opacity-70">RBAC</span>
          </div>
        </div>
      </div>

      {/* Subtle Page Footer */}
      <div
        className={`max-w-6xl w-full mx-auto text-center py-2 text-[11px] flex flex-col sm:flex-row items-center justify-between gap-2 relative z-10 ${
          isDark ? 'text-slate-500' : 'text-slate-500'
        }`}
      >
        <p>
          {isAr
            ? '© 2026 شركة الماسة للمقاولات العامة - جميع الحقوق محفوظة'
            : '© 2026 ALMASA Contracting & Construction Co. - All Rights Reserved'}
        </p>
        <p className="flex items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-sky-400" />
          <span>
            {isAr
              ? 'Firebase Authentication • دخول حصري للحسابات المسجلة'
              : 'Firebase Authentication • Registered Emails Only'}
          </span>
        </p>
      </div>
    </div>
  );
};
