import {
  Box,
  ClipboardList,
  Edit3,
  FileText,
  LayoutDashboard,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { QuotesManagementPanel } from '../components/QuotesManagementPanel';
import { useAuth } from '../contexts/AuthContext';
import { PRODUCT_CATEGORY_OPTIONS } from '../data/catalog';
import { formatDateTime, formatVnd } from '../lib/format';
import { ORDER_STATUS_COLOR, ORDER_STATUS_LABELS } from '../lib/rbac';
import type { OrderRecord, OrderStatus, Product, ProductCategory } from '../types/store';

interface StaffWorkspacePageProps {
  products: Product[];
  orders: OrderRecord[];
  ordersLoading: boolean;
  onSaveProduct: (product: Product, isNew: boolean) => Promise<void>;
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  onToast: (msg: string) => void;
}

const CATEGORIES = PRODUCT_CATEGORY_OPTIONS;

export function StaffWorkspacePage({
  products,
  orders,
  ordersLoading,
  onSaveProduct,
  onUpdateOrderStatus,
  onToast,
}: StaffWorkspacePageProps) {
  const location = useLocation();
  const { user, profile } = useAuth();

  const activeTab: 'dashboard' | 'items' | 'orders' | 'quotes' = location.pathname.includes(
    '/staff/items',
  )
    ? 'items'
    : location.pathname.includes('/staff/orders')
      ? 'orders'
      : location.pathname.includes('/staff/quotes')
        ? 'quotes'
        : 'dashboard';

  const [itemSearch, setItemSearch] = useState('');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'ALL' | OrderStatus>('ALL');
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  // Add/Edit Product Modal (Staff: NO delete, NO isPublished toggle)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isNewProduct, setIsNewProduct] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);

  const [fName, setFName] = useState('');
  const [fSku, setFSku] = useState('');
  const [fCategory, setFCategory] = useState<Exclude<ProductCategory, 'Tất cả'>>('Đèn kiến trúc');
  const [fPrice, setFPrice] = useState('');
  const [fSubtitle, setFSubtitle] = useState('');
  const [fImage, setFImage] = useState('');
  const [fDimensions, setFDimensions] = useState('');
  const [fDescription, setFDescription] = useState('');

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
    if (cleanImage.length > 2000) {
      onToast('Đường dẫn hình ảnh tối đa 2000 ký tự.');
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
        sku: cleanSku.slice(0, 64),
        name: cleanName.slice(0, 300),
        subtitle: fSubtitle.trim().slice(0, 500),
        category: fCategory.trim() || 'Danh mục chung',
        price: Math.round(parsedPrice),
        compareAtPrice: editingProduct?.compareAtPrice,
        image: cleanImage || editingProduct?.image,
        blueprintCode: editingProduct?.blueprintCode,
        editionNote: editingProduct?.editionNote,
        dimensions: fDimensions.trim().slice(0, 240) || 'Theo tiêu chuẩn xưởng',
        weight: editingProduct?.weight || '2.0 kg',
        leadTime: editingProduct?.leadTime || 'Giao trong 2–4 ngày',
        careGuide: editingProduct?.careGuide || 'Lau khô bằng khăn mềm.',
        description: fDescription.trim().slice(0, 10000) || fSubtitle.trim(),
        craftStory: editingProduct?.craftStory || 'Chế tác thủ công tại xưởng HIÊN STUDIO.',
        active: editingProduct?.active !== false,
        isPublished: editingProduct?.isPublished !== false,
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

  const handleStatusChange = async (orderId: string, nextStatus: OrderStatus) => {
    setUpdatingOrderId(orderId);
    try {
      await onUpdateOrderStatus(orderId, nextStatus);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái đơn hàng.');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const pendingOrders = orders.filter((o) => o.status === 'PENDING');
  const processingOrders = orders.filter(
    (o) => o.status === 'CONFIRMED' || o.status === 'PREPARING',
  );
  const shippingOrders = orders.filter((o) => o.status === 'SHIPPING');
  const completedOrders = orders.filter((o) => o.status === 'DELIVERED');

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
      if (q) {
        const hay = `${o.orderCode} ${o.customerName} ${o.customerPhone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, orderSearch, orderStatusFilter]);

  const pageTitle =
    activeTab === 'items'
      ? 'Quản lý nội dung sản phẩm'
      : activeTab === 'orders'
        ? 'Xử lý đơn hàng'
        : activeTab === 'quotes'
          ? 'Yêu cầu báo giá & Chế tác'
          : 'Bàn làm việc nhân viên';

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-8 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[75vh]">
      {/* Sidebar */}
      <aside className="lg:col-span-3 xl:col-span-2 space-y-2 border-b lg:border-b-0 lg:border-r border-[#DCDCD6] pb-4 lg:pb-0 lg:pr-5">
        <div className="pb-4 border-b border-[#E5E5DF] space-y-0.5">
          <p className="text-xs font-mono-tabular text-[#D97706] font-semibold">
            KHU VỰC NHÂN VIÊN
          </p>
          <p className="text-sm font-medium text-[#141413] truncate">
            {profile?.fullName || profile?.displayName || user?.email}
          </p>
        </div>
        <nav className="flex lg:flex-col gap-1 pt-2 overflow-x-auto">
          <Link
            to="/staff/dashboard"
            className={`h-10 px-3 text-xs font-medium inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'dashboard'
                ? 'bg-[#141413] text-white'
                : 'text-[#4A4A44] hover:bg-[#EAEAE5] hover:text-[#141413]'
            }`}
          >
            <LayoutDashboard className="w-4 h-4" />
            <span>Bàn làm việc</span>
          </Link>
          <Link
            to="/staff/items"
            className={`h-10 px-3 text-xs font-medium inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'items'
                ? 'bg-[#141413] text-white'
                : 'text-[#4A4A44] hover:bg-[#EAEAE5] hover:text-[#141413]'
            }`}
          >
            <Box className="w-4 h-4" />
            <span>Quản lý nội dung</span>
          </Link>
          <Link
            to="/staff/orders"
            className={`h-10 px-3 text-xs font-medium inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'orders'
                ? 'bg-[#141413] text-white'
                : 'text-[#4A4A44] hover:bg-[#EAEAE5] hover:text-[#141413]'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            <span>Xử lý đơn hàng</span>
          </Link>
          <Link
            to="/staff/quotes"
            className={`h-10 px-3 text-xs font-medium inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'quotes'
                ? 'bg-[#141413] text-white'
                : 'text-[#4A4A44] hover:bg-[#EAEAE5] hover:text-[#141413]'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Báo giá B2B</span>
          </Link>
        </nav>
      </aside>

      {/* Main Content */}
      <div className="lg:col-span-9 xl:col-span-10 space-y-6 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DCDCD6] pb-4">
          <div className="min-w-0">
            <p className="text-xs font-mono-tabular text-[#5A5A54] truncate">
              Staff / {pageTitle}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#141413] break-words">{pageTitle}</h1>
          </div>
          {activeTab === 'items' && (
            <button
              type="button"
              onClick={openAddForm}
              className="h-10 px-4 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm sản phẩm</span>
            </button>
          )}
        </div>

        {/* DASHBOARD TAB */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-white border border-[#DCDCD6] p-4 sm:p-5 space-y-1">
                <p className="text-xs text-[#5A5A54]">Chờ tiếp nhận</p>
                <p className="font-mono-tabular text-xl sm:text-2xl font-semibold text-[#D97706]">
                  {pendingOrders.length}
                </p>
              </div>
              <div className="bg-white border border-[#DCDCD6] p-4 sm:p-5 space-y-1">
                <p className="text-xs text-[#5A5A54]">Đang xử lý</p>
                <p className="font-mono-tabular text-xl sm:text-2xl font-semibold text-[#1B43D6]">
                  {processingOrders.length}
                </p>
              </div>
              <div className="bg-white border border-[#DCDCD6] p-4 sm:p-5 space-y-1">
                <p className="text-xs text-[#5A5A54]">Đang giao</p>
                <p className="font-mono-tabular text-xl sm:text-2xl font-semibold text-[#141413]">
                  {shippingOrders.length}
                </p>
              </div>
              <div className="bg-white border border-[#DCDCD6] p-4 sm:p-5 space-y-1">
                <p className="text-xs text-[#5A5A54]">Hoàn thành</p>
                <p className="font-mono-tabular text-xl sm:text-2xl font-semibold text-[#16A34A]">
                  {completedOrders.length}
                </p>
              </div>
            </div>

            <div className="bg-white border border-[#DCDCD6]">
              <div className="px-5 py-4 border-b border-[#E5E5DF] flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#141413]">
                  Đơn hàng cần tiếp nhận ({pendingOrders.length})
                </h2>
                <Link to="/staff/orders" className="text-xs text-[#1B43D6] hover:underline">
                  Xem tất cả đơn
                </Link>
              </div>
              {ordersLoading ? (
                <div className="p-6 text-xs text-[#5A5A54]">Đang tải danh sách đơn...</div>
              ) : pendingOrders.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#5A5A54]">
                  Không có đơn hàng mới nào đang chờ tiếp nhận.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px] text-xs text-left">
                    <thead className="bg-[#F4F4F1] text-[#5A5A54] border-b border-[#DCDCD6] whitespace-nowrap">
                      <tr>
                        <th className="px-4 py-3 font-medium">Mã đơn</th>
                        <th className="px-4 py-3 font-medium">Khách hàng</th>
                        <th className="px-4 py-3 font-medium">Thời gian</th>
                        <th className="px-4 py-3 font-medium text-right">Tổng tiền</th>
                        <th className="px-4 py-3 font-medium text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E5DF]">
                      {pendingOrders.slice(0, 10).map((o) => (
                        <tr key={o.id} className="hover:bg-[#F4F4F1]/50">
                          <td className="px-4 py-3 font-mono-tabular font-semibold">
                            #{o.orderCode}
                          </td>
                          <td className="px-4 py-3">{o.customerName}</td>
                          <td className="px-4 py-3 font-mono-tabular text-[#5A5A54]">
                            {formatDateTime(o.createdAtIso)}
                          </td>
                          <td className="px-4 py-3 font-mono-tabular text-right font-medium">
                            {formatVnd(o.totalAmount)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              disabled={updatingOrderId === o.id}
                              onClick={() => void handleStatusChange(o.id, 'PREPARING')}
                              className="h-8 px-3 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] disabled:opacity-50 cursor-pointer"
                            >
                              Nhận đơn &amp; xử lý
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ITEMS TAB (Add & Edit ONLY — NO Delete button) */}
        {activeTab === 'items' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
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
              <p className="text-xs text-[#5A5A54]">
                Quyền nhân viên: được thêm mới và chỉnh sửa (không có quyền xóa).
              </p>
            </div>

            <div className="bg-white border border-[#DCDCD6] overflow-x-auto">
              <table className="w-full min-w-[560px] text-xs text-left">
                <thead className="bg-[#F4F4F1] text-[#5A5A54] border-b border-[#DCDCD6] whitespace-nowrap">
                  <tr>
                    <th className="px-4 py-3 font-medium">SKU</th>
                    <th className="px-4 py-3 font-medium">Tên sản phẩm</th>
                    <th className="px-4 py-3 font-medium">Danh mục</th>
                    <th className="px-4 py-3 font-medium text-right">Giá bán</th>
                    <th className="px-4 py-3 font-medium text-right">Sửa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5DF]">
                  {filteredItems.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-[#5A5A54]">
                        Không có sản phẩm nào phù hợp.
                      </td>
                    </tr>
                  ) : (
                    filteredItems.map((p) => (
                      <tr key={p.id} className="hover:bg-[#F4F4F1]/50">
                        <td className="px-4 py-3 font-mono-tabular text-[#5A5A54] whitespace-nowrap">{p.sku}</td>
                        <td className="px-4 py-3 font-medium text-[#141413]">{p.name}</td>
                        <td className="px-4 py-3 text-[#4A4A44] whitespace-nowrap">{p.category}</td>
                        <td className="px-4 py-3 font-mono-tabular text-right whitespace-nowrap">
                          {formatVnd(p.price)}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEditForm(p)}
                            className="h-8 px-3 border border-[#DCDCD6] bg-white hover:border-[#141413] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Sửa</span>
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

        {/* ORDERS TAB */}
        {activeTab === 'orders' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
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

            <div className="bg-white border border-[#DCDCD6] overflow-x-auto">
              <table className="w-full min-w-[680px] text-xs text-left">
                <thead className="bg-[#F4F4F1] text-[#5A5A54] border-b border-[#DCDCD6] whitespace-nowrap">
                  <tr>
                    <th className="px-4 py-3 font-medium">Mã đơn</th>
                    <th className="px-4 py-3 font-medium">Khách hàng</th>
                    <th className="px-4 py-3 font-medium">Thời gian</th>
                    <th className="px-4 py-3 font-medium text-right">Tổng tiền</th>
                    <th className="px-4 py-3 font-medium">Trạng thái</th>
                    <th className="px-4 py-3 font-medium text-right">Cập nhật</th>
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
                        <td className="px-4 py-3 text-right">
                          <select
                            aria-label={`Cập nhật trạng thái đơn ${o.orderCode}`}
                            disabled={updatingOrderId === o.id}
                            value={o.status}
                            onChange={(e) =>
                              void handleStatusChange(o.id, e.target.value as OrderStatus)
                            }
                            className="h-8 px-2 border border-[#DCDCD6] bg-white text-xs cursor-pointer"
                          >
                            <option value="PENDING">Chờ tiếp nhận</option>
                            <option value="CONFIRMED">Đã xác nhận</option>
                            <option value="PREPARING">Đang xử lý</option>
                            <option value="SHIPPING">Đang giao</option>
                            <option value="DELIVERED">Hoàn thành</option>
                            <option value="CANCELLED">Đã hủy</option>
                          </select>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* QUOTES TAB */}
        {activeTab === 'quotes' && (
          <QuotesManagementPanel canDelete={false} onToast={onToast} />
        )}
      </div>

      {/* Add / Edit Product Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-lg bg-white border-0 sm:border sm:border-[#DCDCD6] h-[100dvh] sm:h-auto sm:max-h-[90vh] overflow-y-auto p-4 sm:p-6 space-y-5">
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
                  <input
                    list="staff-category-options"
                    value={fCategory}
                    onChange={(e) => setFCategory(e.target.value)}
                    className="w-full h-10 px-3 border border-[#DCDCD6] text-xs bg-white"
                  />
                  <datalist id="staff-category-options">
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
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
    </div>
  );
}
