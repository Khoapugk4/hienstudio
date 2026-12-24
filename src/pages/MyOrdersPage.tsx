import { useState } from 'react';
import { MessageSquare, Package, XCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatDateTime, formatVnd } from '../lib/format';
import { ORDER_STATUS_COLOR, ORDER_STATUS_LABELS } from '../lib/rbac';
import type { OrderRecord } from '../types/store';

interface MyOrdersPageProps {
  orders: OrderRecord[];
  loading: boolean;
  onCancelOrder: (orderId: string) => Promise<void>;
  onOpenOrderSupportChat: (order: OrderRecord) => void;
  onOpenAccountOrdersModal: () => void;
}

export function MyOrdersPage({
  orders,
  loading,
  onCancelOrder,
  onOpenOrderSupportChat,
  onOpenAccountOrdersModal,
}: MyOrdersPageProps) {
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [cancelingId, setCancelingId] = useState<string | null>(null);

  return (
    <div className="mx-auto max-w-[1160px] px-4 sm:px-8 py-10 sm:py-14 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#DCDCD6] pb-5">
        <div className="space-y-1">
          <p className="text-xs font-mono-tabular uppercase tracking-wider text-[#5A5A54]">
            Lịch sử giao dịch cá nhân
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#141413]">
            Đơn hàng của tôi
          </h1>
          <p className="text-xs font-mono-tabular text-[#5A5A54]">
            {orders.length} đơn hàng được đồng bộ trực tiếp từ Cloud Firestore
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAccountOrdersModal}
          className="self-start sm:self-auto h-10 px-4 border border-[#DCDCD6] bg-white text-xs font-medium text-[#141413] hover:border-[#141413] cursor-pointer sm:whitespace-nowrap"
        >
          Chỉnh sửa đơn chờ / Đổi trả
        </button>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="h-36 bg-white border border-[#DCDCD6] animate-pulse" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white border border-[#DCDCD6] p-8 sm:p-14 text-center space-y-4">
          <Package className="w-10 h-10 text-[#6B6B64] mx-auto" />
          <div className="space-y-1">
            <h2 className="font-display text-2xl text-[#141413]">Bạn chưa có đơn hàng nào</h2>
            <p className="text-sm text-[#5A5A54]">
              Các đơn hàng sau khi đặt sẽ hiển thị đầy đủ tiến độ xử lý tại đây.
            </p>
          </div>
          <Link
            to="/explore"
            className="inline-flex items-center px-6 py-2.5 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6]"
          >
            Khám phá sản phẩm
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const canCancel =
              (order.status === 'PENDING' ||
                order.status === 'CONFIRMED' ||
                order.status === 'PREPARING') &&
              order.paymentStatus !== 'PAID' &&
              order.paymentStatus !== 'REFUNDED';

            return (
              <div
                key={order.id}
                className="bg-white border border-[#DCDCD6] p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E5DF] pb-3.5">
                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <span className="font-mono-tabular font-semibold text-[#141413]">
                      #{order.orderCode}
                    </span>
                    <span className="font-mono-tabular text-[#5A5A54]">
                      {formatDateTime(order.createdAtIso)}
                    </span>
                  </div>
                  <span
                    className={`text-xs font-semibold ${ORDER_STATUS_COLOR[order.status]}`}
                  >
                    {ORDER_STATUS_LABELS[order.status]}
                  </span>
                </div>

                <div className="space-y-2">
                  {order.items.map((item, idx) => (
                    <div
                      key={`${order.id}_${idx}`}
                      className="flex justify-between gap-4 text-xs text-[#4A4A44]"
                    >
                      <span className="min-w-0 break-words">
                        <strong className="text-[#141413] font-medium">{item.name}</strong> ·{' '}
                        {item.variantLabel} × {item.quantity}
                      </span>
                      <span className="font-mono-tabular text-[#141413] whitespace-nowrap shrink-0">
                        {formatVnd(item.unitPrice * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3.5 border-t border-[#E5E5DF]">
                  <div className="text-xs text-[#5A5A54] break-words max-w-full">
                    {order.shippingAddress}, {order.city}
                    {order.trackingCode ? (
                      <span className="block sm:inline sm:ml-3 font-mono-tabular text-[#1B43D6]">
                        Vận đơn: {order.trackingCode}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                    <span className="font-mono-tabular text-sm font-semibold text-[#141413]">
                      {formatVnd(order.totalAmount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenOrderSupportChat(order)}
                      className="h-9 px-3 border border-[#DCDCD6] text-xs font-medium text-[#141413] hover:border-[#141413] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Hỗ trợ</span>
                    </button>
                    {canCancel && confirmCancelId !== order.id && (
                      <button
                        type="button"
                        onClick={() => setConfirmCancelId(order.id)}
                        className="h-9 px-3 border border-[#DC2626] text-xs font-medium text-[#DC2626] hover:bg-[#FEF2F2] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Hủy đơn</span>
                      </button>
                    )}
                    {canCancel && confirmCancelId === order.id && (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={cancelingId === order.id}
                          onClick={() => {
                            setCancelingId(order.id);
                            void onCancelOrder(order.id).finally(() => {
                              setCancelingId(null);
                              setConfirmCancelId(null);
                            });
                          }}
                          className="h-9 px-3 bg-[#DC2626] text-white text-xs font-medium hover:bg-[#991B1B] disabled:opacity-50 cursor-pointer"
                        >
                          {cancelingId === order.id ? 'Đang hủy...' : 'Xác nhận hủy'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(null)}
                          className="h-9 px-2.5 border border-[#DCDCD6] text-xs text-[#4A4A44] cursor-pointer"
                        >
                          Bỏ qua
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
