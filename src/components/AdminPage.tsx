import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  Plus,
  Printer,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import firebaseConfig from '../../firebase-applet-config.json';
import { formatDateTime, formatShortDate, formatVnd } from '../lib/format';
import type {
  AuthErrorState,
  InquiryRecord,
  InquiryStatus,
  OrderRecord,
  OrderStatus,
  Product,
  ProductCategory,
  ProductReview,
  ProductVariant,
  VoucherRecord,
} from '../types/store';
import { AdminAnalyticsPanel } from './admin/AdminAnalyticsPanel';
import { AdminCrmInquiriesPanel } from './admin/AdminCrmInquiriesPanel';
import { AdminVoucherPanel } from './admin/AdminVoucherPanel';

interface AdminPageProps {
  isSignedIn: boolean;
  isAdmin: boolean;
  userEmail: string;
  authError: AuthErrorState | null;
  products: Product[];
  orders: OrderRecord[];
  reviews: ProductReview[];
  vouchers: VoucherRecord[];
  inquiries: InquiryRecord[];
  onSignIn: () => void;
  onClearAuthError: () => void;
  onBackToStore: () => void;
  onUpdateOrder: (
    orderId: string,
    patch: {
      status?: OrderStatus;
      carrier?: string;
      trackingCode?: string;
      adminNote?: string;
    },
  ) => Promise<void>;
  onSaveProductOverride: (product: Product) => Promise<void>;
  onDeleteReview: (reviewId: string) => Promise<void>;
  onSaveVoucher: (voucher: VoucherRecord) => Promise<void>;
  onDeleteVoucher: (code: string) => Promise<void>;
  onUpdateInquiryStatus: (inquiryId: string, status: InquiryStatus) => Promise<void>;
  onDeleteInquiry: (inquiryId: string) => Promise<void>;
}

const STATUS_LABELS: Record<OrderStatus, string> = {
  CONFIRMED: 'Đã xác nhận',
  PREPARING: 'Đang chuẩn bị',
  SHIPPING: 'Đang giao hàng',
  DELIVERED: 'Đã giao',
  CANCELLED: 'Đã hủy',
};

export function AdminPage({
  isSignedIn,
  isAdmin,
  userEmail,
  authError,
  products,
  orders,
  reviews,
  vouchers,
  inquiries,
  onSignIn,
  onClearAuthError,
  onBackToStore,
  onUpdateOrder,
  onSaveProductOverride,
  onDeleteReview,
  onSaveVoucher,
  onDeleteVoucher,
  onUpdateInquiryStatus,
  onDeleteInquiry,
}: AdminPageProps) {
  const [activeTab, setActiveTab] = useState<
    'analytics' | 'orders' | 'products' | 'vouchers' | 'crm' | 'reviews'
  >('analytics');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'ALL' | OrderStatus>('ALL');
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [adminNoteDrafts, setAdminNoteDrafts] = useState<Record<string, string>>({});
  const [savingOrderId, setSavingOrderId] = useState<string | null>(null);
  const [printOrder, setPrintOrder] = useState<OrderRecord | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);

  // Review filter
  const [reviewRatingFilter, setReviewRatingFilter] = useState<number>(0);

  // Product editor state
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [draftProduct, setDraftProduct] = useState<Product | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [productNotice, setProductNotice] = useState<string | null>(null);

  // Create new product state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newSku, setNewSku] = useState('');
  const [newName, setNewName] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [newCategory, setNewCategory] =
    useState<Exclude<ProductCategory, 'Tất cả'>>('Gốm thủ công');
  const [newPrice, setNewPrice] = useState('2500000');
  const [newImage, setNewImage] = useState('');
  const [newDimensions, setNewDimensions] = useState('');
  const [newVariantLabel, setNewVariantLabel] = useState('Phiên bản tiêu chuẩn');
  const [newVariantSwatch, setNewVariantSwatch] = useState('#141413');
  const [newVariantStock, setNewVariantStock] = useState('5');

  const kpis = useMemo(() => {
    const validOrders = orders.filter((o) => o.status !== 'CANCELLED');
    const totalRevenue = validOrders.reduce((s, o) => s + o.totalAmount, 0);
    const pendingCount = orders.filter(
      (o) => o.status === 'CONFIRMED' || o.status === 'PREPARING',
    ).length;
    const totalStock = products.reduce(
      (s, p) => s + p.variants.reduce((vs, v) => vs + v.stock, 0),
      0,
    );
    const lowStockVariants = products.reduce(
      (s, p) => s + p.variants.filter((v) => v.stock <= 3).length,
      0,
    );
    const newInquiries = inquiries.filter((i) => i.status === 'NEW').length;
    return {
      totalRevenue,
      totalOrders: orders.length,
      pendingCount,
      totalStock,
      lowStockVariants,
      newInquiries,
      totalInquiries: inquiries.length,
    };
  }, [orders, products, inquiries]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((ord) => {
      if (orderStatusFilter !== 'ALL' && ord.status !== orderStatusFilter) return false;
      if (q) {
        const hay = `${ord.orderCode} ${ord.customerName} ${ord.customerPhone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, orderSearch, orderStatusFilter]);

  const filteredReviews = useMemo(() => {
    if (reviewRatingFilter === 0) return reviews;
    return reviews.filter((r) => r.rating === reviewRatingFilter);
  }, [reviews, reviewRatingFilter]);

  const startEditProduct = (product: Product) => {
    setEditingProductId(product.id);
    setDraftProduct(JSON.parse(JSON.stringify(product)) as Product);
    setProductNotice(null);
  };

  const handleSaveDraftProduct = async () => {
    if (!draftProduct) return;
    if (draftProduct.variants.length === 0) {
      setProductNotice('Sản phẩm phải có ít nhất 1 phiên bản.');
      return;
    }
    setSavingProduct(true);
    setProductNotice(null);
    try {
      await onSaveProductOverride(draftProduct);
      setEditingProductId(null);
      setDraftProduct(null);
      setProductNotice(`Đã cập nhật "${draftProduct.name}" và đồng bộ tồn kho lên Firestore.`);
    } catch {
      setProductNotice('Không thể lưu thay đổi sản phẩm. Vui lòng thử lại.');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim();
    const cleanSku = newSku.trim().toUpperCase();
    const numericPrice = Math.max(0, Number(newPrice) || 0);
    const numericStock = Math.max(0, Math.min(999, Math.round(Number(newVariantStock) || 0)));
    if (cleanName.length < 2 || cleanSku.length < 2) {
      setProductNotice('Vui lòng nhập đầy đủ mã SKU và tên sản phẩm.');
      return;
    }

    const id = `custom_${Date.now()}`;
    const created: Product = {
      id,
      sku: cleanSku,
      name: cleanName,
      subtitle: newSubtitle.trim() || 'Chế tác giới hạn tại xưởng HIÊN STUDIO',
      category: newCategory,
      price: numericPrice,
      image: newImage.trim() || undefined,
      editionNote: 'Mới mở bán',
      active: true,
      featuredRank: products.length + 1,
      materials: ['Gốm sa thạch'],
      dimensions: newDimensions.trim() || 'Theo tiêu chuẩn xưởng',
      weight: '2.0 kg',
      leadTime: 'Giao trong 2–4 ngày',
      careGuide: 'Lau khô bằng khăn mềm.',
      description: newSubtitle.trim() || 'Sản phẩm mới từ xưởng chế tác HIÊN STUDIO.',
      craftStory: 'Sản xuất thủ công theo đơn đặt hàng tại xưởng.',
      variants: [
        {
          id: `${id}_v1`,
          label: newVariantLabel.trim() || 'Phiên bản tiêu chuẩn',
          material: 'Hoàn thiện tiêu chuẩn',
          swatchHex: newVariantSwatch || '#141413',
          priceDelta: 0,
          stock: numericStock,
          image: newImage.trim() || undefined,
        },
      ],
      specs: [{ label: 'Xuất xứ', value: 'HIÊN STUDIO' }],
      baseRating: 5.0,
      baseReviewCount: 0,
    };

    setSavingProduct(true);
    setProductNotice(null);
    try {
      await onSaveProductOverride(created);
      setShowCreateForm(false);
      setNewSku('');
      setNewName('');
      setNewSubtitle('');
      setNewImage('');
      setNewDimensions('');
      setProductNotice(`Đã thêm sản phẩm mới "${created.name}".`);
    } catch {
      setProductNotice('Không thể tạo sản phẩm mới.');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleExportOrdersCsv = () => {
    const header = [
      'Ma don',
      'Ngay dat',
      'Trang thai',
      'Khach hang',
      'SDT',
      'Phuong thuc',
      'Ma giam gia',
      'Tong thanh toan',
    ];
    const rows = filteredOrders.map((o) => [
      o.orderCode,
      formatShortDate(o.createdAtIso),
      STATUS_LABELS[o.status],
      `"${o.customerName.replace(/"/g, '""')}"`,
      `"${o.customerPhone}"`,
      o.paymentMethod,
      o.voucherCode || '',
      o.totalAmount,
    ]);
    const csv = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hien-studio-don-hang.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openExpandOrder = (ord: OrderRecord) => {
    if (expandedOrderId === ord.id) {
      setExpandedOrderId(null);
      return;
    }
    setExpandedOrderId(ord.id);
    setAdminNoteDrafts((prev) => ({
      ...prev,
      [ord.id]: ord.adminNote || '',
    }));
  };

  const handleSaveAdminNote = async (orderId: string) => {
    const note = adminNoteDrafts[orderId];
    if (note === undefined) return;
    setSavingOrderId(orderId);
    try {
      await onUpdateOrder(orderId, {
        adminNote: note.trim(),
      });
    } finally {
      setSavingOrderId(null);
    }
  };

  return (
    <section className="mx-auto max-w-[1320px] px-4 sm:px-8 py-8 sm:py-12 space-y-8">
      {/* Top Admin Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DCDCD6] pb-6">
        <div>
          <p className="font-mono-tabular text-xs text-[#1B43D6]">
            TRUNG TÂM ĐIỀU HÀNH XƯỞNG · QUẢN TRỊ VIÊN
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-semibold text-[#141413]">
            Trang Quản Trị HIÊN STUDIO
          </h1>
        </div>
        <button
          type="button"
          onClick={onBackToStore}
          className="h-10 px-4 border border-[#141413] bg-white text-xs font-medium text-[#141413] hover:bg-[#141413] hover:text-white transition-colors inline-flex items-center gap-2 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Quay lại cửa hàng</span>
        </button>
      </div>

      {/* Auth / Role Gate */}
      {!isAdmin ? (
        <div className="bg-white border border-[#DCDCD6] p-8 sm:p-12 max-w-2xl space-y-4">
          <div className="flex items-center gap-3 text-[#1B43D6]">
            <ShieldAlert className="w-6 h-6 shrink-0" />
            <h2 className="font-display text-2xl font-semibold text-[#141413]">
              Yêu cầu quyền Quản trị viên
            </h2>
          </div>
          {!isSignedIn ? (
            <p className="text-sm text-[#5A5A54] leading-relaxed">
              Vui lòng đăng nhập bằng tài khoản Google Quản trị viên được cấp quyền để truy cập
              doanh thu, điều phối đơn hàng, cập nhật tồn kho và kiểm duyệt đánh giá.
            </p>
          ) : (
            <p className="text-sm text-[#5A5A54] leading-relaxed">
              Tài khoản hiện tại (<span className="font-mono-tabular">{userEmail}</span>) không có
              quyền quản trị xưởng. Vui lòng chuyển sang tài khoản Quản trị viên được cấp quyền.
            </p>
          )}

          {authError && (
            <div className="p-4 border border-red-300 bg-red-50/70 space-y-2.5 text-xs text-[#141413]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-red-800">
                  Lỗi đăng nhập ({authError.code})
                </span>
                <button
                  type="button"
                  onClick={onClearAuthError}
                  className="text-[#5A5A54] hover:text-[#141413] cursor-pointer"
                >
                  Đóng
                </button>
              </div>
              <p className="text-[#3A3A35] leading-relaxed">{authError.message}</p>
              {authError.code === 'auth/unauthorized-domain' && (
                <div className="pt-2 border-t border-red-200 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[#5A5A54]">Tên miền cần thêm:</span>
                    <code className="px-2 py-1 bg-white border border-[#DCDCD6] font-mono-tabular">
                      {authError.domain}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(authError.domain);
                        setCopiedDomain(true);
                        setTimeout(() => setCopiedDomain(false), 1800);
                      }}
                      className="px-2.5 py-1 bg-white border border-[#DCDCD6] hover:border-[#141413] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{copiedDomain ? 'Đã chép' : 'Chép tên miền'}</span>
                    </button>
                  </div>
                  <a
                    href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-[#1B43D6] font-medium hover:underline"
                  >
                    <span>Mở Firebase Authentication → Authorized domains</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={onSignIn}
              className="px-5 py-2.5 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] transition-colors cursor-pointer"
            >
              Đăng nhập tài khoản Quản trị
            </button>
            <button
              type="button"
              onClick={onBackToStore}
              className="px-5 py-2.5 border border-[#DCDCD6] bg-[#F4F4F1] text-xs font-medium text-[#141413] cursor-pointer"
            >
              Về trang bán hàng
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* 4-Column KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#DCDCD6] bg-white divide-y lg:divide-y-0 sm:divide-x divide-[#DCDCD6]">
            <div className="p-5">
              <p className="text-xs text-[#5A5A54]">Doanh thu ghi nhận</p>
              <p className="mt-2 font-mono-tabular text-2xl font-semibold text-[#141413]">
                {formatVnd(kpis.totalRevenue)}
              </p>
              <p className="mt-1 text-xs text-[#5A5A54]">Loại trừ đơn đã hủy</p>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#5A5A54]">Tổng đơn hàng</p>
              <p className="mt-2 font-mono-tabular text-2xl font-semibold text-[#141413]">
                {kpis.totalOrders}
              </p>
              <p className="mt-1 text-xs text-[#1B43D6]">
                {kpis.pendingCount} đơn đang chờ xử lý
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#5A5A54]">Tồn kho thực tế</p>
              <p className="mt-2 font-mono-tabular text-2xl font-semibold text-[#141413]">
                {kpis.totalStock} sản phẩm
              </p>
              <p className="mt-1 text-xs text-[#5A5A54]">
                {kpis.lowStockVariants} phiên bản sắp hết (≤ 3)
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#5A5A54]">Yêu cầu khách hàng</p>
              <p className="mt-2 font-mono-tabular text-2xl font-semibold text-[#141413]">
                {kpis.totalInquiries}
              </p>
              <p className="mt-1 text-xs text-[#1B43D6]">
                {kpis.newInquiries} yêu cầu mới chưa xử lý
              </p>
            </div>
          </div>

          {/* Admin Section Tabs */}
          <div className="flex flex-wrap items-center gap-2 border-b border-[#DCDCD6] pb-3">
            {(
              [
                { id: 'analytics', label: 'Phân tích doanh thu' },
                { id: 'orders', label: `Đơn hàng (${orders.length})` },
                { id: 'products', label: `Sản phẩm & Kho (${products.length})` },
                { id: 'vouchers', label: `Mã ưu đãi (${vouchers.length})` },
                { id: 'crm', label: `Khách hàng & Tư vấn (${inquiries.length})` },
                { id: 'reviews', label: `Đánh giá (${reviews.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-4 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === t.id
                    ? 'bg-[#141413] text-white'
                    : 'bg-[#EAEAE5] text-[#4A4A44] hover:text-[#141413]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* TAB 1: ANALYTICS */}
          {activeTab === 'analytics' && (
            <AdminAnalyticsPanel
              orders={orders}
              products={products}
              onJumpToProduct={(pid) => {
                const target = products.find((p) => p.id === pid);
                setActiveTab('products');
                if (target) startEditProduct(target);
              }}
            />
          )}

          {/* TAB 2: ORDERS & FULFILLMENT */}
          {activeTab === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative w-full sm:w-80">
                  <Search className="w-4 h-4 text-[#6B6B64] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Tìm mã đơn, tên khách, SĐT..."
                    className="w-full h-10 pl-9 pr-3 bg-white border border-[#DCDCD6] text-xs focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={orderStatusFilter}
                    onChange={(e) =>
                      setOrderStatusFilter(e.target.value as 'ALL' | OrderStatus)
                    }
                    className="h-10 px-3 bg-white border border-[#DCDCD6] text-xs font-medium cursor-pointer"
                  >
                    <option value="ALL">Tất cả trạng thái</option>
                    <option value="CONFIRMED">Đã xác nhận</option>
                    <option value="PREPARING">Đang chuẩn bị</option>
                    <option value="SHIPPING">Đang giao hàng</option>
                    <option value="DELIVERED">Đã giao</option>
                    <option value="CANCELLED">Đã hủy</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleExportOrdersCsv}
                    className="h-10 px-3.5 border border-[#141413] bg-white text-xs font-medium hover:bg-[#141413] hover:text-white transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Xuất CSV</span>
                  </button>
                </div>
              </div>

              {filteredOrders.length === 0 ? (
                <div className="bg-white border border-[#DCDCD6] p-10 text-center text-sm text-[#5A5A54]">
                  Chưa có đơn hàng phù hợp với bộ lọc.
                </div>
              ) : (
                <div className="bg-white border border-[#DCDCD6] divide-y divide-[#ECECE7]">
                  {filteredOrders.map((ord) => {
                    const expanded = expandedOrderId === ord.id;
                    const noteDraft = adminNoteDrafts[ord.id] ?? (ord.adminNote || '');
                    return (
                      <div key={ord.id} className="p-5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-4">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-mono-tabular font-semibold text-[#141413]">
                                #{ord.orderCode}
                              </span>
                              <span className="text-[#8A8A82]">·</span>
                              <span className="text-[#5A5A54]">
                                {formatShortDate(ord.createdAtIso)}
                              </span>
                              <span className="text-[#8A8A82]">·</span>
                              <span className="text-[#5A5A54]">{ord.paymentMethod}</span>
                              {ord.vatInfo && (
                                <>
                                  <span className="text-[#8A8A82]">·</span>
                                  <span className="text-[#1B43D6] font-medium">Yêu cầu VAT</span>
                                </>
                              )}
                            </div>
                            <p className="text-sm font-medium text-[#141413]">
                              {ord.customerName} —{' '}
                              <span className="font-mono-tabular text-[#5A5A54]">
                                {ord.customerPhone}
                              </span>
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5">
                            <span className="font-mono-tabular text-base font-semibold text-[#141413] mr-1">
                              {formatVnd(ord.totalAmount)}
                            </span>
                            <select
                              value={ord.status}
                              onChange={(e) =>
                                void onUpdateOrder(ord.id, {
                                  status: e.target.value as OrderStatus,
                                })
                              }
                              className="h-9 px-3 border border-[#141413] bg-[#F4F4F1] text-xs font-medium cursor-pointer"
                            >
                              {Object.entries(STATUS_LABELS).map(([k, label]) => (
                                <option key={k} value={k}>
                                  {label}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => setPrintOrder(ord)}
                              title="In hóa đơn"
                              className="h-9 px-3 border border-[#DCDCD6] text-xs font-medium hover:border-[#141413] inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>In hóa đơn</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openExpandOrder(ord)}
                              className="h-9 px-3 border border-[#DCDCD6] text-xs font-medium hover:border-[#141413] cursor-pointer"
                            >
                              {expanded ? 'Thu gọn' : `Chi tiết (${ord.items.length})`}
                            </button>
                          </div>
                        </div>

                        {expanded && (
                          <div className="pt-3 border-t border-[#ECECE7] space-y-4 text-xs bg-[#F9F9F7] p-4">
                            <div className="space-y-1.5">
                              {ord.items.map((item, idx) => (
                                <div
                                  key={`${item.productId}-${item.variantId}-${idx}`}
                                  className="flex justify-between gap-4"
                                >
                                  <div>
                                    <span className="font-medium text-[#141413]">
                                      {item.sku} · {item.name} ({item.variantLabel}) ×{' '}
                                      {item.quantity}
                                    </span>
                                    {item.customSpec && (
                                      <p className="text-[11px] text-[#1B43D6]">
                                        Tùy biến: {item.customSpec}
                                      </p>
                                    )}
                                  </div>
                                  <span className="font-mono-tabular shrink-0">
                                    {formatVnd(item.unitPrice * item.quantity)}
                                  </span>
                                </div>
                              ))}
                            </div>

                            {ord.vatInfo && (
                              <div className="p-3 bg-white border border-[#DCDCD6] space-y-1">
                                <p className="font-semibold text-[#141413]">Thông tin xuất hóa đơn VAT</p>
                                <p>Công ty: {ord.vatInfo.companyName}</p>
                                <p className="font-mono-tabular">
                                  MST: {ord.vatInfo.taxId} · Email nhận HĐ: {ord.vatInfo.email}
                                </p>
                              </div>
                            )}

                            {ord.note && (
                              <p className="text-[#5A5A54] pt-2 border-t border-[#E5E5DF]">
                                Ghi chú của khách: {ord.note}
                              </p>
                            )}

                            {/* Internal Admin Note */}
                            <div className="pt-3 border-t border-[#E5E5DF]">
                              <label className="block text-[11px] text-[#5A5A54] mb-1">
                                Ghi chú nội bộ xưởng
                              </label>
                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  value={noteDraft}
                                  onChange={(e) =>
                                    setAdminNoteDrafts((prev) => ({
                                      ...prev,
                                      [ord.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Ghi chú xử lý đơn hàng..."
                                  className="flex-1 h-9 px-2.5 bg-white border border-[#DCDCD6] text-xs"
                                />
                                <button
                                  type="button"
                                  disabled={savingOrderId === ord.id}
                                  onClick={() => void handleSaveAdminNote(ord.id)}
                                  className="h-9 px-3 bg-[#1B43D6] text-white text-xs font-medium hover:bg-[#141413] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                >
                                  {savingOrderId === ord.id ? 'Lưu...' : 'Lưu ghi chú'}
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: PRODUCTS & INVENTORY */}
          {activeTab === 'products' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[#5A5A54]">
                  Chỉnh sửa giá bán, giá khuyến mãi gạch ngang, ảnh, kích thước, biến thể và tồn kho từng phiên bản.
                </p>
                <button
                  type="button"
                  onClick={() => setShowCreateForm((v) => !v)}
                  className="h-10 px-4 bg-[#1B43D6] text-white text-xs font-medium hover:bg-[#141413] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{showCreateForm ? 'Đóng biểu mẫu' : 'Thêm sản phẩm mới'}</span>
                </button>
              </div>

              {productNotice && (
                <div className="p-3 bg-white border border-[#1B43D6] text-xs text-[#1B43D6]">
                  {productNotice}
                </div>
              )}

              {showCreateForm && (
                <form
                  onSubmit={handleCreateProduct}
                  className="bg-white border border-[#141413] p-6 space-y-4"
                >
                  <h3 className="font-display text-2xl font-semibold text-[#141413]">
                    Thêm tác phẩm mới vào danh mục
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                        Mã SKU *
                      </label>
                      <input
                        type="text"
                        required
                        value={newSku}
                        onChange={(e) => setNewSku(e.target.value)}
                        maxLength={32}
                        className="w-full h-10 px-3 border border-[#DCDCD6] text-sm font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                        Tên sản phẩm *
                      </label>
                      <input
                        type="text"
                        required
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        maxLength={120}
                        className="w-full h-10 px-3 border border-[#DCDCD6] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                        Danh mục
                      </label>
                      <select
                        value={newCategory}
                        onChange={(e) =>
                          setNewCategory(
                            e.target.value as Exclude<ProductCategory, 'Tất cả'>,
                          )
                        }
                        className="w-full h-10 px-3 border border-[#DCDCD6] text-sm bg-white"
                      >
                        <option value="Đèn kiến trúc">Đèn kiến trúc</option>
                        <option value="Gốm thủ công">Gốm thủ công</option>
                        <option value="Nội thất gỗ">Nội thất gỗ</option>
                        <option value="Vật phẩm bàn trà">Vật phẩm bàn trà</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                        Giá bán (VND) *
                      </label>
                      <input
                        type="number"
                        min={0}
                        required
                        value={newPrice}
                        onChange={(e) => setNewPrice(e.target.value)}
                        className="w-full h-10 px-3 border border-[#DCDCD6] text-sm font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                        Phiên bản mặc định
                      </label>
                      <input
                        type="text"
                        value={newVariantLabel}
                        onChange={(e) => setNewVariantLabel(e.target.value)}
                        className="w-full h-10 px-3 border border-[#DCDCD6] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                        Màu đại diện
                      </label>
                      <input
                        type="color"
                        value={newVariantSwatch}
                        onChange={(e) => setNewVariantSwatch(e.target.value)}
                        className="w-full h-10 p-1 border border-[#DCDCD6] bg-white cursor-pointer"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                        Tồn kho ban đầu
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={newVariantStock}
                        onChange={(e) => setNewVariantStock(e.target.value)}
                        className="w-full h-10 px-3 border border-[#DCDCD6] text-sm font-mono-tabular"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                        Kích thước
                      </label>
                      <input
                        type="text"
                        value={newDimensions}
                        onChange={(e) => setNewDimensions(e.target.value)}
                        maxLength={120}
                        className="w-full h-10 px-3 border border-[#DCDCD6] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                        Đường dẫn ảnh (URL)
                      </label>
                      <input
                        type="text"
                        value={newImage}
                        onChange={(e) => setNewImage(e.target.value)}
                        maxLength={300}
                        className="w-full h-10 px-3 border border-[#DCDCD6] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                        Mô tả ngắn
                      </label>
                      <input
                        type="text"
                        value={newSubtitle}
                        onChange={(e) => setNewSubtitle(e.target.value)}
                        maxLength={200}
                        className="w-full h-10 px-3 border border-[#DCDCD6] text-sm"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingProduct}
                    className="h-10 px-5 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] cursor-pointer disabled:opacity-50"
                  >
                    {savingProduct ? 'Đang lưu...' : 'Tạo sản phẩm'}
                  </button>
                </form>
              )}

              <div className="bg-white border border-[#DCDCD6] divide-y divide-[#ECECE7]">
                {products.map((product) => {
                  const isEditing = editingProductId === product.id && draftProduct;
                  return (
                    <div key={product.id} className="p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <div className="flex items-center gap-2 text-xs text-[#5A5A54]">
                            <span className="font-mono-tabular">{product.sku}</span>
                            <span>·</span>
                            <span>{product.category}</span>
                            {product.active === false && (
                              <>
                                <span>·</span>
                                <span className="text-red-700 font-medium">Đang ẩn</span>
                              </>
                            )}
                          </div>
                          <h3 className="mt-1 text-base font-semibold text-[#141413]">
                            {product.name}
                          </h3>
                        </div>

                        <div className="flex items-center gap-4">
                          <div className="text-right">
                            <span className="font-mono-tabular text-sm font-semibold text-[#141413]">
                              {formatVnd(product.price)}
                            </span>
                            {product.compareAtPrice && product.compareAtPrice > product.price && (
                              <span className="ml-2 font-mono-tabular text-xs text-[#8A8A82] line-through">
                                {formatVnd(product.compareAtPrice)}
                              </span>
                            )}
                          </div>
                          {!isEditing ? (
                            <button
                              type="button"
                              onClick={() => startEditProduct(product)}
                              className="h-9 px-3.5 border border-[#141413] text-xs font-medium hover:bg-[#141413] hover:text-white transition-colors cursor-pointer"
                            >
                              Chỉnh sửa
                            </button>
                          ) : (
                            <div className="flex gap-2">
                              <button
                                type="button"
                                disabled={savingProduct}
                                onClick={() => void handleSaveDraftProduct()}
                                className="h-9 px-3.5 bg-[#1B43D6] text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Lưu</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingProductId(null);
                                  setDraftProduct(null);
                                }}
                                className="h-9 px-3 border border-[#DCDCD6] text-xs cursor-pointer"
                              >
                                Hủy
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {isEditing && draftProduct ? (
                        <div className="p-4 bg-[#F9F9F7] border border-[#DCDCD6] space-y-4">
                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                            <div>
                              <label className="block text-xs text-[#5A5A54] mb-1">Tên sản phẩm</label>
                              <input
                                type="text"
                                value={draftProduct.name}
                                onChange={(e) =>
                                  setDraftProduct({ ...draftProduct, name: e.target.value })
                                }
                                className="w-full h-9 px-3 bg-white border border-[#DCDCD6] text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-xs text-[#5A5A54] mb-1">Giá bán (VND)</label>
                              <input
                                type="number"
                                min={0}
                                value={draftProduct.price}
                                onChange={(e) =>
                                  setDraftProduct({
                                    ...draftProduct,
                                    price: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                                className="w-full h-9 px-3 bg-white border border-[#DCDCD6] text-xs font-mono-tabular"
                              />
                            </div>
                            <div>
                              <label className="block text-xs text-[#5A5A54] mb-1">
                                Giá gạch ngang (Flash Sale)
                              </label>
                              <input
                                type="number"
                                min={0}
                                value={draftProduct.compareAtPrice || ''}
                                onChange={(e) =>
                                  setDraftProduct({
                                    ...draftProduct,
                                    compareAtPrice: e.target.value
                                      ? Math.max(0, Number(e.target.value) || 0)
                                      : undefined,
                                  })
                                }
                                placeholder="Không giảm"
                                className="w-full h-9 px-3 bg-white border border-[#DCDCD6] text-xs font-mono-tabular"
                              />
                            </div>
                            <div>
                              <label className="block text-xs text-[#5A5A54] mb-1">Nhãn ghi chú</label>
                              <input
                                type="text"
                                value={draftProduct.editionNote || ''}
                                onChange={(e) =>
                                  setDraftProduct({
                                    ...draftProduct,
                                    editionNote: e.target.value,
                                  })
                                }
                                className="w-full h-9 px-3 bg-white border border-[#DCDCD6] text-xs"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs text-[#5A5A54] mb-1">Kích thước</label>
                              <input
                                type="text"
                                value={draftProduct.dimensions}
                                onChange={(e) =>
                                  setDraftProduct({
                                    ...draftProduct,
                                    dimensions: e.target.value,
                                  })
                                }
                                className="w-full h-9 px-3 bg-white border border-[#DCDCD6] text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-xs text-[#5A5A54] mb-1">Ảnh chính (URL)</label>
                              <input
                                type="text"
                                value={draftProduct.image || ''}
                                onChange={(e) =>
                                  setDraftProduct({
                                    ...draftProduct,
                                    image: e.target.value || undefined,
                                  })
                                }
                                className="w-full h-9 px-3 bg-white border border-[#DCDCD6] text-xs"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs text-[#5A5A54] mb-1">Mô tả chi tiết</label>
                            <textarea
                              rows={2}
                              value={draftProduct.description}
                              onChange={(e) =>
                                setDraftProduct({
                                  ...draftProduct,
                                  description: e.target.value,
                                })
                              }
                              className="w-full p-2.5 bg-white border border-[#DCDCD6] text-xs"
                            />
                          </div>

                          <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                            <input
                              type="checkbox"
                              checked={draftProduct.active !== false}
                              onChange={(e) =>
                                setDraftProduct({
                                  ...draftProduct,
                                  active: e.target.checked,
                                })
                              }
                              className="accent-[#1B43D6]"
                            />
                            <span>Hiển thị sản phẩm trên trang bán hàng</span>
                          </label>

                          {/* Variants Editor (Add / Remove / Swatch / Image / Stock / PriceDelta) */}
                          <div className="space-y-2.5 pt-2 border-t border-[#DCDCD6]">
                            <div className="flex items-center justify-between">
                              <p className="text-xs font-semibold text-[#141413]">
                                Phiên bản, màu sắc &amp; tồn kho ({draftProduct.variants.length}/10)
                              </p>
                              {draftProduct.variants.length < 10 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextIdx = draftProduct.variants.length + 1;
                                    const newVar: ProductVariant = {
                                      id: `var_${Date.now()}_${nextIdx}`,
                                      label: `Phiên bản ${nextIdx}`,
                                      material: 'Hoàn thiện xưởng',
                                      swatchHex: '#4A382B',
                                      priceDelta: 0,
                                      stock: 5,
                                    };
                                    setDraftProduct({
                                      ...draftProduct,
                                      variants: [...draftProduct.variants, newVar],
                                    });
                                  }}
                                  className="px-2.5 py-1 border border-[#141413] bg-white text-[11px] font-medium hover:bg-[#141413] hover:text-white inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>Thêm phiên bản</span>
                                </button>
                              )}
                            </div>

                            {draftProduct.variants.map((v: ProductVariant, idx: number) => (
                              <div
                                key={v.id}
                                className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center bg-white p-3 border border-[#E5E5DF] text-xs"
                              >
                                <div className="lg:col-span-3 flex items-center gap-2">
                                  <input
                                    type="color"
                                    value={v.swatchHex}
                                    onChange={(e) => {
                                      const nextVariants = [...draftProduct.variants];
                                      nextVariants[idx] = { ...v, swatchHex: e.target.value };
                                      setDraftProduct({ ...draftProduct, variants: nextVariants });
                                    }}
                                    className="w-7 h-7 p-0.5 border border-[#DCDCD6] bg-white shrink-0 cursor-pointer"
                                  />
                                  <input
                                    type="text"
                                    value={v.label}
                                    onChange={(e) => {
                                      const nextVariants = [...draftProduct.variants];
                                      nextVariants[idx] = { ...v, label: e.target.value };
                                      setDraftProduct({ ...draftProduct, variants: nextVariants });
                                    }}
                                    placeholder="Tên phiên bản"
                                    className="w-full h-8 px-2 border border-[#DCDCD6] font-medium"
                                  />
                                </div>
                                <div className="lg:col-span-3">
                                  <input
                                    type="text"
                                    value={v.image || ''}
                                    onChange={(e) => {
                                      const nextVariants = [...draftProduct.variants];
                                      nextVariants[idx] = {
                                        ...v,
                                        image: e.target.value || undefined,
                                      };
                                      setDraftProduct({ ...draftProduct, variants: nextVariants });
                                    }}
                                    placeholder="URL ảnh phiên bản (tùy chọn)"
                                    className="w-full h-8 px-2 border border-[#DCDCD6]"
                                  />
                                </div>
                                <div className="lg:col-span-3 flex items-center gap-1.5">
                                  <span className="text-[#5A5A54] shrink-0">Chênh lệch:</span>
                                  <input
                                    type="number"
                                    value={v.priceDelta}
                                    onChange={(e) => {
                                      const nextVariants = [...draftProduct.variants];
                                      nextVariants[idx] = {
                                        ...v,
                                        priceDelta: Number(e.target.value) || 0,
                                      };
                                      setDraftProduct({
                                        ...draftProduct,
                                        variants: nextVariants,
                                      });
                                    }}
                                    className="w-full h-8 px-2 border border-[#DCDCD6] font-mono-tabular"
                                  />
                                </div>
                                <div className="lg:col-span-3 flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-[#5A5A54] shrink-0">Kho:</span>
                                    <input
                                      type="number"
                                      min={0}
                                      value={v.stock}
                                      onChange={(e) => {
                                        const nextVariants = [...draftProduct.variants];
                                        nextVariants[idx] = {
                                          ...v,
                                          stock: Math.max(0, Math.round(Number(e.target.value) || 0)),
                                        };
                                        setDraftProduct({
                                          ...draftProduct,
                                          variants: nextVariants,
                                        });
                                      }}
                                      className="w-20 h-8 px-2 border border-[#DCDCD6] font-mono-tabular"
                                    />
                                  </div>
                                  {draftProduct.variants.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const nextVariants = draftProduct.variants.filter(
                                          (_, i) => i !== idx,
                                        );
                                        setDraftProduct({
                                          ...draftProduct,
                                          variants: nextVariants,
                                        });
                                      }}
                                      aria-label="Xóa phiên bản"
                                      className="p-1.5 text-[#5A5A54] hover:text-red-700 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-4 text-xs text-[#5A5A54]">
                          {product.variants.map((v) => (
                            <span key={v.id} className="font-mono-tabular">
                              {v.label}: {v.stock}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: VOUCHERS */}
          {activeTab === 'vouchers' && (
            <AdminVoucherPanel
              vouchers={vouchers}
              onSaveVoucher={onSaveVoucher}
              onDeleteVoucher={onDeleteVoucher}
            />
          )}

          {/* TAB 5: CRM & INQUIRIES */}
          {activeTab === 'crm' && (
            <AdminCrmInquiriesPanel
              orders={orders}
              inquiries={inquiries}
              onUpdateInquiryStatus={onUpdateInquiryStatus}
              onDeleteInquiry={onDeleteInquiry}
            />
          )}

          {/* TAB 6: REVIEWS MODERATION */}
          {activeTab === 'reviews' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-[#5A5A54]">
                  Hiển thị {filteredReviews.length} / {reviews.length} đánh giá khách hàng gửi lên hệ thống.
                </p>
                <select
                  value={reviewRatingFilter}
                  onChange={(e) => setReviewRatingFilter(Number(e.target.value))}
                  className="h-9 px-3 bg-white border border-[#DCDCD6] text-xs cursor-pointer"
                >
                  <option value={0}>Tất cả số sao</option>
                  <option value={5}>5 sao</option>
                  <option value={4}>4 sao</option>
                  <option value={3}>3 sao</option>
                  <option value={2}>2 sao</option>
                  <option value={1}>1 sao</option>
                </select>
              </div>

              <div className="bg-white border border-[#DCDCD6] divide-y divide-[#ECECE7]">
                {filteredReviews.length === 0 ? (
                  <div className="p-10 text-center text-sm text-[#5A5A54]">
                    Chưa có đánh giá phù hợp trên hệ thống.
                  </div>
                ) : (
                  filteredReviews.map((rev) => {
                    const prod = products.find((p) => p.id === rev.productId);
                    return (
                      <div
                        key={rev.id}
                        className="p-5 flex flex-wrap items-start justify-between gap-4"
                      >
                        <div className="space-y-1 max-w-2xl">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#5A5A54]">
                            <span className="font-semibold text-[#141413]">{rev.authorName}</span>
                            <span>·</span>
                            <span>{prod?.name || rev.productId}</span>
                            <span>·</span>
                            <span className="font-mono-tabular">★ {rev.rating}/5</span>
                            <span>·</span>
                            <span className="font-mono-tabular">
                              {formatShortDate(rev.createdAtIso)}
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-[#141413]">{rev.title}</p>
                          <p className="text-xs text-[#4A4A44] leading-relaxed">{rev.comment}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void onDeleteReview(rev.id)}
                          className="h-9 px-3 border border-[#DCDCD6] text-xs text-[#5A5A54] hover:text-red-700 hover:border-red-700 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Xóa</span>
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* Printable Invoice Modal */}
      {printOrder && (
        <div
          className="fixed inset-0 z-50 bg-[#141413]/60 overflow-y-auto p-4 sm:p-10 print:bg-white print:p-0"
          role="dialog"
          aria-modal="true"
          aria-label="Hóa đơn đơn hàng"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPrintOrder(null);
          }}
        >
          <div className="mx-auto max-w-2xl bg-white border border-[#141413] p-8 space-y-6 print:border-0 print:max-w-none">
            <div className="flex items-start justify-between border-b border-[#141413] pb-4 print:hidden">
              <span className="text-xs font-medium text-[#5A5A54]">
                Xem trước Hóa đơn đơn hàng
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="h-9 px-4 bg-[#141413] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>In hóa đơn / Lưu PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintOrder(null)}
                  aria-label="Đóng bản in"
                  className="h-9 w-9 border border-[#DCDCD6] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-display text-2xl font-semibold text-[#141413]">HIÊN STUDIO</p>
                <p className="text-xs text-[#5A5A54]">
                  42 Xuân Thủy, Thảo Điền, TP. Thủ Đức · 028 3898 2026
                </p>
              </div>
              <div className="text-right text-xs">
                <p className="font-semibold text-[#141413]">HÓA ĐƠN ĐƠN HÀNG</p>
                <p className="font-mono-tabular text-[#1B43D6]">#{printOrder.orderCode}</p>
                <p className="font-mono-tabular text-[#5A5A54]">
                  {formatDateTime(printOrder.createdAtIso)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 border-y border-[#DCDCD6] py-4 text-xs">
              <div className="space-y-1">
                <p className="font-semibold text-[#5A5A54]">KHÁCH HÀNG</p>
                <p className="font-semibold text-[#141413]">{printOrder.customerName}</p>
                <p className="font-mono-tabular">{printOrder.customerPhone}</p>
              </div>
              <div className="space-y-1">
                <p className="font-semibold text-[#5A5A54]">THANH TOÁN</p>
                <p>Phương thức: {printOrder.paymentMethod}</p>
                <p>
                  Trạng thái:{' '}
                  <strong className="font-medium text-[#141413]">
                    {STATUS_LABELS[printOrder.status]}
                  </strong>
                </p>
              </div>
            </div>

            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#DCDCD6] text-[#5A5A54]">
                  <th className="py-2 font-medium">SKU / Sản phẩm</th>
                  <th className="py-2 font-medium text-right">SL</th>
                  <th className="py-2 font-medium text-right">Đơn giá</th>
                  <th className="py-2 font-medium text-right">Thành tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECECE7]">
                {printOrder.items.map((item, idx) => (
                  <tr key={`${item.productId}-${idx}`}>
                    <td className="py-2.5 pr-3">
                      <p className="font-medium text-[#141413]">
                        {item.sku} · {item.name}
                      </p>
                      <p className="text-[#5A5A54]">
                        {item.variantLabel}
                        {item.customSpec ? ` · ${item.customSpec}` : ''}
                      </p>
                    </td>
                    <td className="py-2.5 text-right font-mono-tabular">{item.quantity}</td>
                    <td className="py-2.5 text-right font-mono-tabular">
                      {formatVnd(item.unitPrice)}
                    </td>
                    <td className="py-2.5 text-right font-mono-tabular font-medium">
                      {formatVnd(item.unitPrice * item.quantity)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="border-t border-[#141413] pt-3 space-y-1 text-xs max-w-xs ml-auto">
              <div className="flex justify-between">
                <span>Tạm tính:</span>
                <span className="font-mono-tabular">{formatVnd(printOrder.subtotal)}</span>
              </div>
              {printOrder.discountAmount > 0 && (
                <div className="flex justify-between">
                  <span>Giảm giá:</span>
                  <span className="font-mono-tabular">
                    -{formatVnd(printOrder.discountAmount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-sm font-semibold pt-1 border-t border-[#DCDCD6]">
                <span>Tổng cộng:</span>
                <span className="font-mono-tabular">{formatVnd(printOrder.totalAmount)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
