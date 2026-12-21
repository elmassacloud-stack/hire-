import React from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useRecruitment } from '../../context/RecruitmentContext';
import { useUpload } from '../../context/UploadContext';
import { useAuth } from '../../context/AuthContext';
import { useEvaluation } from '../../context/EvaluationContext';
import { useDepartments } from '../../context/DepartmentsContext';
import {
  LayoutDashboard,
  UploadCloud,
  Users,
  Kanban,
  Briefcase,
  Sparkles,
  FileSpreadsheet,
  ShieldAlert,
  UserCog,
  X,
  Award,
  FolderTree,
} from 'lucide-react';
import almasaSquareLogo from '../../assets/images/almasa_square_icon_1796899592236.jpg';

export type ActiveTab =
  | 'dashboard'
  | 'upload'
  | 'candidates'
  | 'pipeline'
  | 'vacancies'
  | 'departments'
  | 'matching'
  | 'evaluations'
  | 'exports'
  | 'audit'
  | 'users';

interface SidebarProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  isOpen: boolean;
  onClose: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  isOpen,
  onClose,
}) => {
  const { t, language } = useLanguage();
  const { candidates, vacancies } = useRecruitment();
  const {
    queue,
    isSavingToCloud,
    isProcessingQueue,
    completedInQueueCount,
    unextractedInQueueCount,
  } = useUpload();
  const { isAdmin } = useAuth();
  const { employees } = useEvaluation();
  const { allDepartments } = useDepartments();

  const isAr = language === 'ar';

  const uploadBadge = isProcessingQueue
    ? `${completedInQueueCount}/${queue.length}`
    : unextractedInQueueCount > 0
    ? `${unextractedInQueueCount}`
    : 'AI OCR';

  const navItems = [
    {
      id: 'dashboard' as ActiveTab,
      label: t.nav?.dashboard || (isAr ? 'لوحة التحكم' : 'Dashboard'),
      icon: LayoutDashboard,
      badge: null,
    },
    {
      id: 'upload' as ActiveTab,
      label: t.nav?.upload || (isAr ? 'مركز رفع السير الذاتية' : 'CV Upload Center'),
      icon: UploadCloud,
      badge: uploadBadge,
      isHighlight: isSavingToCloud || isProcessingQueue || unextractedInQueueCount > 0,
    },
    {
      id: 'candidates' as ActiveTab,
      label: t.nav?.candidates || (isAr ? 'قاعدة بيانات المرشحين' : 'Candidate Database'),
      icon: Users,
      badge: candidates.length.toString(),
    },
    {
      id: 'pipeline' as ActiveTab,
      label: t.nav?.pipeline || (isAr ? 'مراحل التوظيف' : 'Recruitment Pipeline'),
      icon: Kanban,
      badge: null,
    },
    {
      id: 'vacancies' as ActiveTab,
      label: t.nav?.vacancies || (isAr ? 'الوظائف الشاغرة' : 'Job Vacancies'),
      icon: Briefcase,
      badge: vacancies.length.toString(),
    },
    {
      id: 'departments' as ActiveTab,
      label: isAr ? 'الأقسام والتخصصات' : 'Departments',
      icon: FolderTree,
      badge: allDepartments.length.toString(),
    },
    {
      id: 'matching' as ActiveTab,
      label: t.nav?.matching || (isAr ? 'المطابقة الذكية بالذكاء الاصطناعي' : 'AI Matchmaker'),
      icon: Sparkles,
      badge: 'Gemini',
      isHighlight: true,
    },
    {
      id: 'evaluations' as ActiveTab,
      label: isAr ? 'تقييم الأداء وشؤون الموظفين' : 'Performance & Employees',
      icon: Award,
      badge: employees.length > 0 ? `${employees.length}` : 'KPI',
      isHighlight: true,
    },
    {
      id: 'exports' as ActiveTab,
      label: t.nav?.exports || (isAr ? 'التصدير والتقارير' : 'Export & Reports'),
      icon: FileSpreadsheet,
      badge: 'XLSX',
    },
    ...(isAdmin
      ? [
          {
            id: 'audit' as ActiveTab,
            label: t.nav?.audit || (isAr ? 'سجل التدقيق والأمان' : 'Audit Logs'),
            icon: ShieldAlert,
            badge: 'Admin',
          },
          {
            id: 'users' as ActiveTab,
            label: t.nav?.users || (isAr ? 'إدارة صلاحيات المستخدمين' : 'User Access Control'),
            icon: UserCog,
            badge: 'Admin',
          },
        ]
      : []),
  ];

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-30 md:hidden"
          onClick={onClose}
        />
      )}

      {/* Sidebar container */}
      <aside
        className={`fixed md:sticky top-0 md:top-16 inset-y-0 start-0 h-full md:h-[calc(100vh-64px)] w-72 bg-white dark:bg-[#0E1729] border-e border-slate-200/90 dark:border-slate-800/90 z-40 md:z-20 flex flex-col shrink-0 transition-all duration-200 ${
          isOpen
            ? 'translate-x-0 shadow-2xl md:shadow-none'
            : isAr
            ? 'translate-x-full md:!translate-x-0 md:!transform-none'
            : '-translate-x-full md:!translate-x-0 md:!transform-none'
        }`}
      >
        {/* Mobile Header in Drawer */}
        <div className="md:hidden p-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-[#0B1526]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl overflow-hidden bg-white shadow-sm ring-1 ring-slate-200/80 dark:ring-white/20 shrink-0">
              <img
                src={almasaSquareLogo}
                alt="AL MASA Construction & Design"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover select-none"
              />
            </div>
            <div className="leading-tight">
              <span className="font-extrabold text-[#173B5E] dark:text-white text-sm block">
                {isAr ? 'الماسة للتوظيف' : 'ALMASA HIRING'}
              </span>
              <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500">
                HR Portal
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation list */}
        <div className="flex-1 py-4 px-3 space-y-1 overflow-y-auto">
          {navItems.map(item => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;

            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  onClose();
                }}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs sm:text-[13px] font-semibold transition-all duration-150 ${
                  isActive
                    ? 'bg-[#0F2942] dark:bg-sky-500/15 text-white dark:text-sky-200 shadow-sm dark:shadow-none border border-transparent dark:border-sky-400/30'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/90 dark:hover:bg-slate-800/70 border border-transparent'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 sm:w-[18px] sm:h-[18px] shrink-0 transition-colors ${
                      isActive
                        ? 'text-[#8CCCF0] dark:text-sky-400'
                        : item.isHighlight
                        ? 'text-sky-600 dark:text-sky-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  />
                  <span className="truncate text-start">{item.label}</span>
                </div>

                {item.badge && (
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-md tabular-nums shrink-0 ${
                      isActive
                        ? 'bg-white/15 text-[#8CCCF0] dark:bg-sky-400/20 dark:text-sky-200'
                        : item.isHighlight
                        ? 'bg-sky-50 text-sky-700 border border-sky-200/80 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/25'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Subtle Sidebar Brand Footer */}
        <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500">
          <span className="font-semibold truncate">
            {isAr ? 'الماسة للمقاولات' : 'ALMASA Contracting'}
          </span>
          <span className="font-mono-num text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
            HR v2.5
          </span>
        </div>
      </aside>
    </>
  );
};