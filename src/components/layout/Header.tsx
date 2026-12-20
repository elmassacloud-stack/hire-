import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import {
  Globe,
  UserCheck,
  Shield,
  ChevronDown,
  Menu,
  LogOut,
  Crown,
  Lock,
  Sun,
  Moon,
} from 'lucide-react';
import { UserRole, Candidate } from '../../types';
import { GlobalHeaderSearch } from './GlobalHeaderSearch';
import almasaSquareLogo from '../../assets/images/almasa_square_icon_1796899592236.jpg';

interface HeaderProps {
  onToggleSidebar: () => void;
  onSelectCandidate: (candidate: Candidate) => void;
  onViewCandidateCv: (candidate: Candidate) => void;
}

export const Header: React.FC<HeaderProps> = ({
  onToggleSidebar,
  onSelectCandidate,
  onViewCandidateCv,
}) => {
  const { language, toggleLanguage, t, isRtl } = useLanguage();
  const { isDark, toggleTheme } = useTheme();
  const { currentUser, isPrimaryAdmin, signOut } = useAuth();
  const [showProfileMenu, setShowProfileMenu] = useState(false);

  const isAr = language === 'ar';

  const roleLabels: Record<UserRole, { en: string; ar: string }> = {
    admin: { en: 'System Admin', ar: 'مدير النظام (أدمن)' },
    recruiter: { en: 'HR Recruiter', ar: 'مسؤول توظيف' },
    hiring_manager: { en: 'Hiring Manager', ar: 'مدير التعيينات' },
    viewer: { en: 'Read-only User', ar: 'مستخدم قراءة فقط' },
  };

  const currentRole: UserRole = currentUser?.role || 'viewer';

  const roleDotColor =
    currentRole === 'admin'
      ? 'bg-purple-500'
      : currentRole === 'recruiter'
      ? 'bg-sky-500'
      : currentRole === 'hiring_manager'
      ? 'bg-emerald-500'
      : 'bg-slate-400';

  return (
    <header className="sticky top-0 z-30 bg-[#0F2942] dark:bg-[#0B1526] text-white shadow-sm border-b border-[#1D4063] dark:border-slate-800/90 transition-colors duration-200">
      <div className="px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-3">
        {/* Start: Mobile Toggle & Brand Emblem */}
        <div className="flex items-center gap-2.5 sm:gap-3.5 shrink-0 min-w-0">
          <button
            onClick={onToggleSidebar}
            className="md:hidden p-2 rounded-xl bg-white/10 hover:bg-white/15 text-white transition-colors border border-white/10"
            aria-label="Toggle Navigation"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            {/* Official Square AL MASA App Icon */}
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl overflow-hidden bg-white shadow-md shadow-slate-950/40 ring-1 ring-white/30 shrink-0 transition-transform duration-200 hover:scale-[1.03]">
              <img
                src={almasaSquareLogo}
                alt="AL MASA Construction & Design"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover select-none"
              />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-sm sm:text-base tracking-wide text-white leading-none truncate">
                  {isAr ? 'الماسة للتوظيف' : 'ALMASA'}
                </span>
                <span className="hidden lg:inline-block text-[10px] font-bold tracking-wider px-2 py-0.5 rounded-md bg-sky-400/15 text-[#8CCCF0] border border-sky-400/30 shrink-0">
                  HIRING
                </span>
              </div>
              <p className="text-[11px] text-slate-300/90 hidden xl:block truncate mt-0.5">
                {t.companyTagline}
              </p>
            </div>
          </div>
        </div>

        {/* Center / End Controls: Persistent Global Bilingual Search + Utilities */}
        <div className="flex items-center justify-end gap-2 sm:gap-2.5 flex-1 min-w-0">
          <GlobalHeaderSearch
            onSelectCandidate={onSelectCandidate}
            onViewCandidateCv={onViewCandidateCv}
          />

          {/* Utilities: Theme Switcher, Language Switcher & Authenticated User Profile */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {/* Light / Dark Mode Switcher */}
          <button
            type="button"
            onClick={toggleTheme}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 dark:bg-slate-800/80 dark:hover:bg-slate-700/80 text-xs font-semibold text-white transition-all border border-white/15 dark:border-slate-700"
            title={
              isDark
                ? isAr
                  ? 'التبديل إلى الوضع النهاري'
                  : 'Switch to Light Mode'
                : isAr
                ? 'التبديل إلى الوضع الليلي'
                : 'Switch to Dark Mode'
            }
            aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {isDark ? (
              <>
                <Sun className="w-4 h-4 text-amber-300 shrink-0" />
                <span className="hidden lg:inline text-slate-100">
                  {isAr ? 'نهاري' : 'Light'}
                </span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4 text-[#8CCCF0] shrink-0" />
                <span className="hidden lg:inline text-slate-100">
                  {isAr ? 'ليلي' : 'Dark'}
                </span>
              </>
            )}
          </button>

          {/* Language Toggle Button */}
          <button
            type="button"
            onClick={toggleLanguage}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 dark:bg-slate-800/80 dark:hover:bg-slate-700/80 text-xs font-semibold text-white transition-all border border-white/15 dark:border-slate-700"
            title={language === 'en' ? 'التبديل إلى العربية' : 'Switch to English'}
          >
            <Globe className="w-4 h-4 text-[#8CCCF0]" />
            <span className="font-semibold">{language === 'en' ? 'العربية' : 'English'}</span>
          </button>

          {/* Authenticated Account Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowProfileMenu(!showProfileMenu)}
              className="flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 dark:bg-slate-800/80 dark:hover:bg-slate-700/80 text-xs text-white transition-all border border-white/15 dark:border-slate-700"
            >
              {isPrimaryAdmin ? (
                <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              ) : (
                <Shield className="w-3.5 h-3.5 text-[#8CCCF0] shrink-0" />
              )}
              <div className="text-left rtl:text-right hidden lg:block">
                <p className="font-bold leading-tight text-[11px]">
                  {roleLabels[currentRole]?.[language] || currentRole}
                </p>
                <p className="text-[10px] text-slate-300 truncate max-w-[130px]">
                  {currentUser?.displayName || currentUser?.email}
                </p>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-slate-300" />
            </button>

            {showProfileMenu && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setShowProfileMenu(false)}
                />
                <div
                  className={`absolute ${
                    isRtl ? 'left-0' : 'right-0'
                  } mt-2 w-72 bg-white dark:bg-[#111B2E] text-slate-800 dark:text-slate-100 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700/90 py-2 z-50`}
                >
                  <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {currentUser?.displayName}
                      </p>
                      {isPrimaryAdmin && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 shrink-0">
                          <Crown className="w-3 h-3" />
                          {isAr ? 'الأدمن الرئيسي' : 'Primary Admin'}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                      {currentUser?.email}
                    </p>
                  </div>

                  <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">
                        {isAr ? 'الصلاحية الممنوحة:' : 'Assigned Role:'}
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-bold text-[#173B5E] dark:text-sky-300">
                        <span className={`w-2 h-2 rounded-full ${roleDotColor}`} />
                        {roleLabels[currentRole]?.[language]}
                      </span>
                    </div>
                    {currentUser?.department && (
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-500 dark:text-slate-400 font-medium">
                          {isAr ? 'القسم:' : 'Department:'}
                        </span>
                        <span className="text-slate-700 dark:text-slate-200 font-semibold truncate max-w-[145px]">
                          {currentUser.department}
                        </span>
                      </div>
                    )}
                    <div className="pt-1 flex items-center gap-1.5 text-[10px] text-slate-400 dark:text-slate-500">
                      <Lock className="w-3 h-3 shrink-0" />
                      <span>
                        {isAr
                          ? 'الصلاحية مضبوطة بواسطة مدير النظام ولا يمكن تغييرها يدوياً'
                          : 'Role is locked and enforced by System Admin'}
                      </span>
                    </div>
                  </div>

                  <div className="pt-1.5 px-2 space-y-1">
                    <button
                      type="button"
                      onClick={toggleTheme}
                      className="w-full px-3 py-2 rounded-xl text-xs flex items-center justify-between text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors font-semibold"
                    >
                      <span className="flex items-center gap-2">
                        {isDark ? (
                          <Sun className="w-3.5 h-3.5 text-amber-400" />
                        ) : (
                          <Moon className="w-3.5 h-3.5 text-[#173B5E]" />
                        )}
                        <span>
                          {isDark
                            ? isAr
                              ? 'تفعيل الوضع النهاري'
                              : 'Switch to Light Mode'
                            : isAr
                            ? 'تفعيل الوضع الليلي'
                            : 'Switch to Dark Mode'}
                        </span>
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowProfileMenu(false);
                        signOut();
                      }}
                      className="w-full px-3 py-2 rounded-xl text-xs flex items-center gap-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-colors text-left rtl:text-right font-semibold"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>{t.auth.signOut}</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Quick Sign Out Action Button */}
          <button
            type="button"
            onClick={() => signOut()}
            title={t.auth.signOut}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 hover:text-white text-xs font-semibold transition-all border border-rose-400/25"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">{t.auth.signOut}</span>
          </button>

          {/* User Avatar Badge */}
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#8CCCF0] to-[#38BDF8] text-[#0F2942] font-extrabold flex items-center justify-center text-xs shadow-sm ring-1 ring-white/25 shrink-0">
            {currentUser?.displayName ? (
              currentUser.displayName.charAt(0).toUpperCase()
            ) : (
              <UserCheck className="w-4 h-4" />
            )}
          </div>
          </div>
        </div>
      </div>
    </header>
  );
};
