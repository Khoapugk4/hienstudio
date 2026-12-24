import {
  AlertCircle,
  Landmark,
  Minus,
  Plus,
  Save,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  evaluateVoucher,
  FREE_SHIPPING_THRESHOLD,
  formatVnd,
} from '../lib/format';
import {
  buildVietQrPayload,
  createQrMatrix,
  USER_RECEIVING_INFO,
} from '../lib/vietqr';
import type {
  OrderLineItem,
  OrderRecord,
  PaymentMethod,
  Product,
  VatInvoiceInfo,
  VoucherRecord,
} from '../types/store';

interface GhnProvince {
  ProvinceID: number;
  ProvinceName: string;
}

interface GhnDistrict {
  DistrictID: number;
  DistrictName: string;
}

interface GhnWard {
  WardCode: string;
  WardName: string;
}

export interface EditPendingOrderPayload {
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
}

interface EditOrderModalProps {
  open: boolean;
  order: OrderRecord | null;
  products: Product[];
  vouchers: VoucherRecord[];
  onClose: () => void;
  onSave: (orderId: string, payload: EditPendingOrderPayload) => Promise<void>;
}

function MiniVietQrPreview({ amount, purpose }: { amount: number; purpose: string }) {
  const { payload, matrix } = useMemo(() => {
    const built = buildVietQrPayload(amount, purpose);
    return { payload: built, matrix: createQrMatrix(built) };
  }, [amount, purpose]);

  const quietZone = 3;
  const viewBoxSize = matrix.size + quietZone * 2;

  return (
    <div
      className="bg-white border border-[#DCDCD6] p-3 flex flex-col items-center shrink-0"
      title={payload}
    >
      <span className="text-[10px] font-bold tracking-wider text-[#1B43D6] mb-1.5">
        VIETQR · VietinBank
      </span>
      <svg
        viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
        className="w-[152px] h-[152px] bg-white"
        aria-label={`Mã VietQR ${USER_RECEIVING_INFO.accountNumber}`}
        shapeRendering="crispEdges"
      >
        <rect x={0} y={0} width={viewBoxSize} height={viewBoxSize} fill="#FFFFFF" />
        {matrix.rows.map((row, r) =>
          row.map((on, c) =>
            on ? (
              <rect
                key={`${r}-${c}`}
                x={c + quietZone}
                y={r + quietZone}
                width={1}
                height={1}
                fill="#141413"
              />
            ) : null,
          ),
        )}
      </svg>
    </div>
  );
}

export function EditOrderModal({
  open,
  order,
  products,
  vouchers,
  onClose,
  onSave,
}: EditOrderModalProps) {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [city, setCity] = useState('');
  const [districtName, setDistrictName] = useState('');
  const [wardName, setWardName] = useState('');
  const [note, setNote] = useState('');

  // GHN Location State
  const [ghnMasterAvailable, setGhnMasterAvailable] = useState(false);
  const [provinces, setProvinces] = useState<GhnProvince[]>([]);
  const [districts, setDistricts] = useState<GhnDistrict[]>([]);
  const [wards, setWards] = useState<GhnWard[]>([]);
  const [selectedProvinceId, setSelectedProvinceId] = useState<number>(0);
  const [selectedDistrictId, setSelectedDistrictId] = useState<number>(0);
  const [selectedWardCode, setSelectedWardCode] = useState<string>('');
  const [loadingDistricts, setLoadingDistricts] = useState(false);
  const [loadingWards, setLoadingWards] = useState(false);

  // Line Items & Add Product Picker
  const [lineItems, setLineItems] = useState<OrderLineItem[]>([]);
  const [addProductId, setAddProductId] = useState('');
  const [addVariantId, setAddVariantId] = useState('');

  // Voucher, Payment, VAT
  const [voucherInput, setVoucherInput] = useState('');
  const [appliedVoucher, setAppliedVoucher] = useState('');
  const [voucherFeedback, setVoucherFeedback] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('BANK_TRANSFER');

  const [needVat, setNeedVat] = useState(false);
  const [vatCompany, setVatCompany] = useState('');
  const [vatTaxId, setVatTaxId] = useState('');
  const [vatEmail, setVatEmail] = useState('');

  // Shipping Fee & Submit State
  const [liveShippingFee, setLiveShippingFee] = useState<number | null>(null);
  const [feeSource, setFeeSource] = useState<'ghn_api' | 'free_threshold' | 'studio_fallback'>(
    'studio_fallback',
  );
  const [calculatingFee, setCalculatingFee] = useState(false);
  const [hasTouchedAddressOrItems, setHasTouchedAddressOrItems] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const backdropMouseDownRef = useRef(false);

  const activeProducts = useMemo(
    () => products.filter((p) => p.active !== false && p.variants.length > 0),
    [products],
  );

  useEffect(() => {
    if (!open || !order) return;
    setCustomerName(order.customerName || '');
    setCustomerPhone(order.customerPhone || '');
    setShippingAddress(order.shippingAddress || '');
    setCity(order.city || '');
    setSelectedProvinceId(order.shippingProvinceId || 0);
    setSelectedDistrictId(order.shippingDistrictId || 0);
    setSelectedWardCode(order.shippingWardCode || '');
    setDistrictName(order.shippingDistrictName || '');
    setWardName(order.shippingWardName || '');
    setNote(order.note || '');
    setLineItems(order.items.map((item) => ({ ...item })));
    setAppliedVoucher(order.voucherCode || '');
    setVoucherInput(order.voucherCode || '');
    setVoucherFeedback(null);
    setPaymentMethod(order.paymentMethod);
    setNeedVat(Boolean(order.vatInfo));
    setVatCompany(order.vatInfo?.companyName || '');
    setVatTaxId(order.vatInfo?.taxId || '');
    setVatEmail(order.vatInfo?.email || '');
    setLiveShippingFee(order.shippingFee);
    setHasTouchedAddressOrItems(false);
    setErrorMsg(null);

    if (activeProducts.length > 0) {
      setAddProductId(activeProducts[0].id);
      setAddVariantId(activeProducts[0].variants[0]?.id || '');
    }
  }, [open, order, activeProducts]);

  // Fetch GHN Provinces
  useEffect(() => {
    if (!open || !order) return;
    let cancelled = false;
    void fetch('/api/shipping/ghn/provinces')
      .then((r) => r.json())
      .then((data: { configured?: boolean; provinces?: GhnProvince[] }) => {
        if (cancelled) return;
        setGhnMasterAvailable(Boolean(data.configured));
        const list = Array.isArray(data.provinces) ? data.provinces : [];
        setProvinces(list);

        if (!order.shippingProvinceId && order.city && list.length > 0) {
          const lower = order.city.trim().toLowerCase();
          const matched = list.find(
            (p) =>
              p.ProvinceName.toLowerCase().includes(lower) ||
              lower.includes(p.ProvinceName.toLowerCase()),
          );
          if (matched) {
            setSelectedProvinceId(matched.ProvinceID);
            setCity(matched.ProvinceName);
          }
        }
      })
      .catch(() => {
        if (!cancelled) setGhnMasterAvailable(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, order]);

  // Fetch Districts when Province changes
  useEffect(() => {
    if (!open || !selectedProvinceId || !ghnMasterAvailable) {
      setDistricts([]);
      return;
    }
    let cancelled = false;
    setLoadingDistricts(true);
    void fetch(`/api/shipping/ghn/districts?province_id=${selectedProvinceId}`)
      .then((r) => r.json())
      .then((data: { districts?: GhnDistrict[] }) => {
        if (cancelled) return;
        setDistricts(Array.isArray(data.districts) ? data.districts : []);
      })
      .catch(() => {
        if (!cancelled) setDistricts([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingDistricts(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, selectedProvinceId, ghnMasterAvailable]);

  // Fetch Wards when District changes
  useEffect(() => {
    if (!open || !selectedDistrictId || !ghnMasterAvailable) {
      setWards([]);
      return;
    }
    let cancelled = false;
    setLoadingWards(true);
    void fetch(`/api/shipping/ghn/wards?district_id=${selectedDistrictId}`)
      .then((r) => r.json())
      .then((data: { wards?: GhnWard[] }) => {
        if (cancelled) return;
        setWards(Array.isArray(data.wards) ? data.wards : []);
      })
      .catch(() => {
        if (!cancelled) setWards([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingWards(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, selectedDistrictId, ghnMasterAvailable]);

  const subtotal = useMemo(
    () => lineItems.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0),
    [lineItems],
  );
  const totalUnits = useMemo(
    () => lineItems.reduce((sum, i) => sum + i.quantity, 0),
    [lineItems],
  );

  // Recalculate shipping fee live when items or destination change
  useEffect(() => {
    if (!open || !order || subtotal <= 0 || !hasTouchedAddressOrItems) return;
    let cancelled = false;
    setCalculatingFee(true);
    void fetch('/api/shipping/ghn/fee', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provinceId: selectedProvinceId || 202,
        toDistrictId: selectedDistrictId || 0,
        toWardCode: selectedWardCode || '',
        weightGrams: Math.max(1200, totalUnits * 1500),
        insuranceValue: subtotal,
        freeShippingApplied: subtotal >= FREE_SHIPPING_THRESHOLD,
      }),
    })
      .then((r) => r.json())
      .then(
        (data: {
          fee?: number;
          source?: 'ghn_api' | 'free_threshold' | 'studio_fallback';
        }) => {
          if (cancelled) return;
          if (typeof data.fee === 'number') {
            setLiveShippingFee(data.fee);
            setFeeSource(data.source || 'studio_fallback');
          }
        },
      )
      .catch(() => {
        if (!cancelled) setLiveShippingFee(null);
      })
      .finally(() => {
        if (!cancelled) setCalculatingFee(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    open,
    order,
    hasTouchedAddressOrItems,
    subtotal,
    totalUnits,
    selectedProvinceId,
    selectedDistrictId,
    selectedWardCode,
  ]);

  // Adjust voucher usage count for the voucher already reserved by this pending order
  const effectiveVouchers = useMemo(() => {
    const origCode = order?.voucherCode?.trim().toUpperCase() || '';
    if (!origCode) return vouchers;
    return vouchers.map((v) =>
      v.code === origCode ? { ...v, usedCount: Math.max(0, v.usedCount - 1) } : v,
    );
  }, [vouchers, order?.voucherCode]);

  if (!open || !order) return null;

  const fallbackShipping =
    subtotal >= FREE_SHIPPING_THRESHOLD
      ? 0
      : selectedProvinceId === 202 || selectedProvinceId === 201
        ? 45000
        : 85000;
  const baseShipping = liveShippingFee !== null ? liveShippingFee : fallbackShipping;

  const voucherEval = appliedVoucher
    ? evaluateVoucher(appliedVoucher, subtotal, baseShipping, effectiveVouchers)
    : { valid: false, code: '', discountAmount: 0, shippingOverride: null, message: '' };
  const discountAmount = voucherEval.valid ? voucherEval.discountAmount : 0;
  const shippingFee =
    voucherEval.valid && voucherEval.shippingOverride !== null
      ? voucherEval.shippingOverride
      : baseShipping;
  const totalAmount = Math.max(0, subtotal - discountAmount + shippingFee);

  const selectedAddProduct = activeProducts.find((p) => p.id === addProductId) || activeProducts[0];
  const selectedAddVariants = selectedAddProduct?.variants || [];

  const handleChangeItemVariant = (idx: number, nextVariantId: string) => {
    const targetItem = lineItems[idx];
    const prod = products.find((p) => p.id === targetItem.productId);
    const variant = prod?.variants.find((v) => v.id === nextVariantId);
    if (!prod || !variant) return;
    setHasTouchedAddressOrItems(true);
    setLineItems((prev) =>
      prev.map((item, i) =>
        i === idx
          ? {
              ...item,
              variantId: variant.id,
              variantLabel: variant.label,
              unitPrice: prod.price + variant.priceDelta,
              image: variant.image || prod.image,
            }
          : item,
      ),
    );
  };

  const handleChangeItemQty = (idx: number, nextQty: number) => {
    const clamped = Math.max(1, Math.min(99, Math.round(nextQty) || 1));
    setHasTouchedAddressOrItems(true);
    setLineItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, quantity: clamped } : item)),
    );
  };

  const handleChangeItemSpec = (idx: number, spec: string) => {
    setLineItems((prev) =>
      prev.map((item, i) =>
        i === idx
          ? { ...item, customSpec: spec.slice(0, 140) || undefined }
          : item,
      ),
    );
  };

  const handleRemoveItem = (idx: number) => {
    if (lineItems.length <= 1) return;
    setHasTouchedAddressOrItems(true);
    setLineItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleAddProductToOrder = () => {
    if (!selectedAddProduct) return;
    const variant =
      selectedAddVariants.find((v) => v.id === addVariantId) || selectedAddVariants[0];
    if (!variant) return;

    setHasTouchedAddressOrItems(true);
    setLineItems((prev) => {
      const existingIdx = prev.findIndex(
        (i) =>
          i.productId === selectedAddProduct.id &&
          i.variantId === variant.id &&
          !i.customSpec,
      );
      if (existingIdx >= 0) {
        return prev.map((item, i) =>
          i === existingIdx
            ? { ...item, quantity: Math.min(99, item.quantity + 1) }
            : item,
        );
      }
      if (prev.length >= 30) {
        setErrorMsg('Đơn hàng tối đa 30 dòng sản phẩm.');
        return prev;
      }
      return [
        ...prev,
        {
          productId: selectedAddProduct.id,
          sku: selectedAddProduct.sku,
          name: selectedAddProduct.name,
          variantId: variant.id,
          variantLabel: variant.label,
          unitPrice: selectedAddProduct.price + variant.priceDelta,
          quantity: 1,
          image: variant.image || selectedAddProduct.image,
        },
      ];
    });
  };

  const handleApplyVoucher = (codeOverride?: string) => {
    const raw = (codeOverride ?? voucherInput).trim().toUpperCase();
    if (!raw) {
      setAppliedVoucher('');
      setVoucherFeedback(null);
      return;
    }
    const res = evaluateVoucher(raw, subtotal, baseShipping, effectiveVouchers);
    if (res.valid) {
      setAppliedVoucher(res.code);
      setVoucherInput(res.code);
      setVoucherFeedback(res.message);
    } else {
      setVoucherFeedback(res.message);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (lineItems.length === 0) {
      setErrorMsg('Đơn hàng phải có ít nhất 1 sản phẩm.');
      return;
    }
    if (customerName.trim().length < 2) {
      setErrorMsg('Họ và tên người nhận phải từ 2 ký tự trở lên.');
      return;
    }
    if (customerPhone.trim().length < 8) {
      setErrorMsg('Số điện thoại phải từ 8 ký tự trở lên.');
      return;
    }
    if (shippingAddress.trim().length < 5 || city.trim().length < 2) {
      setErrorMsg('Vui lòng nhập đầy đủ số nhà, tên đường và tỉnh/thành phố.');
      return;
    }
    if (ghnMasterAvailable && (!selectedProvinceId || !selectedDistrictId || !selectedWardCode)) {
      setErrorMsg('Vui lòng chọn đầy đủ Tỉnh/Thành phố, Quận/Huyện và Phường/Xã theo chuẩn GHN.');
      return;
    }
    if (
      needVat &&
      (vatCompany.trim().length < 2 || vatTaxId.trim().length < 8 || !vatEmail.includes('@'))
    ) {
      setErrorMsg('Vui lòng điền đầy đủ Tên công ty, Mã số thuế (>= 8 ký tự) và Email nhận hóa đơn VAT.');
      return;
    }

    const sanitizedItems: OrderLineItem[] = lineItems.map((item) => ({
      productId: item.productId,
      sku: item.sku,
      name: item.name,
      variantId: item.variantId,
      variantLabel: item.variantLabel,
      unitPrice: Math.max(0, Math.round(item.unitPrice)),
      quantity: Math.max(1, Math.min(99, Math.round(item.quantity))),
      ...(item.image ? { image: item.image } : {}),
      ...(item.customSpec?.trim() ? { customSpec: item.customSpec.trim().slice(0, 140) } : {}),
    }));

    setSaving(true);
    try {
      await onSave(order.id, {
        customerName: customerName.trim().slice(0, 100),
        customerPhone: customerPhone.trim().slice(0, 24),
        shippingAddress: shippingAddress.trim().slice(0, 260),
        city: city.trim().slice(0, 80),
        ...(selectedProvinceId > 0 ? { shippingProvinceId: selectedProvinceId } : {}),
        ...(selectedDistrictId > 0 ? { shippingDistrictId: selectedDistrictId } : {}),
        ...(selectedWardCode ? { shippingWardCode: selectedWardCode.slice(0, 32) } : {}),
        ...(districtName.trim() ? { shippingDistrictName: districtName.trim().slice(0, 80) } : {}),
        ...(wardName.trim() ? { shippingWardName: wardName.trim().slice(0, 80) } : {}),
        note: note.trim().slice(0, 300),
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
        items: sanitizedItems,
      });
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.startsWith('{')) {
        setErrorMsg(
          'Không thể lưu thay đổi đơn hàng (đơn có thể vừa được Admin xác nhận hoặc dữ liệu không hợp lệ). Vui lòng tải lại và thử lại.',
        );
      } else {
        setErrorMsg(msg || 'Không thể lưu thay đổi đơn hàng. Vui lòng thử lại.');
      }
    } finally {
      setSaving(false);
    }
  };

  const activeSuggestions = effectiveVouchers.filter((v) => v.active).slice(0, 4);

  return (
    <div
      className="fixed inset-0 z-[60] bg-[#141413]/65 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Chỉnh sửa đơn hàng ${order.orderCode}`}
      onMouseDown={(e) => {
        backdropMouseDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropMouseDownRef.current && e.target === e.currentTarget) onClose();
        backdropMouseDownRef.current = false;
      }}
    >
      <div className="mx-auto max-w-4xl my-0 sm:my-8 bg-[#F4F4F1] border-x-0 sm:border-x border-y border-[#141413] shadow-2xl">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3 sm:py-4 bg-white border-b border-[#DCDCD6] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono-tabular text-[11px] font-semibold uppercase tracking-wider text-[#1B43D6] truncate">
              ĐƠN CHỜ XÁC NHẬN · #{order.orderCode}
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#141413] truncate">
              Chỉnh sửa toàn bộ đơn hàng
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chỉnh sửa"
            className="min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center border border-[#DCDCD6] hover:border-[#141413] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-4 sm:p-8 space-y-6 sm:space-y-7 bg-white">
          <div className="p-3.5 bg-[#F4F4F1] border border-[#DCDCD6] text-xs text-[#3A3A35] flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-[#1B43D6] shrink-0 mt-0.5" />
            <span>
              Đơn hàng này chưa được Admin xác nhận. Bạn có thể chỉnh sửa mọi thông tin (sản phẩm, phiên bản, số lượng, người nhận, địa chỉ, ghi chú, mã ưu đãi, VAT và phương thức thanh toán). Sau khi Admin bấm xác nhận, đơn hàng sẽ được khóa để chuẩn bị giao.
            </span>
          </div>

          {/* 1. Line Items */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#141413]">
                1. Sản phẩm trong đơn ({totalUnits} món)
              </h3>
            </div>

            <div className="border border-[#DCDCD6] divide-y divide-[#ECECE7] bg-[#F9F9F7]">
              {lineItems.map((item, idx) => {
                const catalogProd = products.find((p) => p.id === item.productId);
                const variants = catalogProd?.variants || [];
                return (
                  <div
                    key={`${item.productId}-${item.variantId}-${idx}`}
                    className="p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#141413]">{item.name}</p>
                        <p className="font-mono-tabular text-[11px] text-[#5A5A54]">
                          {item.sku} · Đơn giá: {formatVnd(item.unitPrice)}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono-tabular text-sm font-semibold text-[#141413]">
                          {formatVnd(item.unitPrice * item.quantity)}
                        </span>
                        <button
                          type="button"
                          disabled={lineItems.length <= 1}
                          onClick={() => handleRemoveItem(idx)}
                          title={
                            lineItems.length <= 1
                              ? 'Đơn hàng phải có ít nhất 1 sản phẩm'
                              : 'Xóa sản phẩm khỏi đơn'
                          }
                          className="h-8 w-8 flex items-center justify-center border border-[#DCDCD6] bg-white text-[#5A5A54] hover:text-red-700 hover:border-red-700 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
                      <div className="sm:col-span-5">
                        <label className="block text-[11px] text-[#5A5A54] mb-1">
                          Phiên bản / Màu sắc
                        </label>
                        {variants.length > 0 ? (
                          <select
                            value={item.variantId}
                            onChange={(e) => handleChangeItemVariant(idx, e.target.value)}
                            className="w-full h-9 px-2.5 bg-white border border-[#DCDCD6] text-xs focus:outline-none focus:border-[#141413]"
                          >
                            {variants.map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.label} ({formatVnd((catalogProd?.price || 0) + v.priceDelta)})
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            disabled
                            value={item.variantLabel}
                            className="w-full h-9 px-2.5 bg-[#ECECE7] border border-[#DCDCD6] text-xs"
                          />
                        )}
                      </div>

                      <div className="sm:col-span-3">
                        <label className="block text-[11px] text-[#5A5A54] mb-1">
                          Số lượng
                        </label>
                        <div className="flex items-center h-9 border border-[#DCDCD6] bg-white">
                          <button
                            type="button"
                            onClick={() => handleChangeItemQty(idx, item.quantity - 1)}
                            disabled={item.quantity <= 1}
                            className="w-8 h-full flex items-center justify-center hover:bg-[#F4F4F1] cursor-pointer disabled:opacity-35"
                            aria-label="Giảm số lượng"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <input
                            type="number"
                            min={1}
                            max={99}
                            value={item.quantity}
                            onChange={(e) =>
                              handleChangeItemQty(idx, Number(e.target.value) || 1)
                            }
                            className="w-full h-full text-center font-mono-tabular text-xs focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleChangeItemQty(idx, item.quantity + 1)}
                            disabled={item.quantity >= 99}
                            className="w-8 h-full flex items-center justify-center hover:bg-[#F4F4F1] cursor-pointer disabled:opacity-35"
                            aria-label="Tăng số lượng"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      <div className="sm:col-span-4">
                        <label className="block text-[11px] text-[#5A5A54] mb-1">
                          Yêu cầu riêng / Chỉnh kích thước
                        </label>
                        <input
                          type="text"
                          maxLength={140}
                          value={item.customSpec || ''}
                          onChange={(e) => handleChangeItemSpec(idx, e.target.value)}
                          placeholder="Không bắt buộc..."
                          className="w-full h-9 px-2.5 bg-white border border-[#DCDCD6] text-xs focus:outline-none focus:border-[#141413]"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Add another product */}
            {activeProducts.length > 0 && (
              <div className="p-3.5 bg-[#F4F4F1] border border-[#DCDCD6] grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end text-xs">
                <div className="sm:col-span-5">
                  <label className="block text-[11px] font-medium text-[#5A5A54] mb-1">
                    Thêm sản phẩm vào đơn
                  </label>
                  <select
                    value={selectedAddProduct?.id || ''}
                    onChange={(e) => {
                      const pid = e.target.value;
                      setAddProductId(pid);
                      const nextProd = activeProducts.find((p) => p.id === pid);
                      setAddVariantId(nextProd?.variants[0]?.id || '');
                    }}
                    className="w-full h-9 px-2.5 bg-white border border-[#DCDCD6] text-xs"
                  >
                    {activeProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {formatVnd(p.price)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-[11px] font-medium text-[#5A5A54] mb-1">
                    Phiên bản
                  </label>
                  <select
                    value={addVariantId}
                    onChange={(e) => setAddVariantId(e.target.value)}
                    className="w-full h-9 px-2.5 bg-white border border-[#DCDCD6] text-xs"
                  >
                    {selectedAddVariants.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label} (Còn {v.stock})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="button"
                    onClick={handleAddProductToOrder}
                    className="w-full h-9 px-3 bg-[#141413] text-white font-medium hover:bg-[#1B43D6] transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Thêm vào đơn</span>
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* 2. Recipient & Address */}
          <section className="space-y-3 pt-4 border-t border-[#DCDCD6]">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#141413]">
                2. Người nhận &amp; Địa chỉ giao hàng
              </h3>
              <span className="text-[11px] font-mono-tabular text-[#5A5A54]">
                {ghnMasterAvailable ? 'Chuẩn địa giới GHN' : 'Giao hàng toàn quốc'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-[#3A3A35] mb-1">
                  Họ và tên người nhận *
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full h-10 px-3 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#3A3A35] mb-1">
                  Số điện thoại *
                </label>
                <input
                  type="tel"
                  required
                  maxLength={24}
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full h-10 px-3 border border-[#DCDCD6] text-sm font-mono-tabular focus:outline-none focus:border-[#141413]"
                />
              </div>
            </div>

            {ghnMasterAvailable ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#3A3A35] mb-1">
                    Tỉnh / Thành phố *
                  </label>
                  <select
                    required
                    value={selectedProvinceId || ''}
                    onChange={(e) => {
                      const id = Number(e.target.value) || 0;
                      const found = provinces.find((p) => p.ProvinceID === id);
                      setHasTouchedAddressOrItems(true);
                      setSelectedProvinceId(id);
                      setCity(found?.ProvinceName || '');
                      setSelectedDistrictId(0);
                      setDistrictName('');
                      setSelectedWardCode('');
                      setWardName('');
                    }}
                    className="w-full h-10 px-2.5 bg-white border border-[#DCDCD6] text-xs focus:outline-none focus:border-[#141413]"
                  >
                    <option value="">Chọn Tỉnh/Thành</option>
                    {provinces.map((p) => (
                      <option key={p.ProvinceID} value={p.ProvinceID}>
                        {p.ProvinceName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#3A3A35] mb-1">
                    Quận / Huyện *
                  </label>
                  <select
                    required
                    disabled={!selectedProvinceId || loadingDistricts}
                    value={selectedDistrictId || ''}
                    onChange={(e) => {
                      const id = Number(e.target.value) || 0;
                      const found = districts.find((d) => d.DistrictID === id);
                      setHasTouchedAddressOrItems(true);
                      setSelectedDistrictId(id);
                      setDistrictName(found?.DistrictName || '');
                      setSelectedWardCode('');
                      setWardName('');
                    }}
                    className="w-full h-10 px-2.5 bg-white border border-[#DCDCD6] text-xs focus:outline-none focus:border-[#141413] disabled:bg-[#F4F4F1]"
                  >
                    <option value="">
                      {loadingDistricts ? 'Đang tải...' : 'Chọn Quận/Huyện'}
                    </option>
                    {districts.map((d) => (
                      <option key={d.DistrictID} value={d.DistrictID}>
                        {d.DistrictName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#3A3A35] mb-1">
                    Phường / Xã *
                  </label>
                  <select
                    required
                    disabled={!selectedDistrictId || loadingWards}
                    value={selectedWardCode}
                    onChange={(e) => {
                      const code = e.target.value;
                      const found = wards.find((w) => w.WardCode === code);
                      setHasTouchedAddressOrItems(true);
                      setSelectedWardCode(code);
                      setWardName(found?.WardName || '');
                    }}
                    className="w-full h-10 px-2.5 bg-white border border-[#DCDCD6] text-xs focus:outline-none focus:border-[#141413] disabled:bg-[#F4F4F1]"
                  >
                    <option value="">
                      {loadingWards ? 'Đang tải...' : 'Chọn Phường/Xã'}
                    </option>
                    {wards.map((w) => (
                      <option key={w.WardCode} value={w.WardCode}>
                        {w.WardName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#3A3A35] mb-1">
                    Tỉnh / Thành phố *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={city}
                    onChange={(e) => {
                      setHasTouchedAddressOrItems(true);
                      setCity(e.target.value);
                    }}
                    className="w-full h-10 px-3 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3A3A35] mb-1">
                    Quận / Huyện
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={districtName}
                    onChange={(e) => setDistrictName(e.target.value)}
                    className="w-full h-10 px-3 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3A3A35] mb-1">
                    Phường / Xã
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={wardName}
                    onChange={(e) => setWardName(e.target.value)}
                    className="w-full h-10 px-3 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#3A3A35] mb-1">
                Số nhà, tên đường chi tiết *
              </label>
              <input
                type="text"
                required
                maxLength={260}
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                className="w-full h-10 px-3 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#3A3A35] mb-1">
                Ghi chú giao hàng
              </label>
              <input
                type="text"
                maxLength={300}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="VD: Giao giờ hành chính, gọi trước 15 phút..."
                className="w-full h-10 px-3 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
              />
            </div>
          </section>

          {/* 3. Voucher & VAT */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-4 border-t border-[#DCDCD6]">
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#141413] flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-[#1B43D6]" />
                <span>3. Mã ưu đãi (Voucher)</span>
              </h3>
              <div className="flex flex-wrap sm:flex-nowrap gap-2">
                <input
                  type="text"
                  maxLength={32}
                  value={voucherInput}
                  onChange={(e) => setVoucherInput(e.target.value.toUpperCase())}
                  placeholder="Nhập mã ưu đãi..."
                  className="flex-1 min-w-[160px] h-10 px-3 border border-[#DCDCD6] text-xs font-mono-tabular uppercase focus:outline-none focus:border-[#141413]"
                />
                <button
                  type="button"
                  onClick={() => handleApplyVoucher()}
                  className="h-10 px-3.5 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] cursor-pointer whitespace-nowrap shrink-0"
                >
                  Áp dụng
                </button>
                {appliedVoucher && (
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedVoucher('');
                      setVoucherInput('');
                      setVoucherFeedback('Đã gỡ mã ưu đãi.');
                    }}
                    className="h-10 px-3 border border-[#DCDCD6] text-xs text-[#5A5A54] hover:text-red-700 cursor-pointer"
                  >
                    Gỡ
                  </button>
                )}
              </div>
              {voucherFeedback && (
                <p
                  className={`text-[11px] ${
                    voucherEval.valid ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {voucherFeedback}
                </p>
              )}
              {activeSuggestions.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {activeSuggestions.map((v) => (
                    <button
                      key={v.code}
                      type="button"
                      onClick={() => handleApplyVoucher(v.code)}
                      className={`px-2 py-1 border text-[11px] font-mono-tabular cursor-pointer transition-colors ${
                        appliedVoucher === v.code
                          ? 'border-[#1B43D6] bg-[#1B43D6]/10 text-[#1B43D6] font-semibold'
                          : 'border-[#DCDCD6] bg-[#F9F9F7] text-[#3A3A35] hover:border-[#141413]'
                      }`}
                    >
                      {v.code}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#141413]">
                4. Hóa đơn điện tử (VAT)
              </h3>
              <label className="flex items-center gap-2 text-xs text-[#141413] font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={needVat}
                  onChange={(e) => setNeedVat(e.target.checked)}
                  className="accent-[#1B43D6]"
                />
                <span>Xuất hóa đơn công ty (VAT)</span>
              </label>

              {needVat && (
                <div className="p-3 bg-[#F9F9F7] border border-[#DCDCD6] space-y-2">
                  <input
                    type="text"
                    required={needVat}
                    maxLength={120}
                    value={vatCompany}
                    onChange={(e) => setVatCompany(e.target.value)}
                    placeholder="Tên công ty *"
                    className="w-full h-9 px-2.5 bg-white border border-[#DCDCD6] text-xs"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      required={needVat}
                      maxLength={32}
                      value={vatTaxId}
                      onChange={(e) => setVatTaxId(e.target.value)}
                      placeholder="Mã số thuế *"
                      className="w-full h-9 px-2.5 bg-white border border-[#DCDCD6] text-xs font-mono-tabular"
                    />
                    <input
                      type="email"
                      required={needVat}
                      maxLength={120}
                      value={vatEmail}
                      onChange={(e) => setVatEmail(e.target.value)}
                      placeholder="Email nhận hóa đơn *"
                      className="w-full h-9 px-2.5 bg-white border border-[#DCDCD6] text-xs"
                    />
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* 4. Payment Method & Total Summary */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-4 border-t border-[#DCDCD6]">
            <div className="lg:col-span-7 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#141413]">
                5. Phương thức thanh toán
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('BANK_TRANSFER')}
                  className={`p-3 border text-left flex items-start gap-2.5 cursor-pointer transition-colors ${
                    paymentMethod === 'BANK_TRANSFER'
                      ? 'border-[#141413] bg-[#F4F4F1]'
                      : 'border-[#DCDCD6] bg-white hover:border-[#8A8A82]'
                  }`}
                >
                  <Landmark className="w-4 h-4 text-[#141413] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-[#141413]">VietinBank VietQR</p>
                    <p className="text-[11px] text-[#5A5A54]">Quét QR chuyển khoản tự động</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('COD')}
                  className={`p-3 border text-left flex items-start gap-2.5 cursor-pointer transition-colors ${
                    paymentMethod === 'COD'
                      ? 'border-[#141413] bg-[#F4F4F1]'
                      : 'border-[#DCDCD6] bg-white hover:border-[#8A8A82]'
                  }`}
                >
                  <Truck className="w-4 h-4 text-[#141413] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-[#141413]">Thu hộ COD</p>
                    <p className="text-[11px] text-[#5A5A54]">Thanh toán khi nhận hàng</p>
                  </div>
                </button>
              </div>

              {paymentMethod === 'BANK_TRANSFER' && (
                <div className="p-3.5 bg-[#F9F9F7] border border-[#1B43D6]/35 flex flex-col sm:flex-row items-center gap-4 text-xs">
                  <MiniVietQrPreview amount={totalAmount} purpose={`SEVQR ${order.orderCode}`} />
                  <div className="space-y-1.5 min-w-0 text-center sm:text-left break-words">
                    <p className="font-semibold text-[#141413]">
                      Mã VietQR tự động cập nhật theo tổng mới
                    </p>
                    <p className="text-[#5A5A54]">
                      VietinBank · {USER_RECEIVING_INFO.accountHolder} ·{' '}
                      <strong className="font-mono-tabular text-[#141413]">
                        {USER_RECEIVING_INFO.accountNumber}
                      </strong>
                    </p>
                    <p className="font-mono-tabular text-[#1B43D6] font-semibold">
                      {formatVnd(totalAmount)} · SEVQR {order.orderCode}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 p-4 bg-[#F4F4F1] border border-[#DCDCD6] space-y-2 text-xs flex flex-col justify-between">
              <div className="space-y-2">
                <p className="font-semibold uppercase tracking-wider text-[#5A5A54]">
                  Tổng kết sau chỉnh sửa
                </p>
                <div className="flex justify-between text-[#5A5A54]">
                  <span>Tạm tính ({totalUnits} món)</span>
                  <span className="font-mono-tabular">{formatVnd(subtotal)}</span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between text-[#1B43D6]">
                    <span>Giảm giá ({voucherEval.code})</span>
                    <span className="font-mono-tabular">-{formatVnd(discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-[#5A5A54]">
                  <span>
                    Phí vận chuyển{feeSource === 'ghn_api' ? ' (GHN)' : ''}
                  </span>
                  <span className="font-mono-tabular">
                    {calculatingFee
                      ? 'Đang tính...'
                      : shippingFee === 0
                        ? 'Miễn phí'
                        : formatVnd(shippingFee)}
                  </span>
                </div>
                <div className="pt-2 border-t border-[#DCDCD6] flex justify-between text-sm font-semibold text-[#141413]">
                  <span>Tổng thanh toán mới</span>
                  <span className="font-mono-tabular text-[#1B43D6]">
                    {formatVnd(totalAmount)}
                  </span>
                </div>
                {totalAmount !== order.totalAmount && (
                  <p className="text-[11px] text-[#5A5A54] font-mono-tabular">
                    Tổng trước đó: {formatVnd(order.totalAmount)}
                  </p>
                )}
              </div>

              <div className="pt-3 space-y-2">
                {errorMsg && <p className="text-xs text-red-700">{errorMsg}</p>}
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full h-11 bg-[#1B43D6] text-white text-xs font-medium hover:bg-[#141413] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Đang lưu thay đổi...' : 'Lưu thay đổi đơn hàng'}</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full h-9 border border-[#DCDCD6] bg-white text-xs text-[#5A5A54] hover:text-[#141413] cursor-pointer"
                >
                  Hủy bỏ
                </button>
              </div>
            </div>
          </section>
        </form>
      </div>
    </div>
  );
}
