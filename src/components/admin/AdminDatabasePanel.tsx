import { Database, Download, RefreshCw, RotateCcw, Save, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import firebaseConfig from '../../../firebase-applet-config.json';
import { formatDateTime, formatVnd } from '../../lib/format';
import type {
  ActivityLogRecord,
  ChatThreadRecord,
  CustomerNoteRecord,
  InquiryRecord,
  OrderRecord,
  PaymentLedgerRecord,
  Product,
  ProductReview,
  ShippingEventRecord,
  StoreSettingsRecord,
  VoucherRecord,
} from '../../types/store';

interface AdminDatabasePanelProps {
  products: Product[];
  orders: OrderRecord[];
  reviews: ProductReview[];
  vouchers: VoucherRecord[];
  inquiries: InquiryRecord[];
  chats: ChatThreadRecord[];
  paymentLedger: PaymentLedgerRecord[];
  shippingEvents: ShippingEventRecord[];
  activityLogs: ActivityLogRecord[];
  storeSettings: StoreSettingsRecord;
  customerNotes: Record<string, CustomerNoteRecord>;
  salesByKey: Record<string, number>;
  onSaveStoreSettings: (patch: {
    deletedVoucherCodes?: string[];
    announcementEnabled?: boolean;
    announcementText?: string;
  }) => Promise<void>;
  onSyncServerDataToFirestore: () => Promise<{
    paymentSynced: number;
    shippingSynced: number;
  }>;
  onRecordDatabaseBackup: () => Promise<void>;
}

export function AdminDatabasePanel({
  products,
  orders,
  reviews,
  vouchers,
  inquiries,
  chats,
  paymentLedger,
  shippingEvents,
  activityLogs,
  storeSettings,
  customerNotes,
  salesByKey,
  onSaveStoreSettings,
  onSyncServerDataToFirestore,
  onRecordDatabaseBackup,
}: AdminDatabasePanelProps) {
  const [subTab, setSubTab] = useState<'ledger' | 'shipping' | 'logs' | 'settings'>('ledger');
  const [search, setSearch] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [announcementEnabled, setAnnouncementEnabled] = useState(storeSettings.announcementEnabled);
  const [announcementText, setAnnouncementText] = useState(storeSettings.announcementText);
  const [savingSettings, setSavingSettings] = useState(false);

  const collectionsSummary = useMemo(
    () => [
      { name: 'orders', label: 'Đơn hàng', count: orders.length },
      { name: 'payment_ledger', label: 'Sổ cái thanh toán', count: paymentLedger.length },
      { name: 'shipping_events', label: 'Nhật ký vận đơn GHN', count: shippingEvents.length },
      { name: 'products', label: 'Sản phẩm & tồn kho', count: products.length },
      { name: 'product_sales', label: 'Bộ đếm biến thể bán', count: Object.keys(salesByKey).length },
      { name: 'vouchers', label: 'Mã ưu đãi', count: vouchers.length },
      { name: 'chats', label: 'Hội thoại CSKH', count: chats.length },
      { name: 'inquiries', label: 'Yêu cầu tư vấn', count: inquiries.length },
      { name: 'reviews', label: 'Đánh giá sản phẩm', count: reviews.length },
      {
        name: 'customer_notes',
        label: 'Ghi chú khách CRM',
        count: Object.keys(customerNotes).length,
      },
      { name: 'store_settings', label: 'Cấu hình cửa hàng', count: 1 },
      { name: 'activity_logs', label: 'Nhật ký hệ thống', count: activityLogs.length },
    ],
    [
      orders.length,
      paymentLedger.length,
      shippingEvents.length,
      products.length,
      salesByKey,
      vouchers.length,
      chats.length,
      inquiries.length,
      reviews.length,
      customerNotes,
      activityLogs.length,
    ],
  );

  const filteredLedger = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return paymentLedger;
    return paymentLedger.filter((item) =>
      `${item.orderCode} ${item.gateway} ${item.referenceCode} ${item.content}`
        .toLowerCase()
        .includes(q),
    );
  }, [paymentLedger, search]);

  const filteredShipping = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return shippingEvents;
    return shippingEvents.filter((item) =>
      `${item.clientOrderCode} ${item.trackingCode} ${item.ghnStatusLabel} ${item.description}`
        .toLowerCase()
        .includes(q),
    );
  }, [shippingEvents, search]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return activityLogs;
    return activityLogs.filter((item) =>
      `${item.action} ${item.targetId} ${item.actorEmail || ''} ${item.summary}`
        .toLowerCase()
        .includes(q),
    );
  }, [activityLogs, search]);

  const handleSyncFromServer = async () => {
    setSyncing(true);
    setSyncMsg(null);
    try {
      const res = await onSyncServerDataToFirestore();
      setSyncMsg(
        `Đã đồng bộ ${res.paymentSynced} giao dịch thanh toán và ${res.shippingSynced} sự kiện GHN từ Server vào Firestore.`,
      );
    } finally {
      setSyncing(false);
    }
  };

  const handleExportFullBackupJson = async () => {
    const payload = {
      exportedAtIso: new Date().toISOString(),
      projectId: firebaseConfig.projectId,
      firestoreDatabaseId: firebaseConfig.firestoreDatabaseId,
      collections: {
        orders,
        payment_ledger: paymentLedger,
        shipping_events: shippingEvents,
        products,
        product_sales: salesByKey,
        vouchers,
        inquiries,
        reviews,
        chats,
        store_settings: storeSettings,
        customer_notes: Object.values(customerNotes),
        activity_logs: activityLogs,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hien-studio-database-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    await onRecordDatabaseBackup();
  };

  const handleSaveSettingsForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSyncMsg(null);
    try {
      await onSaveStoreSettings({
        announcementEnabled,
        announcementText,
      });
      setSyncMsg('Đã lưu cấu hình cửa hàng vào Firestore (store_settings/default).');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleRestoreDeletedVoucher = async (code: string) => {
    const nextDeleted = storeSettings.deletedVoucherCodes.filter((c) => c !== code);
    await onSaveStoreSettings({ deletedVoucherCodes: nextDeleted });
    setSyncMsg(`Đã khôi phục mã ưu đãi mặc định ${code}.`);
  };

  return (
    <div className="space-y-6">
      {/* Database Header & Actions */}
      <div className="bg-white border border-[#DCDCD6] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-[#1B43D6]" />
            <h2 className="font-display text-2xl font-semibold text-[#141413]">
              Cơ sở dữ liệu lưu trữ (Firestore)
            </h2>
          </div>
          <p className="font-mono-tabular text-xs text-[#5A5A54]">
            DB ID: {firebaseConfig.firestoreDatabaseId} · Project: {firebaseConfig.projectId}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleSyncFromServer()}
            className="h-9 px-3.5 border border-[#1B43D6] text-[#1B43D6] bg-white hover:bg-[#1B43D6] hover:text-white transition-colors text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Đang đồng bộ...' : 'Đồng bộ Server → DB'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleExportFullBackupJson()}
            className="h-9 px-3.5 bg-[#141413] text-white hover:bg-[#1B43D6] transition-colors text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Tải sao lưu JSON</span>
          </button>
        </div>
      </div>

      {syncMsg && (
        <div className="p-3 bg-white border border-[#1B43D6] text-xs text-[#1B43D6]">
          {syncMsg}
        </div>
      )}

      {/* 12 Collections Inventory Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {collectionsSummary.map((col) => (
          <div key={col.name} className="bg-white border border-[#DCDCD6] p-3.5 space-y-1">
            <p className="text-[11px] font-mono-tabular text-[#5A5A54] truncate">{col.name}</p>
            <p className="text-xs font-medium text-[#141413] truncate">{col.label}</p>
            <p className="font-mono-tabular text-lg font-semibold text-[#141413]">{col.count}</p>
          </div>
        ))}
      </div>

      {/* Sub-Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center border border-[#DCDCD6] bg-white">
          {(
            [
              { id: 'ledger', label: `Sổ cái thanh toán (${paymentLedger.length})` },
              { id: 'shipping', label: `Nhật ký GHN (${shippingEvents.length})` },
              { id: 'logs', label: `Nhật ký hoạt động (${activityLogs.length})` },
              { id: 'settings', label: 'Cấu hình lưu trữ' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3.5 py-2 text-xs font-medium cursor-pointer ${
                subTab === t.id ? 'bg-[#141413] text-white' : 'text-[#5A5A54] hover:text-[#141413]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {subTab !== 'settings' && (
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-[#6B6B64] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm mã đơn, vận đơn, thao tác..."
              className="w-full h-9 pl-8 pr-3 bg-white border border-[#DCDCD6] text-xs focus:outline-none focus:border-[#141413]"
            />
          </div>
        )}
      </div>

      {/* Sub-Tab 1: Payment Ledger */}
      {subTab === 'ledger' && (
        <div className="bg-white border border-[#DCDCD6] overflow-x-auto">
          {filteredLedger.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#5A5A54]">
              Chưa có bản ghi thanh toán nào trong collection payment_ledger.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#DCDCD6] bg-[#F9F9F7] text-[#5A5A54]">
                  <th className="py-3 px-4 font-medium">Mã đơn</th>
                  <th className="py-3 px-4 font-medium">Ngân hàng / Cổng</th>
                  <th className="py-3 px-4 font-medium">Mã tham chiếu</th>
                  <th className="py-3 px-4 font-medium text-right">Số tiền nhận</th>
                  <th className="py-3 px-4 font-medium">Nguồn ghi</th>
                  <th className="py-3 px-4 font-medium text-right">Thời gian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECECE7]">
                {filteredLedger.map((tx) => (
                  <tr key={tx.orderCode} className="hover:bg-[#F9F9F7]">
                    <td className="py-3 px-4 font-mono-tabular font-semibold text-[#141413]">
                      #{tx.orderCode}
                    </td>
                    <td className="py-3 px-4 text-[#3A3A35]">{tx.gateway}</td>
                    <td className="py-3 px-4 font-mono-tabular text-[#5A5A54]">
                      {tx.referenceCode || tx.sepayTransactionId || '—'}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular font-semibold text-right text-emerald-700">
                      {formatVnd(tx.paidAmount)}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-[#5A5A54]">{tx.source}</td>
                    <td className="py-3 px-4 font-mono-tabular text-right text-[#5A5A54]">
                      {formatDateTime(tx.paidAtIso || tx.updatedAtIso)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Sub-Tab 2: Shipping Events */}
      {subTab === 'shipping' && (
        <div className="bg-white border border-[#DCDCD6] overflow-x-auto">
          {filteredShipping.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#5A5A54]">
              Chưa có sự kiện vận chuyển nào trong collection shipping_events.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#DCDCD6] bg-[#F9F9F7] text-[#5A5A54]">
                  <th className="py-3 px-4 font-medium">Mã đơn</th>
                  <th className="py-3 px-4 font-medium">Mã vận đơn</th>
                  <th className="py-3 px-4 font-medium">Trạng thái GHN</th>
                  <th className="py-3 px-4 font-medium">Mô tả</th>
                  <th className="py-3 px-4 font-medium">Nguồn</th>
                  <th className="py-3 px-4 font-medium text-right">Thời gian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECECE7]">
                {filteredShipping.map((ev) => (
                  <tr key={ev.id} className="hover:bg-[#F9F9F7]">
                    <td className="py-3 px-4 font-mono-tabular font-semibold text-[#141413]">
                      #{ev.clientOrderCode || '—'}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-[#1B43D6]">
                      {ev.trackingCode || '—'}
                    </td>
                    <td className="py-3 px-4 font-medium text-[#141413]">
                      {ev.ghnStatusLabel || ev.ghnStatus}
                    </td>
                    <td className="py-3 px-4 text-[#4A4A44] max-w-xs truncate">
                      {ev.description}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-[#5A5A54]">{ev.source}</td>
                    <td className="py-3 px-4 font-mono-tabular text-right text-[#5A5A54]">
                      {formatDateTime(ev.receivedAtIso || ev.createdAtIso)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Sub-Tab 3: Activity Logs */}
      {subTab === 'logs' && (
        <div className="bg-white border border-[#DCDCD6] overflow-x-auto">
          {filteredLogs.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#5A5A54]">
              Chưa có nhật ký hoạt động nào trong collection activity_logs.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#DCDCD6] bg-[#F9F9F7] text-[#5A5A54]">
                  <th className="py-3 px-4 font-medium">Thời gian</th>
                  <th className="py-3 px-4 font-medium">Vai trò</th>
                  <th className="py-3 px-4 font-medium">Hành động</th>
                  <th className="py-3 px-4 font-medium">Đối tượng</th>
                  <th className="py-3 px-4 font-medium">Nội dung chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECECE7]">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#F9F9F7]">
                    <td className="py-3 px-4 font-mono-tabular text-[#5A5A54] whitespace-nowrap">
                      {formatDateTime(log.createdAtIso)}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular">
                      <span
                        className={
                          log.actorRole === 'ADMIN'
                            ? 'text-[#1B43D6] font-semibold'
                            : 'text-[#141413]'
                        }
                      >
                        {log.actorRole}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-[#141413]">{log.action}</td>
                    <td className="py-3 px-4 font-mono-tabular text-[#5A5A54]">
                      {log.targetType} · {log.targetId}
                    </td>
                    <td className="py-3 px-4 text-[#3A3A35]">{log.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Sub-Tab 4: Store Settings */}
      {subTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={(e) => void handleSaveSettingsForm(e)}
            className="bg-white border border-[#DCDCD6] p-6 space-y-4"
          >
            <h3 className="text-sm font-semibold text-[#141413]">
              Thông báo đầu trang cửa hàng (store_settings/default)
            </h3>
            <label className="flex items-center gap-2 text-xs text-[#141413] cursor-pointer">
              <input
                type="checkbox"
                checked={announcementEnabled}
                onChange={(e) => setAnnouncementEnabled(e.target.checked)}
                className="w-4 h-4 accent-[#141413]"
              />
              <span>Hiển thị thanh thông báo trên trang bán hàng</span>
            </label>
            <div>
              <label className="block text-xs text-[#5A5A54] mb-1">
                Nội dung thông báo (tối đa 240 ký tự)
              </label>
              <input
                type="text"
                maxLength={240}
                value={announcementText}
                onChange={(e) => setAnnouncementText(e.target.value)}
                placeholder="VD: Miễn phí vận chuyển toàn quốc cho đơn từ 5.000.000đ"
                className="w-full h-10 px-3 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
              />
            </div>
            <button
              type="submit"
              disabled={savingSettings}
              className="h-10 px-5 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingSettings ? 'Đang lưu...' : 'Lưu cấu hình'}</span>
            </button>
          </form>

          <div className="bg-white border border-[#DCDCD6] p-6 space-y-4">
            <h3 className="text-sm font-semibold text-[#141413]">
              Mã ưu đãi mặc định đã ẩn ({storeSettings.deletedVoucherCodes.length})
            </h3>
            {storeSettings.deletedVoucherCodes.length === 0 ? (
              <p className="text-xs text-[#5A5A54]">
                Không có mã ưu đãi mặc định nào đang bị ẩn.
              </p>
            ) : (
              <div className="divide-y divide-[#ECECE7] border border-[#DCDCD6]">
                {storeSettings.deletedVoucherCodes.map((code) => (
                  <div
                    key={code}
                    className="px-4 py-2.5 flex items-center justify-between text-xs"
                  >
                    <span className="font-mono-tabular font-semibold text-[#141413]">{code}</span>
                    <button
                      type="button"
                      onClick={() => void handleRestoreDeletedVoucher(code)}
                      className="text-[#1B43D6] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Khôi phục</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
