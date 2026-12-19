import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import {
  UserCog,
  Shield,
  ShieldCheck,
  Check,
  X,
  UserPlus,
  Users,
  Search,
  Lock,
  Trash2,
  AlertTriangle,
  Crown,
  Clock,
  CheckCircle2,
  Info,
} from 'lucide-react';
import { UserRole, AuthorizedEmail } from '../../types';

export const UsersView: React.FC = () => {
  const { language, t } = useLanguage();
  const {
    currentUser,
    isAdmin,
    primaryAdminEmail,
    authorizedUsers,
    addAuthorizedUser,
    updateAuthorizedUserRole,
    toggleAuthorizedUserStatus,
    deleteAuthorizedUser,
  } = useAuth();

  const isAr = language === 'ar';

  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState<AuthorizedEmail | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Add Authorized Email Form State
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('recruiter');
  const [newDept, setNewDept] = useState('الموارد البشرية والتوظيف');
  const [newPhone, setNewPhone] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [busyEmail, setBusyEmail] = useState<string | null>(null);

  const showNotification = (type: 'success' | 'error', text: string) => {
    setFeedbackMessage({ type, text });
    setTimeout(() => setFeedbackMessage(null), 5000);
  };

  // Hard UI guard for non-admins
  if (!isAdmin) {
    return (
      <div className="almasa-card rounded-3xl p-10 text-center max-w-xl mx-auto my-12">
        <div className="w-14 h-14 rounded-2xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto mb-4 border border-rose-200 dark:border-rose-500/30">
          <Lock className="w-7 h-7" />
        </div>
        <h2 className="text-lg font-extrabold text-slate-900 dark:text-white mb-2">
          {isAr ? 'هذه الصفحة مخصصة لمدير النظام (الأدمن) فقط' : 'Administrator Access Required'}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          {isAr
            ? 'فقط مدير النظام (الأدمن) يملك صلاحية عرض قائمة الإيميلات المصرح لها أو إضافة إيميلات مستخدمين وأدمن جدد.'
            : 'Only System Administrators can view authorized emails or add new admin and staff accounts.'}
        </p>
      </div>
    );
  }

  const openAddModal = (presetRole: UserRole) => {
    setNewName('');
    setNewEmail('');
    setNewPassword('');
    setNewRole(presetRole);
    setNewDept(
      presetRole === 'admin'
        ? 'الإدارة العامة والموارد البشرية'
        : 'الموارد البشرية والتوظيف'
    );
    setNewPhone('');
    setIsAddModalOpen(true);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim()) {
      showNotification(
        'error',
        isAr ? 'يرجى إدخال الاسم الكامل والبريد الإلكتروني' : 'Please enter full name and email address'
      );
      return;
    }

    try {
      setIsSubmitting(true);
      const result = await addAuthorizedUser({
        displayName: newName.trim(),
        email: newEmail.trim().toLowerCase(),
        role: newRole,
        department: newDept,
        phone: newPhone.trim(),
        initialPassword: newPassword.trim() || undefined,
      });

      const cleanEmail = newEmail.trim().toLowerCase();
      if (result.firebaseAccountStatus === 'created_and_verification_sent') {
        showNotification(
          'success',
          isAr
            ? `تم إنشاء حساب Firebase وإضافة (${cleanEmail}) بنجاح، وتم إرسال رابط تفعيل البريد الإلكتروني لصاحب الحساب.`
            : `Created Firebase account for (${cleanEmail}) and sent verification email.`
        );
      } else {
        showNotification(
          'success',
          isAr
            ? `تمت إضافة (${cleanEmail}) لقائمة المصرح لهم. يمكنه الدخول بالبريد وكلمة المرور المسجلة على Firebase.`
            : `Authorized (${cleanEmail}). They can sign in with their Firebase Email & Password.`
        );
      }
      setIsAddModalOpen(false);
    } catch (err: any) {
      showNotification('error', err?.message || (isAr ? 'حدث خطأ أثناء الإضافة' : 'Error adding user'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRoleChange = async (email: string, role: UserRole) => {
    try {
      setBusyEmail(email);
      await updateAuthorizedUserRole(email, role);
      showNotification(
        'success',
        isAr ? 'تم تحديث الصلاحية بنجاح.' : 'User role updated successfully.'
      );
    } catch (err: any) {
      showNotification('error', err?.message || 'Error updating role');
    } finally {
      setBusyEmail(null);
    }
  };

  const handleToggleStatus = async (email: string) => {
    try {
      setBusyEmail(email);
      await toggleAuthorizedUserStatus(email);
      showNotification(
        'success',
        isAr ? 'تم تحديث حالة الحساب بنجاح.' : 'Account status updated.'
      );
    } catch (err: any) {
      showNotification('error', err?.message || 'Error updating status');
    } finally {
      setBusyEmail(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!userToDelete) return;
    try {
      setBusyEmail(userToDelete.email);
      await deleteAuthorizedUser(userToDelete.email);
      showNotification(
        'success',
        isAr
          ? `تم حذف البريد الإلكتروني (${userToDelete.email}) وسحب صلاحية دخوله للنظام.`
          : `Removed (${userToDelete.email}) and revoked system access.`
      );
      setUserToDelete(null);
    } catch (err: any) {
      showNotification('error', err?.message || 'Error deleting user');
    } finally {
      setBusyEmail(null);
    }
  };

  const filteredUsers = authorizedUsers.filter(user => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      user.displayName.toLowerCase().includes(q) ||
      user.email.toLowerCase().includes(q) ||
      (user.department || '').toLowerCase().includes(q);
    const matchesRole = roleFilter === 'all' || user.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  const matrix = [
    {
      permission: isAr ? 'إضافة إيميلات أدمن وإيميلات مستخدمين وإدارة الصلاحيات' : 'Add Admin & User Emails and Manage Access',
      admin: true,
      recruiter: false,
      hiringManager: false,
      viewer: false,
    },
    {
      permission: isAr ? 'رفع وثائق السير الذاتية واستخراج OCR' : 'Upload CV Documents & Run Gemini OCR',
      admin: true,
      recruiter: true,
      hiringManager: false,
      viewer: false,
    },
    {
      permission: isAr ? 'تعديل وتدقيق بيانات المرشح المستخرجة' : 'Edit Extracted Candidate Data',
      admin: true,
      recruiter: true,
      hiringManager: false,
      viewer: false,
    },
    {
      permission: isAr ? 'إضافة ملاحظات المقابلات والتقييم الفني' : 'Add Recruiter Notes & Interview Feedback',
      admin: true,
      recruiter: true,
      hiringManager: true,
      viewer: false,
    },
    {
      permission: isAr ? 'تشغيل تقييم المطابقة الذكية للمشاريع' : 'Run AI Job Matching Evaluations',
      admin: true,
      recruiter: true,
      hiringManager: true,
      viewer: false,
    },
    {
      permission: isAr ? 'إنشاء وتعديل الشواغر الوظيفية' : 'Create & Manage Job Vacancies',
      admin: true,
      recruiter: true,
      hiringManager: false,
      viewer: false,
    },
    {
      permission: isAr ? 'تصدير بيانات المرشحين إلى ملفات Excel' : 'Export Filtered Candidates to Excel (.xlsx)',
      admin: true,
      recruiter: true,
      hiringManager: true,
      viewer: false,
    },
    {
      permission: isAr ? 'حذف سجلات المرشحين نهائياً' : 'Delete Candidate Records',
      admin: true,
      recruiter: false,
      hiringManager: false,
      viewer: false,
    },
  ];

  const getRoleBadge = (role: UserRole) => {
    switch (role) {
      case 'admin':
        return {
          label: isAr ? 'مدير نظام (أدمن)' : 'System Admin',
          color: 'bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-500/20 dark:text-purple-300 dark:border-purple-500/35',
        };
      case 'recruiter':
        return {
          label: isAr ? 'مسؤول توظيف' : 'HR Recruiter',
          color: 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-sky-500/20 dark:text-sky-300 dark:border-sky-500/35',
        };
      case 'hiring_manager':
        return {
          label: isAr ? 'مدير تعيينات' : 'Hiring Manager',
          color: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/35',
        };
      case 'viewer':
      default:
        return {
          label: isAr ? 'مستخدم قراءة فقط' : 'Viewer',
          color: 'bg-slate-100 text-slate-800 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
        };
    }
  };

  const formatDate = (iso?: string | null) => {
    if (!iso) return null;
    try {
      return new Date(iso).toLocaleDateString(isAr ? 'ar-EG' : 'en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Toast Notification */}
      {feedbackMessage && (
        <div
          className={`p-4 rounded-xl text-xs font-bold flex items-center justify-between border shadow-lg animate-in slide-in-from-top-2 ${
            feedbackMessage.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackMessage.type === 'success' ? (
              <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            )}
            <span>{feedbackMessage.text}</span>
          </div>
          <button
            onClick={() => setFeedbackMessage(null)}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header Banner with Dedicated Add Admin Email & Add User Email Actions */}
      <div className="almasa-card rounded-2xl p-6 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#0F2942] dark:bg-sky-500/20 text-white dark:text-sky-300 border border-transparent dark:border-sky-500/30 flex items-center justify-center font-bold shadow-md shadow-[#0F2942]/15 shrink-0">
            <UserCog className="w-6 h-6 text-[#8CCCF0] dark:text-sky-300" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F2942] dark:text-white tracking-tight">
              {isAr ? 'إدارة إيميلات الأدمن والمستخدمين' : 'Admin & User Access Control'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {isAr
                ? 'فقط مدير النظام (الأدمن) يملك صلاحية إضافة الإيميلات المصرح لها بالدخول وتحديد صلاحياتها'
                : 'Only System Admins can authorize email addresses and assign role-based permissions'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto justify-end">
          <button
            onClick={() => openAddModal('admin')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 dark:bg-purple-600 dark:hover:bg-purple-500 text-white text-xs font-bold shadow-md shadow-purple-700/20 transition-all hover:shadow-lg shrink-0"
          >
            <ShieldCheck className="w-4 h-4 text-purple-200" />
            <span>{isAr ? 'إضافة إيميل أدمن' : 'Add Admin Email'}</span>
          </button>

          <button
            onClick={() => openAddModal('recruiter')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F2942] hover:bg-[#173B5E] dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-xs font-bold shadow-md shadow-[#0F2942]/20 transition-all hover:shadow-lg shrink-0"
          >
            <UserPlus className="w-4 h-4 text-[#8CCCF0] dark:text-white" />
            <span>{isAr ? 'إضافة إيميل مستخدم' : 'Add User Email'}</span>
          </button>
        </div>
      </div>

      {/* How Invite-Only Allowlist Works Info Banner */}
      <div className="bg-blue-50/75 dark:bg-sky-500/10 border border-blue-200/80 dark:border-sky-500/25 rounded-2xl p-4 flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-[#0F2942] dark:bg-sky-500/20 text-[#8CCCF0] dark:text-sky-300 flex items-center justify-center shrink-0 mt-0.5">
          <Info className="w-4 h-4" />
        </div>
        <div className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed space-y-1">
          <p className="font-bold text-[#0F2942] dark:text-sky-200">
            {isAr
              ? 'نظام الدخول المغلق (Allowlist) مفعل ومؤمّن على قاعدة البيانات'
              : 'Strict Email Allowlist Active & Enforced in Firestore'}
          </p>
          <p>
            {isAr
              ? `الإيميل الرئيسي للأدمن (${primaryAdminEmail}) محمي بشكل دائم. يُسمح بالدخول فقط للإيميلات المسجلة في Firebase Authentication والمضافة في هذه القائمة، ويمكنك تعيين كلمة مرور مبدئية عند الإضافة لإنشاء الحساب على Firebase تلقائياً.`
              : `Primary Admin (${primaryAdminEmail}) is permanently protected. Only emails registered in Firebase Authentication and listed below can sign in. You can optionally set an initial password when adding a user to create their Firebase account automatically.`}
          </p>
        </div>
      </div>

      {/* Overview Statistics Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <div className="almasa-card almasa-card-hover rounded-2xl p-4">
          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
            {isAr ? 'إجمالي الإيميلات المصرح لها' : 'Authorized Emails'}
          </span>
          <p className="text-2xl font-black text-[#0F2942] dark:text-white mt-1 tabular-nums">{authorizedUsers.length}</p>
        </div>
        <div className="almasa-card almasa-card-hover rounded-2xl p-4">
          <span className="text-[10px] font-bold text-purple-600 dark:text-purple-400 uppercase tracking-wider block">
            {isAr ? 'إيميلات الأدمن (Admin)' : 'System Admins'}
          </span>
          <p className="text-2xl font-black text-purple-900 dark:text-purple-300 mt-1 tabular-nums">
            {authorizedUsers.filter(u => u.role === 'admin').length}
          </p>
        </div>
        <div className="almasa-card almasa-card-hover rounded-2xl p-4">
          <span className="text-[10px] font-bold text-blue-600 dark:text-sky-400 uppercase tracking-wider block">
            {isAr ? 'إيميلات المستخدمين' : 'Staff Users'}
          </span>
          <p className="text-2xl font-black text-blue-900 dark:text-sky-300 mt-1 tabular-nums">
            {authorizedUsers.filter(u => u.role !== 'admin').length}
          </p>
        </div>
        <div className="almasa-card almasa-card-hover rounded-2xl p-4">
          <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider block">
            {isAr ? 'الحسابات النشطة' : 'Active Accounts'}
          </span>
          <p className="text-2xl font-black text-emerald-900 dark:text-emerald-300 mt-1 tabular-nums">
            {authorizedUsers.filter(u => u.active).length}
          </p>
        </div>
      </div>

      {/* Authorized Emails Directory Table */}
      <div className="almasa-card rounded-2xl overflow-hidden">
        {/* Table Filter Bar */}
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0D1627] flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#0F2942] dark:text-sky-400" />
            <h2 className="font-bold text-xs text-slate-800 dark:text-slate-100 uppercase tracking-wider">
              {isAr ? 'قائمة الإيميلات المصرح لها بالدخول' : 'Authorized Emails Directory'}
            </h2>
            <span className="text-[11px] bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded-full font-bold tabular-nums">
              {filteredUsers.length}
            </span>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder={isAr ? 'بحث بالاسم أو البريد الإلكتروني...' : 'Search name or email...'}
                className="w-full ps-8 pe-3 py-1.5 text-xs bg-white dark:bg-[#131F35] text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#0F2942] dark:focus:border-sky-400"
              />
            </div>

            <select
              value={roleFilter}
              onChange={e => setRoleFilter(e.target.value as 'all' | UserRole)}
              className="py-1.5 px-2.5 text-xs bg-white dark:bg-[#131F35] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#0F2942] dark:focus:border-sky-400 cursor-pointer"
            >
              <option value="all">{isAr ? 'جميع الأدوار' : 'All Roles'}</option>
              <option value="admin">{isAr ? 'مدير نظام (أدمن)' : 'Admin'}</option>
              <option value="recruiter">{isAr ? 'مسؤول توظيف' : 'Recruiter'}</option>
              <option value="hiring_manager">{isAr ? 'مدير تعيينات' : 'Hiring Manager'}</option>
              <option value="viewer">{isAr ? 'قراءة فقط' : 'Viewer'}</option>
            </select>
          </div>
        </div>

        {/* Directory Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left rtl:text-right border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-bold uppercase text-[10px] bg-slate-50/50 dark:bg-[#0D1627]/70">
                <th className="py-3 px-4">{isAr ? 'المستخدم' : 'User'}</th>
                <th className="py-3 px-4">{isAr ? 'البريد الإلكتروني المصرح به' : 'Authorized Email'}</th>
                <th className="py-3 px-4">{isAr ? 'القسم' : 'Department'}</th>
                <th className="py-3 px-4 text-center">{t.auth.role}</th>
                <th className="py-3 px-4 text-center">{isAr ? 'حالة الدخول' : 'Access State'}</th>
                <th className="py-3 px-4 text-center">{isAr ? 'الحالة' : 'Status'}</th>
                <th className="py-3 px-4 text-center">{isAr ? 'الإجراءات' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400 dark:text-slate-500">
                    {isAr
                      ? 'لا توجد إيميلات مطابقة لمعايير البحث'
                      : 'No authorized emails match your filter'}
                  </td>
                </tr>
              ) : (
                filteredUsers.map(user => {
                  const roleMeta = getRoleBadge(user.role);
                  const isRowPrimary =
                    user.email.toLowerCase() === primaryAdminEmail.toLowerCase();
                  const isCurrentActor =
                    currentUser?.email.toLowerCase() === user.email.toLowerCase();
                  const isProtected = isRowPrimary || isCurrentActor;
                  const isRowBusy = busyEmail === user.email;

                  return (
                    <tr
                      key={user.email}
                      className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors ${
                        isRowBusy ? 'opacity-60 pointer-events-none' : ''
                      }`}
                    >
                      {/* Name & Avatar */}
                      <td className="py-3.5 px-4 font-semibold text-slate-800 dark:text-slate-100">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-8 h-8 rounded-full font-bold text-xs flex items-center justify-center shrink-0 ${
                              user.role === 'admin'
                                ? 'bg-purple-700 dark:bg-purple-600 text-white'
                                : 'bg-[#0F2942] dark:bg-sky-600 text-[#8CCCF0] dark:text-white'
                            }`}
                          >
                            {user.displayName.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-slate-900 dark:text-white">{user.displayName}</span>
                              {isRowPrimary && (
                                <span className="inline-flex items-center gap-1 text-[9px] bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/35 font-bold px-1.5 py-0.5 rounded">
                                  <Crown className="w-2.5 h-2.5" />
                                  {isAr ? 'الأدمن الرئيسي' : 'Primary Admin'}
                                </span>
                              )}
                              {isCurrentActor && (
                                <span className="text-[9px] bg-blue-100 dark:bg-sky-500/20 text-[#0F2942] dark:text-sky-300 font-bold px-1.5 py-0.5 rounded">
                                  {isAr ? 'أنت' : 'You'}
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-slate-400 dark:text-slate-500 block font-normal mt-0.5 tabular-nums">
                              {user.phone || '—'}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Email & Added By */}
                      <td className="py-3.5 px-4">
                        <span className="text-slate-700 dark:text-slate-200 font-mono text-[11px] font-semibold block">
                          {user.email}
                        </span>
                        {user.addedBy && user.addedBy !== 'system' && (
                          <span className="text-[10px] text-slate-400 dark:text-slate-500 block mt-0.5">
                            {isAr ? `أضافه: ${user.addedBy}` : `Added by: ${user.addedBy}`}
                          </span>
                        )}
                      </td>

                      {/* Department */}
                      <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">
                        {user.department || (isAr ? 'الموارد البشرية' : 'HR Operations')}
                      </td>

                      {/* Role */}
                      <td className="py-3.5 px-4 text-center">
                        {!isProtected ? (
                          <select
                            value={user.role}
                            onChange={e =>
                              handleRoleChange(user.email, e.target.value as UserRole)
                            }
                            className={`text-[10px] font-bold px-2.5 py-1 rounded-md border outline-none cursor-pointer ${roleMeta.color}`}
                          >
                            <option value="admin" className="bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100">{isAr ? 'مدير نظام (أدمن)' : 'System Admin'}</option>
                            <option value="recruiter" className="bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100">{isAr ? 'مسؤول توظيف' : 'HR Recruiter'}</option>
                            <option value="hiring_manager" className="bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100">{isAr ? 'مدير تعيينات' : 'Hiring Manager'}</option>
                            <option value="viewer" className="bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100">{isAr ? 'مستخدم قراءة فقط' : 'Viewer'}</option>
                          </select>
                        ) : (
                          <span
                            className={`inline-block text-[10px] font-bold px-2.5 py-1 rounded-md border ${roleMeta.color}`}
                          >
                            {roleMeta.label}
                          </span>
                        )}
                      </td>

                      {/* Login State */}
                      <td className="py-3.5 px-4 text-center">
                        {user.lastLogin ? (
                          <div className="inline-flex flex-col items-center">
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="w-3 h-3" />
                              {isAr ? 'تم الدخول' : 'Signed In'}
                            </span>
                            <span className="text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
                              {formatDate(user.lastLogin)}
                            </span>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 px-2 py-0.5 rounded-full">
                            <Clock className="w-3 h-3" />
                            {isAr ? 'بانتظار أول دخول' : 'Pending 1st Login'}
                          </span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4 text-center">
                        <button
                          disabled={isProtected}
                          onClick={() => handleToggleStatus(user.email)}
                          title={
                            isProtected
                              ? isAr
                                ? 'حساب محمي'
                                : 'Protected account'
                              : isAr
                              ? 'اضغط لتبديل التفعيل / الإيقاف'
                              : 'Click to toggle Active / Suspended'
                          }
                          className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full transition-colors ${
                            user.active
                              ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                              : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30'
                          } ${!isProtected ? 'hover:opacity-80 cursor-pointer' : 'cursor-default'}`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              user.active ? 'bg-emerald-500' : 'bg-rose-500'
                            }`}
                          />
                          <span>{user.active ? t.auth.statusActive : t.auth.statusInactive}</span>
                        </button>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-center">
                        {!isProtected ? (
                          <button
                            onClick={() => setUserToDelete(user)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 rounded-lg transition-colors"
                            title={t.auth.deleteUser}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ) : (
                          <span
                            className="inline-flex items-center justify-center p-1.5 text-slate-300 dark:text-slate-600"
                            title={isAr ? 'حساب محمي لا يمكن حذفه' : 'Protected account'}
                          >
                            <Lock className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Permission Matrix Table (Informational) */}
      <div className="almasa-card rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1627] flex items-center gap-2">
          <Shield className="w-4 h-4 text-[#0F2942] dark:text-sky-400" />
          <h2 className="font-bold text-xs text-slate-800 dark:text-slate-100 uppercase tracking-wider">
            {isAr
              ? 'مصفوفة حوكمة الصلاحيات الأمنية (RBAC Matrix)'
              : 'RBAC Permission Enforcement Matrix'}
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left rtl:text-right border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-bold uppercase text-[10px]">
                <th className="py-3 px-4">{isAr ? 'العملية / الصلاحية' : 'Feature / Operation'}</th>
                <th className="py-3 px-4 text-center">{isAr ? 'مدير النظام (أدمن)' : 'Admin'}</th>
                <th className="py-3 px-4 text-center">{isAr ? 'مسؤول توظيف' : 'Recruiter'}</th>
                <th className="py-3 px-4 text-center">{isAr ? 'مدير تعيينات' : 'Hiring Manager'}</th>
                <th className="py-3 px-4 text-center">{isAr ? 'قراءة فقط' : 'Viewer'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {matrix.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-4 font-semibold text-slate-800 dark:text-slate-200">{row.permission}</td>
                  <td className="py-3 px-4 text-center">
                    <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mx-auto" />
                  </td>
                  <td className="py-3 px-4 text-center">
                    {row.recruiter ? (
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mx-auto" />
                    ) : (
                      <X className="w-4 h-4 text-slate-300 dark:text-slate-600 mx-auto" />
                    )}
                  </td>
                  <td className="py-3 px-4 text-center">
                    {row.hiringManager ? (
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mx-auto" />
                    ) : (
                      <X className="w-4 h-4 text-slate-300 dark:text-slate-600 mx-auto" />
                    )}
                  </td>
                  <td className="py-3 px-4 text-center">
                    {row.viewer ? (
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mx-auto" />
                    ) : (
                      <X className="w-4 h-4 text-slate-300 dark:text-slate-600 mx-auto" />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Authorized Email Modal (Admin or Staff User) */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="almasa-card rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 mb-5">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                    newRole === 'admin'
                      ? 'bg-purple-100 dark:bg-purple-500/20 text-purple-700 dark:text-purple-300'
                      : 'bg-blue-100 dark:bg-sky-500/20 text-[#0F2942] dark:text-sky-300'
                  }`}
                >
                  {newRole === 'admin' ? (
                    <ShieldCheck className="w-5 h-5" />
                  ) : (
                    <UserPlus className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#0F2942] dark:text-white">
                    {newRole === 'admin'
                      ? isAr
                        ? 'إضافة إيميل أدمن جديد'
                        : 'Add New Admin Email'
                      : isAr
                      ? 'إضافة إيميل مستخدم جديد'
                      : 'Add New User Email'}
                  </h3>
                  <p className="text-xs text-slate-400 dark:text-slate-400">
                    {newRole === 'admin'
                      ? isAr
                        ? 'يملك هذا الإيميل صلاحية كاملة لإدارة النظام وإضافة إيميلات مستخدمين'
                        : 'Grants full System Admin permissions including user provisioning'
                      : isAr
                      ? 'أضف البريد الإلكتروني وحدد الصلاحية ليتمكن من الدخول فوراً'
                      : 'Authorize an email address with its assigned system role'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {t.auth.fullName} <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={newName}
                  onChange={e => setNewName(e.target.value)}
                  placeholder={isAr ? 'مثال: م. أحمد عبد العزيز' : 'e.g. Eng. Ahmed Al-Aziz'}
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 dark:bg-[#0D1627] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:bg-white dark:focus:bg-[#131F35] focus:border-[#0F2942] dark:focus:border-sky-400 outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {isAr ? 'البريد الإلكتروني المؤسسي (Firebase)' : 'Email Address (Firebase)'}{' '}
                  <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  value={newEmail}
                  onChange={e => setNewEmail(e.target.value)}
                  placeholder="user@company.com"
                  dir="ltr"
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 dark:bg-[#0D1627] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:bg-white dark:focus:bg-[#131F35] focus:border-[#0F2942] dark:focus:border-sky-400 outline-none font-mono text-left"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {isAr
                    ? 'كلمة المرور المبدئية على Firebase (اختياري — 6 أحرف فأكثر)'
                    : 'Initial Firebase Password (Optional — min 6 chars)'}
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  dir="ltr"
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 dark:bg-[#0D1627] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:bg-white dark:focus:bg-[#131F35] focus:border-[#0F2942] dark:focus:border-sky-400 outline-none text-left"
                />
                <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">
                  {isAr
                    ? 'أدخل كلمة مرور لإنشاء الحساب تلقائياً على Firebase وإرسال رابط تفعيل البريد، أو اتركه فارغاً إذا كان الإيميل مسجلاً بالفعل في Firebase Console.'
                    : 'Enter a password to auto-create the Firebase Auth account & send verification email, or leave blank if already registered in Firebase Console.'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {t.auth.role} <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={newRole}
                    onChange={e => setNewRole(e.target.value as UserRole)}
                    className="w-full px-3 py-2.5 text-xs bg-slate-50 dark:bg-[#0D1627] border border-slate-200 dark:border-slate-700 rounded-xl focus:bg-white dark:focus:bg-[#131F35] focus:border-[#0F2942] dark:focus:border-sky-400 outline-none cursor-pointer font-bold text-slate-700 dark:text-slate-100"
                  >
                    <option value="admin">{isAr ? 'مدير نظام (أدمن)' : 'System Admin'}</option>
                    <option value="recruiter">{isAr ? 'مسؤول توظيف' : 'HR Recruiter'}</option>
                    <option value="hiring_manager">{isAr ? 'مدير تعيينات' : 'Hiring Manager'}</option>
                    <option value="viewer">{isAr ? 'مستخدم قراءة فقط' : 'Viewer'}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {t.auth.department}
                  </label>
                  <select
                    value={newDept}
                    onChange={e => setNewDept(e.target.value)}
                    className="w-full px-3 py-2.5 text-xs bg-slate-50 dark:bg-[#0D1627] border border-slate-200 dark:border-slate-700 rounded-xl focus:bg-white dark:focus:bg-[#131F35] focus:border-[#0F2942] dark:focus:border-sky-400 outline-none cursor-pointer text-slate-700 dark:text-slate-100"
                  >
                    <option value="الإدارة العامة والموارد البشرية">
                      {isAr ? 'الإدارة العامة والموارد البشرية' : 'Executive & HR'}
                    </option>
                    <option value="الموارد البشرية والتوظيف">
                      {isAr ? 'الموارد البشرية والتوظيف' : 'HR & Talent'}
                    </option>
                    <option value="الهندسة والمشاريع">
                      {isAr ? 'الهندسة والمشاريع' : 'Engineering & Projects'}
                    </option>
                    <option value="إدارة العقود والمشتريات">
                      {isAr ? 'إدارة العقود والمشتريات' : 'Contracts & Procurement'}
                    </option>
                    <option value="السلامة والصحة المهنية (HSE)">
                      {isAr ? 'السلامة والصحة المهنية' : 'Safety & HSE'}
                    </option>
                    <option value="الإدارة المالية">
                      {isAr ? 'الإدارة المالية' : 'Finance'}
                    </option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {t.auth.phone} ({isAr ? 'اختياري' : 'Optional'})
                </label>
                <input
                  type="tel"
                  value={newPhone}
                  onChange={e => setNewPhone(e.target.value)}
                  placeholder="+966 5x xxx xxxx"
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 dark:bg-[#0D1627] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:bg-white dark:focus:bg-[#131F35] focus:border-[#0F2942] dark:focus:border-sky-400 outline-none"
                />
              </div>

              {/* Firebase Email/Password Notice */}
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200 text-[11px] leading-relaxed flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  {isAr
                    ? 'بمجرد الحفظ وتأكيد البريد الإلكتروني، يستطيع المستخدم الدخول بالبريد وكلمة المرور المسجلة على Firebase وسيحصل تلقائياً على الصلاحية المحددة أعلاه.'
                    : 'Once saved and email-verified, the user can sign in with their Firebase Email & Password and receive the role selected above.'}
                </span>
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {t.auth.cancel}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className={`px-5 py-2 rounded-xl text-white text-xs font-bold shadow-md disabled:opacity-50 ${
                    newRole === 'admin'
                      ? 'bg-purple-700 hover:bg-purple-800 dark:bg-purple-600 dark:hover:bg-purple-500 shadow-purple-700/20'
                      : 'bg-[#0F2942] hover:bg-[#173B5E] dark:bg-sky-600 dark:hover:bg-sky-500 shadow-[#0F2942]/20'
                  }`}
                >
                  {isSubmitting
                    ? isAr
                      ? 'جارٍ الحفظ...'
                      : 'Saving...'
                    : newRole === 'admin'
                    ? isAr
                      ? 'حفظ إيميل الأدمن'
                      : 'Save Admin Email'
                    : isAr
                    ? 'حفظ إيميل المستخدم'
                    : 'Save User Email'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {userToDelete && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="almasa-card rounded-3xl max-w-md w-full p-6 shadow-2xl animate-in zoom-in-95">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {isAr ? 'تأكيد سحب الصلاحية وحذف الإيميل' : 'Confirm Revoke & Delete Email'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">{userToDelete.email}</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 mb-6 leading-relaxed">
              {isAr
                ? `هل أنت متأكد من حذف إيميل (${userToDelete.displayName})؟ لن يتمكن من الدخول إلى النظام بعد الحذف.`
                : `Are you sure you want to remove ${userToDelete.displayName}? They will no longer be able to access the system.`}
            </p>

            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setUserToDelete(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {t.auth.cancel}
              </button>
              <button
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-md shadow-rose-600/20"
              >
                {isAr ? 'تأكيد الحذف' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
