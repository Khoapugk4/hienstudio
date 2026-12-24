import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { Edit3, Search, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { PRODUCT_CATEGORY_OPTIONS } from '../data/catalog';
import { db } from '../lib/firebase';
import { formatDateTime, formatVnd } from '../lib/format';
import {
  pushNotification,
  QUOTE_STATUS_COLORS,
  QUOTE_STATUS_LABELS,
} from '../lib/notifications';
import type {
  CustomQuoteRecord,
  CustomQuoteStatus,
  ProductCategory,
} from '../types/store';

interface QuotesManagementPanelProps {
  canDelete: boolean;
  onToast: (msg: string) => void;
}

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (val && typeof val === 'object' && 'seconds' in val) {
    return new Date((val as { seconds: number }).seconds * 1000).toISOString();
  }
  return new Date().toISOString();
}

function mapQuoteDoc(id: string, data: Record<string, unknown>): CustomQuoteRecord {
  const rawStatus = String(data.status || 'SUBMITTED');
  const status: CustomQuoteStatus =
    rawStatus === 'SUBMITTED' ||
    rawStatus === 'QUOTING' ||
    rawStatus === 'QUOTED' ||
    rawStatus === 'APPROVED' ||
    rawStatus === 'DECLINED'
      ? rawStatus
      : 'SUBMITTED';

  const rawCategory = String(data.category || 'Đèn kiến trúc');
  const category: Exclude<ProductCategory, 'Tất cả'> = PRODUCT_CATEGORY_OPTIONS.includes(
    rawCategory as Exclude<ProductCategory, 'Tất cả'>,
  )
    ? (rawCategory as Exclude<ProductCategory, 'Tất cả'>)
    : 'Đèn kiến trúc';

  return {
    id,
    quoteCode: String(data.quoteCode || id),
    userId: String(data.userId || ''),
    customerName: String(data.customerName || ''),
    customerPhone: String(data.customerPhone || ''),
    customerEmail: String(data.customerEmail || ''),
    category,
    referenceProductId: data.referenceProductId ? String(data.referenceProductId) : undefined,
    referenceProductName: data.referenceProductName ? String(data.referenceProductName) : undefined,
    dimensions: String(data.dimensions || ''),
    materialNote: String(data.materialNote || ''),
    quantity: Number(data.quantity || 1),
    budgetRange: String(data.budgetRange || ''),
    targetDate: String(data.targetDate || ''),
    description: String(data.description || ''),
    status,
    quotedPrice: typeof data.quotedPrice === 'number' ? data.quotedPrice : undefined,
    quotedLeadTime: data.quotedLeadTime ? String(data.quotedLeadTime) : undefined,
    workshopNote: data.workshopNote ? String(data.workshopNote) : undefined,
    updatedBy: data.updatedBy ? String(data.updatedBy) : undefined,
    createdAtIso: tsToIso(data.createdAt),
    updatedAtIso: tsToIso(data.updatedAt),
  };
}

export function QuotesManagementPanel({
  canDelete,
  onToast,
}: QuotesManagementPanelProps) {
  const { user, isStaffOrAdmin } = useAuth();

  const [quotes, setQuotes] = useState<CustomQuoteRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | CustomQuoteStatus>('ALL');

  const [editing, setEditing] = useState<CustomQuoteRecord | null>(null);
  const [fStatus, setFStatus] = useState<CustomQuoteStatus>('QUOTED');
  const [fPrice, setFPrice] = useState('');
  const [fLeadTime, setFLeadTime] = useState('');
  const [fWorkshopNote, setFWorkshopNote] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<CustomQuoteRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!isStaffOrAdmin) return;
    setLoading(true);
    const unsub = onSnapshot(
      query(collection(db, 'custom_quotes'), limit(100)),
      (snap) => {
        const list = snap.docs
          .map((d) => mapQuoteDoc(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
        setQuotes(list);
        setLoading(false);
      },
      (err) => {
        console.error('QuotesManagementPanel listener error:', err);
        setLoading(false);
        onToast('Không thể tải danh sách yêu cầu báo giá.');
      },
    );
    return unsub;
  }, [isStaffOrAdmin, onToast]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return quotes.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (q) {
        const hay = `${item.quoteCode} ${item.customerName} ${item.customerPhone} ${item.customerEmail} ${item.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [quotes, search, statusFilter]);

  const openEditor = (quote: CustomQuoteRecord) => {
    setEditing(quote);
    setFStatus(quote.status === 'SUBMITTED' ? 'QUOTED' : quote.status);
    setFPrice(quote.quotedPrice !== undefined ? String(quote.quotedPrice) : '');
    setFLeadTime(quote.quotedLeadTime || '');
    setFWorkshopNote(quote.workshopNote || '');
  };

  const handleSaveQuote = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing || !user) return;

    const cleanPriceStr = fPrice.trim();
    let parsedPrice: number | undefined;
    if (cleanPriceStr !== '') {
      parsedPrice = Number(cleanPriceStr);
      if (!Number.isFinite(parsedPrice) || parsedPrice < 0 || parsedPrice > 50000000000) {
        onToast('Giá báo phải là số hợp lệ từ 0 đến 50 tỷ VNĐ.');
        return;
      }
      parsedPrice = Math.round(parsedPrice);
    }

    const cleanLeadTime = fLeadTime.trim().slice(0, 120);
    const cleanNote = fWorkshopNote.trim().slice(0, 500);

    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        status: fStatus,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      };
      if (parsedPrice !== undefined) payload.quotedPrice = parsedPrice;
      if (cleanLeadTime) payload.quotedLeadTime = cleanLeadTime;
      if (cleanNote) payload.workshopNote = cleanNote;

      await updateDoc(doc(db, 'custom_quotes', editing.id), payload);

      void pushNotification({
        recipientUid: editing.userId,
        senderUid: user.uid,
        type: 'QUOTE_UPDATED',
        title: `Cập nhật báo giá #${editing.quoteCode}`,
        body:
          parsedPrice !== undefined
            ? `Trạng thái: ${QUOTE_STATUS_LABELS[fStatus]} · Báo giá ${formatVnd(parsedPrice)}`
            : `Trạng thái: ${QUOTE_STATUS_LABELS[fStatus]}`,
        linkPath: '/bespoke',
      });

      onToast(`Đã cập nhật báo giá #${editing.quoteCode}.`);
      setEditing(null);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể cập nhật báo giá.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !canDelete) return;
    setDeleting(true);
    try {
      await deleteDoc(doc(db, 'custom_quotes', deleteTarget.id));
      onToast(`Đã xóa yêu cầu báo giá #${deleteTarget.quoteCode}.`);
      setDeleteTarget(null);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể xóa báo giá.');
    } finally {
      setDeleting(false);
    }
  };

  const counts = useMemo(
    () => ({
      submitted: quotes.filter((q) => q.status === 'SUBMITTED').length,
      quoted: quotes.filter((q) => q.status === 'QUOTED').length,
      approved: quotes.filter((q) => q.status === 'APPROVED').length,
    }),
    [quotes],
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-2.5 sm:gap-4">
        <div className="bg-white border border-[#DCDCD6] p-4 space-y-1">
          <p className="text-xs text-[#5A5A54]">Chờ tiếp nhận</p>
          <p className="font-mono-tabular text-xl sm:text-2xl font-semibold text-[#D97706]">
            {counts.submitted}
          </p>
        </div>
        <div className="bg-white border border-[#DCDCD6] p-4 space-y-1">
          <p className="text-xs text-[#5A5A54]">Đã gửi báo giá</p>
          <p className="font-mono-tabular text-xl sm:text-2xl font-semibold text-[#1B43D6]">
            {counts.quoted}
          </p>
        </div>
        <div className="bg-white border border-[#DCDCD6] p-4 space-y-1">
          <p className="text-xs text-[#5A5A54]">Khách đã duyệt</p>
          <p className="font-mono-tabular text-xl sm:text-2xl font-semibold text-[#16A34A]">
            {counts.approved}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-[#6B6B64] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm mã báo giá, tên, SĐT, email..."
            className="w-full h-10 pl-9 pr-3 bg-white border border-[#DCDCD6] text-xs"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'ALL' | CustomQuoteStatus)}
          className="h-10 px-3 bg-white border border-[#DCDCD6] text-xs cursor-pointer"
        >
          <option value="ALL">Tất cả trạng thái</option>
          <option value="SUBMITTED">Chờ tiếp nhận</option>
          <option value="QUOTING">Đang tính báo giá</option>
          <option value="QUOTED">Đã gửi báo giá</option>
          <option value="APPROVED">Đã duyệt báo giá</option>
          <option value="DECLINED">Đã từ chối</option>
        </select>
      </div>

      <div className="bg-white border border-[#DCDCD6] overflow-x-auto">
        <table className="w-full min-w-[740px] text-xs text-left">
          <thead className="bg-[#F4F4F1] text-[#5A5A54] border-b border-[#DCDCD6] whitespace-nowrap">
            <tr>
              <th className="px-4 py-3 font-medium">Mã YC</th>
              <th className="px-4 py-3 font-medium">Khách hàng</th>
              <th className="px-4 py-3 font-medium">Hạng mục &amp; KT</th>
              <th className="px-4 py-3 font-medium text-right">SL</th>
              <th className="px-4 py-3 font-medium text-right">Giá báo</th>
              <th className="px-4 py-3 font-medium">Trạng thái</th>
              <th className="px-4 py-3 font-medium text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E5DF]">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-[#5A5A54]">
                  Đang tải danh sách báo giá...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-[#5A5A54]">
                  Chưa có yêu cầu báo giá phù hợp.
                </td>
              </tr>
            ) : (
              filtered.map((q) => (
                <tr key={q.id} className="hover:bg-[#F4F4F1]/50">
                  <td className="px-4 py-3 font-mono-tabular font-semibold whitespace-nowrap">
                    <div>#{q.quoteCode}</div>
                    <div className="text-[10px] font-normal text-[#5A5A54]">
                      {formatDateTime(q.createdAtIso)}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-[#141413]">{q.customerName}</div>
                    <div className="font-mono-tabular text-[#5A5A54]">{q.customerPhone}</div>
                  </td>
                  <td className="px-4 py-3 max-w-[240px]">
                    <div className="font-medium text-[#141413]">{q.category}</div>
                    <div className="text-[#5A5A54] break-words">{q.dimensions}</div>
                  </td>
                  <td className="px-4 py-3 font-mono-tabular text-right whitespace-nowrap">
                    {q.quantity}
                  </td>
                  <td className="px-4 py-3 font-mono-tabular text-right font-medium whitespace-nowrap">
                    {q.quotedPrice !== undefined ? formatVnd(q.quotedPrice) : '—'}
                  </td>
                  <td className={`px-4 py-3 font-semibold whitespace-nowrap ${QUOTE_STATUS_COLORS[q.status]}`}>
                    {QUOTE_STATUS_LABELS[q.status]}
                  </td>
                  <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openEditor(q)}
                      className="h-8 px-2.5 border border-[#DCDCD6] bg-white hover:border-[#141413] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Báo giá</span>
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(q)}
                        className="h-8 px-2.5 border border-[#DC2626] text-[#DC2626] hover:bg-[#FEF2F2] inline-flex items-center cursor-pointer"
                        title="Xóa yêu cầu báo giá"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Edit / Quote Response Modal */}
      {editing && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-0 sm:p-4"
        >
          <div className="w-full max-w-lg bg-white border-0 sm:border sm:border-[#DCDCD6] h-[100dvh] sm:h-auto sm:max-h-[90vh] overflow-y-auto p-4 sm:p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[#E5E5DF] pb-3">
              <div>
                <p className="text-[11px] font-mono-tabular text-[#1B43D6] font-semibold">
                  #{editing.quoteCode}
                </p>
                <h2 className="font-display text-2xl font-semibold text-[#141413]">
                  Phản hồi báo giá
                </h2>
              </div>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setEditing(null)}
                className="p-1 text-[#5A5A54] hover:text-[#141413] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-[#F4F4F1] border border-[#DCDCD6] p-4 space-y-1.5 text-xs">
              <p>
                <strong>Khách:</strong> {editing.customerName} · {editing.customerPhone}
              </p>
              {editing.customerEmail && (
                <p>
                  <strong>Email:</strong> {editing.customerEmail}
                </p>
              )}
              <p>
                <strong>Hạng mục:</strong> {editing.category} · <strong>SL:</strong> {editing.quantity}
              </p>
              <p>
                <strong>Kích thước:</strong> {editing.dimensions}
              </p>
              {editing.referenceProductName && (
                <p>
                  <strong>Mẫu tham khảo:</strong> {editing.referenceProductName}
                </p>
              )}
              {editing.materialNote && (
                <p>
                  <strong>Chất liệu:</strong> {editing.materialNote}
                </p>
              )}
              {editing.budgetRange && (
                <p>
                  <strong>Ngân sách:</strong> {editing.budgetRange}
                </p>
              )}
              {editing.targetDate && (
                <p>
                  <strong>Hạn bàn giao:</strong> {editing.targetDate}
                </p>
              )}
              {editing.description && (
                <p className="pt-1 border-t border-[#DCDCD6] break-words">
                  {editing.description}
                </p>
              )}
            </div>

            <form onSubmit={(e) => void handleSaveQuote(e)} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium">Trạng thái xử lý</label>
                  <select
                    value={fStatus}
                    onChange={(e) => setFStatus(e.target.value as CustomQuoteStatus)}
                    className="w-full h-10 px-3 border border-[#DCDCD6] bg-white text-xs cursor-pointer"
                  >
                    <option value="SUBMITTED">Chờ tiếp nhận</option>
                    <option value="QUOTING">Đang tính báo giá</option>
                    <option value="QUOTED">Đã gửi báo giá</option>
                    <option value="APPROVED">Đã duyệt báo giá</option>
                    <option value="DECLINED">Đã từ chối</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">Giá báo dự kiến (VNĐ)</label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={fPrice}
                    onChange={(e) => setFPrice(e.target.value)}
                    placeholder="Ví dụ: 18500000"
                    className="w-full h-10 px-3 border border-[#DCDCD6] text-xs font-mono-tabular"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Tiến độ sản xuất dự kiến</label>
                <input
                  value={fLeadTime}
                  onChange={(e) => setFLeadTime(e.target.value)}
                  placeholder="Ví dụ: 14 – 20 ngày làm việc"
                  className="w-full h-10 px-3 border border-[#DCDCD6] text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Ghi chú từ xưởng</label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={fWorkshopNote}
                  onChange={(e) => setFWorkshopNote(e.target.value)}
                  placeholder="Điều khoản đặt cọc, vận chuyển, vật tư tương đương..."
                  className="w-full p-3 border border-[#DCDCD6] text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="h-10 px-4 border border-[#DCDCD6] text-xs font-medium cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 px-5 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Đang gửi...' : 'Lưu & gửi thông báo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* In-app Delete Confirmation Modal (Admin only) */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm bg-white border border-[#DCDCD6] p-6 space-y-5">
            <div className="space-y-1.5">
              <h2 className="font-display text-2xl font-semibold text-[#141413]">
                Xác nhận xóa
              </h2>
              <p className="text-xs text-[#4A4A44] leading-relaxed">
                Bạn có chắc muốn xóa vĩnh viễn yêu cầu báo giá{' '}
                <strong>#{deleteTarget.quoteCode}</strong>? Thao tác này không thể hoàn tác.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="h-10 px-4 border border-[#DCDCD6] text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="h-10 px-5 bg-[#DC2626] text-white text-xs font-medium hover:bg-[#991B1B] cursor-pointer disabled:opacity-50"
              >
                {deleting ? 'Đang xóa...' : 'Xác nhận xóa'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
