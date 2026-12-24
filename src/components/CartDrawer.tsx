import { Minus, Plus, Trash2, X } from 'lucide-react';
import { useRef, useState } from 'react';
import {
  evaluateVoucher,
  FREE_SHIPPING_THRESHOLD,
  formatVnd,
} from '../lib/format';
import type { CartEntry, Product, VoucherRecord } from '../types/store';
import { ProductVisual } from './ProductVisual';

interface CartDrawerProps {
  open: boolean;
  products: Product[];
  items: CartEntry[];
  vouchers: VoucherRecord[];
  appliedVoucher: string;
  shippingZone: 'urban' | 'province';
  onClose: () => void;
  onUpdateQty: (entryId: string, qty: number) => void;
  onRemoveItem: (entryId: string) => void;
  onQuickAddCompanion: (product: Product, variantId: string) => void;
  onApplyVoucher: (code: string) => void;
  onChangeShippingZone: (zone: 'urban' | 'province') => void;
  onProceedCheckout: () => void;
}

export function CartDrawer({
  open,
  products,
  items,
  vouchers,
  appliedVoucher,
  shippingZone,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onQuickAddCompanion,
  onApplyVoucher,
  onChangeShippingZone,
  onProceedCheckout,
}: CartDrawerProps) {
  const [voucherInput, setVoucherInput] = useState(appliedVoucher);
  const [voucherNotice, setVoucherNotice] = useState<string | null>(null);
  const backdropMouseDownRef = useRef(false);

  if (!open) return null;

  const resolvedItems = items
    .map((entry) => {
      const product = products.find((p) => p.id === entry.productId);
      if (!product) return null;
      const variant =
        product.variants.find((v) => v.id === entry.variantId) ?? product.variants[0];
      const unitPrice = product.price + variant.priceDelta;
      return { entry, product, variant, unitPrice };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const inCartProductIds = new Set(resolvedItems.map((r) => r.product.id));
  const companions = products
    .filter((p) => !inCartProductIds.has(p.id) && (p.variants[0]?.stock ?? 0) > 0)
    .slice(0, 2);

  const subtotal = resolvedItems.reduce(
    (sum, item) => sum + item.unitPrice * item.entry.quantity,
    0,
  );
  const baseShipping =
    subtotal === 0
      ? 0
      : subtotal >= FREE_SHIPPING_THRESHOLD
        ? 0
        : shippingZone === 'urban'
          ? 45000
          : 85000;

  const voucherEval = appliedVoucher
    ? evaluateVoucher(appliedVoucher, subtotal, baseShipping, vouchers)
    : { valid: false, code: '', discountAmount: 0, shippingOverride: null, message: '' };

  const discountAmount = voucherEval.valid ? voucherEval.discountAmount : 0;
  const shippingFee =
    voucherEval.valid && voucherEval.shippingOverride !== null
      ? voucherEval.shippingOverride
      : baseShipping;
  const totalAmount = Math.max(0, subtotal - discountAmount + shippingFee);

  const progressPct = Math.min(100, Math.round((subtotal / FREE_SHIPPING_THRESHOLD) * 100));
  const remainingForFreeShip = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);

  const activeSuggestions = vouchers.filter((v) => v.active).slice(0, 3);

  const handleApplyVoucher = (codeToTry: string) => {
    const res = evaluateVoucher(codeToTry, subtotal, baseShipping, vouchers);
    if (res.valid) {
      onApplyVoucher(res.code);
      setVoucherInput(res.code);
      setVoucherNotice(res.message);
    } else {
      setVoucherNotice(res.message);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#141413]/50 backdrop-blur-xs flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Giỏ hàng"
      onMouseDown={(e) => {
        backdropMouseDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropMouseDownRef.current && e.target === e.currentTarget) onClose();
        backdropMouseDownRef.current = false;
      }}
    >
      <div className="w-full max-w-lg bg-[#F4F4F1] h-[100dvh] flex flex-col border-l border-[#DCDCD6] shadow-2xl">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-white border-b border-[#DCDCD6] flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#141413]">
              Giỏ hàng ({resolvedItems.reduce((s, i) => s + i.entry.quantity, 0)})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng giỏ hàng"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center border border-[#DCDCD6] hover:border-[#141413] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Free Shipping Bar */}
        <div className="px-4 sm:px-6 py-3 bg-[#ECECE7] border-b border-[#DCDCD6]">
          <div className="flex items-center justify-between text-xs text-[#3A3A35]">
            <span>
              {remainingForFreeShip === 0
                ? 'Đơn hàng đủ điều kiện miễn phí vận chuyển toàn quốc'
                : `Mua thêm ${formatVnd(remainingForFreeShip)} để được miễn phí vận chuyển`}
            </span>
            <span className="font-mono-tabular">{progressPct}%</span>
          </div>
          <div className="mt-2 h-1.5 bg-[#D8D8D0] overflow-hidden">
            <div
              className="h-full bg-[#1B43D6] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Cart Items List + Companion Pairing */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
          {resolvedItems.length === 0 ? (
            <div className="py-16 text-center space-y-4">
              <p className="font-display text-2xl text-[#141413]">Giỏ hàng đang trống</p>
              <p className="text-sm text-[#5A5A54]">
                Khám phá bộ sưu tập đèn kiến trúc, gốm nung và nội thất gỗ thủ công của HIÊN STUDIO.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] transition-colors cursor-pointer"
              >
                Tiếp tục xem sản phẩm
              </button>
            </div>
          ) : (
            <>
              <div className="divide-y divide-[#DCDCD6]">
                {resolvedItems.map(({ entry, product, variant, unitPrice }) => (
                  <div key={entry.id} className="py-4 first:pt-0 flex gap-4">
                    <div className="w-20 sm:w-24 shrink-0 border border-[#DCDCD6] bg-white">
                      <ProductVisual
                        product={product}
                        activeVariant={variant}
                        aspectClass="aspect-square"
                      />
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold text-[#141413] leading-snug">
                            {product.name}
                          </h3>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(entry.id)}
                            aria-label={`Xóa ${product.name}`}
                            className="p-1 text-[#6B6B64] hover:text-[#141413] cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <p className="mt-0.5 text-xs text-[#5A5A54]">
                          {variant.label} · {product.sku}
                        </p>
                        {entry.customSpec && (
                          <p className="mt-0.5 text-[11px] text-[#1B43D6]">
                            Tùy chỉnh: {entry.customSpec}
                          </p>
                        )}
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
                        <div className="flex items-center border border-[#DCDCD6] bg-white h-9">
                          <button
                            type="button"
                            aria-label="Giảm"
                            onClick={() => onUpdateQty(entry.id, entry.quantity - 1)}
                            className="w-8 h-full flex items-center justify-center hover:bg-[#EAEAE5] cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-8 text-center font-mono-tabular text-xs font-medium">
                            {entry.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label="Tăng"
                            onClick={() => onUpdateQty(entry.id, entry.quantity + 1)}
                            className="w-8 h-full flex items-center justify-center hover:bg-[#EAEAE5] cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <span className="font-mono-tabular text-sm font-medium text-[#141413]">
                          {formatVnd(unitPrice * entry.quantity)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {companions.length > 0 && (
                <div className="pt-4 border-t border-[#DCDCD6] space-y-2.5">
                  <p className="text-[11px] font-semibold text-[#5A5A54]">
                    Gợi ý phối thêm cho bàn trà &amp; phòng khách
                  </p>
                  <div className="space-y-2">
                    {companions.map((comp) => (
                      <div
                        key={comp.id}
                        className="p-2.5 bg-white border border-[#DCDCD6] flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-[#141413] truncate">{comp.name}</p>
                          <p className="font-mono-tabular text-[#5A5A54]">
                            {formatVnd(comp.price)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onQuickAddCompanion(comp, comp.variants[0].id)
                          }
                          className="h-8 px-3 border border-[#141413] text-[11px] font-medium hover:bg-[#141413] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                        >
                          + Thêm
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Summary & Voucher Footer */}
        {resolvedItems.length > 0 && (
          <div className="p-4 sm:p-6 bg-white border-t border-[#DCDCD6] space-y-4">
            {/* Shipping Zone Estimator */}
            <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 text-xs">
              <span className="text-[#5A5A54]">Khu vực giao hàng</span>
              <div className="flex border border-[#DCDCD6]">
                <button
                  type="button"
                  onClick={() => onChangeShippingZone('urban')}
                  className={`px-2.5 py-1.5 cursor-pointer ${
                    shippingZone === 'urban'
                      ? 'bg-[#141413] text-white'
                      : 'bg-white text-[#5A5A54]'
                  }`}
                >
                  HN / TP.HCM
                </button>
                <button
                  type="button"
                  onClick={() => onChangeShippingZone('province')}
                  className={`px-2.5 py-1.5 cursor-pointer ${
                    shippingZone === 'province'
                      ? 'bg-[#141413] text-white'
                      : 'bg-white text-[#5A5A54]'
                  }`}
                >
                  Tỉnh khác
                </button>
              </div>
            </div>

            {/* Voucher Input */}
            <div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={voucherInput}
                  onChange={(e) => setVoucherInput(e.target.value)}
                  placeholder="Nhập mã ưu đãi..."
                  className="flex-1 h-10 px-3 bg-[#F4F4F1] border border-[#DCDCD6] text-xs font-mono-tabular uppercase focus:outline-none focus:border-[#141413]"
                />
                <button
                  type="button"
                  onClick={() => handleApplyVoucher(voucherInput)}
                  className="h-10 px-4 border border-[#141413] text-xs font-medium text-[#141413] hover:bg-[#141413] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  Áp dụng
                </button>
              </div>
              {activeSuggestions.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-[#5A5A54]">
                  <span>Mã hiện hành:</span>
                  {activeSuggestions.map((v) => (
                    <button
                      key={v.code}
                      type="button"
                      onClick={() => handleApplyVoucher(v.code)}
                      className="font-mono-tabular underline underline-offset-2 hover:text-[#1B43D6] cursor-pointer"
                    >
                      {v.code}
                    </button>
                  ))}
                  {appliedVoucher && (
                    <button
                      type="button"
                      onClick={() => {
                        onApplyVoucher('');
                        setVoucherInput('');
                        setVoucherNotice(null);
                      }}
                      className="ml-auto text-[#5A5A54] hover:text-[#141413] cursor-pointer"
                    >
                      Gỡ mã
                    </button>
                  )}
                </div>
              )}
              {voucherNotice && (
                <p className="mt-1.5 text-xs text-[#1B43D6]">{voucherNotice}</p>
              )}
            </div>

            {/* Totals */}
            <div className="space-y-1.5 pt-2 border-t border-[#ECECE7] text-sm">
              <div className="flex justify-between text-[#5A5A54]">
                <span>Tạm tính</span>
                <span className="font-mono-tabular">{formatVnd(subtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-[#1B43D6]">
                  <span>Ưu đãi ({voucherEval.code})</span>
                  <span className="font-mono-tabular">-{formatVnd(discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#5A5A54]">
                <span>Phí vận chuyển</span>
                <span className="font-mono-tabular">
                  {shippingFee === 0 ? 'Miễn phí' : formatVnd(shippingFee)}
                </span>
              </div>
              <div className="flex justify-between text-base font-semibold text-[#141413] pt-2 border-t border-[#DCDCD6]">
                <span>Tổng thanh toán</span>
                <span className="font-mono-tabular text-lg">{formatVnd(totalAmount)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onProceedCheckout}
              className="w-full h-12 bg-[#141413] text-white text-sm font-medium hover:bg-[#1B43D6] transition-colors cursor-pointer"
            >
              Tiến hành đặt hàng
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
