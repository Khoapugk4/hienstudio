import {
  createUserWithEmailAndPassword,
  getRedirectResult,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
} from 'firebase/firestore';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { auth, db, googleProvider } from '../lib/firebase';
import { ADMIN_EMAIL, mapFirebaseAuthMessage } from '../lib/rbac';
import type { AccountStatus, UserProfileData, UserRole } from '../types/store';

interface AuthContextValue {
  user: User | null;
  profile: UserProfileData | null;
  role: UserRole;
  status: AccountStatus;
  loading: boolean;
  authReady: boolean;
  isBootstrappedAdmin: boolean;
  isAdmin: boolean;
  isStaff: boolean;
  isStaffOrAdmin: boolean;
  isLocked: boolean;
  isEmailVerified: boolean;
  login: (email: string, password: string) => Promise<UserRole>;
  register: (input: {
    fullName: string;
    email: string;
    password: string;
    phone?: string;
  }) => Promise<void>;
  loginWithGoogle: () => Promise<UserRole>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function tsToIso(val: unknown): string | undefined {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (val && typeof val === 'object' && 'seconds' in val) {
    return new Date((val as { seconds: number }).seconds * 1000).toISOString();
  }
  return undefined;
}

export function isVerifiedBootstrappedAdmin(u: User | null | undefined): boolean {
  return Boolean(u && u.emailVerified && u.email?.toLowerCase() === ADMIN_EMAIL);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileData | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileLoadedUid, setProfileLoadedUid] = useState<string | null>(null);
  const registeringUidRef = useRef<string | null>(null);

  useEffect(() => {
    void getRedirectResult(auth).catch(() => undefined);
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setProfile(null);
        setProfileLoadedUid(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;
    const uid = user.uid;
    const userRef = doc(db, 'users', uid);
    const bootAdmin = isVerifiedBootstrappedAdmin(user);

    const unsub = onSnapshot(
      userRef,
      (snap) => {
        if (!snap.exists()) {
          // Wait for register() to write fullName & phone before auto-creating fallback doc
          if (registeringUidRef.current === uid) {
            return;
          }
          const fallbackName = (
            user.displayName ||
            user.email?.split('@')[0] ||
            'Khách hàng HIÊN'
          ).slice(0, 80);
          const initialRole: UserRole = bootAdmin ? 'admin' : 'customer';
          const initialProfile: UserProfileData = {
            uid,
            displayName: fallbackName,
            fullName: fallbackName,
            email: (user.email || '').slice(0, 160),
            phone: '',
            defaultAddress: '',
            defaultCity: '',
            wishlist: [],
            role: initialRole,
            status: 'active',
          };
          void setDoc(userRef, {
            uid,
            displayName: fallbackName,
            fullName: fallbackName,
            email: (user.email || '').slice(0, 160),
            phone: '',
            defaultAddress: '',
            defaultCity: '',
            wishlist: [],
            role: initialRole,
            status: 'active',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }).catch(() => undefined);
          setProfile(initialProfile);
          setProfileLoadedUid(uid);
          return;
        }

        const data = snap.data();
        const rawRole = String(data.role || 'customer');
        const resolvedRole: UserRole =
          bootAdmin
            ? 'admin'
            : rawRole === 'admin' || rawRole === 'user' || rawRole === 'customer'
              ? rawRole
              : 'customer';
        const resolvedStatus: AccountStatus =
          bootAdmin ? 'active' : data.status === 'locked' ? 'locked' : 'active';
        const resolvedName = String(
          data.fullName || data.displayName || user.displayName || 'Khách hàng HIÊN',
        );

        setProfile({
          uid,
          displayName: resolvedName,
          fullName: resolvedName,
          email: String(data.email || user.email || ''),
          phone: String(data.phone || ''),
          defaultAddress: String(data.defaultAddress || ''),
          defaultCity: String(data.defaultCity || ''),
          wishlist: Array.isArray(data.wishlist) ? data.wishlist.map(String) : [],
          role: resolvedRole,
          status: resolvedStatus,
          createdAtIso: tsToIso(data.createdAt),
        });
        setProfileLoadedUid(uid);
      },
      (err) => {
        console.error('AuthContext users listener error:', err);
        setProfileLoadedUid(uid);
      },
    );
    return unsub;
  }, [authReady, user]);

  const loading = !authReady || Boolean(user && profileLoadedUid !== user.uid);
  const isBootstrappedAdmin = isVerifiedBootstrappedAdmin(user);
  const role: UserRole = isBootstrappedAdmin ? 'admin' : (profile?.role ?? 'customer');
  const status: AccountStatus = isBootstrappedAdmin ? 'active' : (profile?.status ?? 'active');
  const isLocked = Boolean(user && status === 'locked');
  const isAdmin = Boolean(user && !isLocked && (isBootstrappedAdmin || role === 'admin'));
  const isStaff = Boolean(user && !isLocked && role === 'user');
  const isStaffOrAdmin = isAdmin || isStaff;
  const isEmailVerified = Boolean(user?.emailVerified);

  const resolveUserRoleNow = useCallback(async (u: User): Promise<UserRole> => {
    if (isVerifiedBootstrappedAdmin(u)) return 'admin';
    try {
      const { getDoc } = await import('firebase/firestore');
      const snap = await getDoc(doc(db, 'users', u.uid));
      if (snap.exists()) {
        const r = String(snap.data().role || 'customer');
        if (r === 'admin' || r === 'user' || r === 'customer') return r;
      }
    } catch {
      // ignore and default to customer
    }
    return 'customer';
  }, []);

  const login = useCallback(
    async (email: string, password: string): Promise<UserRole> => {
      try {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        return await resolveUserRoleNow(cred.user);
      } catch (err: unknown) {
        const fbErr = err as { code?: string };
        throw new Error(mapFirebaseAuthMessage(fbErr?.code || 'auth/unknown'));
      }
    },
    [resolveUserRoleNow],
  );

  const register = useCallback(
    async (input: {
      fullName: string;
      email: string;
      password: string;
      phone?: string;
    }): Promise<void> => {
      try {
        const cred = await createUserWithEmailAndPassword(
          auth,
          input.email.trim(),
          input.password,
        );
        registeringUidRef.current = cred.user.uid;
        const cleanName = input.fullName.trim().slice(0, 80);
        const cleanPhone = (input.phone || '').trim().slice(0, 24);
        await updateProfile(cred.user, { displayName: cleanName }).catch(() => undefined);
        await setDoc(doc(db, 'users', cred.user.uid), {
          uid: cred.user.uid,
          displayName: cleanName,
          fullName: cleanName,
          email: input.email.trim().slice(0, 160),
          phone: cleanPhone,
          defaultAddress: '',
          defaultCity: '',
          wishlist: [],
          role: 'customer',
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err: unknown) {
        const fbErr = err as { code?: string };
        throw new Error(mapFirebaseAuthMessage(fbErr?.code || 'auth/unknown'));
      } finally {
        registeringUidRef.current = null;
      }
    },
    [],
  );

  const loginWithGoogle = useCallback(async (): Promise<UserRole> => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      return await resolveUserRoleNow(cred.user);
    } catch (err: unknown) {
      const fbErr = err as { code?: string };
      const code = fbErr?.code || 'auth/unknown';
      if (code === 'auth/popup-blocked') {
        await signInWithRedirect(auth, googleProvider);
        return 'customer';
      }
      throw new Error(mapFirebaseAuthMessage(code));
    }
  }, [resolveUserRoleNow]);

  const logout = useCallback(async () => {
    await signOut(auth);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      role,
      status,
      loading,
      authReady,
      isBootstrappedAdmin,
      isAdmin,
      isStaff,
      isStaffOrAdmin,
      isLocked,
      isEmailVerified,
      login,
      register,
      loginWithGoogle,
      logout,
    }),
    [
      user,
      profile,
      role,
      status,
      loading,
      authReady,
      isBootstrappedAdmin,
      isAdmin,
      isStaff,
      isStaffOrAdmin,
      isLocked,
      isEmailVerified,
      login,
      register,
      loginWithGoogle,
      logout,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
