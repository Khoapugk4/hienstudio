import { CheckCircle2, Copy, CreditCard, Landmark, Truck, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  evaluateVoucher,
  FREE_SHIPPING_THRESHOLD,
  formatVnd,
  generateOrderCode,
} from '../lib/format';
import type {
  CartEntry,
  OrderLineItem,
  OrderRecord,
  PaymentMethod,
  Product,
  UserProfileData,
  VatInvoiceInfo,
  VoucherRecord,
} from '../types/store';

interface CheckoutModalProps {
  open: boolean;
  products: Product[];
  items: CartEntry[];
  vouchers: VoucherRecord[];
  appliedVoucher: string;
  shippingZone: 'urban' | 'province';
  profile: UserProfileData | null;
  isSignedIn: boolean;
  onClose: () => void;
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
  onSignIn: () => void;
  onViewOrders: () => void;
}

function DeterministicQrSvg({ seed }: { seed: string }) {
  const size = 21;
  const cells = useMemo(() => {
    let h = 2166136261;
    for (let i = 0; i < seed.length; i++) {
      h ^= seed.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const grid: boolean[][] = [];
    for (let r = 0; r < size; r++) {
      const row: boolean[] = [];
      for (let c = 0; c < size; c++) {
        const isFinder =
          (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);
        if (isFinder) {
          const lr = r >= size - 7 ? r - (size - 7) : r;
          const lc = c >= size - 7 ? c - (size - 7) : c;
          const border = lr === 0 || lr === 6 || lc === 0 || lc === 6;
          const core = lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4;
          row.push(border || core);
        } else if (r === 7 || c === 7) {
          row.push(false);
        } else {
          h ^= (r * 31 + c * 17) & 0xff;
          h = Math.imul(h, 16777619);
          row.push((h >>> 24) % 2 === 0);
        }
      }
      grid.push(row);
    }
    return grid;
  }, [seed]);

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="w-28 h-28 bg-white p-1.5 border border-[#DCDCD6] shrink-0"
      aria-label="Mã QR thanh toán VietQR"
    >
      {cells.map((row, r) =>
        row.map((on, c) =>
          on ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#141413" /> : null,
        ),
      )}
    </svg>
  );
}

export function CheckoutModal({
  open,
  products,
  items,
  vouchers,
  appliedVoucher,
  shippingZone,
  profile,
  isSignedIn,
  onClose,
  onPlaceOrder,
  onSignIn,
  onViewOrders,
}: CheckoutModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [city, setCity] = useState('');
  const [note, setNote] = useState('');
  const [saveAsDefault, setSaveAsDefault] = useState(true);

  // Optional VAT Invoice
  const [needVat, setNeedVat] = useState(false);
  const [vatCompany, setVatCompany] = useState('');
  const [vatTaxId, setVatTaxId] = useState('');
  const [vatEmail, setVatEmail] = useState('');

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD');
  const [pendingOrderCode, setPendingOrderCode] = useState('');
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setErrorMsg(null);
    setConfirmedOrder(null);
    setPendingOrderCode(generateOrderCode());
    setNeedVat(false);
    setVatCompany('');
    setVatTaxId('');
    setVatEmail('');
    if (profile) {
      setCustomerName(profile.displayName || '');
      setCustomerPhone(profile.phone || '');
      setShippingAddress(profile.defaultAddress || '');
      setCity(profile.defaultCity || '');
    } else {
      setCustomerName('');
      setCustomerPhone('');
      setShippingAddress('');
      setCity('');
    }
  }, [open, profile]);

  if (!open) return null;

  const lineItems: OrderLineItem[] = items
    .map((entry) => {
      const product = products.find((p) => p.id === entry.productId);
      if (!product) return null;
      const variant =
        product.variants.find((v) => v.id === entry.variantId) ?? product.variants[0];
      return {
        productId: product.id,
        sku: product.sku,
        name: product.name,
        variantId: variant.id,
        variantLabel: variant.label,
        unitPrice: product.price + variant.priceDelta,
        quantity: entry.quantity,
        image: variant.image || product.image,
        ...(entry.customSpec ? { customSpec: entry.customSpec } : {}),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const subtotal = lineItems.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const baseShipping =
    subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : shippingZone === 'urban' ? 45000 : 85000;
  const voucherEval = appliedVoucher
    ? evaluateVoucher(appliedVoucher, subtotal, baseShipping, vouchers)
    : { valid: false, code: '', discountAmount: 0, shippingOverride: null, message: '' };
  const discountAmount = voucherEval.valid ? voucherEval.discountAmount : 0;
  const shippingFee =
    voucherEval.valid && voucherEval.shippingOverride !== null
      ? voucherEval.shippingOverride
      : baseShipping;
  const totalAmount = Math.max(0, subtotal - discountAmount + shippingFee);

  const copyText = (key: string, val: string) => {
    void navigator.clipboard?.writeText(val);
    setCopiedField(key);
    setTimeout(() => setCopiedField(null), 1800);
  };

  const handleNextToPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (customerName.trim().length < 2) {
      setErrorMsg('Vui lòng nhập họ và tên người nhận.');
      return;
    }
    if (customerPhone.trim().length < 8) {
      setErrorMsg('Vui lòng nhập số điện thoại hợp lệ (tối thiểu 8 chữ số).');
      return;
    }
    if (shippingAddress.trim().length < 5 || city.trim().length < 2) {
      setErrorMsg('Vui lòng nhập đầy đủ địa chỉ nhận hàng và tỉnh/thành phố.');
      return;
    }
    if (needVat && (vatCompany.trim().length < 2 || vatTaxId.trim().length < 8 || !vatEmail.includes('@'))) {
      setErrorMsg('Vui lòng điền đầy đủ Tên công ty, Mã số thuế và Email nhận hóa đơn VAT.');
      return;
    }
    setErrorMsg(null);
    setStep(2);
  };

  const handleConfirmOrder = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const created = await onPlaceOrder({
        orderCode: pendingOrderCode || generateOrderCode(),
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        shippingAddress: shippingAddress.trim(),
        city: city.trim(),
        note: note.trim(),
        paymentMethod,
        voucherCode: voucherEval.valid ? voucherEval.code : '',
        subtotal,
        discountAmount,
        shippingFee,
        totalAmount,
        ...(needVat
          ? {
              vatInfo: {
                companyName: vatCompany.trim().slice(0, 120),
                taxId: vatTaxId.trim().slice(0, 32),
                email: vatEmail.trim().slice(0, 120),
              },
            }
          : {}),
        items: lineItems,
        saveAsDefault,
      });
      setConfirmedOrder(created);
      setStep(3);
    } catch {
      setErrorMsg('Không thể tạo đơn hàng. Vui lòng kiểm tra thông tin và thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const transferMemo = `TT ${confirmedOrder?.orderCode || pendingOrderCode}`;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#141413]/60 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Thanh toán đơn hàng"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="mx-auto max-w-[1000px] my-4 sm:my-10 bg-[#F4F4F1] border border-[#DCDCD6] shadow-2xl">
        {/* Top Bar */}
        <div className="px-6 py-4 bg-white border-b border-[#DCDCD6] flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <h2 className="font-display text-2xl font-semibold text-[#141413]">
              Thanh toán
            </h2>
            <div className="hidden sm:flex items-center gap-3 text-xs text-[#5A5A54]">
              <span className={step === 1 ? 'text-[#1B43D6] font-semibold' : ''}>
                01. Giao hàng
              </span>
              <span aria-hidden="true">/</span>
              <span className={step === 2 ? 'text-[#1B43D6] font-semibold' : ''}>
                02. Thanh toán
              </span>
              <span aria-hidden="true">/</span>
              <span className={step === 3 ? 'text-[#1B43D6] font-semibold' : ''}>
                03. Xác nhận
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng thanh toán"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center border border-[#DCDCD6] hover:border-[#141413] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step 3: Confirmation Receipt */}
        {step === 3 && confirmedOrder ? (
          <div className="p-6 sm:p-10 bg-white space-y-6">
            <div className="flex items-start gap-4 pb-6 border-b border-[#DCDCD6]">
              <CheckCircle2 className="w-8 h-8 text-[#1B43D6] shrink-0 mt-1" />
              <div>
                <p className="font-mono-tabular text-xs text-[#1B43D6]">
                  ĐƠN HÀNG #{confirmedOrder.orderCode} ĐÃ ĐƯỢC XÁC NHẬN
                </p>
                <h3 className="mt-1 font-display text-3xl font-semibold text-[#141413]">
                  Cảm ơn {confirmedOrder.customerName} đã đặt hàng tại HIÊN STUDIO
                </h3>
                <p className="mt-2 text-sm text-[#5A5A54]">
                  Xưởng đang kiểm tra sản phẩm và đóng gói thùng bảo vệ. Bạn có thể tra cứu tiến độ đơn bất cứ lúc nào bằng mã <strong className="font-mono-tabular text-[#141413]">#{confirmedOrder.orderCode}</strong>.
                </p>
              </div>
            </div>

            {confirmedOrder.paymentMethod === 'BANK_TRANSFER' && (
              <div className="p-5 border border-[#1B43D6] bg-[#F4F4F1] flex flex-wrap sm:flex-nowrap items-center gap-5">
                <DeterministicQrSvg
                  seed={`TCB|190388682026|${confirmedOrder.totalAmount}|${confirmedOrder.orderCode}`}
                />
                <div className="space-y-1.5 text-xs flex-1">
                  <p className="font-semibold text-[#1B43D6]">
                    Quét VietQR hoặc chuyển khoản theo thông tin bên dưới
                  </p>
                  <p>
                    Ngân hàng: <strong>Techcombank</strong> · Chủ TK:{' '}
                    <strong>HIEN STUDIO ATELIER</strong>
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono-tabular">
                      STK: <strong>190388682026</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText('stk', '190388682026')}
                      className="px-2 py-0.5 bg-white border border-[#DCDCD6] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{copiedField === 'stk' ? 'Đã chép' : 'Chép STK'}</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono-tabular">
                      Số tiền: <strong>{formatVnd(confirmedOrder.totalAmount)}</strong>
                    </span>
                    <span className="font-mono-tabular">
                      Nội dung: <strong>TT {confirmedOrder.orderCode}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText('memo', `TT ${confirmedOrder.orderCode}`)}
                      className="px-2 py-0.5 bg-white border border-[#DCDCD6] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{copiedField === 'memo' ? 'Đã chép' : 'Chép nội dung'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
              <div className="border border-[#DCDCD6] p-5 space-y-2 bg-[#F9F9F7]">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#5A5A54]">
                  Thông tin nhận hàng
                </p>
                <p className="font-medium text-[#141413]">{confirmedOrder.customerName}</p>
                <p className="font-mono-tabular text-[#5A5A54]">{confirmedOrder.customerPhone}</p>
                <p className="text-[#5A5A54]">
                  {confirmedOrder.shippingAddress}, {confirmedOrder.city}
                </p>
                {confirmedOrder.vatInfo && (
                  <p className="text-xs text-[#1B43D6] pt-1">
                    Hóa đơn VAT: {confirmedOrder.vatInfo.companyName} (MST:{' '}
                    {confirmedOrder.vatInfo.taxId})
                  </p>
                )}
                <p className="text-xs text-[#5A5A54] pt-2 border-t border-[#E5E5DF]">
                  Phương thức:{' '}
                  {confirmedOrder.paymentMethod === 'COD'
                    ? 'Thanh toán khi nhận hàng (COD)'
                    : confirmedOrder.paymentMethod === 'BANK_TRANSFER'
                      ? 'Chuyển khoản VietQR'
                      : 'Thẻ thanh toán'}
                </p>
              </div>

              <div className="border border-[#DCDCD6] p-5 space-y-2 bg-[#F9F9F7]">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#5A5A54]">
                  Tổng kết đơn hàng
                </p>
                {confirmedOrder.items.map((item, idx) => (
                  <div
                    key={`${item.productId}-${item.variantId}-${idx}`}
                    className="flex justify-between text-xs text-[#3A3A35]"
                  >
                    <span>
                      {item.name} ({item.variantLabel}) × {item.quantity}
                      {item.customSpec ? ` · ${item.customSpec}` : ''}
                    </span>
                    <span className="font-mono-tabular">
                      {formatVnd(item.unitPrice * item.quantity)}
                    </span>
                  </div>
                ))}
                <div className="pt-2 border-t border-[#DCDCD6] flex justify-between font-semibold text-[#141413]">
                  <span>Tổng thanh toán</span>
                  <span className="font-mono-tabular">{formatVnd(confirmedOrder.totalAmount)}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onViewOrders();
                }}
                className="px-5 py-2.5 bg-[#141413] text-white text-sm font-medium hover:bg-[#1B43D6] transition-colors cursor-pointer"
              >
                Theo dõi đơn hàng
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 border border-[#DCDCD6] bg-white text-sm font-medium text-[#141413] hover:border-[#141413] cursor-pointer"
              >
                Quay lại cửa hàng
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left Form */}
            <div className="lg:col-span-7 p-6 sm:p-8 bg-white border-b lg:border-b-0 lg:border-r border-[#DCDCD6]">
              {!isSignedIn && (
                <div className="mb-6 p-4 border border-[#DCDCD6] bg-[#F4F4F1] flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-[#3A3A35]">
                    Đăng nhập bằng Google để lưu đơn hàng lên đám mây và đồng bộ tồn kho trực tuyến.
                  </p>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="px-3.5 py-2 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] cursor-pointer whitespace-nowrap"
                  >
                    Đăng nhập nhanh
                  </button>
                </div>
              )}

              {step === 1 && (
                <form onSubmit={handleNextToPayment} autoComplete="off" className="space-y-4">
                  <h3 className="font-display text-2xl font-semibold text-[#141413]">
                    01. Địa chỉ giao hàng
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#3A3A35] mb-1.5">
                        Họ và tên người nhận *
                      </label>
                      <input
                        type="text"
                        required
                        autoComplete="off"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        maxLength={100}
                        className="w-full h-11 px-3 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#3A3A35] mb-1.5">
                        Số điện thoại *
                      </label>
                      <input
                        type="tel"
                        required
                        autoComplete="off"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        maxLength={24}
                        className="w-full h-11 px-3 border border-[#DCDCD6] text-sm font-mono-tabular focus:outline-none focus:border-[#141413]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#3A3A35] mb-1.5">
                      Địa chỉ chi tiết *
                    </label>
                    <input
                      type="text"
                      required
                      autoComplete="off"
                      value={shippingAddress}
                      onChange={(e) => setShippingAddress(e.target.value)}
                      maxLength={260}
                      className="w-full h-11 px-3 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#3A3A35] mb-1.5">
                        Tỉnh / Thành phố *
                      </label>
                      <input
                        type="text"
                        required
                        autoComplete="off"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        maxLength={80}
                        className="w-full h-11 px-3 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#3A3A35] mb-1.5">
                        Ghi chú giao hàng
                      </label>
                      <input
                        type="text"
                        autoComplete="off"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        maxLength={300}
                        className="w-full h-11 px-3 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
                      />
                    </div>
                  </div>

                  <div className="space-y-3 pt-1">
                    <label className="flex items-center gap-2 text-xs text-[#141413] font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={needVat}
                        onChange={(e) => setNeedVat(e.target.checked)}
                        className="accent-[#1B43D6]"
                      />
                      <span>Xuất hóa đơn điện tử công ty (VAT)</span>
                    </label>

                    {needVat && (
                      <div className="p-4 bg-[#F9F9F7] border border-[#DCDCD6] space-y-3">
                        <div>
                          <label className="block text-[11px] font-medium text-[#5A5A54] mb-1">
                            Tên công ty *
                          </label>
                          <input
                            type="text"
                            required={needVat}
                            autoComplete="off"
                            value={vatCompany}
                            onChange={(e) => setVatCompany(e.target.value)}
                            maxLength={120}
                            className="w-full h-10 px-3 bg-white border border-[#DCDCD6] text-xs"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-medium text-[#5A5A54] mb-1">
                              Mã số thuế *
                            </label>
                            <input
                              type="text"
                              required={needVat}
                              autoComplete="off"
                              value={vatTaxId}
                              onChange={(e) => setVatTaxId(e.target.value)}
                              maxLength={32}
                              className="w-full h-10 px-3 bg-white border border-[#DCDCD6] text-xs font-mono-tabular"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-[#5A5A54] mb-1">
                              Email nhận hóa đơn *
                            </label>
                            <input
                              type="email"
                              required={needVat}
                              autoComplete="off"
                              value={vatEmail}
                              onChange={(e) => setVatEmail(e.target.value)}
                              maxLength={120}
                              className="w-full h-10 px-3 bg-white border border-[#DCDCD6] text-xs"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {isSignedIn && (
                      <label className="flex items-center gap-2 text-xs text-[#5A5A54] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={saveAsDefault}
                          onChange={(e) => setSaveAsDefault(e.target.checked)}
                          className="accent-[#1B43D6]"
                        />
                        <span>Lưu làm địa chỉ giao hàng mặc định cho lần mua sau</span>
                      </label>
                    )}
                  </div>

                  {errorMsg && <p className="text-xs text-red-700">{errorMsg}</p>}

                  <button
                    type="submit"
                    className="w-full h-11 bg-[#141413] text-white text-sm font-medium hover:bg-[#1B43D6] transition-colors cursor-pointer"
                  >
                    Tiếp tục chọn thanh toán
                  </button>
                </form>
              )}

              {step === 2 && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-2xl font-semibold text-[#141413]">
                      02. Phương thức thanh toán
                    </h3>
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="text-xs text-[#1B43D6] underline underline-offset-2 cursor-pointer"
                    >
                      Sửa địa chỉ
                    </button>
                  </div>

                  <div className="space-y-3">
                    {(
                      [
                        {
                          id: 'COD' as const,
                          title: 'Thanh toán khi nhận hàng (COD)',
                          desc: 'Kiểm tra ngoại quan thùng gỗ/hộp đóng gói trước khi thanh toán trực tiếp cho đơn vị vận chuyển.',
                          Icon: Truck,
                        },
                        {
                          id: 'BANK_TRANSFER' as const,
                          title: 'Chuyển khoản ngân hàng / VietQR',
                          desc: 'Chuyển khoản nhanh 24/7 theo mã đơn hàng kèm QR tự điền số tiền. Đơn hàng được ưu tiên xuất xưởng trong ngày.',
                          Icon: Landmark,
                        },
                        {
                          id: 'CARD' as const,
                          title: 'Thẻ tín dụng / Thẻ ghi nợ nội địa',
                          desc: 'Hỗ trợ Visa, Mastercard, Napas với hóa đơn điện tử VAT xuất theo yêu cầu.',
                          Icon: CreditCard,
                        },
                      ]
                    ).map(({ id, title, desc, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setPaymentMethod(id)}
                        className={`w-full p-4 border text-left flex items-start gap-3.5 transition-colors cursor-pointer ${
                          paymentMethod === id
                            ? 'border-[#141413] bg-[#F4F4F1]'
                            : 'border-[#DCDCD6] bg-white hover:border-[#8A8A82]'
                        }`}
                      >
                        <Icon className="w-5 h-5 text-[#141413] shrink-0 mt-0.5" />
                        <div>
                          <p className="text-sm font-semibold text-[#141413]">{title}</p>
                          <p className="mt-1 text-xs text-[#5A5A54] leading-relaxed">{desc}</p>
                        </div>
                      </button>
                    ))}
                  </div>

                  {paymentMethod === 'BANK_TRANSFER' && (
                    <div className="p-4 border border-[#1B43D6]/40 bg-[#F9F9F7] flex flex-wrap sm:flex-nowrap items-center gap-4 text-xs">
                      <DeterministicQrSvg
                        seed={`TCB|190388682026|${totalAmount}|${pendingOrderCode}`}
                      />
                      <div className="space-y-1.5 flex-1">
                        <p className="font-semibold text-[#141413]">
                          VietQR — Techcombank · HIEN STUDIO ATELIER
                        </p>
                        <div className="flex flex-wrap items-center gap-2 font-mono-tabular text-[#3A3A35]">
                          <span>STK: 1903 8868 2026</span>
                          <button
                            type="button"
                            onClick={() => copyText('stk2', '190388682026')}
                            className="px-2 py-0.5 bg-white border border-[#DCDCD6] text-[11px] cursor-pointer"
                          >
                            {copiedField === 'stk2' ? 'Đã chép' : 'Chép'}
                          </button>
                        </div>
                        <p className="font-mono-tabular text-[#1B43D6]">
                          Số tiền: {formatVnd(totalAmount)} · Nội dung: {transferMemo}
                        </p>
                      </div>
                    </div>
                  )}

                  {errorMsg && <p className="text-xs text-red-700">{errorMsg}</p>}

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleConfirmOrder}
                    className="w-full h-12 bg-[#1B43D6] text-white text-sm font-medium hover:bg-[#141413] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {submitting
                      ? 'Đang xử lý đơn hàng...'
                      : `Xác nhận đặt hàng · ${formatVnd(totalAmount)}`}
                  </button>
                </div>
              )}
            </div>

            {/* Right Order Summary */}
            <div className="lg:col-span-5 p-6 sm:p-8 bg-[#F4F4F1] space-y-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5A5A54]">
                Tóm tắt đơn hàng ({lineItems.reduce((s, i) => s + i.quantity, 0)} sản phẩm)
              </h3>
              <div className="divide-y divide-[#DCDCD6] max-h-72 overflow-y-auto">
                {lineItems.map((item, idx) => (
                  <div
                    key={`${item.productId}-${item.variantId}-${idx}`}
                    className="py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[#141413] truncate">{item.name}</p>
                      <p className="text-[#5A5A54]">
                        {item.variantLabel} × {item.quantity}
                      </p>
                      {item.customSpec && (
                        <p className="text-[11px] text-[#1B43D6] truncate">{item.customSpec}</p>
                      )}
                    </div>
                    <span className="font-mono-tabular text-[#141413] shrink-0">
                      {formatVnd(item.unitPrice * item.quantity)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-4 border-t border-[#DCDCD6] space-y-2 text-sm">
                <div className="flex justify-between text-[#5A5A54]">
                  <span>Tạm tính</span>
                  <span className="font-mono-tabular">{formatVnd(subtotal)}</span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between text-[#1B43D6]">
                    <span>Giảm giá ({voucherEval.code})</span>
                    <span className="font-mono-tabular">-{formatVnd(discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-[#5A5A54]">
                  <span>Phí vận chuyển</span>
                  <span className="font-mono-tabular">
                    {shippingFee === 0 ? 'Miễn phí' : formatVnd(shippingFee)}
                  </span>
                </div>
                <div className="pt-2 border-t border-[#DCDCD6] flex justify-between font-semibold text-[#141413]">
                  <span>Tổng cộng</span>
                  <span className="font-mono-tabular text-lg">{formatVnd(totalAmount)}</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
