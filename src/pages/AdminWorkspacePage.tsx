import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  limit,
} from 'firebase/firestore';
import {
  Box,
  ClipboardList,
  Database,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  LayoutDashboard,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { QuotesManagementPanel } from '../components/QuotesManagementPanel';
import { useAuth } from '../contexts/AuthContext';
import { CATALOG_PRODUCTS, PRODUCT_CATEGORY_OPTIONS } from '../data/catalog';
import { db } from '../lib/firebase';
import { formatDateTime, formatVnd } from '../lib/format';
import {
  ACCOUNT_STATUS_LABELS,
  ADMIN_EMAIL,
  ORDER_STATUS_COLOR,
  ORDER_STATUS_LABELS,
  ROLE_COLORS,
  ROLE_LABELS,
} from '../lib/rbac';
import type {
  AccountStatus,
  OrderRecord,
  OrderStatus,
  Product,
  ProductCategory,
  UserProfileData,
  UserRole,
} from '../types/store';

interface AdminWorkspacePageProps {
  products: Product[];
  orders: OrderRecord[];
  ordersLoading: boolean;
  onSaveProduct: (product: Product, isNew: boolean) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
  onTogglePublishProduct: (product: Product) => Promise<void>;
  onSeedCatalogProducts: () => Promise<number>;
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  onDeleteOrder: (orderId: string) => Promise<void>;
  onOpenLegacyAdminConsole: () => void;
  onToast: (msg: string) => void;
}

const CATEGORIES = PRODUCT_CATEGORY_OPTIONS;

export function AdminWorkspacePage({
  products,
  orders,
  ordersLoading,
  onSaveProduct,
  onDeleteProduct,
  onTogglePublishProduct,
  onSeedCatalogProducts,
  onUpdateOrderStatus,
  onDeleteOrder,
  onOpenLegacyAdminConsole,
  onToast,
}: AdminWorkspacePageProps) {
  const location = useLocation();
  const { user, isAdmin } = useAuth();

  const activeTab: 'dashboard' | 'users' | 'items' | 'orders' | 'quotes' = location.pathname.includes(
    '/admin/users',
  )
    ? 'users'
    : location.pathname.includes('/admin/items')
      ? 'items'
      : location.pathname.includes('/admin/orders')
        ? 'orders'
        : location.pathname.includes('/admin/quotes')
          ? 'quotes'
          : 'dashboard';

  const [usersList, setUsersList] = useState<UserProfileData[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);

  const [itemSearch, setItemSearch] = useState('');
  const [seeding, setSeeding] = useState(false);

  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'ALL' | OrderStatus>('ALL');
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  // Add/Edit Product Modal
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isNewProduct, setIsNewProduct] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<{
    type: 'product' | 'order';
    id: string;
    label: string;
  } | null>(null);
  const [deletingTarget, setDeletingTarget] = useState(false);

  const [fName, setFName] = useState('');
  const [fSku, setFSku] = useState('');
  const [fCategory, setFCategory] = useState<Exclude<ProductCategory, 'Tất cả'>>('Đèn kiến trúc');
  const [fPrice, setFPrice] = useState('');
  const [fSubtitle, setFSubtitle] = useState('');
  const [fImage, setFImage] = useState('');
  const [fDimensions, setFDimensions] = useState('');
  const [fDescription, setFDescription] = useState('');
  const [fPublished, setFPublished] = useState(true);

  useEffect(() => {
    if (!isAdmin) return;
    setUsersLoading(true);
    const unsub = onSnapshot(
      query(collection(db, 'users'), limit(200)),
      (snap) => {
        const list: UserProfileData[] = snap.docs.map((d) => {
          const data = d.data();
          const rawRole = String(data.role || 'customer');
          const role: UserRole =
            rawRole === 'admin' || rawRole === 'user' || rawRole === 'customer'
              ? rawRole
              : 'customer';
          const status: AccountStatus = data.status === 'locked' ? 'locked' : 'active';
          return {
            uid: d.id,
            displayName: String(data.fullName || data.displayName || 'Người dùng'),
            fullName: String(data.fullName || data.displayName || 'Người dùng'),
            email: String(data.email || ''),
            phone: String(data.phone || ''),
            defaultAddress: String(data.defaultAddress || ''),
            defaultCity: String(data.defaultCity || ''),
            wishlist: Array.isArray(data.wishlist) ? data.wishlist.map(String) : [],
            role,
            status,
          };
        });
        setUsersList(list);
        setUsersLoading(false);
      },
      (err) => {
        console.error('AdminWorkspace users listener error:', err);
        setUsersLoading(false);
        onToast('Không thể tải danh sách tài khoản từ Firestore.');
      },
    );
    return unsub;
  }, [isAdmin, onToast]);

  const handleChangeUserRole = async (target: UserProfileData, nextRole: UserRole) => {
    if (target.role === nextRole) return;
    if (target.uid === user?.uid || target.email.toLowerCase() === ADMIN_EMAIL) {
      onToast('Không thể hạ quyền tài khoản Quản trị viên gốc hoặc tài khoản đang đăng nhập.');
      return;
    }
    setUpdatingUid(target.uid);
    try {
      await updateDoc(doc(db, 'users', target.uid), {
        role: nextRole,
        updatedAt: serverTimestamp(),
      });
      onToast(`Đã đổi vai trò ${target.email || target.displayName} thành ${ROLE_LABELS[nextRole]}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể đổi vai trò.');
    } finally {
      setUpdatingUid(null);
    }
  };

  const handleToggleUserStatus = async (target: UserProfileData) => {
    if (target.uid === user?.uid && target.status === 'active') {
      onToast('Không thể tự khóa tài khoản quản trị đang đăng nhập.');
      return;
    }
    const nextStatus: AccountStatus = target.status === 'locked' ? 'active' : 'locked';
    setUpdatingUid(target.uid);
    try {
      await updateDoc(doc(db, 'users', target.uid), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      onToast(
        nextStatus === 'locked'
          ? `Đã khóa tài khoản ${target.email || target.displayName}.`
          : `Đã mở khóa tài khoản ${target.email || target.displayName}.`,
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái tài khoản.');
    } finally {
      setUpdatingUid(null);
    }
  };

  const openAddForm = () => {
    setIsNewProduct(true);
    setEditingProduct(null);
    setFName('');
    setFSku(`HS-${String(Date.now()).slice(-4)}`);
    setFCategory('Đèn kiến trúc');
    setFPrice('2500000');
    setFSubtitle('');
    setFImage('');
    setFDimensions('');
    setFDescription('');
    setFPublished(true);
    setFormOpen(true);
  };

  const openEditForm = (p: Product) => {
    setIsNewProduct(false);
    setEditingProduct(p);
    setFName(p.name);
    setFSku(p.sku);
    setFCategory(p.category);
    setFPrice(String(p.price));
    setFSubtitle(p.subtitle || '');
    setFImage(p.image || '');
    setFDimensions(p.dimensions || '');
    setFDescription(p.description || '');
    setFPublished(p.isPublished !== false);
    setFormOpen(true);
  };

  const handleSubmitProduct = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = fName.trim();
    const cleanSku = fSku.trim();
    const parsedPrice = Number(fPrice);
    const cleanImage = fImage.trim();

    if (cleanName.length < 2) {
      onToast('Tên sản phẩm cần tối thiểu 2 ký tự.');
      return;
    }
    if (cleanSku.length < 2) {
      onToast('Mã SKU cần tối thiểu 2 ký tự.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      onToast('Giá bán phải là số hợp lệ lớn hơn hoặc bằng 0.');
      return;
    }
    if (cleanImage.length > 300) {
      onToast('Đường dẫn hình ảnh tối đa 300 ký tự.');
      return;
    }

    setSavingProduct(true);
    try {
      const id = isNewProduct
        ? `prod_${Date.now()}_${Math.floor(100 + Math.random() * 899)}`
        : editingProduct!.id;
      const baseVariants = editingProduct?.variants?.length
        ? editingProduct.variants
        : [
            {
              id: `${id}_v1`,
              label: 'Phiên bản tiêu chuẩn',
              material: 'Hoàn thiện xưởng',
              swatchHex: '#141413',
              priceDelta: 0,
              stock: 10,
            },
          ];
      const payload: Product = {
        id,
        sku: cleanSku.slice(0, 32),
        name: cleanName.slice(0, 120),
        subtitle: fSubtitle.trim().slice(0, 200),
        category: fCategory,
        price: Math.round(parsedPrice),
        image: cleanImage || editingProduct?.image,
        dimensions: fDimensions.trim() || 'Theo tiêu chuẩn xưởng',
        weight: editingProduct?.weight || '2.0 kg',
        leadTime: editingProduct?.leadTime || 'Giao trong 2–4 ngày',
        careGuide: editingProduct?.careGuide || 'Lau khô bằng khăn mềm.',
        description: fDescription.trim().slice(0, 1000) || fSubtitle.trim(),
        craftStory: editingProduct?.craftStory || 'Chế tác thủ công tại xưởng HIÊN STUDIO.',
        active: fPublished,
        isPublished: fPublished,
        createdBy: editingProduct?.createdBy || user?.uid,
        featuredRank: editingProduct?.featuredRank ?? 99,
        materials: editingProduct?.materials ?? ['Gốm sa thạch'],
        variants: baseVariants,
        specs: editingProduct?.specs?.length
          ? editingProduct.specs
          : [{ label: 'Xuất xứ', value: 'HIÊN STUDIO' }],
        baseRating: editingProduct?.baseRating ?? 5,
        baseReviewCount: editingProduct?.baseReviewCount ?? 0,
      };
      await onSaveProduct(payload, isNewProduct);
      setFormOpen(false);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể lưu sản phẩm.');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleSeedCatalog = async () => {
    setSeeding(true);
    try {
      const count = await onSeedCatalogProducts();
      onToast(`Đã đồng bộ ${count} sản phẩm HIÊN STUDIO lên Cloud Firestore.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể đồng bộ dữ liệu mẫu.');
    } finally {
      setSeeding(false);
    }
  };

  const totalRevenue = useMemo(
    () =>
      orders
        .filter((o) => o.status !== 'CANCELLED')
        .reduce((sum, o) => sum + (o.totalAmount || 0), 0),
    [orders],
  );

  // Real order revenue grouped by last 6 active dates for chart
  const revenueByDate = useMemo(() => {
    const map = new Map<string, number>();
    orders
      .filter((o) => o.status !== 'CANCELLED')
      .forEach((o) => {
        const day = o.createdAtIso.slice(0, 10);
        map.set(day, (map.get(day) || 0) + o.totalAmount);
      });
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-6);
  }, [orders]);

  const maxDayRev = Math.max(1, ...revenueByDate.map(([, v]) => v));

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return usersList.filter((u) => {
      if (userRoleFilter !== 'ALL' && u.role !== userRoleFilter) return false;
      if (q && !`${u.displayName} ${u.email} ${u.phone}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [usersList, userSearch, userRoleFilter]);

  const filteredItems = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    return products.filter(
      (p) => !q || `${p.name} ${p.sku} ${p.category}`.toLowerCase().includes(q),
    );
  }, [products, itemSearch]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderStatusFilter !== 'ALL' && o.status !== orderStatusFilter) return false;
      if (q && !`${o.orderCode} ${o.customerName} ${o.customerPhone}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [orders, orderSearch, orderStatusFilter]);

  const pageTitle =
    activeTab === 'users'
      ? 'Quản lý người dùng & Phân quyền'
      : activeTab === 'items'
        ? 'Kho hàng & Nội dung (Toàn quyền CRUD)'
        : activeTab === 'orders'
          ? 'Quản lý vòng đời đơn hàng'
          : activeTab === 'quotes'
            ? 'Yêu cầu báo giá & Chế tác B2B'
            : 'Tổng quan quản trị';

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-8 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[75vh]">
      {/* Sidebar */}
      <aside className="lg:col-span-3 xl:col-span-2 space-y-2 border-b lg:border-b-0 lg:border-r border-[#DCDCD6] pb-4 lg:pb-0 lg:pr-5">
        <div className="pb-4 border-b border-[#E5E5DF] space-y-0.5">
          <p className="text-xs font-mono-tabular text-[#1B43D6] font-semibold">
            QUẢN TRỊ VIÊN (ADMIN)
          </p>
          <p className="text-xs text-[#4A4A44] truncate">{user?.email}</p>
        </div>
        <nav className="flex lg:flex-col gap-1 pt-2 overflow-x-auto">
          <Link
            to="/admin/dashboard"
            className={`h-10 px-3 text-xs font-medium inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'dashboard'
                ? 'bg-[#141413] text-white'
                : 'text-[#4A4A44] hover:bg-[#EAEAE5] hover:text-[#141413]'
            }`}
          >
            <LayoutDashboard className="w-4 h-4" />
            <span>Tổng quan</span>
          </Link>
          <Link
            to="/admin/users"
            className={`h-10 px-3 text-xs font-medium inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'users'
                ? 'bg-[#141413] text-white'
                : 'text-[#4A4A44] hover:bg-[#EAEAE5] hover:text-[#141413]'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Quản lý người dùng</span>
          </Link>
          <Link
            to="/admin/items"
            className={`h-10 px-3 text-xs font-medium inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'items'
                ? 'bg-[#141413] text-white'
                : 'text-[#4A4A44] hover:bg-[#EAEAE5] hover:text-[#141413]'
            }`}
          >
            <Box className="w-4 h-4" />
            <span>Kho hàng</span>
          </Link>
          <Link
            to="/admin/orders"
            className={`h-10 px-3 text-xs font-medium inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'orders'
                ? 'bg-[#141413] text-white'
                : 'text-[#4A4A44] hover:bg-[#EAEAE5] hover:text-[#141413]'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            <span>Đơn hàng</span>
          </Link>
          <Link
            to="/admin/quotes"
            className={`h-10 px-3 text-xs font-medium inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'quotes'
                ? 'bg-[#141413] text-white'
                : 'text-[#4A4A44] hover:bg-[#EAEAE5] hover:text-[#141413]'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Báo giá B2B</span>
          </Link>

          <div className="lg:pt-3 lg:mt-3 lg:border-t border-[#E5E5DF] shrink-0">
            <button
              type="button"
              onClick={onOpenLegacyAdminConsole}
              className="w-full h-10 px-3 text-xs font-medium text-[#1B43D6] hover:bg-[#EAEAE5] inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Database className="w-4 h-4" />
              <span>SePay / GHN / Chat / DB</span>
            </button>
          </div>
        </nav>
      </aside>

      {/* Main Content */}
      <div className="lg:col-span-9 xl:col-span-10 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DCDCD6] pb-4">
          <div>
            <p className="text-xs font-mono-tabular text-[#5A5A54]">Admin / {pageTitle}</p>
            <h1 className="font-display text-3xl font-semibold text-[#141413]">{pageTitle}</h1>
          </div>
          {activeTab === 'items' && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={seeding}
                onClick={() => void handleSeedCatalog()}
                className="h-10 px-3.5 border border-[#DCDCD6] bg-white text-xs font-medium text-[#141413] hover:border-[#141413] disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${seeding ? 'animate-spin' : ''}`} />
                <span>Đồng bộ {CATALOG_PRODUCTS.length} mẫu</span>
              </button>
              <button
                type="button"
                onClick={openAddForm}
                className="h-10 px-4 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Thêm sản phẩm</span>
              </button>
            </div>
          )}
        </div>

        {/* DASHBOARD */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-white border border-[#DCDCD6] p-4 sm:p-5 space-y-1">
                <p className="text-xs text-[#5A5A54]">Tổng tài khoản</p>
                <p className="font-mono-tabular text-xl sm:text-2xl font-semibold text-[#141413]">
                  {usersLoading ? '...' : usersList.length}
                </p>
              </div>
              <div className="bg-white border border-[#DCDCD6] p-4 sm:p-5 space-y-1 min-w-0">
                <p className="text-xs text-[#5A5A54]">Tổng doanh thu hợp lệ</p>
                <p className="font-mono-tabular text-base sm:text-2xl font-semibold text-[#1B43D6] break-words">
                  {formatVnd(totalRevenue)}
                </p>
              </div>
              <div className="bg-white border border-[#DCDCD6] p-4 sm:p-5 space-y-1">
                <p className="text-xs text-[#5A5A54]">Tổng đơn hàng</p>
                <p className="font-mono-tabular text-xl sm:text-2xl font-semibold text-[#141413]">
                  {ordersLoading ? '...' : orders.length}
                </p>
              </div>
              <div className="bg-white border border-[#DCDCD6] p-4 sm:p-5 space-y-1">
                <p className="text-xs text-[#5A5A54]">Sản phẩm hiển thị</p>
                <p className="font-mono-tabular text-xl sm:text-2xl font-semibold text-[#16A34A]">
                  {products.filter((p) => p.isPublished !== false && p.active !== false).length}
                </p>
              </div>
            </div>

            <div className="bg-white border border-[#DCDCD6] p-5 sm:p-6 space-y-4">
              <h2 className="text-sm font-semibold text-[#141413]">
                Biểu đồ doanh thu thực tế theo ngày (Cloud Firestore)
              </h2>
              {revenueByDate.length === 0 ? (
                <p className="text-xs text-[#5A5A54] py-6 text-center">
                  Chưa có dữ liệu đơn hàng để vẽ biểu đồ tăng trưởng.
                </p>
              ) : (
                <div className="overflow-x-auto pt-4 border-t border-[#E5E5DF]">
                  <div className="grid grid-cols-6 gap-3 sm:gap-4 min-w-[420px] items-end">
                    {revenueByDate.map(([day, val]) => {
                      const pct = Math.max(8, Math.round((val / maxDayRev) * 100));
                      return (
                        <div key={day} className="flex flex-col items-center gap-2">
                          <span className="font-mono-tabular text-[10px] text-[#5A5A54] whitespace-nowrap">
                            {formatVnd(val)}
                          </span>
                          <div className="w-full h-32 flex items-end justify-center">
                            <div
                              className="w-full max-w-[48px] bg-[#1B43D6] transition-all"
                              style={{ height: `${pct}%` }}
                            />
                          </div>
                          <span className="font-mono-tabular text-[10px] text-[#4A4A44]">
                            {day.slice(5)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Link
                to="/admin/users"
                className="bg-white border border-[#DCDCD6] p-5 hover:border-[#141413] transition-colors space-y-1"
              >
                <p className="text-sm font-semibold text-[#141413]">Phân quyền người dùng</p>
                <p className="text-xs text-[#5A5A54]">
                  Cấp quyền customer / user / admin và khóa tài khoản.
                </p>
              </Link>
              <Link
                to="/admin/items"
                className="bg-white border border-[#DCDCD6] p-5 hover:border-[#141413] transition-colors space-y-1"
              >
                <p className="text-sm font-semibold text-[#141413]">Kho hàng &amp; Đồng bộ DB</p>
                <p className="text-xs text-[#5A5A54]">
                  Toàn quyền thêm, sửa, xóa và bật/tắt công khai sản phẩm.
                </p>
              </Link>
              <button
                type="button"
                onClick={onOpenLegacyAdminConsole}
                className="text-left bg-white border border-[#DCDCD6] p-5 hover:border-[#1B43D6] transition-colors space-y-1 cursor-pointer"
              >
                <p className="text-sm font-semibold text-[#1B43D6]">Mở Trung tâm vận hành đầy đủ</p>
                <p className="text-xs text-[#5A5A54]">
                  SePay VietQR, vận đơn GHN, Live Chat, Voucher, CRM &amp; Sao lưu DB.
                </p>
              </button>
            </div>
          </div>
        )}

        {/* USERS MANAGEMENT */}
        {activeTab === 'users' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-[#6B6B64] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Tìm tên, email, số điện thoại..."
                  className="w-full h-10 pl-9 pr-3 bg-white border border-[#DCDCD6] text-xs"
                />
              </div>
              <select
                value={userRoleFilter}
                onChange={(e) => setUserRoleFilter(e.target.value as 'ALL' | UserRole)}
                className="h-10 px-3 bg-white border border-[#DCDCD6] text-xs cursor-pointer"
              >
                <option value="ALL">Tất cả vai trò</option>
                <option value="admin">Quản trị viên (admin)</option>
                <option value="user">Nhân viên (user)</option>
                <option value="customer">Khách hàng (customer)</option>
              </select>
            </div>

            <div className="bg-white border border-[#DCDCD6] overflow-x-auto">
              <table className="w-full min-w-[660px] text-xs text-left">
                <thead className="bg-[#F4F4F1] text-[#5A5A54] border-b border-[#DCDCD6] whitespace-nowrap">
                  <tr>
                    <th className="px-4 py-3 font-medium">Họ tên</th>
                    <th className="px-4 py-3 font-medium">Email</th>
                    <th className="px-4 py-3 font-medium">Vai trò</th>
                    <th className="px-4 py-3 font-medium">Trạng thái</th>
                    <th className="px-4 py-3 font-medium text-right">Khóa / Mở</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5DF]">
                  {usersLoading ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-[#5A5A54]">
                        Đang tải danh sách tài khoản...
                      </td>
                    </tr>
                  ) : filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-[#5A5A54]">
                        Không có tài khoản nào phù hợp.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => {
                      const isProtectedAdmin =
                        u.uid === user?.uid || u.email.toLowerCase() === ADMIN_EMAIL;
                      return (
                        <tr key={u.uid} className="hover:bg-[#F4F4F1]/50">
                          <td className="px-4 py-3 font-medium text-[#141413] whitespace-nowrap">
                            {u.displayName}
                          </td>
                          <td className="px-4 py-3 font-mono-tabular text-[#4A4A44] whitespace-nowrap">
                            {u.email}
                          </td>
                          <td className="px-4 py-3">
                            <select
                              aria-label={`Vai trò của ${u.email}`}
                              disabled={updatingUid === u.uid || isProtectedAdmin}
                              value={u.role}
                              onChange={(e) =>
                                void handleChangeUserRole(u, e.target.value as UserRole)
                              }
                              className={`h-8 px-2 border border-[#DCDCD6] bg-white text-xs font-medium cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${ROLE_COLORS[u.role]}`}
                            >
                              <option value="customer">Khách hàng (customer)</option>
                              <option value="user">Nhân viên (user)</option>
                              <option value="admin">Quản trị viên (admin)</option>
                            </select>
                          </td>
                          <td
                            className={`px-4 py-3 font-semibold whitespace-nowrap ${
                              u.status === 'active' ? 'text-[#16A34A]' : 'text-[#DC2626]'
                            }`}
                          >
                            {ACCOUNT_STATUS_LABELS[u.status]}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              disabled={updatingUid === u.uid || isProtectedAdmin}
                              onClick={() => void handleToggleUserStatus(u)}
                              className={`h-8 px-3 border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                u.status === 'active'
                                  ? 'border-[#DC2626] text-[#DC2626] hover:bg-[#FEF2F2]'
                                  : 'border-[#16A34A] text-[#16A34A] hover:bg-[#F0FDF4]'
                              }`}
                            >
                            {u.status === 'active' ? (
                              <>
                                <Lock className="w-3.5 h-3.5" />
                                <span>Khóa</span>
                              </>
                            ) : (
                              <>
                                <Unlock className="w-3.5 h-3.5" />
                                <span>Mở khóa</span>
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ITEMS MANAGEMENT (Full CRUD + Delete + isPublished) */}
        {activeTab === 'items' && (
          <div className="space-y-4">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-[#6B6B64] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={itemSearch}
                onChange={(e) => setItemSearch(e.target.value)}
                placeholder="Tìm sản phẩm theo tên, mã SKU..."
                className="w-full h-10 pl-9 pr-3 bg-white border border-[#DCDCD6] text-xs"
              />
            </div>

            <div className="bg-white border border-[#DCDCD6] overflow-x-auto">
              <table className="w-full min-w-[680px] text-xs text-left">
                <thead className="bg-[#F4F4F1] text-[#5A5A54] border-b border-[#DCDCD6] whitespace-nowrap">
                  <tr>
                    <th className="px-4 py-3 font-medium">SKU</th>
                    <th className="px-4 py-3 font-medium">Tên sản phẩm</th>
                    <th className="px-4 py-3 font-medium">Danh mục</th>
                    <th className="px-4 py-3 font-medium text-right">Giá bán</th>
                    <th className="px-4 py-3 font-medium">Hiển thị</th>
                    <th className="px-4 py-3 font-medium text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5DF]">
                  {filteredItems.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-[#5A5A54]">
                        Không có sản phẩm nào phù hợp.
                      </td>
                    </tr>
                  ) : (
                    filteredItems.map((p) => {
                      const pub = p.isPublished !== false && p.active !== false;
                      return (
                        <tr key={p.id} className="hover:bg-[#F4F4F1]/50">
                          <td className="px-4 py-3 font-mono-tabular text-[#5A5A54] whitespace-nowrap">{p.sku}</td>
                          <td className="px-4 py-3 font-medium text-[#141413]">{p.name}</td>
                          <td className="px-4 py-3 text-[#4A4A44] whitespace-nowrap">{p.category}</td>
                          <td className="px-4 py-3 font-mono-tabular text-right whitespace-nowrap">
                            {formatVnd(p.price)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => void onTogglePublishProduct(p)}
                              className={`h-7 px-2.5 border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                                pub
                                  ? 'border-[#16A34A] text-[#16A34A]'
                                  : 'border-[#DCDCD6] text-[#5A5A54]'
                              }`}
                            >
                              {pub ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                              <span>{pub ? 'Công khai' : 'Đang ẩn'}</span>
                            </button>
                          </td>
                          <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEditForm(p)}
                              className="h-8 px-2.5 border border-[#DCDCD6] bg-white hover:border-[#141413] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Sửa</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmTarget({
                                  type: 'product',
                                  id: p.id,
                                  label: `sản phẩm "${p.name}"`,
                                })
                              }
                              className="h-8 px-2.5 border border-[#DC2626] text-[#DC2626] hover:bg-[#FEF2F2] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Xóa</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ORDERS MANAGEMENT */}
        {activeTab === 'orders' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-[#6B6B64] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Tìm mã đơn, tên, SĐT..."
                    className="w-full h-10 pl-9 pr-3 bg-white border border-[#DCDCD6] text-xs"
                  />
                </div>
                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value as 'ALL' | OrderStatus)}
                  className="h-10 px-3 bg-white border border-[#DCDCD6] text-xs cursor-pointer"
                >
                  <option value="ALL">Tất cả trạng thái</option>
                  <option value="PENDING">Chờ tiếp nhận</option>
                  <option value="CONFIRMED">Đã xác nhận</option>
                  <option value="PREPARING">Đang xử lý</option>
                  <option value="SHIPPING">Đang giao</option>
                  <option value="DELIVERED">Hoàn thành</option>
                  <option value="CANCELLED">Đã hủy</option>
                </select>
              </div>
              <button
                type="button"
                onClick={onOpenLegacyAdminConsole}
                className="h-10 px-3.5 border border-[#1B43D6] text-[#1B43D6] text-xs font-medium hover:bg-[#1B43D6] hover:text-white transition-colors cursor-pointer"
              >
                Vận đơn GHN &amp; Đối soát SePay
              </button>
            </div>

            <div className="bg-white border border-[#DCDCD6] overflow-x-auto">
              <table className="w-full min-w-[700px] text-xs text-left">
                <thead className="bg-[#F4F4F1] text-[#5A5A54] border-b border-[#DCDCD6] whitespace-nowrap">
                  <tr>
                    <th className="px-4 py-3 font-medium">Mã đơn</th>
                    <th className="px-4 py-3 font-medium">Khách hàng</th>
                    <th className="px-4 py-3 font-medium">Thời gian</th>
                    <th className="px-4 py-3 font-medium text-right">Tổng tiền</th>
                    <th className="px-4 py-3 font-medium">Trạng thái</th>
                    <th className="px-4 py-3 font-medium text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5DF]">
                  {filteredOrders.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-[#5A5A54]">
                        Không có đơn hàng phù hợp.
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map((o) => (
                      <tr key={o.id} className="hover:bg-[#F4F4F1]/50">
                        <td className="px-4 py-3 font-mono-tabular font-semibold">
                          #{o.orderCode}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-[#141413]">{o.customerName}</div>
                          <div className="text-[#5A5A54] font-mono-tabular">{o.customerPhone}</div>
                        </td>
                        <td className="px-4 py-3 font-mono-tabular text-[#5A5A54]">
                          {formatDateTime(o.createdAtIso)}
                        </td>
                        <td className="px-4 py-3 font-mono-tabular text-right font-medium">
                          {formatVnd(o.totalAmount)}
                        </td>
                        <td className={`px-4 py-3 font-semibold ${ORDER_STATUS_COLOR[o.status]}`}>
                          {ORDER_STATUS_LABELS[o.status]}
                        </td>
                        <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                          <select
                            aria-label={`Đổi trạng thái đơn ${o.orderCode}`}
                            disabled={updatingOrderId === o.id}
                            value={o.status}
                            onChange={(e) => {
                              setUpdatingOrderId(o.id);
                              void onUpdateOrderStatus(o.id, e.target.value as OrderStatus).finally(
                                () => setUpdatingOrderId(null),
                              );
                            }}
                            className="h-8 px-2 border border-[#DCDCD6] bg-white text-xs cursor-pointer"
                          >
                            <option value="PENDING">Chờ tiếp nhận</option>
                            <option value="CONFIRMED">Đã xác nhận</option>
                            <option value="PREPARING">Đang xử lý</option>
                            <option value="SHIPPING">Đang giao</option>
                            <option value="DELIVERED">Hoàn thành</option>
                            <option value="CANCELLED">Đã hủy</option>
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmTarget({
                                type: 'order',
                                id: o.id,
                                label: `đơn hàng #${o.orderCode}`,
                              })
                            }
                            className="h-8 px-2.5 border border-[#DC2626] text-[#DC2626] hover:bg-[#FEF2F2] inline-flex items-center cursor-pointer"
                            title="Xóa đơn hàng lỗi"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* QUOTES MANAGEMENT */}
        {activeTab === 'quotes' && (
          <QuotesManagementPanel canDelete={true} onToast={onToast} />
        )}
      </div>

      {/* Add / Edit Product Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white border border-[#DCDCD6] max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[#E5E5DF] pb-3">
              <h2 className="font-display text-2xl font-semibold text-[#141413]">
                {isNewProduct ? 'Thêm sản phẩm mới' : 'Chỉnh sửa sản phẩm'}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1 text-[#5A5A54] hover:text-[#141413] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSubmitProduct(e)} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium">Tên sản phẩm *</label>
                  <input
                    required
                    value={fName}
                    onChange={(e) => setFName(e.target.value)}
                    className="w-full h-10 px-3 border border-[#DCDCD6] text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">Mã SKU *</label>
                  <input
                    required
                    value={fSku}
                    onChange={(e) => setFSku(e.target.value)}
                    className="w-full h-10 px-3 border border-[#DCDCD6] text-xs font-mono-tabular"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium">Danh mục</label>
                  <select
                    value={fCategory}
                    onChange={(e) =>
                      setFCategory(e.target.value as Exclude<ProductCategory, 'Tất cả'>)
                    }
                    className="w-full h-10 px-3 border border-[#DCDCD6] text-xs bg-white"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">Giá bán (VNĐ) *</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={fPrice}
                    onChange={(e) => setFPrice(e.target.value)}
                    className="w-full h-10 px-3 border border-[#DCDCD6] text-xs font-mono-tabular"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Mô tả ngắn</label>
                <input
                  value={fSubtitle}
                  onChange={(e) => setFSubtitle(e.target.value)}
                  className="w-full h-10 px-3 border border-[#DCDCD6] text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Đường dẫn hình ảnh</label>
                <input
                  value={fImage}
                  onChange={(e) => setFImage(e.target.value)}
                  placeholder="https://... hoặc /src/assets/..."
                  className="w-full h-10 px-3 border border-[#DCDCD6] text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Kích thước</label>
                <input
                  value={fDimensions}
                  onChange={(e) => setFDimensions(e.target.value)}
                  className="w-full h-10 px-3 border border-[#DCDCD6] text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Mô tả chi tiết</label>
                <textarea
                  rows={3}
                  value={fDescription}
                  onChange={(e) => setFDescription(e.target.value)}
                  className="w-full p-3 border border-[#DCDCD6] text-xs"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={fPublished}
                  onChange={(e) => setFPublished(e.target.checked)}
                  className="accent-[#1B43D6]"
                />
                <span>Hiển thị công khai trên cửa hàng (isPublished)</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="h-10 px-4 border border-[#DCDCD6] text-xs font-medium cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="h-10 px-5 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] disabled:opacity-50 cursor-pointer"
                >
                  {savingProduct ? 'Đang lưu...' : 'Lưu sản phẩm'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* In-app Delete Confirmation Modal (works cleanly inside sandboxed iframes) */}
      {confirmTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm bg-white border border-[#DCDCD6] p-6 space-y-5">
            <div className="space-y-1.5">
              <h2 className="font-display text-2xl font-semibold text-[#141413]">
                Xác nhận xóa
              </h2>
              <p className="text-xs text-[#4A4A44] leading-relaxed">
                Bạn có chắc muốn xóa vĩnh viễn <strong>{confirmTarget.label}</strong> khỏi Cloud
                Firestore? Thao tác này không thể hoàn tác.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={deletingTarget}
                onClick={() => setConfirmTarget(null)}
                className="h-10 px-4 border border-[#DCDCD6] text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={deletingTarget}
                onClick={() => {
                  setDeletingTarget(true);
                  const action =
                    confirmTarget.type === 'product'
                      ? onDeleteProduct(confirmTarget.id)
                      : onDeleteOrder(confirmTarget.id);
                  void action
                    .catch((err) => {
                      onToast(err instanceof Error ? err.message : 'Không thể xóa dữ liệu.');
                    })
                    .finally(() => {
                      setDeletingTarget(false);
                      setConfirmTarget(null);
                    });
                }}
                className="h-10 px-5 bg-[#DC2626] text-white text-xs font-medium hover:bg-[#991B1B] cursor-pointer disabled:opacity-50"
              >
                {deletingTarget ? 'Đang xóa...' : 'Xác nhận xóa'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
