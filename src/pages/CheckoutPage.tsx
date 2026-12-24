import { ArrowLeft, CheckCircle2, ShoppingBag } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { formatVnd } from '../lib/format';
import type {
  CartEntry,
  OrderLineItem,
  OrderRecord,
  PaymentMethod,
  Product,
  VatInvoiceInfo,
  VoucherRecord,
} from '../types/store';

interface CheckoutPageProps {
  products: Product[];
  items: CartEntry[];
  vouchers: VoucherRecord[];
  appliedVoucher: string;
  onPlaceOrder: (payload: {
    orderCode: string;
    customerName: string;
    customerPhone: string;
    shippingAddress: string;
    city: string;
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
  }) => Promise<OrderRecord>;
  onToast: (msg: string) => void;
}

export function CheckoutPage({
  products,
  items,
  vouchers,
  appliedVoucher,
  onPlaceOrder,
  onToast,
}: CheckoutPageProps) {
  const { profile, user } = useAuth();
  const navigate = useNavigate();

  const [customerName, setCustomerName] = useState(
    profile?.fullName || profile?.displayName || user?.displayName || '',
  );
  const [customerPhone, setCustomerPhone] = useState(profile?.phone || '');
  const [shippingAddress, setShippingAddress] = useState(profile?.defaultAddress || '');
  const [city, setCity] = useState(profile?.defaultCity || 'TP. Hồ Chí Minh');
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD');
  const [saveAsDefault, setSaveAsDefault] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [placedOrder, setPlacedOrder] = useState<OrderRecord | null>(null);

  useEffect(() => {
    if (!profile) return;
    setCustomerName((prev) => prev || profile.fullName || profile.displayName || user?.displayName || '');
    setCustomerPhone((prev) => prev || profile.phone || '');
    setShippingAddress((prev) => prev || profile.defaultAddress || '');
    if (profile.defaultCity) {
      setCity((prev) => (prev === 'TP. Hồ Chí Minh' ? profile.defaultCity : prev || profile.defaultCity));
    }
  }, [profile, user?.displayName]);

  const lineItems = useMemo<OrderLineItem[]>(() => {
    const mapped: Array<OrderLineItem | null> = items.map((entry) => {
      const prod = products.find((p) => p.id === entry.productId);
      if (!prod) return null;
      const variant = prod.variants.find((v) => v.id === entry.variantId) || prod.variants[0];
      if (!variant) return null;
      const image = variant.image || prod.image;
      return {
        productId: prod.id,
        sku: prod.sku,
        name: prod.name,
        variantId: variant.id,
        variantLabel: variant.label,
        unitPrice: prod.price + variant.priceDelta,
        quantity: entry.quantity,
        ...(image ? { image } : {}),
        ...(entry.customSpec ? { customSpec: entry.customSpec } : {}),
      };
    });
    return mapped.filter((x): x is OrderLineItem => x !== null);
  }, [items, products]);

  const subtotal = useMemo(
    () => lineItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [lineItems],
  );

  const matchedVoucher = useMemo(
    () => vouchers.find((v) => v.code === appliedVoucher && v.active),
    [vouchers, appliedVoucher],
  );

  const discountAmount = useMemo(() => {
    if (!matchedVoucher || subtotal < matchedVoucher.minSubtotal) return 0;
    if (matchedVoucher.type === 'percent') {
      return Math.min(subtotal, Math.round((subtotal * matchedVoucher.value) / 100));
    }
    if (matchedVoucher.type === 'fixed') {
      return Math.min(subtotal, matchedVoucher.value);
    }
    return 0;
  }, [matchedVoucher, subtotal]);

  const shippingFee = subtotal >= 5000000 || matchedVoucher?.type === 'shipping' ? 0 : 45000;
  const totalAmount = Math.max(0, subtotal - discountAmount + shippingFee);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (lineItems.length === 0) {
      setError('Giỏ hàng của bạn đang trống.');
      return;
    }
    if (customerName.trim().length < 2) {
      setError('Vui lòng nhập họ tên người nhận.');
      return;
    }
    if (customerPhone.trim().length < 8) {
      setError('Vui lòng nhập số điện thoại hợp lệ (tối thiểu 8 ký tự).');
      return;
    }
    if (shippingAddress.trim().length < 5) {
      setError('Vui lòng nhập địa chỉ giao hàng chi tiết.');
      return;
    }

    setSubmitting(true);
    try {
      const orderCode = `HS${String(Date.now()).slice(-6)}`;
      const created = await onPlaceOrder({
        orderCode,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        shippingAddress: shippingAddress.trim(),
        city: city.trim(),
        note: note.trim(),
        paymentMethod,
        voucherCode: matchedVoucher ? matchedVoucher.code : '',
        subtotal,
        discountAmount,
        shippingFee,
        totalAmount,
        items: lineItems,
        saveAsDefault,
      });
      setPlacedOrder(created);
      onToast(`Đặt hàng #${created.orderCode} thành công!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo đơn hàng.');
    } finally {
      setSubmitting(false);
    }
  };

  if (placedOrder) {
    return (
      <div className="mx-auto max-w-[720px] px-4 sm:px-8 py-16">
        <div className="bg-white border border-[#DCDCD6] p-5 sm:p-10 text-center space-y-6">
          <CheckCircle2 className="w-12 h-12 text-[#16A34A] mx-auto" />
          <div className="space-y-2">
            <p className="font-mono-tabular text-xs font-semibold text-[#16A34A]">
              ĐƠN HÀNG #{placedOrder.orderCode} ĐÃ ĐƯỢC GHI NHẬN
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#141413]">
              Cảm ơn bạn đã đặt hàng
            </h1>
            <p className="text-sm text-[#4A4A44]">
              Đơn hàng đang ở trạng thái <strong>Chờ tiếp nhận</strong> trên Cloud Firestore. Bạn có
              thể theo dõi tiến độ hoặc chỉnh sửa khi đơn chưa được xác nhận.
            </p>
          </div>
          <div className="border-t border-b border-[#E5E5DF] py-4 text-xs font-mono-tabular flex justify-between">
            <span className="text-[#5A5A54]">Tổng thanh toán</span>
            <span className="font-semibold text-[#141413]">
              {formatVnd(placedOrder.totalAmount)}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/my-orders"
              className="min-h-[44px] px-6 bg-[#141413] text-white text-sm font-medium hover:bg-[#1B43D6] inline-flex items-center"
            >
              Xem đơn hàng của tôi
            </Link>
            <Link
              to="/explore"
              className="min-h-[44px] px-5 border border-[#DCDCD6] text-[#141413] text-sm font-medium hover:border-[#141413] inline-flex items-center"
            >
              Tiếp tục khám phá
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (lineItems.length === 0) {
    return (
      <div className="mx-auto max-w-[720px] px-4 sm:px-8 py-16 text-center space-y-5">
        <ShoppingBag className="w-10 h-10 text-[#6B6B64] mx-auto" />
        <h1 className="font-display text-3xl font-semibold text-[#141413]">
          Giỏ hàng của bạn đang trống
        </h1>
        <p className="text-sm text-[#5A5A54]">
          Hãy chọn ít nhất một sản phẩm từ cửa hàng trước khi tiến hành đặt hàng.
        </p>
        <Link
          to="/explore"
          className="inline-flex items-center gap-2 px-6 py-3 bg-[#141413] text-white text-sm font-medium hover:bg-[#1B43D6]"
        >
          Khám phá sản phẩm
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1160px] px-4 sm:px-8 py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCDCD6] pb-5">
        <div>
          <p className="text-xs font-mono-tabular uppercase text-[#5A5A54]">
            HIÊN STUDIO · Thanh toán
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#141413]">
            Xác nhận đặt hàng
          </h1>
        </div>
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="text-xs font-medium text-[#5A5A54] hover:text-[#141413] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 border border-[#DC2626] bg-[#FEF2F2] text-xs text-[#991B1B]"
        >
          {error}
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
        <div className="lg:col-span-7 bg-white border border-[#DCDCD6] p-5 sm:p-8 space-y-5">
          <h2 className="text-sm font-semibold text-[#141413]">Thông tin giao hàng</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#141413]">Họ và tên *</label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full h-11 px-3.5 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#141413]">Số điện thoại *</label>
              <input
                type="tel"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="w-full h-11 px-3.5 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#141413]">Địa chỉ nhận hàng *</label>
            <input
              type="text"
              required
              value={shippingAddress}
              onChange={(e) => setShippingAddress(e.target.value)}
              placeholder="Số nhà, đường, phường/xã, quận/huyện"
              className="w-full h-11 px-3.5 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#141413]">Tỉnh / Thành phố *</label>
            <input
              type="text"
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full h-11 px-3.5 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#141413]">Ghi chú đơn hàng</label>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Giờ giao thuận tiện hoặc yêu cầu gói quà..."
              className="w-full p-3.5 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
            />
          </div>

          <div className="space-y-2.5 pt-2">
            <p className="text-xs font-medium text-[#141413]">Phương thức thanh toán</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label
                className={`p-4 border text-xs cursor-pointer flex items-center gap-2.5 ${
                  paymentMethod === 'COD'
                    ? 'border-[#141413] bg-[#F4F4F1] font-semibold'
                    : 'border-[#DCDCD6]'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === 'COD'}
                  onChange={() => setPaymentMethod('COD')}
                  className="accent-[#1B43D6]"
                />
                <span>Thanh toán khi nhận hàng (COD)</span>
              </label>
              <label
                className={`p-4 border text-xs cursor-pointer flex items-center gap-2.5 ${
                  paymentMethod === 'BANK_TRANSFER'
                    ? 'border-[#141413] bg-[#F4F4F1] font-semibold'
                    : 'border-[#DCDCD6]'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === 'BANK_TRANSFER'}
                  onChange={() => setPaymentMethod('BANK_TRANSFER')}
                  className="accent-[#1B43D6]"
                />
                <span>Chuyển khoản VietQR</span>
              </label>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-[#4A4A44] cursor-pointer">
            <input
              type="checkbox"
              checked={saveAsDefault}
              onChange={(e) => setSaveAsDefault(e.target.checked)}
              className="accent-[#1B43D6]"
            />
            <span>Lưu thông tin này làm địa chỉ giao hàng mặc định</span>
          </label>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#DCDCD6] p-5 sm:p-8 space-y-5 h-fit">
          <h2 className="text-sm font-semibold text-[#141413]">
            Tóm tắt đơn hàng ({lineItems.reduce((s, i) => s + i.quantity, 0)} sản phẩm)
          </h2>
          <div className="divide-y divide-[#E5E5DF] border-t border-b border-[#E5E5DF]">
            {lineItems.map((item) => (
              <div key={`${item.productId}_${item.variantId}`} className="py-3 flex justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className="font-medium text-[#141413] break-words">{item.name}</p>
                  <p className="text-[#5A5A54] break-words">
                    {item.variantLabel} × {item.quantity}
                  </p>
                </div>
                <span className="font-mono-tabular font-medium text-[#141413] whitespace-nowrap shrink-0">
                  {formatVnd(item.unitPrice * item.quantity)}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-2 text-xs font-mono-tabular">
            <div className="flex justify-between text-[#5A5A54]">
              <span>Tạm tính</span>
              <span>{formatVnd(subtotal)}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-[#16A34A]">
                <span>Giảm giá ({matchedVoucher?.code})</span>
                <span>-{formatVnd(discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-[#5A5A54]">
              <span>Phí vận chuyển</span>
              <span>{shippingFee === 0 ? 'Miễn phí' : formatVnd(shippingFee)}</span>
            </div>
            <div className="flex justify-between text-sm font-semibold text-[#141413] pt-3 border-t border-[#DCDCD6]">
              <span>Tổng cộng</span>
              <span>{formatVnd(totalAmount)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-12 bg-[#141413] text-white text-sm font-medium hover:bg-[#1B43D6] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting ? 'Đang tạo đơn hàng...' : 'Xác nhận đặt hàng'}
          </button>
        </div>
      </form>
    </div>
  );
}
