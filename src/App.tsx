import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getRedirectResult,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updatePassword,
  updateProfile,
  type User,
} from 'firebase/auth';
import { ArrowRight, MessageSquare, Search, SlidersHorizontal, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AccountModal } from './components/AccountModal';
import { AdminPage } from './components/AdminPage';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutModal } from './components/CheckoutModal';
import { CompareModal } from './components/CompareModal';
import { CustomerChatDrawer } from './components/CustomerChatDrawer';
import type { EditPendingOrderPayload } from './components/EditOrderModal';
import { Header } from './components/Header';
import { OrderTrackingModal } from './components/OrderTrackingModal';
import { ProductCard } from './components/ProductCard';
import { ProductDetailModal } from './components/ProductDetailModal';
import { StorefrontHeroMedia } from './components/ProductVisual';
import { ProtectedRoute } from './components/ProtectedRoute';
import { ShopTheRoomSection } from './components/ShopTheRoomSection';
import { useAuth } from './contexts/AuthContext';
import { AdminWorkspacePage } from './pages/AdminWorkspacePage';
import { BespokeQuotePage } from './pages/BespokeQuotePage';
import { CheckoutPage } from './pages/CheckoutPage';
import { ExplorePage } from './pages/ExplorePage';
import { ForbiddenPage } from './pages/ForbiddenPage';
import { ItemDetailPage } from './pages/ItemDetailPage';
import { LoginPage } from './pages/LoginPage';
import { MyOrdersPage } from './pages/MyOrdersPage';
import { ProfilePage } from './pages/ProfilePage';
import { RegisterPage } from './pages/RegisterPage';
import { StaffWorkspacePage } from './pages/StaffWorkspacePage';
import {
  CATALOG_PRODUCTS,
  MATERIAL_FILTERS,
  PRODUCT_CATEGORIES,
  SEED_REVIEWS,
} from './data/catalog';
import { uploadChatMediaFile } from './lib/chatMedia';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './lib/firebase';
import { formatVnd, STORE_VOUCHERS } from './lib/format';
import { pushNotification, STAFF_ADMIN_INBOX } from './lib/notifications';
import { ORDER_STATUS_LABELS } from './lib/rbac';
import type {
  ActivityLogAction,
  ActivityLogRecord,
  ActivityLogTargetType,
  AfterSalesStatus,
  AfterSalesType,
  AuthErrorState,
  CartEntry,
  ChatAttachment,
  ChatMessageRecord,
  ChatOrderRef,
  ChatThreadRecord,
  CustomerCrmTag,
  CustomerNoteRecord,
  InquiryRecord,
  InquiryStatus,
  InquiryType,
  OrderAfterSalesRequest,
  OrderLineItem,
  OrderRecord,
  OrderStatus,
  PaymentLedgerRecord,
  PaymentLedgerSource,
  PaymentMethod,
  PaymentStatus,
  Product,
  ProductCategory,
  ProductReview,
  ProductSpec,
  ProductVariant,
  ShippingEventRecord,
  ShippingEventSource,
  StoreSettingsRecord,
  UserProfileData,
  VatInvoiceInfo,
  VoucherRecord,
} from './types/store';

const LS_CART_KEY = 'hien_studio_cart_v1';
const LS_WISHLIST_KEY = 'hien_studio_wishlist_v1';
const LS_GUEST_ORDERS_KEY = 'hien_studio_guest_orders_v1';
const LS_PENDING_REG_PREFIX = 'hien_pending_reg_';
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const ADMIN_EMAIL = 'traigautchin1983@gmail.com';

function isUserAdmin(u: User | null | undefined): boolean {
  return Boolean(u && u.emailVerified && u.email?.toLowerCase() === ADMIN_EMAIL);
}

function mapFirebaseAuthMessage(code: string): string {
  switch (code) {
    case 'auth/email-already-in-use':
      return 'Email này đã được đăng ký tài khoản. Vui lòng chuyển sang tab Đăng nhập.';
    case 'auth/invalid-email':
      return 'Địa chỉ email không đúng định dạng.';
    case 'auth/weak-password':
      return 'Mật khẩu quá yếu. Vui lòng dùng tối thiểu 6 ký tự.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Email hoặc mật khẩu không chính xác.';
    case 'auth/too-many-requests':
      return 'Bạn đã thử quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.';
    case 'auth/requires-recent-login':
      return 'Vì lý do bảo mật, vui lòng đăng xuất rồi đăng nhập lại trước khi đổi mật khẩu.';
    case 'auth/operation-not-allowed':
      return 'Phương thức đăng nhập Email/Mật khẩu chưa được bật trong Firebase Authentication.';
    default:
      return `Xác thực không thành công (${code}). Vui lòng thử lại.`;
  }
}

type PriceRangeKey = 'all' | 'under3m' | '3m_6m' | 'over6m';
type SortKey = 'featured' | 'price_asc' | 'price_desc' | 'rating_desc';

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (val && typeof val === 'object' && 'seconds' in val) {
    const secs = (val as { seconds: number }).seconds;
    return new Date(secs * 1000).toISOString();
  }
  return new Date().toISOString();
}

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    role: authRole,
    isAdmin: authIsAdmin,
    isStaff: authIsStaff,
    isStaffOrAdmin: authIsStaffOrAdmin,
    isLocked: authIsLocked,
  } = useAuth();

  // Navigation Page Mode
  const [pageMode, setPageMode] = useState<'store' | 'admin'>('store');

  // Auth & User Profile State
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authRefreshSeq, setAuthRefreshSeq] = useState(0);
  const [profile, setProfile] = useState<UserProfileData | null>(null);

  // Storefront Data State
  const [productOverrides, setProductOverrides] = useState<Record<string, Partial<Product>>>({});
  const [productsLoaded, setProductsLoaded] = useState(false);
  const [salesByKey, setSalesByKey] = useState<Record<string, number>>({});
  const [cloudVouchers, setCloudVouchers] = useState<Record<string, VoucherRecord>>({});
  const [deletedVoucherCodes, setDeletedVoucherCodes] = useState<string[]>([]);
  const [storeSettings, setStoreSettings] = useState<StoreSettingsRecord>({
    id: 'default',
    deletedVoucherCodes: [],
    announcementEnabled: false,
    announcementText: '',
    updatedAtIso: new Date().toISOString(),
  });
  const [inquiries, setInquiries] = useState<InquiryRecord[]>([]);
  const [paymentLedger, setPaymentLedger] = useState<PaymentLedgerRecord[]>([]);
  const [shippingEvents, setShippingEvents] = useState<ShippingEventRecord[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogRecord[]>([]);
  const [customerNotes, setCustomerNotes] = useState<Record<string, CustomerNoteRecord>>({});
  const [cart, setCart] = useState<CartEntry[]>(() => readLocalJson<CartEntry[]>(LS_CART_KEY, []));
  const [wishlist, setWishlist] = useState<string[]>(() =>
    readLocalJson<string[]>(LS_WISHLIST_KEY, []),
  );
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [guestOrders, setGuestOrders] = useState<OrderRecord[]>(() =>
    readLocalJson<OrderRecord[]>(LS_GUEST_ORDERS_KEY, []),
  );
  const [cloudOrders, setCloudOrders] = useState<OrderRecord[]>([]);
  const [adminOrders, setAdminOrders] = useState<OrderRecord[]>([]);
  const [cloudReviews, setCloudReviews] = useState<ProductReview[]>([]);

  // Filter & Search State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ProductCategory>('Tất cả');
  const [selectedMaterial, setSelectedMaterial] = useState<string>('Tất cả chất liệu');
  const [priceRange, setPriceRange] = useState<PriceRangeKey>('all');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>('featured');
  const [showFiltersMobile, setShowFiltersMobile] = useState(false);

  // Cart & Promo State
  const [appliedVoucher, setAppliedVoucher] = useState('');
  const [shippingZone, setShippingZone] = useState<'urban' | 'province'>('urban');

  // Modal / Drawer State
  const [activeProduct, setActiveProduct] = useState<{
    product: Product;
    variantId?: string;
  } | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [trackingOpen, setTrackingOpen] = useState(false);
  const [trackingLookup, setTrackingLookup] = useState<{
    orderCode: string;
    phoneLast4: string;
  } | null>(null);
  const [accountModal, setAccountModal] = useState<{
    open: boolean;
    tab: 'profile' | 'wishlist' | 'orders';
  }>({ open: false, tab: 'profile' });

  // Live Support Chat State
  const [chatOpen, setChatOpen] = useState(false);
  const [chatPreselectedOrder, setChatPreselectedOrder] = useState<OrderRecord | null>(null);
  const [customerChatThread, setCustomerChatThread] = useState<ChatThreadRecord | null>(null);
  const [customerChatMessages, setCustomerChatMessages] = useState<ChatMessageRecord[]>([]);
  const [adminChats, setAdminChats] = useState<ChatThreadRecord[]>([]);

  // Newsletter & Toast
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterDone, setNewsletterDone] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [authError, setAuthError] = useState<AuthErrorState | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  // Persist guest states locally
  useEffect(() => {
    localStorage.setItem(LS_CART_KEY, JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    localStorage.setItem(LS_WISHLIST_KEY, JSON.stringify(wishlist));
  }, [wishlist]);

  useEffect(() => {
    localStorage.setItem(LS_GUEST_ORDERS_KEY, JSON.stringify(guestOrders));
  }, [guestOrders]);

  // Auth listener + redirect result recovery
  useEffect(() => {
    void getRedirectResult(auth)
      .then((res) => {
        if (res?.user) {
          setAuthError(null);
          if (isUserAdmin(res.user)) {
            setAccountModal((prev) => ({ ...prev, open: false }));
            setPageMode('admin');
            window.scrollTo({ top: 0, behavior: 'smooth' });
            showToast('Đã nhận diện tài khoản Quản trị viên.');
          } else {
            showToast('Đăng nhập thành công.');
          }
        }
      })
      .catch((err: unknown) => {
        const fbErr = err as { code?: string; message?: string };
        const domain = typeof window !== 'undefined' ? window.location.hostname : '';
        if (fbErr?.code === 'auth/unauthorized-domain') {
          setAuthError({
            code: fbErr.code,
            domain,
            message: `Tên miền "${domain}" chưa được cấp phép trong Firebase Authentication. Hãy thêm tên miền này vào Authorized domains trong Firebase Console rồi thử lại.`,
          });
        }
      });

    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        setAuthError(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [showToast]);

  // Confirmed Phase 1 choice: Allow immediate customer access after Email/Password registration without blocking on email link verification.
  // Note: bootstrapped email admin (traigautchin1983@gmail.com) strictly retains emailVerified == true check.
  const isEmailVerified = Boolean(user && !authIsLocked && authRefreshSeq >= 0);
  const hasPasswordProvider = Boolean(
    user?.providerData?.some((p) => p.providerId === 'password'),
  );
  const isAdmin = Boolean(isUserAdmin(user) || authIsAdmin);
  const isStaff = Boolean(!isAdmin && authIsStaff);
  const isStaffOrAdmin = Boolean(isAdmin || authIsStaffOrAdmin);

  useEffect(() => {
    if (authReady && !isAdmin && pageMode === 'admin') {
      setPageMode('store');
    }
  }, [authReady, isAdmin, pageMode]);

  // Public Catalog Overrides, Sales & Vouchers Listeners
  useEffect(() => {
    const path = 'products';
    const q = query(collection(db, path), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const next: Record<string, Partial<Product>> = {};
        snap.docs.forEach((d) => {
          const data = d.data();
          next[d.id] = {
            id: d.id,
            sku: String(data.sku || ''),
            name: String(data.name || ''),
            subtitle: data.subtitle ? String(data.subtitle) : undefined,
            category: data.category as Exclude<ProductCategory, 'Tất cả'>,
            price: Number(data.price || 0),
            compareAtPrice:
              data.compareAtPrice !== undefined ? Number(data.compareAtPrice) : undefined,
            image: data.image ? String(data.image) : undefined,
            blueprintCode:
              data.blueprintCode === 'ARCH-07' || data.blueprintCode === 'ARCH-08'
                ? data.blueprintCode
                : undefined,
            dimensions: data.dimensions ? String(data.dimensions) : undefined,
            weight: data.weight ? String(data.weight) : undefined,
            leadTime: data.leadTime ? String(data.leadTime) : undefined,
            careGuide: data.careGuide ? String(data.careGuide) : undefined,
            description: data.description ? String(data.description) : undefined,
            craftStory: data.craftStory ? String(data.craftStory) : undefined,
            editionNote: data.editionNote ? String(data.editionNote) : undefined,
            featuredRank:
              typeof data.featuredRank === 'number' ? data.featuredRank : undefined,
            materials: Array.isArray(data.materials)
              ? data.materials.map(String).filter(Boolean)
              : undefined,
            active: data.active !== false,
            isPublished: data.isPublished !== false,
            createdBy: data.createdBy ? String(data.createdBy) : undefined,
            variants: Array.isArray(data.variants)
              ? (data.variants as ProductVariant[])
              : undefined,
            specs: Array.isArray(data.specs) ? (data.specs as ProductSpec[]) : undefined,
          };
        });
        setProductOverrides(next);
        setProductsLoaded(true);
      },
      (err) => {
        setProductsLoaded(true);
        handleFirestoreError(err, OperationType.LIST, path);
      },
    );
    return unsub;
  }, []);

  useEffect(() => {
    const path = 'product_sales';
    const unsub = onSnapshot(
      query(collection(db, path), limit(100)),
      (snap) => {
        const next: Record<string, number> = {};
        snap.docs.forEach((d) => {
          next[d.id] = Number(d.data().soldCount || 0);
        });
        setSalesByKey(next);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, path),
    );
    return unsub;
  }, []);

  useEffect(() => {
    const path = 'vouchers';
    const unsub = onSnapshot(
      query(collection(db, path), limit(40)),
      (snap) => {
        const next: Record<string, VoucherRecord> = {};
        snap.docs.forEach((d) => {
          const data = d.data();
          next[d.id] = {
            code: String(data.code || d.id),
            label: String(data.label || ''),
            type: data.type as VoucherRecord['type'],
            value: Number(data.value || 0),
            minSubtotal: Number(data.minSubtotal || 0),
            maxUses: Number(data.maxUses || 0),
            usedCount: Number(data.usedCount || 0),
            active: data.active !== false,
          };
        });
        setCloudVouchers(next);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, path),
    );
    return unsub;
  }, []);

  // Persistent Store Settings Listener (deleted default vouchers & announcement banner)
  useEffect(() => {
    const settingsPath = 'store_settings/default';
    const unsub = onSnapshot(
      doc(db, 'store_settings', 'default'),
      (snap) => {
        if (!snap.exists()) {
          setDeletedVoucherCodes([]);
          setStoreSettings({
            id: 'default',
            deletedVoucherCodes: [],
            announcementEnabled: false,
            announcementText: '',
            updatedAtIso: new Date().toISOString(),
          });
          return;
        }
        const data = snap.data();
        const deleted = Array.isArray(data.deletedVoucherCodes)
          ? data.deletedVoucherCodes.map((c) => String(c).toUpperCase()).slice(0, 50)
          : [];
        setDeletedVoucherCodes(deleted);
        setStoreSettings({
          id: snap.id,
          deletedVoucherCodes: deleted,
          announcementEnabled: Boolean(data.announcementEnabled),
          announcementText: String(data.announcementText || ''),
          storeBrandName: data.storeBrandName ? String(data.storeBrandName) : undefined,
          heroEyebrow: data.heroEyebrow ? String(data.heroEyebrow) : undefined,
          heroTitle: data.heroTitle ? String(data.heroTitle) : undefined,
          heroSubtitle: data.heroSubtitle ? String(data.heroSubtitle) : undefined,
          heroImage: data.heroImage ? String(data.heroImage) : undefined,
          heroCtaText: data.heroCtaText ? String(data.heroCtaText) : undefined,
          updatedByEmail: data.updatedByEmail ? String(data.updatedByEmail) : undefined,
          updatedAtIso: timestampToIso(data.updatedAt),
        });
      },
      (err) => handleFirestoreError(err, OperationType.GET, settingsPath),
    );
    return unsub;
  }, []);

  const allVouchers = useMemo(() => {
    const mergedMap = new Map<string, VoucherRecord>();
    STORE_VOUCHERS.forEach((v) => {
      if (!deletedVoucherCodes.includes(v.code)) {
        mergedMap.set(v.code, v);
      }
    });
    Object.values(cloudVouchers).forEach((v) => {
      mergedMap.set(v.code, v);
    });
    return Array.from(mergedMap.values());
  }, [cloudVouchers, deletedVoucherCodes]);

  // Live Merged Catalog with Real-Time Sold Stock Deduction
  const allProducts = useMemo(() => {
    const applyLiveStock = (productId: string, variants: ProductVariant[]) =>
      variants.map((v) => {
        const sold = salesByKey[`${productId}__${v.id}`] ?? 0;
        return {
          ...v,
          stock: Math.max(0, v.stock - sold),
        };
      });

    const mergedBase = CATALOG_PRODUCTS.map((base) => {
      const ov = productOverrides[base.id];
      if (!ov) {
        return { ...base, active: true, variants: applyLiveStock(base.id, base.variants) };
      }
      const rawVariants =
        ov.variants && ov.variants.length > 0
          ? ov.variants.map((ovVar) => {
              const baseMatch = base.variants.find((bv) => bv.id === ovVar.id);
              return baseMatch
                ? { ...baseMatch, ...ovVar, image: ovVar.image || baseMatch.image }
                : ovVar;
            })
          : base.variants;

      return {
        ...base,
        name: ov.name || base.name,
        sku: ov.sku || base.sku,
        subtitle: ov.subtitle ?? base.subtitle,
        category: ov.category || base.category,
        price: ov.price ?? base.price,
        compareAtPrice: ov.compareAtPrice ?? base.compareAtPrice,
        image: ov.image || base.image,
        blueprintCode: ov.blueprintCode ?? base.blueprintCode,
        dimensions: ov.dimensions ?? base.dimensions,
        weight: ov.weight ?? base.weight,
        leadTime: ov.leadTime ?? base.leadTime,
        careGuide: ov.careGuide ?? base.careGuide,
        description: ov.description ?? base.description,
        craftStory: ov.craftStory ?? base.craftStory,
        editionNote: ov.editionNote ?? base.editionNote,
        featuredRank: ov.featuredRank ?? base.featuredRank,
        materials: ov.materials && ov.materials.length > 0 ? ov.materials : base.materials,
        active: ov.active ?? true,
        isPublished: ov.isPublished ?? true,
        createdBy: ov.createdBy,
        variants: applyLiveStock(base.id, rawVariants),
        specs: ov.specs && ov.specs.length > 0 ? ov.specs : base.specs,
      };
    });

    const customProducts: Product[] = Object.values(productOverrides)
      .filter((ov) => ov.id && !CATALOG_PRODUCTS.some((b) => b.id === ov.id))
      .map((ov, idx) => {
        const rawVars =
          ov.variants && ov.variants.length > 0
            ? ov.variants
            : [
                {
                  id: `${ov.id}_v1`,
                  label: 'Phiên bản tiêu chuẩn',
                  material: 'Hoàn thiện tiêu chuẩn',
                  swatchHex: '#141413',
                  priceDelta: 0,
                  stock: 5,
                },
              ];
        return {
          id: ov.id!,
          sku: ov.sku || `HS-CST-${idx + 1}`,
          name: ov.name || 'Sản phẩm xưởng mới',
          subtitle: ov.subtitle || 'Chế tác theo đơn tại HIÊN STUDIO',
          category: ov.category || 'Gốm thủ công',
          price: ov.price ?? 2500000,
          compareAtPrice: ov.compareAtPrice,
          image: ov.image,
          blueprintCode: ov.blueprintCode,
          editionNote: ov.editionNote || undefined,
          active: ov.active ?? true,
          isPublished: ov.isPublished ?? true,
          createdBy: ov.createdBy,
          featuredRank: ov.featuredRank ?? 100 + idx,
          materials: ov.materials && ov.materials.length > 0 ? ov.materials : ['Thủ công'],
          dimensions: ov.dimensions || 'Theo tiêu chuẩn xưởng',
          weight: ov.weight || '2.0 kg',
          leadTime: ov.leadTime || 'Giao trong 2–4 ngày',
          careGuide: ov.careGuide || 'Lau khô bằng khăn mềm.',
          description: ov.description || ov.subtitle || 'Sản phẩm chế tác giới hạn từ HIÊN STUDIO.',
          craftStory: ov.craftStory || 'Sản xuất thủ công trực tiếp tại xưởng gia đình.',
          variants: applyLiveStock(ov.id!, rawVars),
          specs:
            ov.specs && ov.specs.length > 0
              ? ov.specs
              : [{ label: 'Xuất xứ', value: 'HIÊN STUDIO' }],
          baseRating: 5.0,
          baseReviewCount: 0,
        };
      });

    return [...mergedBase, ...customProducts];
  }, [productOverrides, salesByKey]);

  const activeStoreProducts = useMemo(
    () => allProducts.filter((p) => p.active !== false && p.isPublished !== false),
    [allProducts],
  );

  const dynamicCategories = useMemo(() => {
    const set = new Set<string>(PRODUCT_CATEGORIES);
    activeStoreProducts.forEach((p) => {
      if (p.category?.trim()) set.add(p.category.trim());
    });
    return Array.from(set);
  }, [activeStoreProducts]);

  const dynamicMaterials = useMemo(() => {
    const set = new Set<string>(MATERIAL_FILTERS);
    activeStoreProducts.forEach((p) => {
      p.materials?.forEach((m) => {
        if (m?.trim()) set.add(m.trim());
      });
    });
    return Array.from(set);
  }, [activeStoreProducts]);

  // Public Reviews Listener
  useEffect(() => {
    const path = 'reviews';
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: ProductReview[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            productId: String(data.productId || ''),
            userId: String(data.userId || ''),
            authorName: String(data.authorName || 'Khách hàng'),
            variantLabel: data.variantLabel ? String(data.variantLabel) : undefined,
            rating: Number(data.rating || 5),
            title: String(data.title || ''),
            comment: String(data.comment || ''),
            verifiedPurchase: Boolean(data.verifiedPurchase),
            createdAtIso: timestampToIso(data.createdAt),
          };
        });
        setCloudReviews(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      },
    );
    return unsub;
  }, []);

  // Load/Create User Profile & Sync Wishlist + Cart on Sign-In
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setProfile(null);
      setCloudOrders([]);
      setAdminOrders([]);
      return;
    }

    const uid = user.uid;
    const userRef = doc(db, 'users', uid);
    const pendingKey = `${LS_PENDING_REG_PREFIX}${uid}`;

    const syncUser = async () => {
      const pendingReg = readLocalJson<{ displayName?: string; phone?: string } | null>(
        pendingKey,
        null,
      );
      const localWishlist = readLocalJson<string[]>(LS_WISHLIST_KEY, []);

      try {
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          const cleanDisplay = (
            pendingReg?.displayName ||
            user.displayName ||
            user.email?.split('@')[0] ||
            'Khách hàng HIÊN'
          ).slice(0, 80);
          const initialRole = isUserAdmin(user) ? 'admin' : 'customer';
          const newProfile = {
            uid,
            displayName: cleanDisplay,
            fullName: cleanDisplay,
            email: (user.email || '').slice(0, 160),
            phone: (pendingReg?.phone || '').slice(0, 24),
            defaultAddress: '',
            defaultCity: '',
            role: initialRole,
            status: 'active' as const,
            wishlist: localWishlist.slice(0, 50),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(userRef, newProfile);
          localStorage.removeItem(pendingKey);
          setProfile({
            uid,
            displayName: newProfile.displayName,
            fullName: newProfile.fullName,
            email: newProfile.email,
            phone: newProfile.phone,
            defaultAddress: '',
            defaultCity: '',
            role: initialRole,
            status: 'active',
            wishlist: newProfile.wishlist,
          });
          setWishlist(newProfile.wishlist);
        } else {
          const data = snap.data();
          const remoteWish = Array.isArray(data.wishlist)
            ? data.wishlist.map(String)
            : [];
          const mergedWish = Array.from(new Set([...remoteWish, ...localWishlist])).slice(0, 50);
          const resolvedPhone = String(data.phone || pendingReg?.phone || '');
          const resolvedName = String(
            data.fullName || data.displayName || pendingReg?.displayName || user.displayName || 'Khách hàng',
          );
          const rawRole = String(data.role || 'customer');
          const resolvedRole = isUserAdmin(user)
            ? 'admin'
            : rawRole === 'admin' || rawRole === 'user' || rawRole === 'customer'
              ? rawRole
              : 'customer';
          const resolvedStatus = data.status === 'locked' ? 'locked' : 'active';
          if (mergedWish.length !== remoteWish.length || (!data.phone && pendingReg?.phone)) {
            await updateDoc(userRef, {
              wishlist: mergedWish,
              ...(!data.phone && pendingReg?.phone
                ? { phone: pendingReg.phone.slice(0, 24) }
                : {}),
              updatedAt: serverTimestamp(),
            });
          }
          localStorage.removeItem(pendingKey);
          setProfile({
            uid,
            displayName: resolvedName,
            fullName: resolvedName,
            email: String(data.email || user.email || ''),
            phone: resolvedPhone,
            defaultAddress: String(data.defaultAddress || ''),
            defaultCity: String(data.defaultCity || ''),
            role: resolvedRole,
            status: resolvedStatus,
            wishlist: mergedWish,
          });
          setWishlist(mergedWish);
        }

        // Merge local guest cart items into Firestore cart subcollection if needed
        const localCart = readLocalJson<CartEntry[]>(LS_CART_KEY, []);
        if (localCart.length > 0) {
          const cartSnap = await getDocs(query(collection(db, 'users', uid, 'cart'), limit(50)));
          const existingMap = new Map<string, number>();
          cartSnap.docs.forEach((d) => {
            existingMap.set(d.id, Number(d.data().quantity || 1));
          });
          const batch = writeBatch(db);
          let hasWrites = false;
          localCart.forEach((item) => {
            if (!existingMap.has(item.id)) {
              batch.set(doc(db, 'users', uid, 'cart', item.id), {
                userId: uid,
                productId: item.productId,
                variantId: item.variantId,
                quantity: Math.min(99, Math.max(1, item.quantity)),
                ...(item.customSpec ? { customSpec: item.customSpec.slice(0, 140) } : {}),
                updatedAt: serverTimestamp(),
              });
              hasWrites = true;
            }
          });
          if (hasWrites) {
            await batch.commit();
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
      }
    };

    void syncUser();

    if (authIsLocked) {
      return;
    }

    // Cart Listener
    const cartPath = `users/${uid}/cart`;
    const unsubCart = onSnapshot(
      query(collection(db, cartPath), limit(50)),
      (snap) => {
        const items: CartEntry[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            productId: String(data.productId),
            variantId: String(data.variantId),
            quantity: Number(data.quantity || 1),
            ...(data.customSpec ? { customSpec: String(data.customSpec) } : {}),
          };
        });
        setCart(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, cartPath),
    );

    // User Orders Listener
    const ordersPath = 'orders';
    const unsubOrders = onSnapshot(
      query(
        collection(db, ordersPath),
        where('userId', '==', uid),
        orderBy('createdAt', 'desc'),
        limit(30),
      ),
      (snap) => {
        const list: OrderRecord[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: String(data.userId),
            orderCode: String(data.orderCode),
            customerName: String(data.customerName),
            customerPhone: String(data.customerPhone),
            shippingAddress: String(data.shippingAddress),
            city: String(data.city),
            shippingProvinceId:
              typeof data.shippingProvinceId === 'number' ? data.shippingProvinceId : undefined,
            shippingDistrictId:
              typeof data.shippingDistrictId === 'number' ? data.shippingDistrictId : undefined,
            shippingWardCode: data.shippingWardCode ? String(data.shippingWardCode) : undefined,
            shippingDistrictName: data.shippingDistrictName
              ? String(data.shippingDistrictName)
              : undefined,
            shippingWardName: data.shippingWardName ? String(data.shippingWardName) : undefined,
            note: data.note ? String(data.note) : '',
            paymentMethod: data.paymentMethod as PaymentMethod,
            paymentStatus: (data.paymentStatus as PaymentStatus) || undefined,
            paidAmount: typeof data.paidAmount === 'number' ? data.paidAmount : undefined,
            paidAtIso: data.paidAtIso ? String(data.paidAtIso) : undefined,
            paymentGateway: data.paymentGateway ? String(data.paymentGateway) : undefined,
            paymentReferenceCode: data.paymentReferenceCode
              ? String(data.paymentReferenceCode)
              : undefined,
            voucherCode: data.voucherCode ? String(data.voucherCode) : '',
            subtotal: Number(data.subtotal || 0),
            discountAmount: Number(data.discountAmount || 0),
            shippingFee: Number(data.shippingFee || 0),
            totalAmount: Number(data.totalAmount || 0),
            status: data.status as OrderStatus,
            trackingCode: data.trackingCode ? String(data.trackingCode) : '',
            carrier: data.carrier ? String(data.carrier) : '',
            expectedDeliveryIso: data.expectedDeliveryIso
              ? String(data.expectedDeliveryIso)
              : undefined,
            vatInfo: data.vatInfo as VatInvoiceInfo | undefined,
            afterSalesRequest: data.afterSalesRequest as OrderAfterSalesRequest | undefined,
            items: Array.isArray(data.items) ? (data.items as OrderLineItem[]) : [],
            createdAtIso: timestampToIso(data.createdAt),
          };
        });
        setCloudOrders(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, ordersPath),
    );

    return () => {
      unsubCart();
      unsubOrders();
    };
  }, [authReady, user, authRefreshSeq, authIsLocked]);

  // Staff & Admin All-Orders Listener (needed for /staff/orders and /admin/orders)
  useEffect(() => {
    if (!authReady || !isStaffOrAdmin) {
      setAdminOrders([]);
      return;
    }
    const ordersPath = 'orders';
    const unsubOrders = onSnapshot(
      query(collection(db, ordersPath), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => {
        const list: OrderRecord[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: String(data.userId),
            customerId: data.customerId ? String(data.customerId) : String(data.userId),
            orderCode: String(data.orderCode),
            customerName: String(data.customerName),
            customerPhone: String(data.customerPhone),
            shippingAddress: String(data.shippingAddress),
            city: String(data.city),
            shippingProvinceId:
              typeof data.shippingProvinceId === 'number' ? data.shippingProvinceId : undefined,
            shippingDistrictId:
              typeof data.shippingDistrictId === 'number' ? data.shippingDistrictId : undefined,
            shippingWardCode: data.shippingWardCode ? String(data.shippingWardCode) : undefined,
            shippingDistrictName: data.shippingDistrictName
              ? String(data.shippingDistrictName)
              : undefined,
            shippingWardName: data.shippingWardName ? String(data.shippingWardName) : undefined,
            note: data.note ? String(data.note) : '',
            paymentMethod: data.paymentMethod as PaymentMethod,
            paymentStatus: (data.paymentStatus as PaymentStatus) || undefined,
            paidAmount: typeof data.paidAmount === 'number' ? data.paidAmount : undefined,
            paidAtIso: data.paidAtIso ? String(data.paidAtIso) : undefined,
            paymentGateway: data.paymentGateway ? String(data.paymentGateway) : undefined,
            paymentReferenceCode: data.paymentReferenceCode
              ? String(data.paymentReferenceCode)
              : undefined,
            voucherCode: data.voucherCode ? String(data.voucherCode) : '',
            subtotal: Number(data.subtotal || 0),
            discountAmount: Number(data.discountAmount || 0),
            shippingFee: Number(data.shippingFee || 0),
            totalAmount: Number(data.totalAmount || 0),
            status: data.status as OrderStatus,
            updatedBy: data.updatedBy ? String(data.updatedBy) : undefined,
            trackingCode: data.trackingCode ? String(data.trackingCode) : '',
            carrier: data.carrier ? String(data.carrier) : '',
            expectedDeliveryIso: data.expectedDeliveryIso
              ? String(data.expectedDeliveryIso)
              : undefined,
            adminNote: data.adminNote ? String(data.adminNote) : '',
            vatInfo: data.vatInfo as VatInvoiceInfo | undefined,
            afterSalesRequest: data.afterSalesRequest as OrderAfterSalesRequest | undefined,
            items: Array.isArray(data.items) ? (data.items as OrderLineItem[]) : [],
            createdAtIso: timestampToIso(data.createdAt),
          };
        });
        setAdminOrders(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, ordersPath),
    );
    return unsubOrders;
  }, [authReady, isStaffOrAdmin]);

  // Admin-Only Operational Listeners (Inquiries, Ledger, Shipping Events, Logs, CRM)
  useEffect(() => {
    if (!authReady || !isAdmin) {
      setInquiries([]);
      return;
    }

    const inquiriesPath = 'inquiries';
    const unsubInq = onSnapshot(
      query(collection(db, inquiriesPath), orderBy('createdAt', 'desc'), limit(60)),
      (snap) => {
        const list: InquiryRecord[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            type: data.type as InquiryType,
            email: String(data.email || ''),
            name: data.name ? String(data.name) : undefined,
            phone: data.phone ? String(data.phone) : undefined,
            productId: data.productId ? String(data.productId) : undefined,
            productName: data.productName ? String(data.productName) : undefined,
            variantLabel: data.variantLabel ? String(data.variantLabel) : undefined,
            message: data.message ? String(data.message) : undefined,
            status: (data.status as InquiryStatus) || 'NEW',
            createdAtIso: timestampToIso(data.createdAt),
          };
        });
        setInquiries(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, inquiriesPath),
    );

    const ledgerPath = 'payment_ledger';
    const unsubLedger = onSnapshot(
      query(collection(db, ledgerPath), orderBy('updatedAt', 'desc'), limit(100)),
      (snap) => {
        const list: PaymentLedgerRecord[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            orderCode: String(data.orderCode || d.id),
            sepayTransactionId: String(data.sepayTransactionId || ''),
            gateway: String(data.gateway || 'VietinBank'),
            referenceCode: String(data.referenceCode || ''),
            paidAmount: Number(data.paidAmount || 0),
            transactionDate: String(data.transactionDate || ''),
            content: String(data.content || ''),
            paidAtIso: String(data.paidAtIso || ''),
            source: (data.source as PaymentLedgerSource) || 'sepay_api',
            recordedByUid: String(data.recordedByUid || ''),
            createdAtIso: timestampToIso(data.createdAt),
            updatedAtIso: timestampToIso(data.updatedAt),
          };
        });
        setPaymentLedger(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, ledgerPath),
    );

    const shipPath = 'shipping_events';
    const unsubShip = onSnapshot(
      query(collection(db, shipPath), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => {
        const list: ShippingEventRecord[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            trackingCode: String(data.trackingCode || ''),
            clientOrderCode: String(data.clientOrderCode || ''),
            ghnStatus: String(data.ghnStatus || ''),
            ghnStatusLabel: String(data.ghnStatusLabel || ''),
            mappedStatus: (data.mappedStatus as OrderStatus) || null,
            description: String(data.description || ''),
            receivedAtIso: String(data.receivedAtIso || ''),
            source: (data.source as ShippingEventSource) || 'ghn_webhook',
            createdAtIso: timestampToIso(data.createdAt),
          };
        });
        setShippingEvents(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, shipPath),
    );

    const logsPath = 'activity_logs';
    const unsubLogs = onSnapshot(
      query(collection(db, logsPath), orderBy('createdAt', 'desc'), limit(120)),
      (snap) => {
        const list: ActivityLogRecord[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            actorUid: String(data.actorUid || ''),
            actorEmail: data.actorEmail ? String(data.actorEmail) : undefined,
            actorRole: (data.actorRole as ActivityLogRecord['actorRole']) || 'ADMIN',
            action: data.action as ActivityLogAction,
            targetType: data.targetType as ActivityLogTargetType,
            targetId: String(data.targetId || ''),
            summary: String(data.summary || ''),
            createdAtIso: timestampToIso(data.createdAt),
          };
        });
        setActivityLogs(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, logsPath),
    );

    const notesPath = 'customer_notes';
    const unsubNotes = onSnapshot(
      query(collection(db, notesPath), limit(100)),
      (snap) => {
        const map: Record<string, CustomerNoteRecord> = {};
        snap.docs.forEach((d) => {
          const data = d.data();
          map[d.id] = {
            customerKey: String(data.customerKey || d.id),
            customerName: String(data.customerName || 'Khách hàng'),
            customerPhone: String(data.customerPhone || ''),
            note: String(data.note || ''),
            tag: (data.tag as CustomerCrmTag) || 'REGULAR',
            updatedByEmail: data.updatedByEmail ? String(data.updatedByEmail) : undefined,
            updatedAtIso: timestampToIso(data.updatedAt),
          };
        });
        setCustomerNotes(map);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, notesPath),
    );

    return () => {
      unsubInq();
      unsubLedger();
      unsubShip();
      unsubLogs();
      unsubNotes();
    };
  }, [authReady, isAdmin]);

  // Customer Live Support Chat Listeners
  useEffect(() => {
    if (!authReady || !user || !isEmailVerified) {
      setCustomerChatThread(null);
      setCustomerChatMessages([]);
      return;
    }

    const uid = user.uid;
    const threadPath = `chats/${uid}`;
    const unsubThread = onSnapshot(
      doc(db, 'chats', uid),
      (snap) => {
        if (!snap.exists()) {
          setCustomerChatThread(null);
          return;
        }
        const data = snap.data();
        setCustomerChatThread({
          id: snap.id,
          userId: String(data.userId || uid),
          customerName: String(data.customerName || 'Khách hàng'),
          customerEmail: String(data.customerEmail || ''),
          customerPhone: data.customerPhone ? String(data.customerPhone) : undefined,
          lastMessageText: String(data.lastMessageText || ''),
          lastMessageAtIso: timestampToIso(data.lastMessageAt),
          lastSenderRole: data.lastSenderRole === 'ADMIN' ? 'ADMIN' : 'CUSTOMER',
          unreadByAdmin: Number(data.unreadByAdmin || 0),
          unreadByCustomer: Number(data.unreadByCustomer || 0),
          createdAtIso: timestampToIso(data.createdAt),
        });
      },
      (err) => handleFirestoreError(err, OperationType.GET, threadPath),
    );

    const msgsPath = `chats/${uid}/messages`;
    const unsubMsgs = onSnapshot(
      query(collection(db, 'chats', uid, 'messages'), orderBy('createdAt', 'asc'), limit(120)),
      (snap) => {
        const list: ChatMessageRecord[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            chatId: String(data.chatId || uid),
            senderId: String(data.senderId || ''),
            senderRole: data.senderRole === 'ADMIN' ? 'ADMIN' : 'CUSTOMER',
            senderName: String(data.senderName || 'Khách hàng'),
            text: data.text ? String(data.text) : undefined,
            attachments: Array.isArray(data.attachments)
              ? (data.attachments as ChatAttachment[])
              : undefined,
            orderRef: data.orderRef as ChatOrderRef | undefined,
            createdAtIso: timestampToIso(data.createdAt),
          };
        });
        setCustomerChatMessages(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, msgsPath),
    );

    return () => {
      unsubThread();
      unsubMsgs();
    };
  }, [authReady, user, isEmailVerified]);

  // Mark customer chat as read when drawer is open
  useEffect(() => {
    if (!chatOpen || !user || !isEmailVerified || !customerChatThread) return;
    if (customerChatThread.unreadByCustomer <= 0) return;
    void updateDoc(doc(db, 'chats', user.uid), {
      unreadByCustomer: 0,
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);
  }, [chatOpen, user, isEmailVerified, customerChatThread]);

  // Admin Live Support Inbox Listener
  useEffect(() => {
    if (!authReady || !isAdmin) {
      setAdminChats([]);
      return;
    }
    const chatsPath = 'chats';
    const unsubChats = onSnapshot(
      query(collection(db, chatsPath), orderBy('lastMessageAt', 'desc'), limit(80)),
      (snap) => {
        const list: ChatThreadRecord[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: String(data.userId || d.id),
            customerName: String(data.customerName || 'Khách hàng'),
            customerEmail: String(data.customerEmail || ''),
            customerPhone: data.customerPhone ? String(data.customerPhone) : undefined,
            lastMessageText: String(data.lastMessageText || ''),
            lastMessageAtIso: timestampToIso(data.lastMessageAt),
            lastSenderRole: data.lastSenderRole === 'ADMIN' ? 'ADMIN' : 'CUSTOMER',
            unreadByAdmin: Number(data.unreadByAdmin || 0),
            unreadByCustomer: Number(data.unreadByCustomer || 0),
            createdAtIso: timestampToIso(data.createdAt),
          };
        });
        setAdminChats(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, chatsPath),
    );
    return unsubChats;
  }, [authReady, isAdmin]);

  // Combined Reviews & Ratings
  const allReviews = useMemo(() => {
    const merged = [...cloudReviews, ...SEED_REVIEWS];
    return merged.sort(
      (a, b) => new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime(),
    );
  }, [cloudReviews]);

  const reviewStatsByProduct = useMemo(() => {
    const map = new Map<string, { avg: number; count: number }>();
    activeStoreProducts.forEach((p) => {
      const custom = cloudReviews.filter((r) => r.productId === p.id);
      const count = p.baseReviewCount + custom.length;
      const sum =
        p.baseRating * p.baseReviewCount + custom.reduce((s, r) => s + r.rating, 0);
      map.set(p.id, { avg: count > 0 ? sum / count : p.baseRating, count });
    });
    return map;
  }, [activeStoreProducts, cloudReviews]);

  // Filtered & Sorted Products
  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = activeStoreProducts.filter((p) => {
      if (selectedCategory !== 'Tất cả' && p.category !== selectedCategory) return false;
      if (
        selectedMaterial !== 'Tất cả chất liệu' &&
        !p.materials.includes(selectedMaterial)
      ) {
        return false;
      }
      if (priceRange === 'under3m' && p.price >= 3000000) return false;
      if (priceRange === '3m_6m' && (p.price < 3000000 || p.price > 6000000)) return false;
      if (priceRange === 'over6m' && p.price <= 6000000) return false;
      if (inStockOnly && p.variants.every((v) => v.stock === 0)) return false;
      if (q) {
        const haystack = [
          p.name,
          p.subtitle,
          p.sku,
          p.category,
          p.description,
          ...p.materials,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'price_asc') sorted.sort((a, b) => a.price - b.price);
    else if (sortBy === 'price_desc') sorted.sort((a, b) => b.price - a.price);
    else if (sortBy === 'rating_desc') {
      sorted.sort((a, b) => {
        const ra = reviewStatsByProduct.get(a.id)?.avg ?? a.baseRating;
        const rb = reviewStatsByProduct.get(b.id)?.avg ?? b.baseRating;
        return rb - ra;
      });
    } else {
      sorted.sort((a, b) => a.featuredRank - b.featuredRank);
    }
    return sorted;
  }, [
    activeStoreProducts,
    searchQuery,
    selectedCategory,
    selectedMaterial,
    priceRange,
    inStockOnly,
    sortBy,
    reviewStatsByProduct,
  ]);

  // Handlers
  const handleSignIn = async () => {
    setAuthError(null);
    const domain = typeof window !== 'undefined' ? window.location.hostname : '';
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (isUserAdmin(cred.user)) {
        setAccountModal((prev) => ({ ...prev, open: false }));
        setPageMode('admin');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        showToast('Đã nhận diện tài khoản Quản trị viên.');
      } else {
        showToast('Đăng nhập thành công.');
      }
    } catch (err: unknown) {
      const fbErr = err as { code?: string; message?: string };
      const code = fbErr?.code || 'auth/unknown';
      console.error('Firebase Auth Sign-In Error:', code, fbErr?.message);

      if (code === 'auth/popup-blocked') {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr: unknown) {
          const rErr = redirectErr as { code?: string; message?: string };
          setAuthError({
            code: rErr?.code || code,
            domain,
            message:
              'Trình duyệt đang chặn cửa sổ đăng nhập Google. Vui lòng cho phép pop-up hoặc kiểm tra tiện ích chặn quảng cáo.',
          });
          showToast('Trình duyệt chặn cửa sổ đăng nhập Google.');
          return;
        }
      }

      if (code === 'auth/unauthorized-domain') {
        setAuthError({
          code,
          domain,
          message: `Tên miền "${domain}" chưa được thêm vào danh sách Authorized domains của Firebase Authentication nên Google từ chối xác thực.`,
        });
        showToast(`Tên miền ${domain} chưa được cấp phép trong Firebase Auth.`);
        return;
      }

      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        showToast('Bạn đã đóng cửa sổ đăng nhập Google.');
        return;
      }

      setAuthError({
        code,
        domain,
        message:
          code === 'auth/operation-not-allowed'
            ? 'Phương thức Google Sign-In chưa được bật trong Firebase Authentication.'
            : `Không thể hoàn tất đăng nhập Google (${code}). Vui lòng kiểm tra kết nối hoặc tiện ích chặn pop-up.`,
      });
      showToast(`Lỗi đăng nhập: ${code}`);
    }
  };

  const handleEmailSignIn = async (email: string, password: string) => {
    setAuthError(null);
    const domain = typeof window !== 'undefined' ? window.location.hostname : '';
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      if (isUserAdmin(cred.user)) {
        setAccountModal((prev) => ({ ...prev, open: false }));
        setPageMode('admin');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        showToast('Đã nhận diện tài khoản Quản trị viên.');
      } else if (!cred.user.emailVerified) {
        showToast('Đăng nhập thành công. Vui lòng xác thực email để mở khóa đặt hàng.');
      } else {
        showToast('Đăng nhập thành công.');
      }
    } catch (err: unknown) {
      const fbErr = err as { code?: string };
      const code = fbErr?.code || 'auth/unknown';
      const msg = mapFirebaseAuthMessage(code);
      setAuthError({ code, domain, message: msg });
      throw new Error(msg);
    }
  };

  const handleEmailSignUp = async (input: {
    displayName: string;
    phone: string;
    email: string;
    password: string;
  }) => {
    setAuthError(null);
    const domain = typeof window !== 'undefined' ? window.location.hostname : '';
    try {
      const cred = await createUserWithEmailAndPassword(
        auth,
        input.email.trim(),
        input.password,
      );
      const cleanName = input.displayName.trim().slice(0, 80);
      const cleanPhone = input.phone.trim().slice(0, 24);
      localStorage.setItem(
        `${LS_PENDING_REG_PREFIX}${cred.user.uid}`,
        JSON.stringify({ displayName: cleanName, phone: cleanPhone }),
      );
      await updateProfile(cred.user, { displayName: cleanName }).catch(() => undefined);
      await sendEmailVerification(cred.user);
      setAuthRefreshSeq((s) => s + 1);
      showToast('Đã tạo tài khoản và gửi email xác thực.');
    } catch (err: unknown) {
      const fbErr = err as { code?: string };
      const code = fbErr?.code || 'auth/unknown';
      const msg = mapFirebaseAuthMessage(code);
      setAuthError({ code, domain, message: msg });
      throw new Error(msg);
    }
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
      showToast('Đã gửi lại email xác thực. Hãy kiểm tra Hộp thư đến & Spam.');
    } catch (err: unknown) {
      const fbErr = err as { code?: string };
      const msg = mapFirebaseAuthMessage(fbErr?.code || 'auth/unknown');
      showToast(msg);
      throw new Error(msg);
    }
  };

  const handleCheckEmailVerified = async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    setUser(auth.currentUser);
    setAuthRefreshSeq((s) => s + 1);
    if (auth.currentUser.emailVerified) {
      showToast('Email đã được xác thực thành công!');
      return true;
    }
    showToast('Chưa thấy email được xác thực. Vui lòng bấm liên kết trong email trước.');
    return false;
  };

  const handleSendPasswordReset = async (email: string) => {
    try {
      await sendPasswordResetEmail(auth, email.trim());
      showToast('Đã gửi email đặt lại mật khẩu.');
    } catch (err: unknown) {
      const fbErr = err as { code?: string };
      const msg = mapFirebaseAuthMessage(fbErr?.code || 'auth/unknown');
      throw new Error(msg);
    }
  };

  const handleChangePassword = async (currentPassword: string, newPassword: string) => {
    if (!auth.currentUser || !auth.currentUser.email) {
      throw new Error('Không tìm thấy phiên đăng nhập hợp lệ.');
    }
    try {
      const credential = EmailAuthProvider.credential(auth.currentUser.email, currentPassword);
      await reauthenticateWithCredential(auth.currentUser, credential);
      await updatePassword(auth.currentUser, newPassword);
      showToast('Đã đổi mật khẩu thành công.');
    } catch (err: unknown) {
      const fbErr = err as { code?: string };
      const msg = mapFirebaseAuthMessage(fbErr?.code || 'auth/unknown');
      throw new Error(msg);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setPageMode('store');
    showToast('Đã đăng xuất.');
  };

  const handleOpenDetail = (product: Product, variantId?: string) => {
    setActiveProduct({ product, variantId });
  };

  const handleAddToCart = async (
    product: Product,
    variantId: string,
    quantity = 1,
    customSpec?: string,
  ) => {
    const cleanSpec = customSpec?.trim().slice(0, 140);
    const specSuffix = cleanSpec
      ? `_${cleanSpec.replace(/[^a-zA-Z0-9]/g, '').slice(0, 16) || 'c'}`
      : '';
    const entryId = `${product.id}__${variantId}${specSuffix}`;
    const existing = cart.find((c) => c.id === entryId);
    const nextQty = Math.min(99, (existing?.quantity ?? 0) + quantity);

    if (user && isEmailVerified) {
      const itemRef = doc(db, 'users', user.uid, 'cart', entryId);
      try {
        if (existing) {
          await updateDoc(itemRef, {
            quantity: nextQty,
            ...(cleanSpec ? { customSpec: cleanSpec } : {}),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(itemRef, {
            userId: user.uid,
            productId: product.id,
            variantId,
            quantity: nextQty,
            ...(cleanSpec ? { customSpec: cleanSpec } : {}),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/cart/${entryId}`);
      }
    } else {
      setCart((prev) => {
        if (existing) {
          return prev.map((c) => (c.id === entryId ? { ...c, quantity: nextQty } : c));
        }
        return [
          ...prev,
          {
            id: entryId,
            productId: product.id,
            variantId,
            quantity: nextQty,
            ...(cleanSpec ? { customSpec: cleanSpec } : {}),
          },
        ];
      });
    }
    showToast(`Đã thêm "${product.name}" vào giỏ hàng.`);
  };

  const handleBuyNow = async (
    product: Product,
    variantId: string,
    quantity: number,
    customSpec?: string,
  ) => {
    await handleAddToCart(product, variantId, quantity, customSpec);
    setActiveProduct(null);
    setCartOpen(false);
    setCheckoutOpen(true);
  };

  const handleUpdateCartQty = async (entryId: string, qty: number) => {
    if (qty <= 0) {
      await handleRemoveCartItem(entryId);
      return;
    }
    const clamped = Math.min(99, qty);
    if (user && isEmailVerified) {
      try {
        await updateDoc(doc(db, 'users', user.uid, 'cart', entryId), {
          quantity: clamped,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/cart/${entryId}`);
      }
    } else {
      setCart((prev) => prev.map((c) => (c.id === entryId ? { ...c, quantity: clamped } : c)));
    }
  };

  const handleRemoveCartItem = async (entryId: string) => {
    if (user && isEmailVerified) {
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'cart', entryId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/cart/${entryId}`);
      }
    } else {
      setCart((prev) => prev.filter((c) => c.id !== entryId));
    }
  };

  const handleToggleWishlist = async (productId: string) => {
    const exists = wishlist.includes(productId);
    const next = exists
      ? wishlist.filter((id) => id !== productId)
      : [...wishlist, productId].slice(0, 50);
    setWishlist(next);
    showToast(exists ? 'Đã xóa khỏi danh sách yêu thích.' : 'Đã lưu vào danh sách yêu thích.');

    if (user && isEmailVerified) {
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          wishlist: next,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
      }
    }
  };

  const handleToggleCompare = (productId: string) => {
    if (compareIds.includes(productId)) {
      setCompareIds((prev) => prev.filter((id) => id !== productId));
      return;
    }
    if (compareIds.length >= 3) {
      showToast('Chỉ so sánh tối đa 3 sản phẩm cùng lúc.');
      return;
    }
    setCompareIds((prev) => [...prev, productId]);
    showToast('Đã thêm vào bảng so sánh.');
  };

  const handleSaveProfile = async (data: {
    displayName: string;
    phone: string;
    defaultAddress: string;
    defaultCity: string;
  }) => {
    if (!user) return;
    const cleanName = data.displayName.slice(0, 80);
    const cleanPhone = data.phone.slice(0, 24);
    if (!isEmailVerified) {
      localStorage.setItem(
        `${LS_PENDING_REG_PREFIX}${user.uid}`,
        JSON.stringify({ displayName: cleanName, phone: cleanPhone }),
      );
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              displayName: cleanName,
              phone: cleanPhone,
              defaultAddress: data.defaultAddress.slice(0, 240),
              defaultCity: data.defaultCity.slice(0, 80),
            }
          : null,
      );
      return;
    }
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: cleanName,
        phone: cleanPhone,
        defaultAddress: data.defaultAddress.slice(0, 240),
        defaultCity: data.defaultCity.slice(0, 80),
        updatedAt: serverTimestamp(),
      });
      await updateProfile(user, { displayName: cleanName }).catch(() => undefined);
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              displayName: cleanName,
              phone: cleanPhone,
              defaultAddress: data.defaultAddress.slice(0, 240),
              defaultCity: data.defaultCity.slice(0, 80),
            }
          : null,
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const adjustVariantSoldCount = useCallback(
    async (items: OrderLineItem[], direction: 1 | -1) => {
      for (const item of items) {
        const saleKey = `${item.productId}__${item.variantId}`;
        const saleRef = doc(db, 'product_sales', saleKey);
        const currentSold = salesByKey[saleKey] ?? 0;
        const nextSold = Math.max(0, currentSold + direction * item.quantity);
        try {
          const snap = await getDoc(saleRef);
          if (snap.exists()) {
            const existingSold = Number(snap.data().soldCount || 0);
            await updateDoc(saleRef, {
              soldCount: Math.max(0, existingSold + direction * item.quantity),
              updatedAt: serverTimestamp(),
            });
          } else if (direction === 1) {
            await setDoc(saleRef, {
              productId: item.productId,
              variantId: item.variantId,
              soldCount: Math.min(99, Math.max(1, nextSold)),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `product_sales/${saleKey}`);
        }
      }
    },
    [salesByKey],
  );

  const adjustVariantSoldCountDelta = useCallback(
    async (oldItems: OrderLineItem[], newItems: OrderLineItem[]) => {
      const oldMap = new Map<string, { productId: string; variantId: string; qty: number }>();
      for (const item of oldItems) {
        const key = `${item.productId}__${item.variantId}`;
        const cur = oldMap.get(key);
        oldMap.set(key, {
          productId: item.productId,
          variantId: item.variantId,
          qty: (cur?.qty || 0) + item.quantity,
        });
      }
      const newMap = new Map<string, { productId: string; variantId: string; qty: number }>();
      for (const item of newItems) {
        const key = `${item.productId}__${item.variantId}`;
        const cur = newMap.get(key);
        newMap.set(key, {
          productId: item.productId,
          variantId: item.variantId,
          qty: (cur?.qty || 0) + item.quantity,
        });
      }
      const allKeys = new Set([...oldMap.keys(), ...newMap.keys()]);
      for (const saleKey of allKeys) {
        const oldEntry = oldMap.get(saleKey);
        const newEntry = newMap.get(saleKey);
        const delta = (newEntry?.qty || 0) - (oldEntry?.qty || 0);
        if (delta === 0) continue;
        const saleRef = doc(db, 'product_sales', saleKey);
        try {
          const snap = await getDoc(saleRef);
          if (snap.exists()) {
            const existingSold = Number(snap.data().soldCount || 0);
            const boundedDelta = Math.max(-99, Math.min(99, delta));
            await updateDoc(saleRef, {
              soldCount: Math.max(0, existingSold + boundedDelta),
              updatedAt: serverTimestamp(),
            });
          } else if (delta > 0 && newEntry) {
            await setDoc(saleRef, {
              productId: newEntry.productId,
              variantId: newEntry.variantId,
              soldCount: Math.min(99, delta),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `product_sales/${saleKey}`);
        }
      }
    },
    [],
  );

  const appendActivityLog = useCallback(
    async (input: {
      action: ActivityLogAction;
      targetType: ActivityLogTargetType;
      targetId: string;
      summary: string;
    }) => {
      if (!user || !isEmailVerified) return;
      const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const safeTargetId = input.targetId.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128) || 'system';
      await setDoc(doc(db, 'activity_logs', logId), {
        id: logId,
        actorUid: user.uid,
        ...(user.email ? { actorEmail: user.email.slice(0, 160) } : {}),
        actorRole: isAdmin ? 'ADMIN' : isStaff ? 'STAFF' : 'CUSTOMER',
        action: input.action,
        targetType: input.targetType,
        targetId: safeTargetId,
        summary: input.summary.trim().slice(0, 300),
        createdAt: serverTimestamp(),
      }).catch(() => undefined);
    },
    [user, isEmailVerified, isAdmin, isStaff],
  );

  const persistPaymentLedgerRecord = useCallback(
    async (entry: {
      orderCode: string;
      sepayTransactionId?: string;
      gateway: string;
      referenceCode?: string;
      paidAmount: number;
      transactionDate?: string;
      content?: string;
      paidAtIso: string;
      source: PaymentLedgerSource;
    }) => {
      if (!user || !isEmailVerified) return;
      const cleanCode = entry.orderCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
      if (cleanCode.length < 4) return;
      const ref = doc(db, 'payment_ledger', cleanCode);
      const snap = await getDoc(ref).catch(() => null);
      if (snap && snap.exists() && !isAdmin) {
        return;
      }
      const payload = {
        orderCode: cleanCode,
        sepayTransactionId: (entry.sepayTransactionId || entry.referenceCode || cleanCode).slice(0, 80),
        gateway: (entry.gateway || 'VietinBank').slice(0, 80),
        referenceCode: (entry.referenceCode || cleanCode).slice(0, 80),
        paidAmount: Math.max(0, Math.round(entry.paidAmount)),
        transactionDate: (entry.transactionDate || entry.paidAtIso).slice(0, 48),
        content: (entry.content || `Thanh toán đơn #${cleanCode}`).slice(0, 300),
        paidAtIso: entry.paidAtIso.slice(0, 48),
        source: entry.source,
        recordedByUid: user.uid,
        updatedAt: serverTimestamp(),
      };
      if (snap && snap.exists()) {
        await updateDoc(ref, payload).catch(() => undefined);
      } else {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
        }).catch(() => undefined);
      }
    },
    [user, isEmailVerified, isAdmin],
  );

  const persistShippingEventRecord = useCallback(
    async (entry: {
      id: string;
      trackingCode: string;
      clientOrderCode: string;
      ghnStatus: string;
      ghnStatusLabel: string;
      mappedStatus?: OrderStatus | null;
      description: string;
      receivedAtIso: string;
      source: ShippingEventSource;
    }) => {
      if (!user || !isAdmin) return;
      const safeId = entry.id.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
      if (!safeId) return;
      const ref = doc(db, 'shipping_events', safeId);
      const snap = await getDoc(ref).catch(() => null);
      if (snap && snap.exists()) return;
      await setDoc(ref, {
        id: safeId,
        trackingCode: entry.trackingCode.slice(0, 64),
        clientOrderCode: entry.clientOrderCode.slice(0, 32),
        ghnStatus: entry.ghnStatus.slice(0, 64),
        ghnStatusLabel: entry.ghnStatusLabel.slice(0, 120),
        ...(entry.mappedStatus ? { mappedStatus: entry.mappedStatus } : {}),
        description: entry.description.slice(0, 300),
        receivedAtIso: entry.receivedAtIso.slice(0, 48),
        source: entry.source,
        createdAt: serverTimestamp(),
      }).catch(() => undefined);
    },
    [user, isAdmin],
  );

  const handlePlaceOrder = async (payload: {
    orderCode: string;
    customerName: string;
    customerPhone: string;
    shippingAddress: string;
    city: string;
    shippingProvinceId?: number;
    shippingDistrictId?: number;
    shippingWardCode?: string;
    shippingDistrictName?: string;
    shippingWardName?: string;
    note: string;
    paymentMethod: PaymentMethod;
    voucherCode: string;
    subtotal: number;
    discountAmount: number;
    shippingFee: number;
    totalAmount: number;
    vatInfo?: VatInvoiceInfo;
    items: OrderLineItem[];
    saveAsDefault: boolean;
  }): Promise<OrderRecord> => {
    const orderId = `ord_${Date.now()}_${Math.floor(100 + Math.random() * 899)}`;
    const nowIso = new Date().toISOString();
    const initialPaymentStatus: PaymentStatus =
      payload.paymentMethod === 'COD' ? 'COD_PENDING' : 'UNPAID';

    if (user && !isEmailVerified) {
      showToast('Vui lòng xác thực email trước khi đặt hàng bằng tài khoản.');
      setCheckoutOpen(false);
      setAccountModal({ open: true, tab: 'profile' });
      throw new Error('UNVERIFIED_EMAIL');
    }

    if (user && isEmailVerified) {
      const path = `orders/${orderId}`;
      try {
        await setDoc(doc(db, 'orders', orderId), {
          userId: user.uid,
          customerId: user.uid,
          orderCode: payload.orderCode,
          customerName: payload.customerName,
          customerPhone: payload.customerPhone,
          shippingAddress: payload.shippingAddress,
          city: payload.city,
          ...(payload.shippingProvinceId !== undefined
            ? { shippingProvinceId: Math.round(payload.shippingProvinceId) }
            : {}),
          ...(payload.shippingDistrictId !== undefined
            ? { shippingDistrictId: Math.round(payload.shippingDistrictId) }
            : {}),
          ...(payload.shippingWardCode
            ? { shippingWardCode: payload.shippingWardCode.slice(0, 32) }
            : {}),
          ...(payload.shippingDistrictName
            ? { shippingDistrictName: payload.shippingDistrictName.slice(0, 80) }
            : {}),
          ...(payload.shippingWardName
            ? { shippingWardName: payload.shippingWardName.slice(0, 80) }
            : {}),
          ...(payload.note ? { note: payload.note } : {}),
          paymentMethod: payload.paymentMethod,
          paymentStatus: initialPaymentStatus,
          ...(payload.voucherCode ? { voucherCode: payload.voucherCode } : {}),
          ...(payload.vatInfo ? { vatInfo: payload.vatInfo } : {}),
          subtotal: payload.subtotal,
          discountAmount: payload.discountAmount,
          shippingFee: payload.shippingFee,
          totalAmount: payload.totalAmount,
          status: 'PENDING',
          items: payload.items,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        // Non-PII public order tracking index
        const digits = payload.customerPhone.replace(/\D/g, '');
        const phoneLast4 = digits.slice(-4).padStart(4, '0');
        await setDoc(doc(db, 'order_tracking', payload.orderCode), {
          orderCode: payload.orderCode,
          userId: user.uid,
          phoneLast4,
          status: 'PENDING',
          paymentMethod: payload.paymentMethod,
          paymentStatus: initialPaymentStatus,
          city: payload.city,
          itemCount: payload.items.reduce((s, i) => s + i.quantity, 0),
          totalAmount: payload.totalAmount,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        // Automatic live inventory deduction
        await adjustVariantSoldCount(payload.items, 1);

        // Increment voucher usage if managed in Firestore
        if (payload.voucherCode && cloudVouchers[payload.voucherCode]) {
          const vRef = doc(db, 'vouchers', payload.voucherCode);
          await updateDoc(vRef, {
            usedCount: cloudVouchers[payload.voucherCode].usedCount + 1,
            updatedAt: serverTimestamp(),
          });
        }

        if (payload.saveAsDefault) {
          await updateDoc(doc(db, 'users', user.uid), {
            displayName: payload.customerName.slice(0, 80),
            phone: payload.customerPhone.slice(0, 24),
            defaultAddress: payload.shippingAddress.slice(0, 240),
            defaultCity: payload.city.slice(0, 80),
            updatedAt: serverTimestamp(),
          });
        }

        const batch = writeBatch(db);
        cart.forEach((c) => {
          batch.delete(doc(db, 'users', user.uid, 'cart', c.id));
        });
        await batch.commit();
        void appendActivityLog({
          action: 'ORDER_CREATED',
          targetType: 'ORDER',
          targetId: payload.orderCode,
          summary: `Khách ${payload.customerName} tạo đơn #${payload.orderCode} (${formatVnd(payload.totalAmount)})`,
        });
        void pushNotification({
          recipientUid: STAFF_ADMIN_INBOX,
          senderUid: user.uid,
          type: 'ORDER_NEW',
          title: `Đơn hàng mới #${payload.orderCode}`,
          body: `${payload.customerName} · ${formatVnd(payload.totalAmount)} · ${payload.paymentMethod === 'COD' ? 'COD' : 'Chuyển khoản'}`,
          linkPath: '/staff/orders',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }

      setAppliedVoucher('');
      return {
        id: orderId,
        userId: user.uid,
        ...payload,
        paymentStatus: initialPaymentStatus,
        status: 'PENDING',
        createdAtIso: nowIso,
      };
    }

    const guestRecord: OrderRecord = {
      id: orderId,
      userId: 'guest',
      ...payload,
      paymentStatus: initialPaymentStatus,
      status: 'PENDING',
      createdAtIso: nowIso,
    };
    setGuestOrders((prev) => [guestRecord, ...prev]);
    setCart([]);
    setAppliedVoucher('');
    return guestRecord;
  };

  const handleConfirmOrderPayment = async (
    orderId: string,
    orderCode: string,
    payment: {
      paidAmount: number;
      paidAtIso: string;
      gateway: string;
      referenceCode: string;
    },
  ) => {
    setGuestOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              paymentStatus: 'PAID',
              paidAmount: payment.paidAmount,
              paidAtIso: payment.paidAtIso,
              paymentGateway: payment.gateway,
              paymentReferenceCode: payment.referenceCode,
            }
          : o,
      ),
    );

    if (user) {
      const targetOrder =
        cloudOrders.find((o) => o.id === orderId) ||
        adminOrders.find((o) => o.id === orderId);
      if (targetOrder && targetOrder.paymentStatus === 'PAID') {
        return;
      }
      if (targetOrder || isAdmin) {
        try {
          await updateDoc(doc(db, 'orders', orderId), {
            paymentStatus: 'PAID',
            paidAmount: Math.max(0, Math.round(payment.paidAmount)),
            paidAtIso: payment.paidAtIso.slice(0, 48),
            paymentGateway: payment.gateway.slice(0, 64),
            paymentReferenceCode: payment.referenceCode.slice(0, 64),
            updatedAt: serverTimestamp(),
          });
          await updateDoc(doc(db, 'order_tracking', orderCode), {
            paymentStatus: 'PAID',
            updatedAt: serverTimestamp(),
          }).catch(() => undefined);
          void persistPaymentLedgerRecord({
            orderCode,
            gateway: payment.gateway,
            referenceCode: payment.referenceCode,
            paidAmount: payment.paidAmount,
            paidAtIso: payment.paidAtIso,
            source: isAdmin ? 'admin_reconciled' : 'sepay_api',
          });
          void appendActivityLog({
            action: 'PAYMENT_CONFIRMED',
            targetType: 'PAYMENT',
            targetId: orderCode,
            summary: `Xác nhận thanh toán ${formatVnd(payment.paidAmount)} cho đơn #${orderCode} (${payment.gateway})`,
          });
          if (isAdmin && targetOrder?.userId && targetOrder.userId !== user.uid) {
            void pushNotification({
              recipientUid: targetOrder.userId,
              senderUid: user.uid,
              type: 'PAYMENT',
              title: `Đã xác nhận thanh toán #${orderCode}`,
              body: `Xưởng đã ghi nhận ${formatVnd(payment.paidAmount)} qua ${payment.gateway}.`,
              linkPath: '/my-orders',
            });
          } else if (!isAdmin) {
            void pushNotification({
              recipientUid: STAFF_ADMIN_INBOX,
              senderUid: user.uid,
              type: 'PAYMENT',
              title: `Khách đã thanh toán #${orderCode}`,
              body: `${formatVnd(payment.paidAmount)} · ${payment.gateway}`,
              linkPath: '/staff/orders',
            });
          }
          showToast(`Đơn #${orderCode} đã xác nhận thanh toán thành công!`);
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
        }
      }
    } else {
      showToast(`Đơn #${orderCode} đã xác nhận thanh toán thành công!`);
    }
  };

  const handleAttachGhnShipment = async (
    orderId: string,
    orderCode: string,
    shipment: {
      trackingCode: string;
      carrier: string;
      expectedDeliveryIso?: string;
    },
  ) => {
    const target = adminOrders.find((o) => o.id === orderId);
    const nextStatus: OrderStatus =
      target && (target.status === 'PENDING' || target.status === 'CONFIRMED')
        ? 'PREPARING'
        : target?.status || 'PREPARING';
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        carrier: shipment.carrier.slice(0, 64),
        trackingCode: shipment.trackingCode.slice(0, 64),
        ...(shipment.expectedDeliveryIso
          ? { expectedDeliveryIso: shipment.expectedDeliveryIso.slice(0, 48) }
          : {}),
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'order_tracking', orderCode), {
        carrier: shipment.carrier.slice(0, 64),
        trackingCode: shipment.trackingCode.slice(0, 64),
        ...(shipment.expectedDeliveryIso
          ? { expectedDeliveryIso: shipment.expectedDeliveryIso.slice(0, 48) }
          : {}),
        status: nextStatus,
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
      void persistShippingEventRecord({
        id: `ghn_create_${orderCode}_${Date.now()}`,
        trackingCode: shipment.trackingCode,
        clientOrderCode: orderCode,
        ghnStatus: 'ready_to_pick',
        ghnStatusLabel: 'Đã tạo vận đơn GHN',
        mappedStatus: nextStatus,
        description: `Tạo vận đơn ${shipment.trackingCode} (${shipment.carrier})`,
        receivedAtIso: new Date().toISOString(),
        source: 'admin_manual',
      });
      void appendActivityLog({
        action: 'GHN_SYNCED',
        targetType: 'SHIPPING',
        targetId: orderCode,
        summary: `Gắn vận đơn ${shipment.trackingCode} cho đơn #${orderCode}`,
      });
      showToast(`Đã tạo vận đơn GHN ${shipment.trackingCode} cho đơn #${orderCode}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  const handleGetAdminToken = useCallback(
    async () => (user ? user.getIdToken() : null),
    [user],
  );

  const handleSyncOrdersFromGhn = useCallback(
    async (options?: { silent?: boolean }): Promise<{ checked: number; updated: number }> => {
      if (!user || !isAdmin) return { checked: 0, updated: 0 };
      const candidates = adminOrders
        .filter((o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED')
        .slice(0, 40)
        .map((o) => ({
          orderId: o.id,
          orderCode: o.orderCode,
          trackingCode: o.trackingCode || '',
          status: o.status,
        }));
      if (candidates.length === 0) return { checked: 0, updated: 0 };

      const token = await user.getIdToken();
      const resp = await fetch('/api/shipping/ghn/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ orders: candidates }),
      });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }

      const data = (await resp.json()) as {
        checkedCount?: number;
        updates?: Array<{
          orderId: string;
          orderCode: string;
          trackingCode?: string;
          ghnStatus: string;
          ghnStatusLabel: string;
          mappedStatus: OrderStatus | null;
          expectedDeliveryTime?: string;
          source: string;
        }>;
      };

      const updates = Array.isArray(data.updates) ? data.updates : [];
      let updatedCount = 0;

      for (const upd of updates) {
        const current = adminOrders.find((o) => o.id === upd.orderId);
        if (!current) continue;
        const nextStatus = upd.mappedStatus;
        const statusChanged = Boolean(nextStatus && nextStatus !== current.status);
        const trackingChanged = Boolean(upd.trackingCode && !current.trackingCode);
        const etaChanged = Boolean(
          upd.expectedDeliveryTime && upd.expectedDeliveryTime !== current.expectedDeliveryIso,
        );
        const codDeliveredNow =
          nextStatus === 'DELIVERED' &&
          current.paymentMethod === 'COD' &&
          current.paymentStatus !== 'PAID';

        if (!statusChanged && !trackingChanged && !etaChanged && !codDeliveredNow) {
          continue;
        }

        const orderPatch: Record<string, unknown> = {
          updatedAt: serverTimestamp(),
        };
        const trackingPatch: Record<string, unknown> = {
          updatedAt: serverTimestamp(),
        };

        if (statusChanged && nextStatus) {
          orderPatch.status = nextStatus;
          trackingPatch.status = nextStatus;
        }
        if (trackingChanged && upd.trackingCode) {
          orderPatch.trackingCode = upd.trackingCode.slice(0, 64);
          orderPatch.carrier = 'Giao Hàng Nhanh (GHN)';
          trackingPatch.trackingCode = upd.trackingCode.slice(0, 64);
          trackingPatch.carrier = 'Giao Hàng Nhanh (GHN)';
        }
        if (etaChanged && upd.expectedDeliveryTime) {
          orderPatch.expectedDeliveryIso = upd.expectedDeliveryTime.slice(0, 48);
          trackingPatch.expectedDeliveryIso = upd.expectedDeliveryTime.slice(0, 48);
        }
        if (codDeliveredNow) {
          orderPatch.paymentStatus = 'PAID';
          orderPatch.paidAmount = Math.max(0, Math.round(current.totalAmount));
          orderPatch.paidAtIso = new Date().toISOString().slice(0, 48);
          orderPatch.paymentGateway = 'COD · Giao Hàng Nhanh (GHN)';
          orderPatch.paymentReferenceCode = (upd.trackingCode || current.orderCode).slice(0, 64);
          trackingPatch.paymentStatus = 'PAID';
        }

        await updateDoc(doc(db, 'orders', current.id), orderPatch);
        await updateDoc(doc(db, 'order_tracking', current.orderCode), trackingPatch).catch(
          () => undefined,
        );

        if (nextStatus === 'CANCELLED' && current.status !== 'CANCELLED') {
          await adjustVariantSoldCount(current.items, -1);
        }
        void persistShippingEventRecord({
          id: `ghn_sync_${current.orderCode}_${upd.ghnStatus}_${Date.now()}`,
          trackingCode: upd.trackingCode || current.trackingCode || '',
          clientOrderCode: current.orderCode,
          ghnStatus: upd.ghnStatus,
          ghnStatusLabel: upd.ghnStatusLabel,
          mappedStatus: upd.mappedStatus,
          description: `Đồng bộ tự động từ ${upd.source}: ${upd.ghnStatusLabel}`,
          receivedAtIso: new Date().toISOString(),
          source:
            upd.source === 'ghn_test_sim'
              ? 'ghn_test_sim'
              : upd.source === 'ghn_webhook'
                ? 'ghn_webhook'
                : 'ghn_api',
        });
        void appendActivityLog({
          action: 'GHN_SYNCED',
          targetType: 'SHIPPING',
          targetId: current.orderCode,
          summary: `Đồng bộ GHN (${upd.ghnStatusLabel}) cho đơn #${current.orderCode}`,
        });
        updatedCount += 1;
      }

      if (updatedCount > 0 && !options?.silent) {
        showToast(`Đã tự động cập nhật ${updatedCount} đơn hàng theo GHN.`);
      }
      return { checked: data.checkedCount ?? candidates.length, updated: updatedCount };
    },
    [
      user,
      isAdmin,
      adminOrders,
      adjustVariantSoldCount,
      persistShippingEventRecord,
      appendActivityLog,
      showToast,
    ],
  );

  const handleCancelOrder = async (orderId: string) => {
    const cloudTarget = cloudOrders.find((o) => o.id === orderId);
    const guestTarget = guestOrders.find((o) => o.id === orderId);
    const target = cloudTarget || guestTarget;

    if (target && (target.paymentStatus === 'PAID' || target.paymentStatus === 'REFUNDED')) {
      showToast(
        'Đơn hàng đã thanh toán trước không thể hủy trực tiếp. Bạn có thể gửi yêu cầu Đổi hàng hoặc Trả hàng hoàn tiền trong 30 ngày.',
      );
      return;
    }

    if (user && isEmailVerified && cloudTarget) {
      try {
        await updateDoc(doc(db, 'orders', orderId), {
          status: 'CANCELLED',
          updatedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'order_tracking', cloudTarget.orderCode), {
          status: 'CANCELLED',
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
        await adjustVariantSoldCount(cloudTarget.items, -1);
        void appendActivityLog({
          action: 'ORDER_CANCELLED',
          targetType: 'ORDER',
          targetId: cloudTarget.orderCode,
          summary: `Khách hủy đơn #${cloudTarget.orderCode} và hoàn tồn kho`,
        });
        showToast('Đã hủy đơn hàng và hoàn tồn kho.');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
      }
      return;
    }
    setGuestOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: 'CANCELLED' } : o)),
    );
    showToast('Đã hủy đơn hàng.');
  };

  const handleEditPendingOrder = async (
    orderId: string,
    payload: EditPendingOrderPayload,
  ) => {
    const cloudTarget = cloudOrders.find((o) => o.id === orderId);
    const guestTarget = guestOrders.find((o) => o.id === orderId);
    const target = cloudTarget || guestTarget;
    if (!target) {
      throw new Error('Không tìm thấy đơn hàng.');
    }
    if (target.status !== 'PENDING' || Boolean(target.trackingCode)) {
      throw new Error('Đơn hàng đã được Admin xác nhận hoặc tạo vận đơn nên không thể chỉnh sửa.');
    }
    if (target.paymentStatus === 'PAID' || target.paymentStatus === 'REFUNDED') {
      throw new Error('Đơn hàng đã thanh toán hoặc đã hoàn tiền nên không thể chỉnh sửa.');
    }

    const nextPaymentStatus: PaymentStatus =
      payload.paymentMethod === 'COD' ? 'COD_PENDING' : 'UNPAID';

    if (user && isEmailVerified && cloudTarget) {
      try {
        await updateDoc(doc(db, 'orders', orderId), {
          customerName: payload.customerName,
          customerPhone: payload.customerPhone,
          shippingAddress: payload.shippingAddress,
          city: payload.city,
          shippingProvinceId:
            payload.shippingProvinceId !== undefined
              ? Math.round(payload.shippingProvinceId)
              : deleteField(),
          shippingDistrictId:
            payload.shippingDistrictId !== undefined
              ? Math.round(payload.shippingDistrictId)
              : deleteField(),
          shippingWardCode: payload.shippingWardCode
            ? payload.shippingWardCode.slice(0, 32)
            : deleteField(),
          shippingDistrictName: payload.shippingDistrictName
            ? payload.shippingDistrictName.slice(0, 80)
            : deleteField(),
          shippingWardName: payload.shippingWardName
            ? payload.shippingWardName.slice(0, 80)
            : deleteField(),
          note: payload.note ? payload.note : deleteField(),
          paymentMethod: payload.paymentMethod,
          paymentStatus: nextPaymentStatus,
          voucherCode: payload.voucherCode ? payload.voucherCode : deleteField(),
          subtotal: payload.subtotal,
          discountAmount: payload.discountAmount,
          shippingFee: payload.shippingFee,
          totalAmount: payload.totalAmount,
          vatInfo: payload.vatInfo ? payload.vatInfo : deleteField(),
          items: payload.items,
          updatedAt: serverTimestamp(),
        });

        const digits = payload.customerPhone.replace(/\D/g, '');
        const phoneLast4 = digits.slice(-4).padStart(4, '0');
        await updateDoc(doc(db, 'order_tracking', cloudTarget.orderCode), {
          phoneLast4,
          paymentMethod: payload.paymentMethod,
          paymentStatus: nextPaymentStatus,
          city: payload.city,
          itemCount: payload.items.reduce((s, i) => s + i.quantity, 0),
          totalAmount: payload.totalAmount,
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);

        await adjustVariantSoldCountDelta(cloudTarget.items, payload.items);

        const oldVoucher = (cloudTarget.voucherCode || '').trim().toUpperCase();
        const newVoucher = (payload.voucherCode || '').trim().toUpperCase();
        if (oldVoucher !== newVoucher) {
          if (oldVoucher && cloudVouchers[oldVoucher]) {
            const oldRef = doc(db, 'vouchers', oldVoucher);
            const oldSnap = await getDoc(oldRef);
            if (oldSnap.exists()) {
              const curUsed = Number(oldSnap.data().usedCount || 0);
              if (curUsed > 0) {
                await updateDoc(oldRef, {
                  usedCount: curUsed - 1,
                  updatedAt: serverTimestamp(),
                }).catch(() => undefined);
              }
            }
          }
          if (newVoucher && cloudVouchers[newVoucher]) {
            const newRef = doc(db, 'vouchers', newVoucher);
            const newSnap = await getDoc(newRef);
            if (newSnap.exists()) {
              const curUsed = Number(newSnap.data().usedCount || 0);
              await updateDoc(newRef, {
                usedCount: curUsed + 1,
                updatedAt: serverTimestamp(),
              }).catch(() => undefined);
            }
          }
        }

        if (payload.paymentMethod === 'BANK_TRANSFER') {
          await fetch('/api/payments/register-order', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              orderCode: cloudTarget.orderCode,
              totalAmount: payload.totalAmount,
            }),
          }).catch(() => undefined);
        }

        void appendActivityLog({
          action: 'ORDER_EDITED_BY_CUSTOMER',
          targetType: 'ORDER',
          targetId: cloudTarget.orderCode,
          summary: `Khách chỉnh sửa chi tiết đơn #${cloudTarget.orderCode} (${formatVnd(payload.totalAmount)})`,
        });
        showToast(`Đã cập nhật toàn bộ đơn #${cloudTarget.orderCode}.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
      }
      return;
    }

    setGuestOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              customerName: payload.customerName,
              customerPhone: payload.customerPhone,
              shippingAddress: payload.shippingAddress,
              city: payload.city,
              shippingProvinceId: payload.shippingProvinceId,
              shippingDistrictId: payload.shippingDistrictId,
              shippingWardCode: payload.shippingWardCode,
              shippingDistrictName: payload.shippingDistrictName,
              shippingWardName: payload.shippingWardName,
              note: payload.note || undefined,
              paymentMethod: payload.paymentMethod,
              paymentStatus: nextPaymentStatus,
              voucherCode: payload.voucherCode || undefined,
              subtotal: payload.subtotal,
              discountAmount: payload.discountAmount,
              shippingFee: payload.shippingFee,
              totalAmount: payload.totalAmount,
              vatInfo: payload.vatInfo,
              items: payload.items,
            }
          : o,
      ),
    );
    if (payload.paymentMethod === 'BANK_TRANSFER') {
      await fetch('/api/payments/register-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderCode: target.orderCode,
          totalAmount: payload.totalAmount,
        }),
      }).catch(() => undefined);
    }
    showToast(`Đã cập nhật đơn #${target.orderCode}.`);
  };

  const handleSubmitAfterSalesRequest = async (
    orderId: string,
    payload: {
      type: AfterSalesType;
      reason: string;
      exchangeChoice?: string;
      refundBankInfo?: string;
    },
  ) => {
    const cloudTarget = cloudOrders.find((o) => o.id === orderId);
    const guestTarget = guestOrders.find((o) => o.id === orderId);
    const target = cloudTarget || guestTarget;
    if (!target) {
      throw new Error('Không tìm thấy đơn hàng.');
    }
    if (target.status === 'CANCELLED') {
      throw new Error('Đơn hàng đã hủy không thể gửi yêu cầu đổi/trả.');
    }
    if (target.status !== 'DELIVERED' && target.paymentStatus !== 'PAID') {
      throw new Error('Chỉ hỗ trợ đổi/trả cho đơn đã thanh toán trước hoặc đã giao thành công.');
    }
    if (target.afterSalesRequest) {
      throw new Error('Đơn hàng này đã có yêu cầu đổi/trả trước đó.');
    }
    const createdMs = new Date(target.createdAtIso).getTime();
    if (!Number.isFinite(createdMs) || Date.now() - createdMs > THIRTY_DAYS_MS) {
      throw new Error('Đơn hàng đã quá 30 ngày nên không còn đủ điều kiện đổi hoặc trả hàng.');
    }

    const requestObj: OrderAfterSalesRequest = {
      type: payload.type,
      reason: payload.reason.trim().slice(0, 400),
      ...(payload.exchangeChoice?.trim()
        ? { exchangeChoice: payload.exchangeChoice.trim().slice(0, 180) }
        : {}),
      ...(payload.refundBankInfo?.trim()
        ? { refundBankInfo: payload.refundBankInfo.trim().slice(0, 180) }
        : {}),
      status: 'REQUESTED',
      requestedAtIso: new Date().toISOString(),
    };

    if (user && isEmailVerified && cloudTarget) {
      try {
        await updateDoc(doc(db, 'orders', orderId), {
          afterSalesRequest: requestObj,
          updatedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'order_tracking', cloudTarget.orderCode), {
          afterSalesType: requestObj.type,
          afterSalesStatus: 'REQUESTED',
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
        showToast(
          payload.type === 'EXCHANGE'
            ? `Đã gửi yêu cầu đổi hàng cho đơn #${cloudTarget.orderCode}.`
            : `Đã gửi yêu cầu trả hàng hoàn tiền cho đơn #${cloudTarget.orderCode}.`,
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
      }
      return;
    }

    setGuestOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, afterSalesRequest: requestObj } : o)),
    );
    showToast(
      payload.type === 'EXCHANGE'
        ? 'Đã ghi nhận yêu cầu đổi hàng.'
        : 'Đã ghi nhận yêu cầu trả hàng hoàn tiền.',
    );
  };

  const handleAdminUpdateOrder = async (
    orderId: string,
    patch: {
      status?: OrderStatus;
      carrier?: string;
      trackingCode?: string;
      expectedDeliveryIso?: string;
      adminNote?: string;
    },
  ) => {
    const target = adminOrders.find((o) => o.id === orderId);
    try {
      const updatePayload: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
        ...(user?.uid ? { updatedBy: user.uid } : {}),
      };
      if (patch.status !== undefined) updatePayload.status = patch.status;
      if (patch.carrier !== undefined) updatePayload.carrier = patch.carrier.slice(0, 64);
      if (patch.trackingCode !== undefined) {
        updatePayload.trackingCode = patch.trackingCode.slice(0, 64);
      }
      if (patch.expectedDeliveryIso !== undefined) {
        updatePayload.expectedDeliveryIso = patch.expectedDeliveryIso.slice(0, 48);
      }
      if (patch.adminNote !== undefined) updatePayload.adminNote = patch.adminNote.slice(0, 400);

      await updateDoc(doc(db, 'orders', orderId), updatePayload);

      if (target) {
        const trackingUpdate: Record<string, unknown> = {
          updatedAt: serverTimestamp(),
        };
        if (patch.status !== undefined) trackingUpdate.status = patch.status;
        if (patch.carrier !== undefined) trackingUpdate.carrier = patch.carrier.slice(0, 64);
        if (patch.trackingCode !== undefined) {
          trackingUpdate.trackingCode = patch.trackingCode.slice(0, 64);
        }
        if (patch.expectedDeliveryIso !== undefined) {
          trackingUpdate.expectedDeliveryIso = patch.expectedDeliveryIso.slice(0, 48);
        }
        await updateDoc(doc(db, 'order_tracking', target.orderCode), trackingUpdate).catch(
          () => undefined,
        );

        // Restore or re-deduct stock if Admin cancels / reactivates an order
        if (patch.status === 'CANCELLED' && target.status !== 'CANCELLED') {
          await adjustVariantSoldCount(target.items, -1);
        } else if (
          patch.status &&
          patch.status !== 'CANCELLED' &&
          target.status === 'CANCELLED'
        ) {
          await adjustVariantSoldCount(target.items, 1);
        }
        void appendActivityLog({
          action: 'ORDER_UPDATED',
          targetType: 'ORDER',
          targetId: target.orderCode,
          summary: `Admin cập nhật đơn #${target.orderCode}${patch.status ? ` → ${patch.status}` : ''}${patch.trackingCode ? ` (Vận đơn ${patch.trackingCode})` : ''}`,
        });
        if (patch.status && patch.status !== target.status && user?.uid && target.userId && target.userId !== user.uid) {
          void pushNotification({
            recipientUid: target.userId,
            senderUid: user.uid,
            type: 'ORDER_STATUS',
            title: `Cập nhật đơn hàng #${target.orderCode}`,
            body: `Trạng thái mới: ${ORDER_STATUS_LABELS[patch.status]}${patch.trackingCode ? ` · Vận đơn ${patch.trackingCode}` : ''}`,
            linkPath: '/my-orders',
          });
        }
      }
      showToast('Đã cập nhật đơn hàng & vận đơn.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  const handleAdminResolveAfterSales = async (
    orderId: string,
    status: AfterSalesStatus,
    adminResponse: string,
  ) => {
    const target = adminOrders.find((o) => o.id === orderId);
    if (!target?.afterSalesRequest) return;

    const cleanResp = adminResponse.trim().slice(0, 300);
    const nextAfterSales: OrderAfterSalesRequest = {
      type: target.afterSalesRequest.type,
      reason: target.afterSalesRequest.reason,
      ...(target.afterSalesRequest.exchangeChoice
        ? { exchangeChoice: target.afterSalesRequest.exchangeChoice }
        : {}),
      ...(target.afterSalesRequest.refundBankInfo
        ? { refundBankInfo: target.afterSalesRequest.refundBankInfo }
        : {}),
      requestedAtIso: target.afterSalesRequest.requestedAtIso,
      status,
      resolvedAtIso: new Date().toISOString(),
      ...(cleanResp ? { adminResponse: cleanResp } : {}),
    };

    const shouldMarkRefunded =
      status === 'COMPLETED' &&
      nextAfterSales.type === 'RETURN_REFUND' &&
      target.paymentStatus === 'PAID';

    try {
      await updateDoc(doc(db, 'orders', orderId), {
        afterSalesRequest: nextAfterSales,
        ...(shouldMarkRefunded ? { paymentStatus: 'REFUNDED' } : {}),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'order_tracking', target.orderCode), {
        afterSalesType: nextAfterSales.type,
        afterSalesStatus: status,
        ...(shouldMarkRefunded ? { paymentStatus: 'REFUNDED' } : {}),
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);

      void appendActivityLog({
        action: 'AFTER_SALES_RESOLVED',
        targetType: 'ORDER',
        targetId: target.orderCode,
        summary: `Admin xử lý Đổi/Trả đơn #${target.orderCode}: ${status}`,
      });
      showToast(
        shouldMarkRefunded
          ? `Đã hoàn tất trả hàng & hoàn tiền cho đơn #${target.orderCode}.`
          : `Đã cập nhật yêu cầu đổi/trả cho đơn #${target.orderCode}.`,
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  const handleSaveProductOverride = async (prod: Product, isNew = false) => {
    const path = `products/${prod.id}`;
    try {
      const payload: Record<string, unknown> = {
        id: prod.id,
        sku: prod.sku.slice(0, 64),
        name: prod.name.slice(0, 300),
        subtitle: (prod.subtitle || '').slice(0, 500),
        category: prod.category.trim().slice(0, 80) || 'Danh mục chung',
        price: Math.max(0, Number(prod.price) || 0),
        ...(prod.compareAtPrice !== undefined
          ? { compareAtPrice: Math.max(0, Number(prod.compareAtPrice) || 0) }
          : {}),
        ...(prod.image ? { image: prod.image.slice(0, 2000) } : {}),
        ...(prod.blueprintCode ? { blueprintCode: prod.blueprintCode } : {}),
        ...(prod.dimensions ? { dimensions: prod.dimensions.slice(0, 240) } : {}),
        ...(prod.weight ? { weight: prod.weight.slice(0, 80) } : {}),
        ...(prod.leadTime ? { leadTime: prod.leadTime.slice(0, 200) } : {}),
        ...(prod.careGuide ? { careGuide: prod.careGuide.slice(0, 2000) } : {}),
        ...(prod.description ? { description: prod.description.slice(0, 10000) } : {}),
        ...(prod.craftStory ? { craftStory: prod.craftStory.slice(0, 5000) } : {}),
        ...(prod.editionNote ? { editionNote: prod.editionNote.slice(0, 120) } : {}),
        featuredRank:
          typeof prod.featuredRank === 'number' && Number.isFinite(prod.featuredRank)
            ? Math.max(0, Math.round(prod.featuredRank))
            : 99,
        materials: Array.isArray(prod.materials)
          ? prod.materials.map((m) => String(m).trim().slice(0, 80)).filter(Boolean).slice(0, 30)
          : ['Thủ công'],
        active: prod.active !== false,
        variants: prod.variants.slice(0, 100),
        specs: prod.specs.slice(0, 60),
        updatedAt: serverTimestamp(),
      };
      if (isAdmin || isNew) {
        payload.isPublished = prod.isPublished !== false;
      }
      if (isNew && user?.uid) {
        payload.createdBy = user.uid;
        payload.createdAt = serverTimestamp();
      }
      await setDoc(doc(db, 'products', prod.id), payload, { merge: !isNew });

      // Reset soldCount counters so Admin's edited stock equals exact storefront stock
      if (isAdmin) {
        for (const v of prod.variants.slice(0, 100)) {
          const saleKey = `${prod.id}__${v.id}`;
          if ((salesByKey[saleKey] ?? 0) > 0) {
            await updateDoc(doc(db, 'product_sales', saleKey), {
              soldCount: 0,
              updatedAt: serverTimestamp(),
            }).catch(() => undefined);
          }
        }
      }
      void appendActivityLog({
        action: 'PRODUCT_SAVED',
        targetType: 'PRODUCT',
        targetId: prod.id,
        summary: `${isAdmin ? 'Admin' : 'Nhân viên'} lưu sản phẩm "${prod.name}" (${prod.sku}) · ${formatVnd(prod.price)}`,
      });
      showToast(`Đã lưu cập nhật "${prod.name}".`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    if (!isAdmin) {
      showToast('Chỉ Quản trị viên mới có quyền xóa sản phẩm.');
      return;
    }
    try {
      await deleteDoc(doc(db, 'products', productId));
      showToast('Đã xóa sản phẩm khỏi Cloud Firestore.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `products/${productId}`);
    }
  };

  const handleTogglePublishProduct = async (prod: Product) => {
    if (!isAdmin) return;
    const nextPublished = !(prod.isPublished !== false && prod.active !== false);
    await handleSaveProductOverride(
      { ...prod, isPublished: nextPublished, active: nextPublished },
      false,
    );
  };

  const handleSeedCatalogProducts = async (): Promise<number> => {
    if (!isAdmin || !user) return 0;
    const batch = writeBatch(db);
    CATALOG_PRODUCTS.forEach((p) => {
      batch.set(
        doc(db, 'products', p.id),
        {
          id: p.id,
          sku: p.sku.slice(0, 64),
          name: p.name.slice(0, 300),
          subtitle: (p.subtitle || '').slice(0, 500),
          category: p.category,
          price: p.price,
          ...(p.compareAtPrice !== undefined ? { compareAtPrice: p.compareAtPrice } : {}),
          ...(p.image ? { image: p.image.slice(0, 2000) } : {}),
          ...(p.blueprintCode ? { blueprintCode: p.blueprintCode } : {}),
          dimensions: p.dimensions.slice(0, 240),
          weight: (p.weight || '2.0 kg').slice(0, 80),
          leadTime: p.leadTime.slice(0, 200),
          careGuide: (p.careGuide || '').slice(0, 2000),
          description: p.description.slice(0, 10000),
          craftStory: (p.craftStory || '').slice(0, 5000),
          ...(p.editionNote ? { editionNote: p.editionNote.slice(0, 120) } : {}),
          featuredRank: p.featuredRank ?? 99,
          materials: (p.materials || []).slice(0, 30),
          active: true,
          isPublished: true,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          variants: p.variants.slice(0, 100),
          specs: p.specs.slice(0, 60),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    });
    await batch.commit();
    return CATALOG_PRODUCTS.length;
  };

  const handleDeleteOrder = async (orderId: string) => {
    if (!isAdmin) {
      showToast('Chỉ Quản trị viên mới có quyền xóa đơn hàng.');
      return;
    }
    try {
      await deleteDoc(doc(db, 'orders', orderId));
      showToast('Đã xóa đơn hàng khỏi Firestore.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `orders/${orderId}`);
    }
  };

  const handleSaveStoreSettings = async (patch: {
    deletedVoucherCodes?: string[];
    announcementEnabled?: boolean;
    announcementText?: string;
    storeBrandName?: string;
    heroEyebrow?: string;
    heroTitle?: string;
    heroSubtitle?: string;
    heroImage?: string;
    heroCtaText?: string;
  }) => {
    if (!isAdmin) return;
    const path = 'store_settings/default';
    const nextDeleted = Array.from(
      new Set(
        (patch.deletedVoucherCodes ?? storeSettings.deletedVoucherCodes)
          .map((c) => c.trim().toUpperCase())
          .filter(Boolean),
      ),
    ).slice(0, 50);
    const nextAnnouncementEnabled =
      patch.announcementEnabled ?? storeSettings.announcementEnabled;
    const nextAnnouncementText = (
      patch.announcementText ?? storeSettings.announcementText
    )
      .trim()
      .slice(0, 500);
    const nextBrandName = (
      patch.storeBrandName ?? storeSettings.storeBrandName ?? ''
    )
      .trim()
      .slice(0, 120);
    const nextHeroEyebrow = (
      patch.heroEyebrow ?? storeSettings.heroEyebrow ?? ''
    )
      .trim()
      .slice(0, 160);
    const nextHeroTitle = (patch.heroTitle ?? storeSettings.heroTitle ?? '')
      .trim()
      .slice(0, 240);
    const nextHeroSubtitle = (
      patch.heroSubtitle ?? storeSettings.heroSubtitle ?? ''
    )
      .trim()
      .slice(0, 600);
    const nextHeroImage = (patch.heroImage ?? storeSettings.heroImage ?? '')
      .trim()
      .slice(0, 2000);
    const nextHeroCtaText = (
      patch.heroCtaText ?? storeSettings.heroCtaText ?? ''
    )
      .trim()
      .slice(0, 120);

    try {
      await setDoc(doc(db, 'store_settings', 'default'), {
        id: 'default',
        deletedVoucherCodes: nextDeleted,
        announcementEnabled: nextAnnouncementEnabled,
        announcementText: nextAnnouncementText,
        storeBrandName: nextBrandName,
        heroEyebrow: nextHeroEyebrow,
        heroTitle: nextHeroTitle,
        heroSubtitle: nextHeroSubtitle,
        heroImage: nextHeroImage,
        heroCtaText: nextHeroCtaText,
        ...(user?.email ? { updatedByEmail: user.email.slice(0, 160) } : {}),
        updatedAt: serverTimestamp(),
      });
      void appendActivityLog({
        action: 'SETTINGS_UPDATED',
        targetType: 'SETTINGS',
        targetId: 'default',
        summary: 'Cập nhật cấu hình giao diện, thương hiệu & ưu đãi',
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  };

  const handleSaveVoucher = async (voucher: VoucherRecord) => {
    const path = `vouchers/${voucher.code}`;
    try {
      await setDoc(doc(db, 'vouchers', voucher.code), {
        code: voucher.code,
        label: voucher.label.slice(0, 120),
        type: voucher.type,
        value: voucher.value,
        minSubtotal: voucher.minSubtotal,
        maxUses: voucher.maxUses,
        usedCount: voucher.usedCount,
        active: voucher.active,
        updatedAt: serverTimestamp(),
      });
      if (deletedVoucherCodes.includes(voucher.code)) {
        const nextDeleted = deletedVoucherCodes.filter((c) => c !== voucher.code);
        setDeletedVoucherCodes(nextDeleted);
        await handleSaveStoreSettings({ deletedVoucherCodes: nextDeleted });
      }
      void appendActivityLog({
        action: 'VOUCHER_SAVED',
        targetType: 'VOUCHER',
        targetId: voucher.code,
        summary: `Lưu mã ưu đãi ${voucher.code} (${voucher.active ? 'Hoạt động' : 'Tạm ngưng'})`,
      });
      showToast(`Đã lưu mã ưu đãi ${voucher.code}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  };

  const handleDeleteVoucher = async (code: string) => {
    const path = `vouchers/${code}`;
    try {
      if (cloudVouchers[code]) {
        await deleteDoc(doc(db, 'vouchers', code));
      }
      const nextDeleted = Array.from(new Set([...deletedVoucherCodes, code])).slice(0, 50);
      setDeletedVoucherCodes(nextDeleted);
      await handleSaveStoreSettings({ deletedVoucherCodes: nextDeleted });
      void appendActivityLog({
        action: 'VOUCHER_DELETED',
        targetType: 'VOUCHER',
        targetId: code,
        summary: `Xóa/ẩn mã ưu đãi ${code}`,
      });
      showToast(`Đã xóa mã ưu đãi ${code}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const handleSaveCustomerNote = async (input: {
    customerKey: string;
    customerName: string;
    customerPhone: string;
    note: string;
    tag: CustomerCrmTag;
  }) => {
    if (!isAdmin) return;
    const safeKey = input.customerKey.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
    if (!safeKey) return;
    const path = `customer_notes/${safeKey}`;
    try {
      await setDoc(doc(db, 'customer_notes', safeKey), {
        customerKey: safeKey,
        customerName: input.customerName.trim().slice(0, 100) || 'Khách hàng',
        customerPhone: input.customerPhone.trim().slice(0, 24),
        note: input.note.trim().slice(0, 500),
        tag: input.tag,
        ...(user?.email ? { updatedByEmail: user.email.slice(0, 160) } : {}),
        updatedAt: serverTimestamp(),
      });
      void appendActivityLog({
        action: 'CRM_NOTE_SAVED',
        targetType: 'CRM',
        targetId: safeKey,
        summary: `Cập nhật ghi chú CRM (${input.tag}) cho ${input.customerName}`,
      });
      showToast(`Đã lưu ghi chú khách hàng ${input.customerName}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  };

  const handleSyncServerDataToFirestore = useCallback(async (): Promise<{
    paymentSynced: number;
    shippingSynced: number;
  }> => {
    if (!user || !isAdmin) return { paymentSynced: 0, shippingSynced: 0 };
    const token = await user.getIdToken();
    let paymentSynced = 0;
    let shippingSynced = 0;

    try {
      const payResp = await fetch('/api/payments/ledger', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (payResp.ok) {
        const payData = (await payResp.json()) as {
          transactions?: Array<{
            orderCode: string;
            sepayTransactionId?: string;
            gateway: string;
            referenceCode?: string;
            paidAmount: number;
            transactionDate?: string;
            content?: string;
            paidAtIso: string;
            source: PaymentLedgerSource;
          }>;
        };
        const txs = Array.isArray(payData.transactions) ? payData.transactions : [];
        for (const tx of txs) {
          await persistPaymentLedgerRecord(tx);
          paymentSynced += 1;
        }
      }
    } catch {
      // Ignore transient network errors
    }

    try {
      const shipResp = await fetch('/api/shipping/ghn/webhook-logs', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (shipResp.ok) {
        const shipData = (await shipResp.json()) as {
          events?: Array<{
            id: string;
            trackingCode: string;
            clientOrderCode: string;
            ghnStatus: string;
            ghnStatusLabel: string;
            mappedStatus?: OrderStatus | null;
            description: string;
            receivedAtIso: string;
            source: ShippingEventSource;
          }>;
        };
        const events = Array.isArray(shipData.events) ? shipData.events : [];
        for (const ev of events) {
          await persistShippingEventRecord(ev);
          shippingSynced += 1;
        }
      }
    } catch {
      // Ignore transient network errors
    }

    void appendActivityLog({
      action: 'GHN_SYNCED',
      targetType: 'DATABASE',
      targetId: 'server_sync',
      summary: `Đồng bộ dữ liệu Server vào Firestore (${paymentSynced} giao dịch, ${shippingSynced} sự kiện GHN)`,
    });
    return { paymentSynced, shippingSynced };
  }, [user, isAdmin, persistPaymentLedgerRecord, persistShippingEventRecord, appendActivityLog]);

  const handleRecordDatabaseBackup = useCallback(async () => {
    await appendActivityLog({
      action: 'DB_BACKUP_EXPORTED',
      targetType: 'DATABASE',
      targetId: 'full_export',
      summary: 'Quản trị viên đã tải xuống bản sao lưu toàn bộ Database (.json)',
    });
    showToast('Đã xuất file sao lưu toàn bộ Database thành công.');
  }, [appendActivityLog, showToast]);

  const handleSubmitInquiry = async (input: {
    type: InquiryType;
    email: string;
    name?: string;
    phone?: string;
    productId?: string;
    productName?: string;
    variantLabel?: string;
    message?: string;
  }) => {
    const inqId = `inq_${Date.now()}_${Math.floor(100 + Math.random() * 899)}`;
    const path = `inquiries/${inqId}`;
    try {
      await setDoc(doc(db, 'inquiries', inqId), {
        type: input.type,
        email: input.email.slice(0, 160),
        ...(input.name ? { name: input.name.slice(0, 100) } : {}),
        ...(input.phone ? { phone: input.phone.slice(0, 24) } : {}),
        ...(input.productId ? { productId: input.productId.slice(0, 64) } : {}),
        ...(input.productName ? { productName: input.productName.slice(0, 120) } : {}),
        ...(input.variantLabel ? { variantLabel: input.variantLabel.slice(0, 80) } : {}),
        ...(input.message ? { message: input.message.slice(0, 500) } : {}),
        status: 'NEW',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleUpdateInquiryStatus = async (inquiryId: string, status: InquiryStatus) => {
    try {
      await updateDoc(doc(db, 'inquiries', inquiryId), {
        status,
        updatedAt: serverTimestamp(),
      });
      showToast('Đã cập nhật trạng thái yêu cầu.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `inquiries/${inquiryId}`);
    }
  };

  const handleDeleteInquiry = async (inquiryId: string) => {
    try {
      await deleteDoc(doc(db, 'inquiries', inquiryId));
      showToast('Đã xóa yêu cầu.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `inquiries/${inquiryId}`);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    const path = `reviews/${reviewId}`;
    try {
      await deleteDoc(doc(db, 'reviews', reviewId));
      showToast('Đã xóa đánh giá.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const handleSubmitReview = async (input: {
    productId: string;
    rating: number;
    title: string;
    comment: string;
    variantLabel: string;
  }) => {
    if (!user || !isEmailVerified) {
      showToast('Vui lòng xác thực email trước khi gửi đánh giá.');
      setAccountModal({ open: true, tab: 'profile' });
      return;
    }
    const revId = `rev_${Date.now()}_${Math.floor(100 + Math.random() * 899)}`;
    const hasOrderedProduct = cloudOrders.some(
      (o) =>
        o.status !== 'CANCELLED' &&
        o.items.some((item) => item.productId === input.productId),
    );
    try {
      await setDoc(doc(db, 'reviews', revId), {
        productId: input.productId,
        userId: user.uid,
        authorName: (profile?.displayName || user.displayName || 'Khách hàng').slice(0, 80),
        variantLabel: input.variantLabel.slice(0, 80),
        rating: input.rating,
        title: input.title.slice(0, 120),
        comment: input.comment.slice(0, 800),
        verifiedPurchase: hasOrderedProduct,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `reviews/${revId}`);
    }
  };

  const handleClearPreselectedOrder = useCallback(() => {
    setChatPreselectedOrder(null);
  }, []);

  const handleSendCustomerChatMessage = async (input: {
    text: string;
    files: File[];
    order?: OrderRecord | null;
    onFileProgress?: (index: number, pct: number) => void;
  }) => {
    if (!user || !isEmailVerified) {
      throw new Error('Vui lòng đăng nhập và xác thực email trước khi nhắn tin.');
    }
    const uid = user.uid;
    const senderName = (
      profile?.displayName ||
      user.displayName ||
      'Khách hàng HIÊN'
    )
      .trim()
      .slice(0, 100);
    const customerEmail = (profile?.email || user.email || '').trim().slice(0, 160);
    const customerPhone = (profile?.phone || '').trim().slice(0, 24);

    // 1. Ensure parent thread doc exists before creating media/messages (Master Gate)
    const threadRef = doc(db, 'chats', uid);
    const threadSnap = await getDoc(threadRef);
    let currentUnreadByAdmin = 0;

    if (!threadSnap.exists()) {
      await setDoc(threadRef, {
        userId: uid,
        customerName: senderName || 'Khách hàng HIÊN',
        ...(customerEmail ? { customerEmail } : {}),
        ...(customerPhone ? { customerPhone } : {}),
        lastMessageText: 'Bắt đầu cuộc trò chuyện',
        lastMessageAt: serverTimestamp(),
        lastSenderRole: 'CUSTOMER',
        unreadByAdmin: 0,
        unreadByCustomer: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      currentUnreadByAdmin = Number(threadSnap.data().unreadByAdmin || 0);
    }

    // 2. Upload unlimited photos/videos (Storage primary -> Firestore chunked fallback)
    const uploadedAttachments: ChatAttachment[] = [];
    for (let i = 0; i < input.files.length; i++) {
      const att = await uploadChatMediaFile(uid, uid, input.files[i], (pct) => {
        input.onFileProgress?.(i, pct);
      });
      uploadedAttachments.push(att);
    }

    // 3. Build compact order support card if customer attached an order
    const orderRef: ChatOrderRef | undefined = input.order
      ? {
          orderId: input.order.id,
          orderCode: input.order.orderCode,
          status: input.order.status,
          ...(input.order.paymentMethod ? { paymentMethod: input.order.paymentMethod } : {}),
          ...(input.order.paymentStatus ? { paymentStatus: input.order.paymentStatus } : {}),
          totalAmount: input.order.totalAmount,
          itemCount: input.order.items.reduce((s, item) => s + item.quantity, 0),
          itemsSummary: input.order.items
            .map((item) => `${item.name} ×${item.quantity}`)
            .join(', ')
            .slice(0, 200),
          ...(input.order.trackingCode
            ? { trackingCode: input.order.trackingCode.slice(0, 64) }
            : {}),
          customerName: input.order.customerName.slice(0, 100),
          customerPhone: input.order.customerPhone.slice(0, 24),
          createdAtIso: input.order.createdAtIso.slice(0, 48),
        }
      : undefined;

    // 4. Split attachments into batches of <= 20 per message doc while allowing unlimited files
    const MAX_PER_MSG = 20;
    const attachmentBatches: ChatAttachment[][] = [];
    if (uploadedAttachments.length === 0) {
      attachmentBatches.push([]);
    } else {
      for (let i = 0; i < uploadedAttachments.length; i += MAX_PER_MSG) {
        attachmentBatches.push(uploadedAttachments.slice(i, i + MAX_PER_MSG));
      }
    }

    const cleanText = input.text.trim().slice(0, 2000);
    for (let bIdx = 0; bIdx < attachmentBatches.length; bIdx++) {
      const msgId = `msg_${Date.now()}_${bIdx}_${Math.random().toString(36).slice(2, 6)}`;
      const batchFiles = attachmentBatches[bIdx];
      await setDoc(doc(db, 'chats', uid, 'messages', msgId), {
        chatId: uid,
        senderId: uid,
        senderRole: 'CUSTOMER',
        senderName: senderName || 'Khách hàng HIÊN',
        ...(bIdx === 0 && cleanText ? { text: cleanText } : {}),
        ...(bIdx === 0 && orderRef ? { orderRef } : {}),
        ...(batchFiles.length > 0 ? { attachments: batchFiles } : {}),
        createdAt: serverTimestamp(),
      });
    }

    // 5. Update thread preview & unread counters
    const lastSummary = cleanText
      ? cleanText.slice(0, 280)
      : orderRef
        ? `Yêu cầu hỗ trợ đơn #${orderRef.orderCode}`
        : `Đã gửi ${uploadedAttachments.length} ảnh / video`;

    await updateDoc(threadRef, {
      customerName: senderName || 'Khách hàng HIÊN',
      ...(customerEmail ? { customerEmail } : {}),
      ...(customerPhone ? { customerPhone } : {}),
      lastMessageText: lastSummary.slice(0, 300),
      lastMessageAt: serverTimestamp(),
      lastSenderRole: 'CUSTOMER',
      unreadByAdmin: currentUnreadByAdmin + 1,
      unreadByCustomer: 0,
      updatedAt: serverTimestamp(),
    });
    void pushNotification({
      recipientUid: STAFF_ADMIN_INBOX,
      senderUid: uid,
      type: 'CHAT',
      title: `Tin nhắn hỗ trợ từ ${senderName || 'Khách hàng'}`,
      body: lastSummary.slice(0, 200),
      linkPath: '/admin/console',
    });
  };

  const handleMarkAdminChatRead = useCallback(
    async (chatId: string) => {
      if (!isAdmin) return;
      await updateDoc(doc(db, 'chats', chatId), {
        unreadByAdmin: 0,
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
    },
    [isAdmin],
  );

  const handleSendAdminChatReply = async (input: {
    chatId: string;
    text: string;
    files: File[];
    onFileProgress?: (index: number, pct: number) => void;
  }) => {
    if (!user || !isAdmin) {
      throw new Error('Yêu cầu quyền Quản trị viên để phản hồi.');
    }
    const uploadedAttachments: ChatAttachment[] = [];
    for (let i = 0; i < input.files.length; i++) {
      const att = await uploadChatMediaFile(input.chatId, user.uid, input.files[i], (pct) => {
        input.onFileProgress?.(i, pct);
      });
      uploadedAttachments.push(att);
    }

    const MAX_PER_MSG = 20;
    const attachmentBatches: ChatAttachment[][] = [];
    if (uploadedAttachments.length === 0) {
      attachmentBatches.push([]);
    } else {
      for (let i = 0; i < uploadedAttachments.length; i += MAX_PER_MSG) {
        attachmentBatches.push(uploadedAttachments.slice(i, i + MAX_PER_MSG));
      }
    }

    const cleanText = input.text.trim().slice(0, 2000);
    for (let bIdx = 0; bIdx < attachmentBatches.length; bIdx++) {
      const msgId = `msg_${Date.now()}_${bIdx}_${Math.random().toString(36).slice(2, 6)}`;
      const batchFiles = attachmentBatches[bIdx];
      await setDoc(doc(db, 'chats', input.chatId, 'messages', msgId), {
        chatId: input.chatId,
        senderId: user.uid,
        senderRole: 'ADMIN',
        senderName: 'HIÊN STUDIO (Admin)',
        ...(bIdx === 0 && cleanText ? { text: cleanText } : {}),
        ...(batchFiles.length > 0 ? { attachments: batchFiles } : {}),
        createdAt: serverTimestamp(),
      });
    }

    const threadRef = doc(db, 'chats', input.chatId);
    const threadSnap = await getDoc(threadRef);
    const currentUnreadByCustomer = threadSnap.exists()
      ? Number(threadSnap.data().unreadByCustomer || 0)
      : 0;

    const lastSummary = cleanText
      ? cleanText.slice(0, 280)
      : `Admin đã gửi ${uploadedAttachments.length} ảnh / video`;

    await updateDoc(threadRef, {
      lastMessageText: lastSummary.slice(0, 300),
      lastMessageAt: serverTimestamp(),
      lastSenderRole: 'ADMIN',
      unreadByCustomer: currentUnreadByCustomer + 1,
      unreadByAdmin: 0,
      updatedAt: serverTimestamp(),
    });
    if (input.chatId && input.chatId !== user.uid) {
      void pushNotification({
        recipientUid: input.chatId,
        senderUid: user.uid,
        type: 'CHAT',
        title: 'Phản hồi mới từ HIÊN STUDIO',
        body: lastSummary.slice(0, 200),
        linkPath: '/my-orders',
      });
    }
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const displayedOrders = user && isEmailVerified ? cloudOrders : guestOrders;
  const unreadCustomerChat = customerChatThread?.unreadByCustomer ?? 0;

  const flagshipLamp = activeStoreProducts[0] ?? CATALOG_PRODUCTS[0];

  const resetAllFilters = () => {
    setSearchQuery('');
    setSelectedCategory('Tất cả');
    setSelectedMaterial('Tất cả chất liệu');
    setPriceRange('all');
    setInStockOnly(false);
    setSortBy('featured');
  };

  const isAdminConsoleRoute = location.pathname.startsWith('/admin/console') || pageMode === 'admin';
  const showChatLauncher =
    !location.pathname.startsWith('/admin') &&
    !location.pathname.startsWith('/staff') &&
    pageMode !== 'admin';

  return (
    <div id="top" className="min-h-screen flex flex-col bg-[#F4F4F1] text-[#141413] overflow-x-clip">
      {/* Dynamic Role-Aware Top Navigation Bar */}
      <Header
        brandName={storeSettings.storeBrandName}
        cartCount={cartCount}
        isSignedIn={Boolean(user)}
        role={isAdmin ? 'admin' : authRole}
        isLocked={authIsLocked}
        onOpenCart={() => setCartOpen(true)}
        onSignOut={() => void handleSignOut()}
      />

      <main className="flex-1">
        <Routes>
          <Route
            path="/login"
            element={<LoginPage onToast={showToast} />}
          />
          <Route
            path="/register"
            element={<RegisterPage onToast={showToast} />}
          />
          <Route
            path="/403"
            element={<ForbiddenPage />}
          />
          <Route
            path="/explore"
            element={
              <ExplorePage
                products={allProducts}
                loading={!productsLoaded}
                wishlistIds={wishlist}
                compareIds={compareIds}
                reviewStatsByProduct={reviewStatsByProduct}
                onQuickAdd={(p, vid) => void handleAddToCart(p, vid, 1)}
                onToggleWishlist={(pid) => void handleToggleWishlist(pid)}
                onToggleCompare={handleToggleCompare}
              />
            }
          />
          <Route
            path="/products"
            element={
              <ExplorePage
                products={allProducts}
                loading={!productsLoaded}
                wishlistIds={wishlist}
                compareIds={compareIds}
                reviewStatsByProduct={reviewStatsByProduct}
                onQuickAdd={(p, vid) => void handleAddToCart(p, vid, 1)}
                onToggleWishlist={(pid) => void handleToggleWishlist(pid)}
                onToggleCompare={handleToggleCompare}
              />
            }
          />
          <Route
            path="/bespoke"
            element={
              <BespokeQuotePage
                products={activeStoreProducts}
                onOpenChat={() => setChatOpen(true)}
                onToast={showToast}
              />
            }
          />
          <Route
            path="/items/:id"
            element={
              <ItemDetailPage
                products={allProducts}
                reviews={allReviews}
                wishlistIds={wishlist}
                onAddToCart={(p, vid, qty, spec) => void handleAddToCart(p, vid, qty, spec)}
                onBuyNow={(p, vid, qty, spec) => void handleBuyNow(p, vid, qty, spec)}
                onToggleWishlist={(pid) => void handleToggleWishlist(pid)}
              />
            }
          />
          <Route
            path="/checkout"
            element={
              <ProtectedRoute allowedRoles={['customer', 'user', 'admin']}>
                <CheckoutPage
                  products={activeStoreProducts}
                  items={cart}
                  vouchers={allVouchers}
                  appliedVoucher={appliedVoucher}
                  onPlaceOrder={handlePlaceOrder}
                  onToast={showToast}
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/booking"
            element={
              <ProtectedRoute allowedRoles={['customer', 'user', 'admin']}>
                <CheckoutPage
                  products={activeStoreProducts}
                  items={cart}
                  vouchers={allVouchers}
                  appliedVoucher={appliedVoucher}
                  onPlaceOrder={handlePlaceOrder}
                  onToast={showToast}
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/my-orders"
            element={
              <ProtectedRoute allowedRoles={['customer', 'user', 'admin']}>
                <MyOrdersPage
                  orders={displayedOrders}
                  loading={false}
                  onCancelOrder={handleCancelOrder}
                  onOpenOrderSupportChat={(order) => {
                    setChatPreselectedOrder(order);
                    setChatOpen(true);
                  }}
                  onOpenAccountOrdersModal={() => setAccountModal({ open: true, tab: 'orders' })}
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute allowedRoles={['customer', 'user', 'admin']}>
                <ProfilePage onToast={showToast} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/staff/*"
            element={
              <ProtectedRoute allowedRoles={['user', 'admin']}>
                <StaffWorkspacePage
                  products={allProducts}
                  orders={adminOrders}
                  ordersLoading={false}
                  onSaveProduct={handleSaveProductOverride}
                  onUpdateOrderStatus={(orderId, status) =>
                    handleAdminUpdateOrder(orderId, { status })
                  }
                  onToast={showToast}
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/console"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminPage
                  isSignedIn={Boolean(user)}
                  isAdmin={isAdmin}
                  userEmail={user?.email || ''}
                  authError={authError}
                  products={allProducts}
                  orders={adminOrders}
                  reviews={cloudReviews}
                  vouchers={allVouchers}
                  inquiries={inquiries}
                  chats={adminChats}
                  paymentLedger={paymentLedger}
                  shippingEvents={shippingEvents}
                  activityLogs={activityLogs}
                  storeSettings={storeSettings}
                  customerNotes={customerNotes}
                  salesByKey={salesByKey}
                  onSignIn={() => void handleSignIn()}
                  onClearAuthError={() => setAuthError(null)}
                  onBackToStore={() => navigate('/admin/dashboard')}
                  onGetAdminToken={handleGetAdminToken}
                  onUpdateOrder={handleAdminUpdateOrder}
                  onResolveAfterSales={handleAdminResolveAfterSales}
                  onConfirmOrderPayment={handleConfirmOrderPayment}
                  onAttachGhnShipment={handleAttachGhnShipment}
                  onSyncOrdersFromGhn={handleSyncOrdersFromGhn}
                  onSaveProductOverride={(p) => handleSaveProductOverride(p, false)}
                  onDeleteReview={handleDeleteReview}
                  onSaveVoucher={handleSaveVoucher}
                  onDeleteVoucher={handleDeleteVoucher}
                  onUpdateInquiryStatus={handleUpdateInquiryStatus}
                  onDeleteInquiry={handleDeleteInquiry}
                  onMarkChatRead={handleMarkAdminChatRead}
                  onSendAdminReply={handleSendAdminChatReply}
                  onSaveStoreSettings={handleSaveStoreSettings}
                  onSaveCustomerNote={handleSaveCustomerNote}
                  onSyncServerDataToFirestore={handleSyncServerDataToFirestore}
                  onRecordDatabaseBackup={handleRecordDatabaseBackup}
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/*"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminWorkspacePage
                  products={allProducts}
                  orders={adminOrders}
                  ordersLoading={false}
                  storeSettings={storeSettings}
                  onSaveStoreSettings={handleSaveStoreSettings}
                  onSaveProduct={handleSaveProductOverride}
                  onDeleteProduct={handleDeleteProduct}
                  onTogglePublishProduct={handleTogglePublishProduct}
                  onSeedCatalogProducts={handleSeedCatalogProducts}
                  onUpdateOrderStatus={(orderId, status) =>
                    handleAdminUpdateOrder(orderId, { status })
                  }
                  onDeleteOrder={handleDeleteOrder}
                  onOpenLegacyAdminConsole={() => navigate('/admin/console')}
                  onToast={showToast}
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/"
            element={
          <>
            {storeSettings.announcementEnabled && storeSettings.announcementText.trim() && (
              <div className="border-b border-[#DCDCD6] bg-[#141413] text-white">
                <div className="mx-auto max-w-[1320px] px-4 sm:px-8 py-2 text-center text-xs tracking-wide">
                  {storeSettings.announcementText}
                </div>
              </div>
            )}
            {/* SECTION 1: Editorial Storefront Hero */}
            <section className="mx-auto max-w-[1320px] px-4 sm:px-8 pt-6 pb-8 sm:pt-10 sm:pb-14">
              <div className="grid grid-cols-1 lg:grid-cols-12 border border-[#DCDCD6] bg-white items-stretch">
                <div className="lg:col-span-5 p-5 sm:p-8 lg:p-11 flex flex-col justify-between gap-6 sm:gap-8 border-b lg:border-b-0 lg:border-r border-[#DCDCD6] min-w-0">
                  <div className="min-w-0">
                    <p className="text-xs font-medium tracking-wider text-[#5A5A54] break-words">
                      {storeSettings.heroEyebrow?.trim() || 'Sài Gòn & Gia Lâm'}
                    </p>
                    <h1 className="mt-3 font-display text-[clamp(1.85rem,4vw,3.5rem)] font-semibold leading-[1.08] tracking-tight text-[#141413] text-balance break-words">
                      {storeSettings.heroTitle?.trim() || 'Ánh sáng, đất nung và cấu trúc tĩnh lặng.'}
                    </h1>
                    <p className="mt-4 text-sm sm:text-[15px] text-[#4A4A44] leading-relaxed max-w-md break-words whitespace-pre-line">
                      {storeSettings.heroSubtitle?.trim() ||
                        'Đèn kiến trúc, gốm sa thạch nung khử và nội thất gỗ mộng rời chế tác thủ công tại xưởng.'}
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3">
                    <a
                      href="#catalog"
                      onClick={(e) => {
                        e.preventDefault();
                        document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="min-h-[44px] px-5 sm:px-6 py-3 bg-[#141413] text-white text-sm font-medium hover:bg-[#1B43D6] transition-colors inline-flex items-center justify-center gap-2 text-center sm:whitespace-nowrap"
                    >
                      <span>{storeSettings.heroCtaText?.trim() || 'Khám phá bộ sưu tập'}</span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </a>
                    <button
                      type="button"
                      onClick={() => handleOpenDetail(flagshipLamp)}
                      className="min-h-[44px] px-4 sm:px-5 py-3 border border-[#DCDCD6] bg-[#F4F4F1] text-sm font-medium text-[#141413] hover:border-[#141413] transition-colors cursor-pointer text-center sm:whitespace-nowrap"
                    >
                      Đèn Nori 01 · {formatVnd(flagshipLamp.price)}
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-7 bg-[#EAEAE5] aspect-[4/3] sm:aspect-[16/9] lg:aspect-auto lg:min-h-[420px] overflow-hidden">
                  <StorefrontHeroMedia
                    src={storeSettings.heroImage}
                    fallbackSrc="/src/assets/images/hero_atelier_lamp_1796780157551.jpg"
                    alt={
                      storeSettings.heroTitle?.trim() ||
                      'Đèn Bàn Nếp Gấp Nori 01 trong không gian trưng bày đá vôi'
                    }
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </section>

            {/* SECTION 2: Catalog & Interactive Studio Filter Workspace */}
            <section
              id="catalog"
              className="mx-auto max-w-[1320px] px-4 sm:px-8 pb-16 sm:pb-20 space-y-6"
            >
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#DCDCD6] pb-5">
                <div>
                  <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#141413]">
                    Bộ sưu tập
                  </h2>
                  <p className="mt-1 text-xs font-mono-tabular text-[#5A5A54]">
                    {filteredProducts.length} / {activeStoreProducts.length} sản phẩm
                  </p>
                </div>

                {/* Live Search + Sort */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <div className="relative flex-1 sm:w-72">
                    <Search className="w-4 h-4 text-[#6B6B64] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Tìm tên, mã SKU, chất liệu..."
                      aria-label="Tìm kiếm sản phẩm"
                      className="w-full h-11 pl-10 pr-4 bg-white border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
                    />
                  </div>

                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortKey)}
                    aria-label="Sắp xếp sản phẩm"
                    className="h-11 px-3.5 bg-white border border-[#DCDCD6] text-sm text-[#141413] focus:outline-none focus:border-[#141413] cursor-pointer"
                  >
                    <option value="featured">Sắp xếp: Nổi bật</option>
                    <option value="price_asc">Giá: Thấp đến Cao</option>
                    <option value="price_desc">Giá: Cao đến Thấp</option>
                    <option value="rating_desc">Đánh giá cao nhất</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setShowFiltersMobile((v) => !v)}
                    className="sm:hidden h-11 px-4 bg-white border border-[#DCDCD6] text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                    <span>Bộ lọc nâng cao</span>
                  </button>
                </div>
              </div>

              {/* Filter Toolbar: Category Tabs + Material + Price + Stock */}
              <div className="space-y-3">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar sm:flex-wrap sm:overflow-visible sm:pb-0" role="tablist" aria-label="Danh mục sản phẩm">
                  {dynamicCategories.map((category) => {
                    const active = selectedCategory === category;
                    return (
                      <button
                        key={category}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setSelectedCategory(category)}
                        className={`min-h-[40px] px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-[#141413] text-white'
                            : 'bg-[#EAEAE5] text-[#4A4A44] hover:text-[#141413]'
                        }`}
                      >
                        {category}
                      </button>
                    );
                  })}
                </div>

                <div
                  className={`${
                    showFiltersMobile ? 'flex' : 'hidden sm:flex'
                  } flex-wrap items-center gap-2.5 sm:gap-3 pt-1`}
                >
                  <select
                    value={selectedMaterial}
                    onChange={(e) => setSelectedMaterial(e.target.value)}
                    aria-label="Lọc theo chất liệu"
                    className="w-full sm:w-auto h-10 px-3 bg-white border border-[#DCDCD6] text-xs font-medium text-[#141413] cursor-pointer"
                  >
                    {dynamicMaterials.map((mat) => (
                      <option key={mat} value={mat}>
                        {mat}
                      </option>
                    ))}
                  </select>

                  <select
                    value={priceRange}
                    onChange={(e) => setPriceRange(e.target.value as PriceRangeKey)}
                    aria-label="Lọc theo mức giá"
                    className="w-full sm:w-auto h-10 px-3 bg-white border border-[#DCDCD6] text-xs font-medium text-[#141413] cursor-pointer"
                  >
                    <option value="all">Mức giá: Tất cả</option>
                    <option value="under3m">Dưới 3.000.000₫</option>
                    <option value="3m_6m">3.000.000₫ – 6.000.000₫</option>
                    <option value="over6m">Trên 6.000.000₫</option>
                  </select>

                  <label className="w-full sm:w-auto h-10 px-3 bg-white border border-[#DCDCD6] text-xs font-medium text-[#141413] inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={inStockOnly}
                      onChange={(e) => setInStockOnly(e.target.checked)}
                      className="accent-[#1B43D6]"
                    />
                    <span>Chỉ hiện sản phẩm còn hàng</span>
                  </label>

                  {(searchQuery ||
                    selectedCategory !== 'Tất cả' ||
                    selectedMaterial !== 'Tất cả chất liệu' ||
                    priceRange !== 'all' ||
                    inStockOnly) && (
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="h-10 px-3 text-xs font-medium text-[#1B43D6] hover:underline cursor-pointer"
                    >
                      Đặt lại bộ lọc
                    </button>
                  )}
                </div>
              </div>

              {/* Active Compare Bar */}
              {compareIds.length > 0 && (
                <div className="p-4 bg-white border border-[#1B43D6] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-[#1B43D6]">
                      Đang chọn so sánh ({compareIds.length}/3):
                    </span>
                    {compareIds.map((id) => {
                      const p = activeStoreProducts.find((item) => item.id === id);
                      return p ? (
                        <span key={id} className="text-[#141413]">
                          {p.name}
                        </span>
                      ) : null;
                    })}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCompareOpen(true)}
                      className="px-4 py-2 bg-[#1B43D6] text-white text-xs font-medium hover:bg-[#141413] transition-colors cursor-pointer"
                    >
                      Mở bảng so sánh
                    </button>
                    <button
                      type="button"
                      onClick={() => setCompareIds([])}
                      className="px-3 py-2 text-xs text-[#5A5A54] hover:text-[#141413] cursor-pointer"
                    >
                      Bỏ chọn
                    </button>
                  </div>
                </div>
              )}

              {/* Product Grid */}
              {filteredProducts.length === 0 ? (
                <div className="p-8 sm:p-14 bg-white border border-[#DCDCD6] text-center space-y-3">
                  <p className="font-display text-2xl text-[#141413]">
                    Không tìm thấy sản phẩm phù hợp
                  </p>
                  <p className="text-sm text-[#5A5A54]">
                    Thử thay đổi từ khóa hoặc xóa bớt bộ lọc chất liệu, khoảng giá.
                  </p>
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="px-5 py-2.5 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] cursor-pointer"
                  >
                    Xem toàn bộ {activeStoreProducts.length} sản phẩm
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
                  {filteredProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      isWishlisted={wishlist.includes(product.id)}
                      isCompared={compareIds.includes(product.id)}
                      reviewStats={
                        reviewStatsByProduct.get(product.id) ?? {
                          avg: product.baseRating,
                          count: product.baseReviewCount,
                        }
                      }
                      onOpenDetail={handleOpenDetail}
                      onQuickAdd={(p, vid) => void handleAddToCart(p, vid, 1)}
                      onToggleWishlist={(pid) => void handleToggleWishlist(pid)}
                      onToggleCompare={handleToggleCompare}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* SECTION 2B: Interactive Shop the Room & Bespoke Inquiry */}
            <ShopTheRoomSection
              products={activeStoreProducts}
              onOpenDetail={handleOpenDetail}
              onAddBundleToCart={(itemsToAdd) => {
                void (async () => {
                  for (const item of itemsToAdd) {
                    await handleAddToCart(item.product, item.variantId, 1);
                  }
                  if (itemsToAdd.length > 1) {
                    setCartOpen(true);
                  }
                })();
              }}
              onSubmitBespokeInquiry={async (payload) => {
                await handleSubmitInquiry({
                  type: 'BESPOKE',
                  ...payload,
                });
                showToast('Đã gửi yêu cầu chế tác riêng tới xưởng HIÊN STUDIO.');
              }}
            />

            {/* SECTION 3: Craftsmanship Contrast Band */}
            <section className="bg-[#141413] text-[#F4F4F1] border-t border-[#2A2A27]">
              <div className="mx-auto max-w-[1320px] px-4 sm:px-8 py-14 sm:py-18 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
                <div className="lg:col-span-5 space-y-4">
                  <p className="text-xs tracking-wider text-[#A8A8A0]">
                    Vật liệu bản địa
                  </p>
                  <h2 className="font-display text-3xl font-semibold leading-tight text-white text-balance">
                    Chế tác thủ công theo từng mẻ xưởng.
                  </h2>
                  <p className="text-sm text-[#C8C8C0] leading-relaxed">
                    Gốm sa thạch nung khử tại Gia Lâm kết hợp gỗ óc chó ghép mộng rời tại Thủ Đức, bảo hành kết cấu dài hạn và hỗ trợ đổi trả trong 30 ngày.
                  </p>
                </div>

                <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-5">
                  {[
                    {
                      num: '01.',
                      title: 'Gốm nung khử 1.280°C',
                      body: 'Bề mặt lì chống thấm tự nhiên, không phủ sơn công nghiệp.',
                    },
                    {
                      num: '02.',
                      title: 'Mộng gỗ không đinh vít',
                      body: 'Liên kết mộng âm dương giúp gỗ giãn nở ổn định theo khí hậu.',
                    },
                    {
                      num: '03.',
                      title: 'Ánh sáng CRI ≥ 95',
                      body: 'Đo quang thông và trang bị dimmer vô cấp chuẩn chiếu sáng nội thất.',
                    },
                  ].map((pillar) => (
                    <div
                      key={pillar.num}
                      className="p-5 border border-[#2D2D2A] bg-[#1B1B19] space-y-2.5"
                    >
                      <p className="font-mono-tabular text-xs text-[#7E9BFF]">{pillar.num}</p>
                      <h3 className="text-sm font-semibold text-white">{pillar.title}</h3>
                      <p className="text-xs text-[#B8B8B0] leading-relaxed">{pillar.body}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      {/* SECTION 4: Quiet Architectural Footer */}
      <footer className="bg-[#ECECE7] border-t border-[#DCDCD6]">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-8 py-12 grid grid-cols-1 md:grid-cols-12 gap-8">
          <div className="md:col-span-5 space-y-3">
            <p className="font-display text-2xl font-semibold text-[#141413]">HIÊN STUDIO</p>
            <p className="text-xs text-[#5A5A54] leading-relaxed max-w-sm">
              Showroom Sài Gòn: 42 Xuân Thủy, Thảo Điền, TP. Thủ Đức (09:30 – 20:00)
              <br />
              Showroom Hà Nội: 18 Lý Đạo Thành, Hoàn Kiếm (10:00 – 19:30)
            </p>
            <p className="font-mono-tabular text-xs text-[#4A4A44]">
              Hotline xưởng: 028 3898 2026 · studio@hienatelier.vn
            </p>
          </div>

          <div className="md:col-span-3 space-y-2 text-xs">
            <p className="font-semibold text-[#141413]">Truy cập nhanh</p>
            <ul className="space-y-2 text-[#5A5A54]">
              <li>
                <button
                  type="button"
                  onClick={() => {
                    setPageMode('store');
                    navigate('/explore');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="hover:text-[#141413] cursor-pointer"
                >
                  Bộ sưu tập hiện hành
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    navigate('/bespoke');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="hover:text-[#141413] cursor-pointer"
                >
                  Đặt chế tác &amp; Báo giá B2B
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setCompareOpen(true)}
                  className="hover:text-[#141413] cursor-pointer"
                >
                  Bảng so sánh thông số
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setTrackingOpen(true)}
                  className="hover:text-[#141413] cursor-pointer"
                >
                  Tra cứu &amp; Theo dõi đơn hàng
                </button>
              </li>
              {isAdmin && (
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      navigate('/admin/dashboard');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="hover:text-[#141413] cursor-pointer"
                  >
                    Trang quản trị xưởng
                  </button>
                </li>
              )}
            </ul>
          </div>

          <div className="md:col-span-4 space-y-3">
            <p className="text-xs font-semibold text-[#141413]">
              Nhận lịch ra lò &amp; catalogue kiến trúc
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newsletterEmail.trim()) return;
                void handleSubmitInquiry({
                  type: 'NEWSLETTER',
                  email: newsletterEmail.trim(),
                });
                setNewsletterDone(true);
                setNewsletterEmail('');
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <input
                type="email"
                required
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="email@cuaban.vn"
                className="flex-1 min-w-0 h-10 px-3 bg-white border border-[#DCDCD6] text-xs focus:outline-none focus:border-[#141413]"
              />
              <button
                type="submit"
                className="h-10 px-4 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Đăng ký
              </button>
            </form>
            {newsletterDone && (
              <p className="text-xs text-[#1B43D6]">
                Đã lưu email vào danh sách xưởng. Catalogue PDF sẽ được gửi vào đầu mỗi đợt ra lò mới.
              </p>
            )}
          </div>
        </div>

        <div className="border-t border-[#DCDCD6] px-4 sm:px-8 py-4 mx-auto max-w-[1320px] flex flex-wrap items-center justify-between gap-2 text-xs text-[#64645E]">
          <span>© 2026 HIÊN STUDIO. Bảo lưu mọi quyền thiết kế.</span>
          <span>Thanh toán hỗ trợ: COD · VietinBank VietQR</span>
        </div>
      </footer>

      {/* Modals & Drawers */}
      <ProductDetailModal
        product={activeProduct?.product ?? null}
        allProducts={activeStoreProducts}
        initialVariantId={activeProduct?.variantId}
        reviews={allReviews}
        isWishlisted={activeProduct ? wishlist.includes(activeProduct.product.id) : false}
        isCompared={activeProduct ? compareIds.includes(activeProduct.product.id) : false}
        isSignedIn={Boolean(user)}
        userDisplayName={profile?.displayName || user?.displayName || 'Khách hàng'}
        userEmail={user?.email || ''}
        onClose={() => setActiveProduct(null)}
        onSelectRelated={(p) => handleOpenDetail(p)}
        onAddToCart={(p, vid, qty, spec) => void handleAddToCart(p, vid, qty, spec)}
        onBuyNow={(p, vid, qty, spec) => void handleBuyNow(p, vid, qty, spec)}
        onToggleWishlist={(pid) => void handleToggleWishlist(pid)}
        onToggleCompare={handleToggleCompare}
        onSubmitReview={handleSubmitReview}
        onRequestRestockAlert={async (input) => {
          await handleSubmitInquiry({
            type: 'RESTOCK_ALERT',
            email: input.email,
            productId: input.productId,
            productName: input.productName,
            variantLabel: input.variantLabel,
          });
          showToast('Đã đăng ký nhận thông báo khi có hàng lại.');
        }}
        onRequireSignIn={() => void handleSignIn()}
      />

      <CartDrawer
        open={cartOpen}
        products={activeStoreProducts}
        items={cart}
        vouchers={allVouchers}
        appliedVoucher={appliedVoucher}
        shippingZone={shippingZone}
        onClose={() => setCartOpen(false)}
        onUpdateQty={(entryId, qty) => void handleUpdateCartQty(entryId, qty)}
        onRemoveItem={(entryId) => void handleRemoveCartItem(entryId)}
        onQuickAddCompanion={(p, vid) => void handleAddToCart(p, vid, 1)}
        onApplyVoucher={setAppliedVoucher}
        onChangeShippingZone={setShippingZone}
        onProceedCheckout={() => {
          setCartOpen(false);
          setCheckoutOpen(true);
        }}
      />

      <CheckoutModal
        open={checkoutOpen}
        products={activeStoreProducts}
        items={cart}
        vouchers={allVouchers}
        appliedVoucher={appliedVoucher}
        shippingZone={shippingZone}
        profile={profile}
        isSignedIn={Boolean(user)}
        isEmailVerified={isEmailVerified}
        onClose={() => setCheckoutOpen(false)}
        onPlaceOrder={handlePlaceOrder}
        onPaymentConfirmed={handleConfirmOrderPayment}
        onSignIn={() => void handleSignIn()}
        onOpenVerifyAccount={() => {
          setCheckoutOpen(false);
          setAccountModal({ open: true, tab: 'profile' });
        }}
        onViewOrders={() => setAccountModal({ open: true, tab: 'orders' })}
      />

      <CompareModal
        open={compareOpen}
        allProducts={activeStoreProducts}
        compareIds={compareIds}
        onClose={() => setCompareOpen(false)}
        onRemoveCompare={(pid) => setCompareIds((prev) => prev.filter((id) => id !== pid))}
        onClearCompare={() => setCompareIds([])}
        onAddToCart={(p, vid) => void handleAddToCart(p, vid, 1)}
        onOpenDetail={(p) => handleOpenDetail(p)}
      />

      <OrderTrackingModal
        open={trackingOpen}
        localOrders={displayedOrders}
        initialLookup={trackingLookup}
        onClose={() => {
          setTrackingOpen(false);
          setTrackingLookup(null);
        }}
      />

      <AccountModal
        open={accountModal.open}
        initialTab={accountModal.tab}
        isSignedIn={Boolean(user)}
        isEmailVerified={isEmailVerified}
        hasPasswordProvider={hasPasswordProvider}
        isAdmin={isAdmin}
        userEmail={user?.email || ''}
        authError={authError}
        products={activeStoreProducts}
        vouchers={allVouchers}
        profile={profile}
        wishlistIds={wishlist}
        orders={displayedOrders}
        onClose={() => setAccountModal((prev) => ({ ...prev, open: false }))}
        onSignIn={() => void handleSignIn()}
        onEmailSignIn={handleEmailSignIn}
        onEmailSignUp={handleEmailSignUp}
        onResendVerification={handleResendVerification}
        onCheckEmailVerified={handleCheckEmailVerified}
        onSendPasswordReset={handleSendPasswordReset}
        onChangePassword={handleChangePassword}
        onClearAuthError={() => setAuthError(null)}
        onSignOut={() => void handleSignOut()}
        onOpenAdminPage={() => {
          setPageMode('admin');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onSaveProfile={handleSaveProfile}
        onEditPendingOrder={handleEditPendingOrder}
        onCancelOrder={handleCancelOrder}
        onSubmitAfterSalesRequest={handleSubmitAfterSalesRequest}
        onToggleWishlist={(pid) => void handleToggleWishlist(pid)}
        onAddToCart={(p, vid) => void handleAddToCart(p, vid, 1)}
        onOpenDetail={(p) => handleOpenDetail(p)}
        onOpenOrderTracking={(prefill) => {
          setTrackingLookup(prefill || null);
          setTrackingOpen(true);
        }}
        onOpenOrderSupportChat={(order) => {
          setChatPreselectedOrder(order);
          setChatOpen(true);
        }}
      />

      <CustomerChatDrawer
        open={chatOpen}
        isSignedIn={Boolean(user)}
        isEmailVerified={isEmailVerified}
        chatId={user?.uid || ''}
        messages={customerChatMessages}
        orders={displayedOrders}
        preselectedOrder={chatPreselectedOrder}
        onClose={() => setChatOpen(false)}
        onSignIn={() => void handleSignIn()}
        onOpenAccountVerify={() => setAccountModal({ open: true, tab: 'profile' })}
        onOpenOrdersTab={() => setAccountModal({ open: true, tab: 'orders' })}
        onClearPreselectedOrder={handleClearPreselectedOrder}
        onSendMessage={handleSendCustomerChatMessage}
      />

      {/* Floating Customer Support Chat Launcher */}
      {showChatLauncher && !isAdminConsoleRoute && (
        <button
          type="button"
          onClick={() => setChatOpen(true)}
          aria-label="Mở khung chat trao đổi với HIÊN STUDIO"
          className="fixed bottom-5 right-5 z-40 h-12 px-4 bg-[#141413] text-white border border-[#2D2D2A] shadow-xl hover:bg-[#1B43D6] transition-colors inline-flex items-center gap-2 text-xs font-medium cursor-pointer"
        >
          <MessageSquare className="w-4 h-4 shrink-0" />
          <span>Chat với xưởng</span>
          {unreadCustomerChat > 0 && (
            <span className="px-1.5 py-0.5 bg-[#1B43D6] text-white font-mono-tabular text-[10px] font-semibold border border-white/25">
              {unreadCustomerChat}
            </span>
          )}
        </button>
      )}

      {/* Non-intrusive Action Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 right-5 z-50 bg-[#141413] text-white px-4 py-3 text-xs font-medium shadow-lg border border-[#2D2D2A] flex items-center gap-3"
        >
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Đóng thông báo"
            className="text-[#A8A8A0] hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
