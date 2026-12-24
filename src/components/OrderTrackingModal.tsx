import { doc, getDoc } from 'firebase/firestore';
import { Loader2, PackageSearch, RefreshCw, RotateCcw, ShieldCheck, Truck, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { db } from '../lib/firebase';
import { formatDateTime, formatVnd } from '../lib/format';
import type {
  AfterSalesStatus,
  AfterSalesType,
  OrderRecord,
  OrderStatus,
  OrderTrackingRecord,
  PaymentMethod,
  PaymentStatus,
} from '../types/store';

interface GhnLogEntry {
  status?: string;
  updated_date?: string;
}

interface GhnLiveDetail {
  configured: boolean;
  notFound?: boolean;
  error?: boolean;
  status?: string;
  ghnStatusLabel?: string;
  mappedStatus?: OrderStatus | null;
  expectedDeliveryTime?: string;
  log?: GhnLogEntry[];
}

interface OrderTrackingModalProps {
  open: boolean;
  localOrders: OrderRecord[];
  initialLookup?: { orderCode: string; phoneLast4: string } | null;
  onClose: () => void;
}

const ORDER_STEPS: OrderStatus[] = [
  'PENDING',
  'CONFIRMED',
  'PREPARING',
  'SHIPPING',
  'DELIVERED',
];

const STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING: 'Chờ admin xác nhận',
  CONFIRMED: 'Đã xác nhận đơn',
  PREPARING: 'Xưởng đang đóng kiện',
  SHIPPING: 'Đang giao hàng',
  DELIVERED: 'Đã giao thành công',
  CANCELLED: 'Đơn đã hủy',
};

const GHN_STATUS_LABELS: Record<string, string> = {
  ready_to_pick: 'Chờ bưu tá GHN lấy hàng',
  picking: 'Bưu tá đang đến lấy hàng',
  picked: 'GHN đã nhận kiện hàng',
  storing: 'Hàng đang lưu kho trung chuyển GHN',
  transporting: 'Đang luân chuyển liên vùng',
  sorting: 'Đang phân loại tại bưu cục giao',
  delivering: 'Bưu tá đang đi giao cho bạn',
  money_collect_delivering: 'Đang giao hàng & thu hộ COD',
  delivered: 'GHN đã giao thành công',
  delivery_fail: 'Giao hàng chưa thành công (sẽ hẹn lại)',
  waiting_to_return: 'Chờ xác nhận hoàn hàng',
  return: 'Đang chuyển hoàn',
  returned: 'Đã hoàn về xưởng',
  cancel: 'Vận đơn đã hủy',
};

const AFTER_SALES_STATUS_LABELS: Record<AfterSalesStatus, string> = {
  REQUESTED: 'Đang chờ xưởng duyệt',
  APPROVED: 'Đã chấp nhận xử lý',
  COMPLETED: 'Đã hoàn tất',
  REJECTED: 'Từ chối yêu cầu',
};

function getPaymentBadge(method?: PaymentMethod, paymentStatus?: PaymentStatus): {
  text: string;
  paid: boolean;
  refunded?: boolean;
} {
  if (paymentStatus === 'REFUNDED') {
    return { text: 'Đã hoàn tiền cho khách hàng', paid: false, refunded: true };
  }
  if (paymentStatus === 'PAID') {
    return { text: 'Đã thanh toán thật (VietinBank VietQR)', paid: true };
  }
  if (method === 'BANK_TRANSFER') {
    return { text: 'Chờ xác nhận chuyển khoản VietinBank VietQR', paid: false };
  }
  return { text: 'Thanh toán khi nhận hàng (COD)', paid: false };
}

export function OrderTrackingModal({
  open,
  localOrders,
  initialLookup,
  onClose,
}: OrderTrackingModalProps) {
  const [orderCode, setOrderCode] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [searching, setSearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<OrderTrackingRecord | null>(null);
  const [ghnDetail, setGhnDetail] = useState<GhnLiveDetail | null>(null);
  const [loadingGhn, setLoadingGhn] = useState(false);
  const backdropMouseDownRef = useRef(false);

  const fetchGhnDetail = useCallback(async (trackingCode: string) => {
    if (!trackingCode) {
      setGhnDetail(null);
      return;
    }
    setLoadingGhn(true);
    try {
      const resp = await fetch('/api/shipping/ghn/detail', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trackingCode }),
      });
      if (!resp.ok) return;
      const json = (await resp.json()) as GhnLiveDetail;
      setGhnDetail(json);
    } catch {
      setGhnDetail(null);
    } finally {
      setLoadingGhn(false);
    }
  }, []);

  const runLookup = useCallback(
    async (rawCode: string, rawPhone: string) => {
      const cleanCode = rawCode.trim().toUpperCase().replace(/^#/, '');
      const digits = rawPhone.replace(/\D/g, '');
      const last4 = digits.slice(-4);

      if (cleanCode.length < 4 || last4.length < 4) {
        setErrorMsg(
          'Vui lòng nhập mã đơn hàng (VD: HS-261215-1234) và tối thiểu 4 số cuối điện thoại.',
        );
        setResult(null);
        setGhnDetail(null);
        return;
      }

      setSearching(true);
      setErrorMsg(null);
      setResult(null);
      setGhnDetail(null);

      try {
        // 1. Check local session orders first (works for guest orders too)
        const localMatch = localOrders.find(
          (o) =>
            o.orderCode.toUpperCase() === cleanCode &&
            o.customerPhone.replace(/\D/g, '').endsWith(last4),
        );
        if (localMatch) {
          const rec: OrderTrackingRecord = {
            orderCode: localMatch.orderCode,
            phoneLast4: last4,
            status: localMatch.status,
            paymentMethod: localMatch.paymentMethod,
            paymentStatus: localMatch.paymentStatus,
            city: localMatch.city,
            itemCount: localMatch.items.reduce((s, i) => s + i.quantity, 0),
            totalAmount: localMatch.totalAmount,
            carrier: localMatch.carrier,
            trackingCode: localMatch.trackingCode,
            expectedDeliveryIso: localMatch.expectedDeliveryIso,
            afterSalesType: localMatch.afterSalesRequest?.type,
            afterSalesStatus: localMatch.afterSalesRequest?.status,
            createdAtIso: localMatch.createdAtIso,
            updatedAtIso: localMatch.createdAtIso,
          };
          if (rec.paymentMethod === 'BANK_TRANSFER' && rec.paymentStatus !== 'PAID') {
            try {
              const payResp = await fetch(
                `/api/payments/${encodeURIComponent(rec.orderCode)}/status`,
              );
              if (payResp.ok) {
                const payJson = (await payResp.json()) as { paid?: boolean };
                if (payJson.paid) {
                  rec.paymentStatus = 'PAID';
                }
              }
            } catch {
              // Ignore transient payment status lookup error
            }
          }
          setResult(rec);
          if (rec.trackingCode) {
            void fetchGhnDetail(rec.trackingCode);
          }
          setSearching(false);
          return;
        }

        // 2. Lookup exact non-PII tracking document in Firestore
        const snap = await getDoc(doc(db, 'order_tracking', cleanCode));
        if (!snap.exists()) {
          setErrorMsg(`Không tìm thấy đơn hàng #${cleanCode} trên hệ thống.`);
          return;
        }
        const data = snap.data();
        if (String(data.phoneLast4 || '') !== last4) {
          setErrorMsg('4 số cuối điện thoại không khớp với mã đơn hàng này.');
          return;
        }

        const toIso = (val: unknown) => {
          if (val && typeof val === 'object' && 'toDate' in val) {
            return (val as { toDate: () => Date }).toDate().toISOString();
          }
          return new Date().toISOString();
        };

        const rec: OrderTrackingRecord = {
          orderCode: String(data.orderCode),
          phoneLast4: String(data.phoneLast4),
          status: data.status as OrderStatus,
          paymentMethod: data.paymentMethod as PaymentMethod | undefined,
          paymentStatus: data.paymentStatus as PaymentStatus | undefined,
          city: String(data.city || ''),
          itemCount: Number(data.itemCount || 1),
          totalAmount: Number(data.totalAmount || 0),
          carrier: data.carrier ? String(data.carrier) : undefined,
          trackingCode: data.trackingCode ? String(data.trackingCode) : undefined,
          expectedDeliveryIso: data.expectedDeliveryIso
            ? String(data.expectedDeliveryIso)
            : undefined,
          afterSalesType: data.afterSalesType as AfterSalesType | undefined,
          afterSalesStatus: data.afterSalesStatus as AfterSalesStatus | undefined,
          createdAtIso: toIso(data.createdAt),
          updatedAtIso: toIso(data.updatedAt),
        };
        if (rec.paymentMethod === 'BANK_TRANSFER' && rec.paymentStatus !== 'PAID') {
          try {
            const payResp = await fetch(
              `/api/payments/${encodeURIComponent(rec.orderCode)}/status`,
            );
            if (payResp.ok) {
              const payJson = (await payResp.json()) as { paid?: boolean };
              if (payJson.paid) {
                rec.paymentStatus = 'PAID';
              }
            }
          } catch {
            // Ignore transient payment status lookup error
          }
        }
        setResult(rec);
        if (rec.trackingCode) {
          void fetchGhnDetail(rec.trackingCode);
        }
      } catch {
        setErrorMsg('Không thể tra cứu lúc này. Vui lòng kiểm tra mã đơn và thử lại.');
      } finally {
        setSearching(false);
      }
    },
    [localOrders, fetchGhnDetail],
  );

  useEffect(() => {
    if (!open) return;
    if (initialLookup?.orderCode) {
      setOrderCode(initialLookup.orderCode);
      setPhoneInput(initialLookup.phoneLast4);
      void runLookup(initialLookup.orderCode, initialLookup.phoneLast4);
    }
  }, [open, initialLookup, runLookup]);

  if (!open) return null;

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    void runLookup(orderCode, phoneInput);
  };

  const effectiveStatus: OrderStatus | undefined = result
    ? (ghnDetail?.mappedStatus ?? result.status)
    : undefined;
  const activeIdx = effectiveStatus ? ORDER_STEPS.indexOf(effectiveStatus) : -1;
  const paymentBadge = result
    ? getPaymentBadge(result.paymentMethod, result.paymentStatus)
    : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#141413]/55 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Tra cứu đơn hàng"
      onMouseDown={(e) => {
        backdropMouseDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropMouseDownRef.current && e.target === e.currentTarget) onClose();
        backdropMouseDownRef.current = false;
      }}
    >
      <div className="mx-auto max-w-2xl my-0 sm:my-14 bg-[#F4F4F1] border-x-0 sm:border-x border-y border-[#DCDCD6] shadow-2xl">
        <div className="px-4 sm:px-6 py-3 sm:py-4 bg-white border-b border-[#DCDCD6] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <PackageSearch className="w-5 h-5 text-[#1B43D6] shrink-0" />
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#141413] truncate">
              Tra cứu tiến độ đơn hàng
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng tra cứu"
            className="min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center border border-[#DCDCD6] hover:border-[#141413] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-8 bg-white space-y-6">
          <form onSubmit={handleLookup} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-5">
              <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                Mã đơn hàng *
              </label>
              <input
                type="text"
                required
                value={orderCode}
                onChange={(e) => setOrderCode(e.target.value.toUpperCase())}
                placeholder="VD: HS-261215-4821"
                className="w-full h-11 px-3 border border-[#DCDCD6] text-sm font-mono-tabular uppercase focus:outline-none focus:border-[#141413]"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                SĐT hoặc 4 số cuối *
              </label>
              <input
                type="tel"
                required
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="VD: 8829"
                className="w-full h-11 px-3 border border-[#DCDCD6] text-sm font-mono-tabular focus:outline-none focus:border-[#141413]"
              />
            </div>
            <div className="sm:col-span-3 flex items-end">
              <button
                type="submit"
                disabled={searching}
                className="w-full h-11 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] transition-colors cursor-pointer disabled:opacity-50"
              >
                {searching ? 'Đang tìm...' : 'Tra cứu'}
              </button>
            </div>
          </form>

          {errorMsg && (
            <div className="p-4 border border-red-200 bg-red-50/60 text-xs text-red-800">
              {errorMsg}
            </div>
          )}

          {result && (
            <div className="border border-[#141413] bg-[#F9F9F7] p-4 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#DCDCD6] pb-4">
                <div>
                  <p className="font-mono-tabular text-xs text-[#5A5A54]">
                    Đặt lúc {formatDateTime(result.createdAtIso)} · {result.city}
                  </p>
                  <h3 className="mt-1 font-mono-tabular text-xl font-semibold text-[#141413]">
                    #{result.orderCode}
                  </h3>
                  {paymentBadge && (
                    <div className="mt-1.5 inline-flex items-center gap-1.5 text-xs">
                      {paymentBadge.paid && (
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      )}
                      {paymentBadge.refunded && (
                        <RotateCcw className="w-3.5 h-3.5 text-[#1B43D6] shrink-0" />
                      )}
                      <span
                        className={
                          paymentBadge.paid
                            ? 'font-semibold text-emerald-700'
                            : paymentBadge.refunded
                              ? 'font-semibold text-[#1B43D6]'
                              : 'text-[#5A5A54]'
                        }
                      >
                        {paymentBadge.text}
                      </span>
                    </div>
                  )}
                </div>
                <div className="text-left sm:text-right">
                  <span
                    className={`text-xs font-semibold ${
                      effectiveStatus === 'CANCELLED' ? 'text-red-700' : 'text-[#1B43D6]'
                    }`}
                  >
                    {STATUS_LABELS[effectiveStatus || result.status]}
                  </span>
                  <p className="mt-1 font-mono-tabular text-sm font-semibold text-[#141413]">
                    {result.itemCount} sản phẩm · {formatVnd(result.totalAmount)}
                  </p>
                </div>
              </div>

              {effectiveStatus !== 'CANCELLED' && (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                  {ORDER_STEPS.map((st, idx) => (
                    <div key={st} className="space-y-2">
                      <div
                        className={`h-1.5 ${
                          idx <= activeIdx ? 'bg-[#1B43D6]' : 'bg-[#DCDCD6]'
                        }`}
                      />
                      <p
                        className={
                          idx <= activeIdx ? 'text-[#141413] font-medium' : 'text-[#8A8A82]'
                        }
                      >
                        {STATUS_LABELS[st]}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {(result.carrier || result.trackingCode) && (
                <div className="p-4 bg-white border border-[#DCDCD6] space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <Truck className="w-4 h-4 text-[#1B43D6] shrink-0" />
                      <div>
                        <span className="text-[#5A5A54]">Đơn vị giao hàng: </span>
                        <strong className="text-[#141413]">
                          {result.carrier || 'Giao Hàng Nhanh (GHN)'}
                        </strong>
                        {result.trackingCode && (
                          <>
                            <span className="mx-2 text-[#8A8A82]">·</span>
                            <span className="text-[#5A5A54]">Mã vận đơn: </span>
                            <strong className="font-mono-tabular text-[#1B43D6]">
                              {result.trackingCode}
                            </strong>
                          </>
                        )}
                      </div>
                    </div>
                    {result.trackingCode && (
                      <button
                        type="button"
                        disabled={loadingGhn}
                        onClick={() => void fetchGhnDetail(result.trackingCode!)}
                        className="px-2.5 py-1 border border-[#DCDCD6] hover:border-[#141413] text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`w-3 h-3 ${loadingGhn ? 'animate-spin' : ''}`}
                        />
                        <span>Làm mới GHN</span>
                      </button>
                    )}
                  </div>

                  {(result.expectedDeliveryIso || ghnDetail?.expectedDeliveryTime) && (
                    <p className="text-[#5A5A54]">
                      Dự kiến giao:{' '}
                      <strong className="font-mono-tabular text-[#141413]">
                        {formatDateTime(
                          ghnDetail?.expectedDeliveryTime || result.expectedDeliveryIso!,
                        )}
                      </strong>
                    </p>
                  )}

                  {loadingGhn && (
                    <div className="flex items-center gap-2 text-[#5A5A54] pt-1">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1B43D6]" />
                      <span>Đang tải hành trình trực tiếp từ Giao Hàng Nhanh...</span>
                    </div>
                  )}

                  {!loadingGhn && ghnDetail?.configured && ghnDetail.status && (
                    <div className="pt-2 border-t border-[#ECECE7] space-y-2">
                      <p className="font-medium text-[#141413]">
                        Trạng thái GHN hiện tại:{' '}
                        <span className="text-[#1B43D6]">
                          {GHN_STATUS_LABELS[ghnDetail.status] || ghnDetail.status}
                        </span>
                      </p>
                      {ghnDetail.log && ghnDetail.log.length > 0 && (
                        <div className="space-y-1.5 pl-3 border-l-2 border-[#1B43D6]">
                          {ghnDetail.log
                            .slice()
                            .reverse()
                            .slice(0, 6)
                            .map((entry, idx) => (
                              <div key={`${entry.status}-${idx}`} className="flex flex-col sm:flex-row sm:justify-between gap-0.5 sm:gap-3">
                                <span className="text-[#141413]">
                                  {GHN_STATUS_LABELS[entry.status || ''] ||
                                    entry.status ||
                                    'Cập nhật bưu cục'}
                                </span>
                                {entry.updated_date && (
                                  <span className="font-mono-tabular text-[#5A5A54] shrink-0">
                                    {formatDateTime(entry.updated_date)}
                                  </span>
                                )}
                              </div>
                            ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
              {result.afterSalesStatus && (
                <div className="p-3.5 bg-white border border-[#1B43D6]/40 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#141413]">
                    <RotateCcw className="w-3.5 h-3.5 text-[#1B43D6]" />
                    <span>
                      {result.afterSalesType === 'EXCHANGE'
                        ? 'Yêu cầu Đổi hàng'
                        : 'Yêu cầu Trả hàng & Hoàn tiền'}
                    </span>
                  </span>
                  <strong className="text-[#1B43D6]">
                    {AFTER_SALES_STATUS_LABELS[result.afterSalesStatus]}
                  </strong>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
