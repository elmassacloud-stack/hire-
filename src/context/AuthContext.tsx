import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { initializeApp, deleteApp } from 'firebase/app';
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  signOut as fbSignOut,
  User as FirebaseUser,
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import firebaseConfig from '../../firebase-applet-config.json';
import { AppUser, AuthorizedEmail, UserRole } from '../types';
import {
  PRIMARY_ADMIN_EMAIL,
  normalizeEmailKey,
  fetchAuthorizedEmailByEmail,
  fetchAuthorizedEmails,
  saveAuthorizedEmail,
  updateAuthorizedEmailLoginMeta,
  deleteAuthorizedEmail,
  saveUserToFirestore,
  deleteUserFromFirestore,
} from '../services/firestoreService';

export interface AddAuthorizedUserInput {
  displayName: string;
  email: string;
  role: UserRole;
  department?: string;
  phone?: string;
  initialPassword?: string;
}

export interface AddAuthorizedUserResult {
  record: AuthorizedEmail;
  firebaseAccountStatus: 'created_and_verification_sent' | 'already_exists_linked' | 'firestore_only';
}

interface AuthContextType {
  currentUser: AppUser | null;
  firebaseUser: FirebaseUser | null;
  loading: boolean;
  authError: string | null;
  authNotice: string | null;
  clearAuthError: () => void;
  clearAuthNotice: () => void;
  authorizedUsers: AuthorizedEmail[];
  primaryAdminEmail: string;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  addAuthorizedUser: (input: AddAuthorizedUserInput) => Promise<AddAuthorizedUserResult>;
  updateAuthorizedUserRole: (email: string, role: UserRole) => Promise<void>;
  toggleAuthorizedUserStatus: (email: string) => Promise<void>;
  deleteAuthorizedUser: (email: string) => Promise<void>;
  refreshAuthorizedUsers: () => Promise<void>;
  isPrimaryAdmin: boolean;
  isAdmin: boolean;
  isRecruiter: boolean;
  isHiringManager: boolean;
  canEditCandidates: boolean;
  canUploadCVs: boolean;
  canExportExcel: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const EMAIL_REGEX = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [authorizedUsers, setAuthorizedUsers] = useState<AuthorizedEmail[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const clearAuthError = () => setAuthError(null);
  const clearAuthNotice = () => setAuthNotice(null);

  const refreshAuthorizedUsers = useCallback(async () => {
    try {
      const list = await fetchAuthorizedEmails();
      setAuthorizedUsers(list);
    } catch (err) {
      console.warn('Could not fetch authorized emails list:', err);
    }
  }, []);

  useEffect(() => {
    // Clean up any legacy unauthenticated local session keys
    try {
      localStorage.removeItem('almasa_logged_user');
      localStorage.removeItem('almasa_demo_user');
    } catch {
      // ignore
    }

    const unsubscribe = onAuthStateChanged(auth, async fbUser => {
      setFirebaseUser(fbUser);

      if (!fbUser) {
        setCurrentUser(null);
        setAuthorizedUsers([]);
        setLoading(false);
        return;
      }

      const cleanEmail = normalizeEmailKey(fbUser.email || '');
      if (!cleanEmail) {
        await fbSignOut(auth);
        setCurrentUser(null);
        setAuthError(
          'تعذر التحقق من البريد الإلكتروني للحساب على Firebase. يرجى المحاولة بحساب مسجل ومعتمد.'
        );
        setLoading(false);
        return;
      }

      // Enforce verified email on Firebase Auth (matches Firestore Security Rules email_verified == true)
      if (!fbUser.emailVerified) {
        let verificationSent = false;
        try {
          await sendEmailVerification(fbUser);
          verificationSent = true;
        } catch (verErr: any) {
          console.warn('Email verification send warning:', verErr?.code || verErr);
        }
        await fbSignOut(auth);
        setCurrentUser(null);
        setAuthorizedUsers([]);
        setAuthError(null);
        setAuthNotice(
          verificationSent
            ? `الحساب (${cleanEmail}) مسجل على Firebase ولكن لم يتم تفعيل البريد الإلكتروني بعد. تم إرسال رابط التفعيل إلى بريدك الإلكتروني — يرجى فتح الرسالة وتأكيد البريد ثم تسجيل الدخول مجدداً.`
            : `الحساب (${cleanEmail}) مسجل على Firebase ولكن البريد الإلكتروني غير مفعل بعد. يرجى فتح رابط التفعيل المرسل مسبقاً إلى بريدك الإلكتروني وتأكيده ثم إعادة المحاولة.`
        );
        setLoading(false);
        return;
      }

      try {
        const isPrimary = cleanEmail === PRIMARY_ADMIN_EMAIL;
        const authDoc = await fetchAuthorizedEmailByEmail(cleanEmail);

        // Enforce strict Admin-managed allowlist on Firestore
        if (!isPrimary && !authDoc) {
          await fbSignOut(auth);
          setCurrentUser(null);
          setAuthorizedUsers([]);
          setAuthError(
            `عذراً، البريد الإلكتروني (${cleanEmail}) غير مضاف في قائمة المصرح لهم بالنظام. فقط مدير النظام (الأدمن) يملك صلاحية إضافة إيميلات المستخدمين.`
          );
          setLoading(false);
          return;
        }

        if (!isPrimary && authDoc && !authDoc.active) {
          await fbSignOut(auth);
          setCurrentUser(null);
          setAuthorizedUsers([]);
          setAuthError(
            `تم إيقاف الحساب (${cleanEmail}) من قِبل مدير النظام. يرجى التواصل مع الأدمن لإعادة التفعيل.`
          );
          setLoading(false);
          return;
        }

        const now = new Date().toISOString();
        const effectiveRole: UserRole = isPrimary ? 'admin' : authDoc!.role;
        const displayName =
          authDoc?.displayName ||
          fbUser.displayName ||
          (isPrimary ? 'مدير النظام الرئيسي' : cleanEmail.split('@')[0]);

        const userProfile: AppUser = {
          uid: fbUser.uid,
          displayName,
          email: cleanEmail,
          role: effectiveRole,
          department:
            authDoc?.department ||
            (isPrimary ? 'الإدارة العامة والموارد البشرية' : 'الموارد البشرية والتوظيف'),
          phone: authDoc?.phone || '',
          active: true,
          addedBy: authDoc?.addedBy || (isPrimary ? 'system' : PRIMARY_ADMIN_EMAIL),
          createdAt: authDoc?.createdAt || now,
          lastLogin: now,
        };

        const loginSyncKey = `almasa_login_synced_${fbUser.uid}`;
        let alreadySyncedThisSession = false;
        try {
          alreadySyncedThisSession = sessionStorage.getItem(loginSyncKey) === '1';
        } catch {
          // ignore
        }

        // Ensure primary admin doc exists on first login; throttle login metadata sync to once per browser session
        if (isPrimary && !authDoc) {
          await saveAuthorizedEmail({
            email: PRIMARY_ADMIN_EMAIL,
            displayName,
            role: 'admin',
            department: userProfile.department,
            phone: userProfile.phone,
            active: true,
            addedBy: 'system',
            uid: fbUser.uid,
            createdAt: now,
            updatedAt: now,
            lastLogin: now,
          });
          await saveUserToFirestore(userProfile);
          try {
            sessionStorage.setItem(loginSyncKey, '1');
          } catch {
            // ignore
          }
        } else if (!alreadySyncedThisSession) {
          if (authDoc) {
            await updateAuthorizedEmailLoginMeta(cleanEmail, fbUser.uid);
          }
          await saveUserToFirestore(userProfile);
          try {
            sessionStorage.setItem(loginSyncKey, '1');
          } catch {
            // ignore
          }
        }

        setAuthError(null);
        setAuthNotice(null);
        setCurrentUser(userProfile);

        // Only admins can load the full authorized emails directory
        if (effectiveRole === 'admin') {
          const list = await fetchAuthorizedEmails();
          setAuthorizedUsers(list);
        } else {
          setAuthorizedUsers([]);
        }
      } catch (err: any) {
        console.error('Authorization verification failed:', err);
        await fbSignOut(auth).catch(() => {});
        setCurrentUser(null);
        setAuthorizedUsers([]);
        setAuthError(
          'تعذر التحقق من صلاحية الحساب مع قاعدة البيانات. يرجى المحاولة مرة أخرى أو التواصل مع مدير النظام.'
        );
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const signInWithEmail = async (email: string, password: string) => {
    setAuthError(null);
    setAuthNotice(null);
    const cleanEmail = normalizeEmailKey(email);
    if (!EMAIL_REGEX.test(cleanEmail)) {
      const msg = 'يرجى إدخال صيغة بريد إلكتروني صحيحة.';
      setAuthError(msg);
      throw new Error(msg);
    }

    if (!password) {
      const msg = 'يرجى إدخال كلمة المرور.';
      setAuthError(msg);
      throw new Error(msg);
    }

    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, cleanEmail, password);
      // onAuthStateChanged verifies emailVerified + Firestore allowlist and sets loading=false
    } catch (err: any) {
      setLoading(false);
      let msg = 'فشل تسجيل الدخول. يرجى التأكد من البريد الإلكتروني وكلمة المرور.';
      if (
        err?.code === 'auth/operation-not-allowed' ||
        err?.code === 'auth/configuration-not-found'
      ) {
        msg =
          'خيار تسجيل الدخول بالبريد الإلكتروني وكلمة المرور غير مفعل حالياً في Firebase Console. يرجى تفعيل (Email/Password) من Authentication → Sign-in method في مشروع Firebase.';
      } else if (
        err?.code === 'auth/user-not-found' ||
        err?.code === 'auth/invalid-credential' ||
        err?.code === 'auth/wrong-password'
      ) {
        msg =
          'البريد الإلكتروني غير مسجل على Firebase أو كلمة المرور غير صحيحة. يُسمح فقط بالدخول للإيميلات المسجلة على Firebase والمعتمدة من الأدمن.';
      } else if (err?.code === 'auth/user-disabled') {
        msg = 'تم تعطيل هذا الحساب على Firebase من قِبل مدير النظام.';
      } else if (err?.code === 'auth/too-many-requests') {
        msg = 'تم تجاوز عدد محاولات الدخول المسموح بها مؤقتاً. يرجى الانتظار قليلاً ثم المحاولة مجدداً.';
      }
      setAuthError(msg);
      throw new Error(msg);
    }
  };

  const resetPassword = async (email: string) => {
    setAuthError(null);
    setAuthNotice(null);
    const cleanEmail = normalizeEmailKey(email);
    if (!EMAIL_REGEX.test(cleanEmail)) {
      const msg = 'يرجى كتابة بريدك الإلكتروني المسجل أولاً ثم الضغط على "نسيت كلمة المرور؟".';
      setAuthError(msg);
      throw new Error(msg);
    }

    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setAuthNotice(
        `إذا كان البريد (${cleanEmail}) مسجلاً على Firebase، فقد تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني.`
      );
    } catch (err: any) {
      let msg = 'تعذر إرسال رابط إعادة تعيين كلمة المرور. يرجى التحقق من إعدادات Firebase.';
      if (err?.code === 'auth/too-many-requests') {
        msg = 'تم إرسال عدة طلبات مؤخراً. يرجى الانتظار بضع دقائق ثم إعادة المحاولة.';
      }
      setAuthError(msg);
      throw new Error(msg);
    }
  };

  const signOut = async () => {
    try {
      await fbSignOut(auth);
    } catch (err) {
      console.warn('Firebase signout warning:', err);
    } finally {
      setCurrentUser(null);
      setFirebaseUser(null);
      setAuthorizedUsers([]);
      setAuthError(null);
      setAuthNotice(null);
    }
  };

  // -------------------------------------------------------------
  // Admin-Only User & Admin Email Provisioning
  // -------------------------------------------------------------
  const isPrimaryAdmin =
    Boolean(currentUser) && normalizeEmailKey(currentUser!.email) === PRIMARY_ADMIN_EMAIL;
  const isAdmin = currentUser?.role === 'admin';
  const isRecruiter = currentUser?.role === 'recruiter' || isAdmin;
  const isHiringManager = currentUser?.role === 'hiring_manager';
  const canEditCandidates = isAdmin || isRecruiter;
  const canUploadCVs = isAdmin || isRecruiter;
  const canExportExcel = isAdmin || isRecruiter || isHiringManager;

  const addAuthorizedUser = async (
    input: AddAuthorizedUserInput
  ): Promise<AddAuthorizedUserResult> => {
    if (!isAdmin || !currentUser) {
      throw new Error('صلاحية إضافة المستخدمين محصورة بمدير النظام (الأدمن) فقط.');
    }

    const cleanEmail = normalizeEmailKey(input.email);
    if (!EMAIL_REGEX.test(cleanEmail)) {
      throw new Error('يرجى إدخال صيغة بريد إلكتروني صحيحة (مثال: user@company.com).');
    }

    const cleanName = input.displayName.trim();
    if (!cleanName) {
      throw new Error('يرجى إدخال الاسم الكامل للمستخدم.');
    }

    const alreadyExists = authorizedUsers.some(
      u => normalizeEmailKey(u.email) === cleanEmail
    );
    if (alreadyExists) {
      throw new Error(`البريد الإلكتروني (${cleanEmail}) مضاف بالفعل في قائمة المصرح لهم.`);
    }

    let provisionedUid: string | null = null;
    let firebaseAccountStatus: AddAuthorizedUserResult['firebaseAccountStatus'] = 'firestore_only';

    // If Admin entered an initial password, provision the real Firebase Auth account via an isolated secondary app
    const initialPassword = (input.initialPassword || '').trim();
    if (initialPassword.length > 0) {
      if (initialPassword.length < 6) {
        throw new Error('كلمة المرور المبدئية لحساب Firebase يجب ألا تقل عن 6 أحرف.');
      }

      const secondaryApp = initializeApp(firebaseConfig, `almasa_provision_${Date.now()}`);
      try {
        const secondaryAuth = getAuth(secondaryApp);
        const cred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, initialPassword);
        provisionedUid = cred.user.uid;
        try {
          await sendEmailVerification(cred.user);
        } catch (verErr) {
          console.warn('Secondary verification email warning:', verErr);
        }
        await fbSignOut(secondaryAuth);
        firebaseAccountStatus = 'created_and_verification_sent';
      } catch (err: any) {
        if (err?.code === 'auth/email-already-in-use') {
          firebaseAccountStatus = 'already_exists_linked';
        } else if (err?.code === 'auth/operation-not-allowed') {
          throw new Error(
            'يرجى تفعيل موفر (Email/Password) أولاً من Firebase Console → Authentication → Sign-in method.'
          );
        } else {
          throw new Error(
            err?.message || 'تعذر إنشاء الحساب على Firebase Authentication.'
          );
        }
      } finally {
        await deleteApp(secondaryApp).catch(() => {});
      }
    }

    const now = new Date().toISOString();
    const record: AuthorizedEmail = {
      email: cleanEmail,
      displayName: cleanName,
      role: input.role,
      department: input.department?.trim() || 'الموارد البشرية والتوظيف',
      phone: input.phone?.trim() || '',
      active: true,
      addedBy: currentUser.email,
      uid: provisionedUid,
      createdAt: now,
      updatedAt: now,
      lastLogin: null,
    };

    await saveAuthorizedEmail(record);
    await refreshAuthorizedUsers();
    return { record, firebaseAccountStatus };
  };

  const updateAuthorizedUserRole = async (email: string, role: UserRole) => {
    if (!isAdmin) {
      throw new Error('صلاحية تعديل الأدوار محصورة بمدير النظام (الأدمن) فقط.');
    }
    const cleanEmail = normalizeEmailKey(email);
    if (cleanEmail === PRIMARY_ADMIN_EMAIL) {
      throw new Error('لا يمكن تغيير صلاحية الأدمن الرئيسي للنظام.');
    }
    const existing = authorizedUsers.find(u => normalizeEmailKey(u.email) === cleanEmail);
    if (!existing) return;

    const updated: AuthorizedEmail = {
      ...existing,
      role,
      updatedAt: new Date().toISOString(),
    };
    await saveAuthorizedEmail(updated);
    if (existing.uid) {
      await saveUserToFirestore({
        uid: existing.uid,
        displayName: existing.displayName,
        email: cleanEmail,
        role,
        department: existing.department,
        phone: existing.phone,
        active: existing.active,
        createdAt: existing.createdAt,
        lastLogin: existing.lastLogin || undefined,
      });
    }
    await refreshAuthorizedUsers();
  };

  const toggleAuthorizedUserStatus = async (email: string) => {
    if (!isAdmin) {
      throw new Error('صلاحية تفعيل/إيقاف الحسابات محصورة بمدير النظام (الأدمن) فقط.');
    }
    const cleanEmail = normalizeEmailKey(email);
    if (cleanEmail === PRIMARY_ADMIN_EMAIL) {
      throw new Error('لا يمكن إيقاف حساب الأدمن الرئيسي للنظام.');
    }
    if (currentUser && normalizeEmailKey(currentUser.email) === cleanEmail) {
      throw new Error('لا يمكنك إيقاف حسابك الحالي.');
    }
    const existing = authorizedUsers.find(u => normalizeEmailKey(u.email) === cleanEmail);
    if (!existing) return;

    const updated: AuthorizedEmail = {
      ...existing,
      active: !existing.active,
      updatedAt: new Date().toISOString(),
    };
    await saveAuthorizedEmail(updated);
    if (existing.uid) {
      await saveUserToFirestore({
        uid: existing.uid,
        displayName: existing.displayName,
        email: cleanEmail,
        role: existing.role,
        department: existing.department,
        phone: existing.phone,
        active: updated.active,
        createdAt: existing.createdAt,
        lastLogin: existing.lastLogin || undefined,
      });
    }
    await refreshAuthorizedUsers();
  };

  const deleteAuthorizedUser = async (email: string) => {
    if (!isAdmin) {
      throw new Error('صلاحية حذف المستخدمين محصورة بمدير النظام (الأدمن) فقط.');
    }
    const cleanEmail = normalizeEmailKey(email);
    if (cleanEmail === PRIMARY_ADMIN_EMAIL) {
      throw new Error('لا يمكن حذف حساب الأدمن الرئيسي للنظام.');
    }
    if (currentUser && normalizeEmailKey(currentUser.email) === cleanEmail) {
      throw new Error('لا يمكنك حذف حسابك الحالي.');
    }

    const existing = authorizedUsers.find(u => normalizeEmailKey(u.email) === cleanEmail);
    await deleteAuthorizedEmail(cleanEmail);
    if (existing?.uid) {
      await deleteUserFromFirestore(existing.uid);
    }
    await refreshAuthorizedUsers();
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        firebaseUser,
        loading,
        authError,
        authNotice,
        clearAuthError,
        clearAuthNotice,
        authorizedUsers,
        primaryAdminEmail: PRIMARY_ADMIN_EMAIL,
        signInWithEmail,
        resetPassword,
        signOut,
        addAuthorizedUser,
        updateAuthorizedUserRole,
        toggleAuthorizedUserStatus,
        deleteAuthorizedUser,
        refreshAuthorizedUsers,
        isPrimaryAdmin,
        isAdmin,
        isRecruiter,
        isHiringManager,
        canEditCandidates,
        canUploadCVs,
        canExportExcel,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
