import {
  CheckCircle2,
  Copy,
  Landmark,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  evaluateVoucher,
  FREE_SHIPPING_THRESHOLD,
  formatDateTime,
  formatVnd,
  generateOrderCode,
} from '../lib/format';
import {
  buildVietQrPayload,
  createQrMatrix,
  USER_RECEIVING_INFO,
} from '../lib/vietqr';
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

export interface VerifiedPaymentPayload {
  paidAmount: number;
  paidAtIso: string;
  gateway: string;
  referenceCode: string;
}

interface CheckoutModalProps {
  open: boolean;
  products: Product[];
  items: CartEntry[];
  vouchers: VoucherRecord[];
  appliedVoucher: string;
  shippingZone: 'urban' | 'province';
  profile: UserProfileData | null;
  isSignedIn: boolean;
  isEmailVerified: boolean;
  onClose: () => void;
  onPlaceOrder: (payload: {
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
  }) => Promise<OrderRecord>;
  onPaymentConfirmed: (
    orderId: string,
    orderCode: string,
    payment: VerifiedPaymentPayload,
  ) => Promise<void>;
  onSignIn: () => void;
  onOpenVerifyAccount: () => void;
  onViewOrders: () => void;
}

function BankVietQrWidget({
  amount,
  purpose,
  size = 'large',
}: {
  amount: number;
  purpose: string;
  size?: 'preview' | 'large';
}) {
  const { payload, matrix } = useMemo(() => {
    const built = buildVietQrPayload(amount, purpose);
    return {
      payload: built,
      matrix: createQrMatrix(built),
    };
  }, [amount, purpose]);

  const quietZone = 3;
  const viewBoxSize = matrix.size + quietZone * 2;
  const isLarge = size === 'large';

  return (
    <div className="shrink-0 flex flex-col items-center">
      <div
        className={`bg-white border border-[#DCDCD6] flex flex-col items-center w-full ${
          isLarge ? 'max-w-[264px] sm:max-w-[288px] p-3 sm:p-4' : 'max-w-[216px] sm:max-w-[232px] p-2.5 sm:p-3'
        }`}
        title={payload}
      >
        <span className="text-[11px] font-bold tracking-wider text-[#1B43D6] mb-2">
          VIETQR · VietinBank
        </span>
        <svg
          viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
          className={`bg-white ${
            isLarge ? 'w-[200px] h-[200px] sm:w-[248px] sm:h-[248px]' : 'w-[172px] h-[172px] sm:w-[200px] sm:h-[200px]'
          }`}
          aria-label={`Mã VietQR VietinBank ${USER_RECEIVING_INFO.accountNumber}`}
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
        <div className="mt-2.5 w-full pt-2 border-t border-[#ECECE7] flex items-center justify-between text-[11px] font-mono-tabular text-[#141413]">
          <span className="text-[#5A5A54]">{USER_RECEIVING_INFO.accountHolder}</span>
          <span className="font-semibold">{USER_RECEIVING_INFO.accountNumber}</span>
        </div>
      </div>
    </div>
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
  isEmailVerified,
  onClose,
  onPlaceOrder,
  onPaymentConfirmed,
  onSignIn,
  onOpenVerifyAccount,
  onViewOrders,
}: CheckoutModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [city, setCity] = useState('');
  const [districtName, setDistrictName] = useState('');
  const [wardName, setWardName] = useState('');
  const [note, setNote] = useState('');
  const [saveAsDefault, setSaveAsDefault] = useState(true);

  // GHN Master Data State
  const [ghnMasterAvailable, setGhnMasterAvailable] = useState(false);
  const [provinces, setProvinces] = useState<GhnProvince[]>([]);
  const [districts, setDistricts] = useState<GhnDistrict[]>([]);
  const [wards, setWards] = useState<GhnWard[]>([]);
  const [selectedProvinceId, setSelectedProvinceId] = useState<number>(0);
  const [selectedDistrictId, setSelectedDistrictId] = useState<number>(0);
  const [selectedWardCode, setSelectedWardCode] = useState<string>('');
  const [loadingDistricts, setLoadingDistricts] = useState(false);
  const [loadingWards, setLoadingWards] = useState(false);

  // Live GHN Fee State
  const [liveShippingFee, setLiveShippingFee] = useState<number | null>(null);
  const [feeSource, setFeeSource] = useState<'ghn_api' | 'free_threshold' | 'studio_fallback'>(
    'studio_fallback',
  );
  const [calculatingFee, setCalculatingFee] = useState(false);

  // Optional VAT Invoice
  const [needVat, setNeedVat] = useState(false);
  const [vatCompany, setVatCompany] = useState('');
  const [vatTaxId, setVatTaxId] = useState('');
  const [vatEmail, setVatEmail] = useState('');

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('BANK_TRANSFER');
  const [pendingOrderCode, setPendingOrderCode] = useState('');
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);

  // Real-time SePay Payment Verification State
  const [checkingPayment, setCheckingPayment] = useState(false);
  const [sepayConfigured, setSepayConfigured] = useState(false);
  const [paymentCheckNotice, setPaymentCheckNotice] = useState<string | null>(null);
  const backdropMouseDownRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setErrorMsg(null);
    setConfirmedOrder(null);
    setPaymentCheckNotice(null);
    setPendingOrderCode(generateOrderCode());
    setNeedVat(false);
    setVatCompany('');
    setVatTaxId('');
    setVatEmail('');
    setSelectedProvinceId(0);
    setSelectedDistrictId(0);
    setSelectedWardCode('');
    setDistricts([]);
    setWards([]);
    setDistrictName('');
    setWardName('');
    setLiveShippingFee(null);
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

  // Fetch GHN Provinces on modal open
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void fetch('/api/shipping/ghn/provinces')
      .then((r) => r.json())
      .then((data: { configured?: boolean; provinces?: GhnProvince[] }) => {
        if (cancelled) return;
        setGhnMasterAvailable(Boolean(data.configured));
        const list = Array.isArray(data.provinces) ? data.provinces : [];
        setProvinces(list);

        const defaultCityLower = (profile?.defaultCity || '').trim().toLowerCase();
        if (defaultCityLower && list.length > 0) {
          const matched = list.find(
            (p) =>
              p.ProvinceName.toLowerCase().includes(defaultCityLower) ||
              defaultCityLower.includes(p.ProvinceName.toLowerCase()),
          );
          if (matched) {
            setSelectedProvinceId(matched.ProvinceID);
            setCity(matched.ProvinceName);
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          setGhnMasterAvailable(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, profile?.defaultCity]);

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

  const lineItems: OrderLineItem[] = useMemo(
    () =>
      items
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
        .filter((x): x is NonNullable<typeof x> => x !== null),
    [items, products],
  );

  const subtotal = useMemo(
    () => lineItems.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0),
    [lineItems],
  );
  const totalUnits = useMemo(
    () => lineItems.reduce((sum, i) => sum + i.quantity, 0),
    [lineItems],
  );

  // Calculate GHN or fallback shipping fee live
  useEffect(() => {
    if (!open || subtotal <= 0) return;
    let cancelled = false;
    setCalculatingFee(true);
    void fetch('/api/shipping/ghn/fee', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provinceId: selectedProvinceId || (shippingZone === 'urban' ? 202 : 203),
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
        if (!cancelled) {
          setLiveShippingFee(null);
        }
      })
      .finally(() => {
        if (!cancelled) setCalculatingFee(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    open,
    subtotal,
    totalUnits,
    selectedProvinceId,
    selectedDistrictId,
    selectedWardCode,
    shippingZone,
  ]);

  const checkOrderPaymentStatus = useCallback(
    async (manual = false) => {
      if (!confirmedOrder || confirmedOrder.paymentStatus === 'PAID') return;
      if (manual) {
        setCheckingPayment(true);
        setPaymentCheckNotice(null);
      }
      try {
        const res = await fetch(
          `/api/payments/${encodeURIComponent(confirmedOrder.orderCode)}/status${manual ? '?force=1' : ''}`,
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          paid?: boolean;
          sepayConfigured?: boolean;
          payment?: {
            paidAmount: number;
            paidAtIso: string;
            gateway: string;
            referenceCode: string;
          } | null;
        };
        setSepayConfigured(Boolean(data.sepayConfigured));
        if (data.paid && data.payment) {
          const verified = data.payment;
          setConfirmedOrder((prev) =>
            prev
              ? {
                  ...prev,
                  paymentStatus: 'PAID',
                  paidAmount: verified.paidAmount || prev.totalAmount,
                  paidAtIso: verified.paidAtIso,
                  paymentGateway: verified.gateway,
                  paymentReferenceCode: verified.referenceCode,
                }
              : null,
          );
          await onPaymentConfirmed(confirmedOrder.id, confirmedOrder.orderCode, {
            paidAmount: verified.paidAmount || confirmedOrder.totalAmount,
            paidAtIso: verified.paidAtIso,
            gateway: verified.gateway,
            referenceCode: verified.referenceCode,
          });
          setPaymentCheckNotice(null);
        } else if (manual) {
          setPaymentCheckNotice(
            'Chưa ghi nhận giao dịch chuyển khoản mới. Hệ thống vẫn đang tự động kiểm tra mỗi 3 giây.',
          );
        }
      } catch {
        if (manual) {
          setPaymentCheckNotice('Không thể kiểm tra lúc này, vui lòng thử lại sau vài giây.');
        }
      } finally {
        if (manual) setCheckingPayment(false);
      }
    },
    [confirmedOrder, onPaymentConfirmed],
  );

  // Real-time 3-second polling while awaiting BANK_TRANSFER payment confirmation
  useEffect(() => {
    if (
      !open ||
      step !== 3 ||
      !confirmedOrder ||
      confirmedOrder.paymentMethod !== 'BANK_TRANSFER' ||
      confirmedOrder.paymentStatus === 'PAID'
    ) {
      return;
    }
    void checkOrderPaymentStatus(false);
    const timer = setInterval(() => {
      void checkOrderPaymentStatus(false);
    }, 3000);
    return () => clearInterval(timer);
  }, [open, step, confirmedOrder, checkOrderPaymentStatus]);

  if (!open) return null;

  const fallbackShipping =
    subtotal >= FREE_SHIPPING_THRESHOLD
      ? 0
      : selectedProvinceId === 202 ||
          selectedProvinceId === 201 ||
          (selectedProvinceId === 0 && shippingZone === 'urban')
        ? 45000
        : 85000;

  const baseShipping = liveShippingFee !== null ? liveShippingFee : fallbackShipping;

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
    if (ghnMasterAvailable && (!selectedProvinceId || !selectedDistrictId || !selectedWardCode)) {
      setErrorMsg('Vui lòng chọn đầy đủ Tỉnh/Thành phố, Quận/Huyện và Phường/Xã theo chuẩn GHN.');
      return;
    }
    if (
      needVat &&
      (vatCompany.trim().length < 2 || vatTaxId.trim().length < 8 || !vatEmail.includes('@'))
    ) {
      setErrorMsg('Vui lòng điền đầy đủ Tên công ty, Mã số thuế và Email nhận hóa đơn VAT.');
      return;
    }
    setErrorMsg(null);
    setStep(2);
  };

  const handleConfirmOrder = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    const chosenCode = pendingOrderCode || generateOrderCode();
    try {
      const created = await onPlaceOrder({
        orderCode: chosenCode,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        shippingAddress: shippingAddress.trim(),
        city: city.trim(),
        ...(selectedProvinceId > 0 ? { shippingProvinceId: selectedProvinceId } : {}),
        ...(selectedDistrictId > 0 ? { shippingDistrictId: selectedDistrictId } : {}),
        ...(selectedWardCode ? { shippingWardCode: selectedWardCode } : {}),
        ...(districtName.trim() ? { shippingDistrictName: districtName.trim() } : {}),
        ...(wardName.trim() ? { shippingWardName: wardName.trim() } : {}),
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

      if (paymentMethod === 'BANK_TRANSFER') {
        await fetch('/api/payments/register-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderCode: created.orderCode,
            totalAmount: created.totalAmount,
          }),
        }).catch(() => undefined);
      }

      setConfirmedOrder(created);
      setStep(3);
    } catch (err) {
      if (err instanceof Error && err.message === 'UNVERIFIED_EMAIL') {
        setErrorMsg('Tài khoản chưa xác thực email. Vui lòng xác thực email trước khi đặt hàng.');
      } else {
        setErrorMsg('Không thể tạo đơn hàng. Vui lòng kiểm tra thông tin và thử lại.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const transferMemo = `SEVQR ${confirmedOrder?.orderCode || pendingOrderCode}`;
  const isBankPaid =
    confirmedOrder?.paymentMethod === 'BANK_TRANSFER' &&
    confirmedOrder?.paymentStatus === 'PAID';

  const fullAddressDisplay = [
    confirmedOrder?.shippingAddress,
    confirmedOrder?.shippingWardName,
    confirmedOrder?.shippingDistrictName,
    confirmedOrder?.city,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <div
      className="fixed inset-0 z-50 bg-[#141413]/60 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Thanh toán đơn hàng"
      onMouseDown={(e) => {
        backdropMouseDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropMouseDownRef.current && e.target === e.currentTarget) onClose();
        backdropMouseDownRef.current = false;
      }}
    >
      <div className="mx-auto max-w-[1000px] my-0 sm:my-10 bg-[#F4F4F1] border-x-0 sm:border-x border-y border-[#DCDCD6] shadow-2xl">
        {/* Top Bar */}
        <div className="px-4 sm:px-6 py-3 sm:py-4 bg-white border-b border-[#DCDCD6] flex items-center justify-between gap-3">
          <div className="flex items-center gap-4 sm:gap-6 min-w-0">
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#141413]">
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

        {/* Step 3: Confirmation Receipt + Real-Time SePay Verification */}
        {step === 3 && confirmedOrder ? (
          <div className="p-4 sm:p-8 bg-white space-y-6">
            <div className="flex items-start gap-4 pb-5 border-b border-[#DCDCD6]">
              {isBankPaid ? (
                <ShieldCheck className="w-7 h-7 text-emerald-700 shrink-0 mt-1" />
              ) : (
                <CheckCircle2 className="w-7 h-7 text-[#1B43D6] shrink-0 mt-1" />
              )}
              <div>
                <p
                  className={`font-mono-tabular text-xs font-semibold ${
                    isBankPaid ? 'text-emerald-700' : 'text-[#1B43D6]'
                  }`}
                >
                  {isBankPaid
                    ? `ĐƠN #${confirmedOrder.orderCode} · ĐÃ THANH TOÁN`
                    : `ĐƠN #${confirmedOrder.orderCode}`}
                </p>
                <h3 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-[#141413]">
                  {isBankPaid
                    ? 'Thanh toán thành công'
                    : confirmedOrder.paymentMethod === 'BANK_TRANSFER'
                      ? 'Quét mã VietQR để thanh toán'
                      : `Cảm ơn ${confirmedOrder.customerName} đã đặt hàng`}
                </h3>
                <p className="mt-1.5 text-sm text-[#5A5A54]">
                  {isBankPaid
                    ? 'Xưởng đã nhận thanh toán và đang chuẩn bị bàn giao Giao Hàng Nhanh (GHN).'
                    : confirmedOrder.paymentMethod === 'BANK_TRANSFER'
                      ? 'Đơn đang chờ admin xác nhận. Hệ thống tự động đối soát ngay khi nhận được chuyển khoản; bạn vẫn có thể chỉnh sửa đơn trong Tài khoản trước khi được xác nhận.'
                      : 'Đơn đang chờ admin xác nhận. Bạn có thể chỉnh sửa mọi thông tin đơn hàng trong mục Tài khoản → Đơn hàng trước khi Admin xác nhận.'}
                </p>
              </div>
            </div>

            {confirmedOrder.paymentMethod === 'BANK_TRANSFER' && isBankPaid && (
              <div className="p-5 border border-emerald-700 bg-emerald-50/70 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-emerald-800">
                    <ShieldCheck className="w-5 h-5 shrink-0" />
                    <span className="text-sm font-semibold">Đã nhận đủ tiền</span>
                  </div>
                  <span className="font-mono-tabular text-base font-semibold text-emerald-900">
                    {formatVnd(confirmedOrder.paidAmount || confirmedOrder.totalAmount)}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-emerald-200 text-xs text-[#141413]">
                  <div>
                    <span className="text-[#5A5A54] block">Ngân hàng</span>
                    <strong className="font-medium">
                      {confirmedOrder.paymentGateway || 'VietinBank VietQR'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[#5A5A54] block">Mã tham chiếu</span>
                    <strong className="font-mono-tabular">
                      {confirmedOrder.paymentReferenceCode || confirmedOrder.orderCode}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[#5A5A54] block">Thời gian</span>
                    <strong className="font-mono-tabular">
                      {confirmedOrder.paidAtIso
                        ? formatDateTime(confirmedOrder.paidAtIso)
                        : 'Vừa xong'}
                    </strong>
                  </div>
                </div>
              </div>
            )}

            {confirmedOrder.paymentMethod === 'BANK_TRANSFER' && !isBankPaid && (
              <div className="p-5 sm:p-6 border border-[#1B43D6] bg-[#F4F4F1] space-y-5">
                <div className="flex flex-col md:flex-row items-center md:items-start gap-6">
                  <BankVietQrWidget
                    size="large"
                    amount={confirmedOrder.totalAmount}
                    purpose={`SEVQR ${confirmedOrder.orderCode}`}
                  />
                  <div className="w-full flex-1 space-y-3 text-xs">
                    <div className="bg-white border border-[#DCDCD6] divide-y divide-[#ECECE7]">
                      <div className="px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                        <span className="text-[#5A5A54]">Ngân hàng</span>
                        <strong className="text-[#141413]">VietinBank</strong>
                      </div>
                      <div className="px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                        <span className="text-[#5A5A54]">Chủ tài khoản</span>
                        <strong className="text-[#141413] break-words text-right">{USER_RECEIVING_INFO.accountHolder}</strong>
                      </div>
                      <div className="px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                        <span className="text-[#5A5A54]">Số tài khoản</span>
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <strong className="font-mono-tabular text-sm text-[#141413] break-all">
                            {USER_RECEIVING_INFO.accountNumber}
                          </strong>
                          <button
                            type="button"
                            onClick={() => copyText('stk', USER_RECEIVING_INFO.accountNumber)}
                            className="px-2 py-1 bg-[#F4F4F1] border border-[#DCDCD6] hover:border-[#141413] inline-flex items-center gap-1 cursor-pointer text-[11px] shrink-0"
                          >
                            <Copy className="w-3 h-3" />
                            <span>{copiedField === 'stk' ? 'Đã chép' : 'Chép'}</span>
                          </button>
                        </div>
                      </div>
                      <div className="px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                        <span className="text-[#5A5A54]">Số tiền</span>
                        <strong className="font-mono-tabular text-base text-[#141413]">
                          {formatVnd(confirmedOrder.totalAmount)}
                        </strong>
                      </div>
                      <div className="px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                        <span className="text-[#5A5A54]">Nội dung CK</span>
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <strong className="font-mono-tabular text-sm text-[#1B43D6] break-all">
                            SEVQR {confirmedOrder.orderCode}
                          </strong>
                          <button
                            type="button"
                            onClick={() => copyText('memo', `SEVQR ${confirmedOrder.orderCode}`)}
                            className="px-2 py-1 bg-[#F4F4F1] border border-[#DCDCD6] hover:border-[#141413] inline-flex items-center gap-1 cursor-pointer text-[11px] shrink-0"
                          >
                            <Copy className="w-3 h-3" />
                            <span>{copiedField === 'memo' ? 'Đã chép' : 'Chép'}</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    <p className="text-[11px] text-[#5A5A54]">
                      Giữ nguyên tiền tố <strong className="text-[#141413]">SEVQR</strong> để hệ thống tự động đối soát.
                    </p>

                    <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-[#141413]">
                        <Loader2 className="w-4 h-4 text-[#1B43D6] animate-spin shrink-0" />
                        <span>Đang chờ xác nhận chuyển khoản...</span>
                      </div>
                      <button
                        type="button"
                        disabled={checkingPayment}
                        onClick={() => void checkOrderPaymentStatus(true)}
                        className="h-9 px-3.5 bg-white border border-[#141413] text-xs font-medium hover:bg-[#141413] hover:text-white transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${checkingPayment ? 'animate-spin' : ''}`} />
                        <span>{checkingPayment ? 'Đang kiểm tra...' : 'Kiểm tra ngay'}</span>
                      </button>
                    </div>

                    {!sepayConfigured && (
                      <p className="text-[11px] text-[#5A5A54]">
                        Đang chờ đồng bộ SePay; quản trị viên vẫn có thể xác nhận thủ công.
                      </p>
                    )}
                    {paymentCheckNotice && (
                      <p className="text-[11px] text-[#1B43D6]">{paymentCheckNotice}</p>
                    )}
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
                <p className="text-[#5A5A54]">{fullAddressDisplay}</p>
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
                    : 'Chuyển khoản VietinBank VietQR'}
                  {' · '}
                  <strong className={isBankPaid ? 'text-emerald-700' : 'text-[#141413]'}>
                    {confirmedOrder.paymentMethod === 'COD'
                      ? 'Thu hộ khi giao'
                      : isBankPaid
                        ? 'Đã nhận tiền thật'
                        : 'Chờ chuyển khoản'}
                  </strong>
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
                <div className="pt-2 border-t border-[#E5E5DF] flex justify-between text-xs text-[#5A5A54]">
                  <span>Phí vận chuyển</span>
                  <span className="font-mono-tabular">
                    {confirmedOrder.shippingFee === 0
                      ? 'Miễn phí'
                      : formatVnd(confirmedOrder.shippingFee)}
                  </span>
                </div>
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
            <div className="lg:col-span-7 p-4 sm:p-8 bg-white border-b lg:border-b-0 lg:border-r border-[#DCDCD6] min-w-0">
              {!isSignedIn ? (
                <div className="mb-5 p-3.5 border border-[#DCDCD6] bg-[#F4F4F1] flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-[#3A3A35]">
                    Đăng nhập để lưu đơn hàng và theo dõi bảo hành, đổi trả.
                  </p>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="px-3.5 py-2 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] cursor-pointer whitespace-nowrap"
                  >
                    Đăng nhập
                  </button>
                </div>
              ) : (
                !isEmailVerified && (
                  <div className="mb-6 p-4 border border-amber-500 bg-amber-50/75 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-[#141413]">
                      Email tài khoản của bạn chưa được xác thực. Vui lòng xác thực email trước khi đặt hàng để đồng bộ đơn hàng.
                    </p>
                    <button
                      type="button"
                      onClick={onOpenVerifyAccount}
                      className="px-3.5 py-2 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] cursor-pointer whitespace-nowrap"
                    >
                      Xác thực email ngay
                    </button>
                  </div>
                )
              )}

              {step === 1 && (
                <form onSubmit={handleNextToPayment} autoComplete="off" className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-2xl font-semibold text-[#141413]">
                      01. Địa chỉ giao hàng
                    </h3>
                    <span className="text-[11px] font-mono-tabular text-[#5A5A54]">
                      {ghnMasterAvailable ? 'Chuẩn địa giới GHN' : 'Giao hàng toàn quốc'}
                    </span>
                  </div>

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

                  {ghnMasterAvailable ? (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-[#3A3A35] mb-1.5">
                          Tỉnh / Thành phố *
                        </label>
                        <select
                          required
                          value={selectedProvinceId || ''}
                          onChange={(e) => {
                            const id = Number(e.target.value) || 0;
                            const found = provinces.find((p) => p.ProvinceID === id);
                            setSelectedProvinceId(id);
                            setCity(found?.ProvinceName || '');
                            setSelectedDistrictId(0);
                            setDistrictName('');
                            setSelectedWardCode('');
                            setWardName('');
                          }}
                          className="w-full h-11 px-2.5 bg-white border border-[#DCDCD6] text-xs focus:outline-none focus:border-[#141413]"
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
                        <label className="block text-xs font-medium text-[#3A3A35] mb-1.5">
                          Quận / Huyện *
                        </label>
                        <select
                          required
                          disabled={!selectedProvinceId || loadingDistricts}
                          value={selectedDistrictId || ''}
                          onChange={(e) => {
                            const id = Number(e.target.value) || 0;
                            const found = districts.find((d) => d.DistrictID === id);
                            setSelectedDistrictId(id);
                            setDistrictName(found?.DistrictName || '');
                            setSelectedWardCode('');
                            setWardName('');
                          }}
                          className="w-full h-11 px-2.5 bg-white border border-[#DCDCD6] text-xs focus:outline-none focus:border-[#141413] disabled:bg-[#F4F4F1]"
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
                        <label className="block text-xs font-medium text-[#3A3A35] mb-1.5">
                          Phường / Xã *
                        </label>
                        <select
                          required
                          disabled={!selectedDistrictId || loadingWards}
                          value={selectedWardCode}
                          onChange={(e) => {
                            const code = e.target.value;
                            const found = wards.find((w) => w.WardCode === code);
                            setSelectedWardCode(code);
                            setWardName(found?.WardName || '');
                          }}
                          className="w-full h-11 px-2.5 bg-white border border-[#DCDCD6] text-xs focus:outline-none focus:border-[#141413] disabled:bg-[#F4F4F1]"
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
                        <label className="block text-xs font-medium text-[#3A3A35] mb-1.5">
                          Tỉnh / Thành phố *
                        </label>
                        <input
                          type="text"
                          required
                          list="hien-provinces-datalist"
                          autoComplete="off"
                          value={city}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCity(val);
                            const matched = provinces.find(
                              (p) => p.ProvinceName.toLowerCase() === val.trim().toLowerCase(),
                            );
                            setSelectedProvinceId(matched ? matched.ProvinceID : 0);
                          }}
                          maxLength={80}
                          className="w-full h-11 px-3 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
                        />
                        <datalist id="hien-provinces-datalist">
                          {provinces.map((p) => (
                            <option key={p.ProvinceID} value={p.ProvinceName} />
                          ))}
                        </datalist>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#3A3A35] mb-1.5">
                          Quận / Huyện
                        </label>
                        <input
                          type="text"
                          autoComplete="off"
                          value={districtName}
                          onChange={(e) => setDistrictName(e.target.value)}
                          maxLength={80}
                          className="w-full h-11 px-3 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#3A3A35] mb-1.5">
                          Phường / Xã
                        </label>
                        <input
                          type="text"
                          autoComplete="off"
                          value={wardName}
                          onChange={(e) => setWardName(e.target.value)}
                          maxLength={80}
                          className="w-full h-11 px-3 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-[#3A3A35] mb-1.5">
                      Số nhà, tên đường chi tiết *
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
                          id: 'BANK_TRANSFER' as const,
                          title: 'Chuyển khoản VietinBank VietQR',
                          desc: 'Quét mã QR, hệ thống tự động xác nhận ngay khi nhận được tiền.',
                          Icon: Landmark,
                        },
                        {
                          id: 'COD' as const,
                          title: 'Thanh toán khi nhận hàng (COD)',
                          desc: 'Thanh toán trực tiếp cho nhân viên giao hàng GHN.',
                          Icon: Truck,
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
                    <div className="p-4 border border-[#1B43D6]/40 bg-[#F9F9F7] flex flex-col sm:flex-row items-center gap-5 text-xs">
                      <BankVietQrWidget size="preview" amount={totalAmount} purpose={transferMemo} />
                      <div className="w-full space-y-2 flex-1">
                        <p className="font-semibold text-[#141413]">
                          VietinBank · {USER_RECEIVING_INFO.accountHolder}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 font-mono-tabular text-[#3A3A35]">
                          <span>STK: <strong>{USER_RECEIVING_INFO.accountNumber}</strong></span>
                          <button
                            type="button"
                            onClick={() => copyText('stk2', USER_RECEIVING_INFO.accountNumber)}
                            className="px-2 py-0.5 bg-white border border-[#DCDCD6] text-[11px] cursor-pointer"
                          >
                            {copiedField === 'stk2' ? 'Đã chép' : 'Chép'}
                          </button>
                        </div>
                        <p className="font-mono-tabular text-[#1B43D6] font-medium">
                          {formatVnd(totalAmount)} · {transferMemo}
                        </p>
                        <p className="text-[11px] text-[#5A5A54]">
                          Bấm "Xác nhận đặt hàng" để khóa mã đơn và kích hoạt tự động kiểm tra tiền vào.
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
            <div className="lg:col-span-5 p-4 sm:p-8 bg-[#F4F4F1] space-y-4 min-w-0">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5A5A54]">
                Tóm tắt đơn hàng ({totalUnits} sản phẩm)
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
                  <span>
                    Phí vận chuyển
                    {feeSource === 'ghn_api' ? ' (GHN)' : ''}
                  </span>
                  <span className="font-mono-tabular">
                    {calculatingFee
                      ? 'Đang tính...'
                      : shippingFee === 0
                        ? 'Miễn phí'
                        : formatVnd(shippingFee)}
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
