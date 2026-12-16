import { Copy, ExternalLink, LogOut, Package, ShieldCheck, User, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import firebaseConfig from '../../firebase-applet-config.json';
import { formatShortDate, formatVnd } from '../lib/format';
import type {
  AuthErrorState,
  OrderRecord,
  OrderStatus,
  Product,
  UserProfileData,
} from '../types/store';
import { ProductVisual } from './ProductVisual';

interface AccountModalProps {
  open: boolean;
  initialTab: 'profile' | 'wishlist' | 'orders';
  isSignedIn: boolean;
  isAdmin: boolean;
  userEmail: string;
  authError: AuthErrorState | null;
  products: Product[];
  profile: UserProfileData | null;
  wishlistIds: string[];
  orders: OrderRecord[];
  onClose: () => void;
  onSignIn: () => void;
  onClearAuthError: () => void;
  onSignOut: () => void;
  onOpenAdminPage: () => void;
  onSaveProfile: (data: {
    displayName: string;
    phone: string;
    defaultAddress: string;
    defaultCity: string;
  }) => Promise<void>;
  onCancelOrder: (orderId: string) => Promise<void>;
  onToggleWishlist: (productId: string) => void;
  onAddToCart: (product: Product, variantId: string) => void;
  onOpenDetail: (product: Product) => void;
  onOpenOrderTracking: () => void;
}

const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  CONFIRMED: 'Đã xác nhận',
  PREPARING: 'Đang chuẩn bị tại xưởng',
  SHIPPING: 'Đang giao hàng',
  DELIVERED: 'Đã giao thành công',
  CANCELLED: 'Đã hủy',
};

const ORDER_STEPS: OrderStatus[] = ['CONFIRMED', 'PREPARING', 'SHIPPING', 'DELIVERED'];

export function AccountModal({
  open,
  initialTab,
  isSignedIn,
  isAdmin,
  userEmail,
  authError,
  products,
  profile,
  wishlistIds,
  orders,
  onClose,
  onSignIn,
  onClearAuthError,
  onSignOut,
  onOpenAdminPage,
  onSaveProfile,
  onCancelOrder,
  onToggleWishlist,
  onAddToCart,
  onOpenDetail,
  onOpenOrderTracking,
}: AccountModalProps) {
  const [tab, setTab] = useState<'profile' | 'wishlist' | 'orders'>(initialTab);
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [defaultAddress, setDefaultAddress] = useState('');
  const [defaultCity, setDefaultCity] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setSaveNotice(null);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setPhone(profile.phone || '');
      setDefaultAddress(profile.defaultAddress || '');
      setDefaultCity(profile.defaultCity || '');
    }
  }, [profile]);

  if (!open) return null;

  const wishlistProducts = wishlistIds
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is Product => Boolean(p));

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveNotice(null);
    try {
      await onSaveProfile({
        displayName: displayName.trim() || 'Khách hàng',
        phone: phone.trim(),
        defaultAddress: defaultAddress.trim(),
        defaultCity: defaultCity.trim(),
      });
      setSaveNotice('Đã lưu thông tin tài khoản.');
    } catch {
      setSaveNotice('Không thể lưu thay đổi. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#141413]/55 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Tài khoản và đơn hàng"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="mx-auto max-w-[1040px] my-4 sm:my-10 bg-[#F4F4F1] border border-[#DCDCD6] shadow-2xl">
        {/* Top Bar */}
        <div className="px-6 py-4 bg-white border-b border-[#DCDCD6] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <User className="w-5 h-5 text-[#141413]" />
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#141413]">
                {isSignedIn ? profile?.displayName || 'Tài khoản khách hàng' : 'Tài khoản HIÊN STUDIO'}
              </h2>
              {isSignedIn && (
                <p className="text-xs text-[#5A5A54]">{userEmail}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isSignedIn ? (
              <button
                type="button"
                onClick={onSignOut}
                className="h-10 px-3.5 border border-[#DCDCD6] text-xs font-medium text-[#141413] hover:border-[#141413] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Đăng xuất</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="h-10 px-4 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] transition-colors cursor-pointer"
              >
                Đăng nhập Google
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng tài khoản"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center border border-[#DCDCD6] hover:border-[#141413] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 py-3 bg-[#ECECE7] border-b border-[#DCDCD6] flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('profile')}
            className={`px-4 py-2 text-xs font-medium cursor-pointer transition-colors ${
              tab === 'profile' ? 'bg-[#141413] text-white' : 'bg-white text-[#4A4A44] hover:text-[#141413]'
            }`}
          >
            Hồ sơ &amp; Địa chỉ
          </button>
          <button
            type="button"
            onClick={() => setTab('wishlist')}
            className={`px-4 py-2 text-xs font-medium cursor-pointer transition-colors ${
              tab === 'wishlist' ? 'bg-[#141413] text-white' : 'bg-white text-[#4A4A44] hover:text-[#141413]'
            }`}
          >
            Yêu thích ({wishlistProducts.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('orders')}
            className={`px-4 py-2 text-xs font-medium cursor-pointer transition-colors ${
              tab === 'orders' ? 'bg-[#141413] text-white' : 'bg-white text-[#4A4A44] hover:text-[#141413]'
            }`}
          >
            Đơn hàng ({orders.length})
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAdminPage();
              }}
              className="px-4 py-2 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors bg-white text-[#1B43D6] border border-[#1B43D6]/30 hover:bg-[#1B43D6] hover:text-white"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Mở Trang Admin</span>
            </button>
          )}
        </div>

        {/* Tab Body */}
        <div className="p-6 sm:p-8 bg-white min-h-[380px]">
          {authError && !isSignedIn && (
            <div className="mb-6 p-4 border border-red-300 bg-red-50/70 space-y-2.5 text-xs text-[#141413]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-red-800">
                  Không thể đăng nhập ({authError.code})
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

          {tab === 'profile' && (
            !isSignedIn ? (
              <div className="max-w-md space-y-4">
                <h3 className="font-display text-2xl font-semibold text-[#141413]">
                  Đồng bộ tài khoản của bạn
                </h3>
                <p className="text-sm text-[#5A5A54] leading-relaxed">
                  Đăng nhập bằng tài khoản Google để lưu địa chỉ nhận hàng mặc định, đồng bộ giỏ hàng, danh sách yêu thích và theo dõi tiến độ chế tác đơn hàng theo thời gian thực.
                </p>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="px-5 py-2.5 bg-[#141413] text-white text-sm font-medium hover:bg-[#1B43D6] transition-colors cursor-pointer"
                >
                  Đăng nhập với Google
                </button>
              </div>
            ) : (
              <form onSubmit={handleProfileSubmit} className="max-w-xl space-y-4">
                <h3 className="font-display text-2xl font-semibold text-[#141413]">
                  Thông tin giao hàng mặc định
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#5A5A54] mb-1">Họ và tên</label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      maxLength={80}
                      className="w-full h-10 px-3 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#5A5A54] mb-1">Số điện thoại</label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      maxLength={24}
                      className="w-full h-10 px-3 border border-[#DCDCD6] text-sm font-mono-tabular focus:outline-none focus:border-[#141413]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5A5A54] mb-1">Địa chỉ nhận hàng</label>
                  <input
                    type="text"
                    value={defaultAddress}
                    onChange={(e) => setDefaultAddress(e.target.value)}
                    maxLength={240}
                    className="w-full h-10 px-3 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5A5A54] mb-1">Tỉnh / Thành phố</label>
                  <input
                    type="text"
                    value={defaultCity}
                    onChange={(e) => setDefaultCity(e.target.value)}
                    maxLength={80}
                    className="w-full h-10 px-3 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
                  />
                </div>
                {saveNotice && <p className="text-xs text-[#1B43D6]">{saveNotice}</p>}
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Đang lưu...' : 'Lưu thông tin'}
                </button>
              </form>
            )
          )}

          {tab === 'wishlist' && (
            wishlistProducts.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <p className="font-display text-2xl text-[#141413]">Danh sách yêu thích đang trống</p>
                <p className="text-sm text-[#5A5A54]">
                  Nhấp vào biểu tượng trái tim trên sản phẩm để lưu các tác phẩm bạn quan tâm.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {wishlistProducts.map((product) => (
                  <div key={product.id} className="border border-[#DCDCD6] bg-[#F9F9F7] flex flex-col">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenDetail(product);
                      }}
                      className="block w-full text-left cursor-pointer"
                    >
                      <ProductVisual product={product} aspectClass="aspect-[4/3]" />
                    </button>
                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[#141413]">{product.name}</p>
                        <p className="mt-1 font-mono-tabular text-xs text-[#5A5A54]">
                          {formatVnd(product.price)}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => onAddToCart(product, product.variants[0].id)}
                          className="flex-1 h-9 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] cursor-pointer"
                        >
                          Thêm vào giỏ
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleWishlist(product.id)}
                          className="h-9 px-3 border border-[#DCDCD6] bg-white text-xs text-[#5A5A54] hover:text-[#141413] cursor-pointer"
                        >
                          Xóa
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )
          )}

          {tab === 'orders' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#ECECE7]">
                <p className="text-xs text-[#5A5A54]">
                  {isSignedIn
                    ? 'Đơn hàng đồng bộ theo tài khoản Google của bạn.'
                    : 'Đơn hàng đặt trên thiết bị này. Cần tra cứu đơn từ thiết bị khác?'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenOrderTracking();
                  }}
                  className="px-3 py-1.5 border border-[#141413] bg-white text-xs font-medium hover:bg-[#141413] hover:text-white transition-colors cursor-pointer"
                >
                  Tra cứu theo Mã đơn + SĐT
                </button>
              </div>
              {orders.length === 0 ? (
                <div className="py-10 text-center space-y-3">
                  <Package className="w-8 h-8 text-[#8A8A82] mx-auto" />
                  <p className="font-display text-2xl text-[#141413]">Chưa có đơn hàng nào</p>
                  <p className="text-sm text-[#5A5A54]">
                    {isSignedIn
                      ? 'Các đơn hàng bạn đặt sẽ hiển thị cùng trạng thái vận chuyển tại đây.'
                      : 'Đặt hàng hoặc đăng nhập để đồng bộ lịch sử đơn hàng của bạn.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  {orders.map((order) => {
                  const activeStepIdx = ORDER_STEPS.indexOf(order.status);
                  const canCancel =
                    order.status === 'CONFIRMED' || order.status === 'PREPARING';
                  return (
                    <div key={order.id} className="border border-[#DCDCD6] p-5 bg-[#F9F9F7] space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E5E5DF]">
                        <div>
                          <span className="font-mono-tabular text-sm font-semibold text-[#141413]">
                            #{order.orderCode}
                          </span>
                          <span className="mx-2 text-[#8A8A82]">·</span>
                          <span className="text-xs text-[#5A5A54]">
                            {formatShortDate(order.createdAtIso)}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span
                            className={`text-xs font-medium ${
                              order.status === 'CANCELLED'
                                ? 'text-red-700'
                                : 'text-[#1B43D6]'
                            }`}
                          >
                            {ORDER_STATUS_LABEL[order.status]}
                          </span>
                          {canCancel && (
                            <button
                              type="button"
                              onClick={() => onCancelOrder(order.id)}
                              className="px-2.5 py-1 border border-[#DCDCD6] bg-white text-xs text-[#5A5A54] hover:text-red-700 hover:border-red-700 cursor-pointer"
                            >
                              Hủy đơn
                            </button>
                          )}
                        </div>
                      </div>

                      {order.status !== 'CANCELLED' && (
                        <div className="grid grid-cols-4 gap-2 text-[11px]">
                          {ORDER_STEPS.map((st, idx) => (
                            <div key={st} className="space-y-1.5">
                              <div
                                className={`h-1 ${
                                  idx <= activeStepIdx ? 'bg-[#1B43D6]' : 'bg-[#DCDCD6]'
                                }`}
                              />
                              <p
                                className={
                                  idx <= activeStepIdx
                                    ? 'text-[#141413] font-medium'
                                    : 'text-[#8A8A82]'
                                }
                              >
                                {ORDER_STATUS_LABEL[st]}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="divide-y divide-[#ECECE7] text-xs">
                        {order.items.map((item) => (
                          <div
                            key={`${item.productId}-${item.variantId}`}
                            className="py-2 flex justify-between gap-2"
                          >
                            <span>
                              {item.name} ({item.variantLabel}) × {item.quantity}
                            </span>
                            <span className="font-mono-tabular">
                              {formatVnd(item.unitPrice * item.quantity)}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="pt-2 border-t border-[#E5E5DF] flex flex-wrap justify-between gap-2 text-xs">
                        <div className="space-y-0.5">
                          <span className="text-[#5A5A54]">
                            Giao tới: {order.customerName} · {order.shippingAddress}, {order.city}
                          </span>
                          {(order.carrier || order.trackingCode) && (
                            <p className="text-[#1B43D6] font-mono-tabular">
                              Vận chuyển: {order.carrier || 'Xưởng HIÊN'}
                              {order.trackingCode ? ` · Mã vận đơn: ${order.trackingCode}` : ''}
                            </p>
                          )}
                        </div>
                        <span className="font-mono-tabular text-sm font-semibold text-[#141413]">
                          Tổng: {formatVnd(order.totalAmount)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
