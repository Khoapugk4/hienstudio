import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { Check, MessageSquare, Ruler, Send, X } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { PRODUCT_CATEGORY_OPTIONS } from '../data/catalog';
import { db } from '../lib/firebase';
import { formatDateTime, formatVnd } from '../lib/format';
import {
  pushNotification,
  QUOTE_STATUS_COLORS,
  QUOTE_STATUS_LABELS,
  STAFF_ADMIN_INBOX,
} from '../lib/notifications';
import type {
  CustomQuoteRecord,
  CustomQuoteStatus,
  Product,
  ProductCategory,
} from '../types/store';

interface BespokeQuotePageProps {
  products: Product[];
  onOpenChat: () => void;
  onToast: (msg: string) => void;
}

const CATEGORIES = PRODUCT_CATEGORY_OPTIONS;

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

export function BespokeQuotePage({
  products,
  onOpenChat,
  onToast,
}: BespokeQuotePageProps) {
  const { user, profile, isLocked } = useAuth();
  const navigate = useNavigate();

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [category, setCategory] = useState<Exclude<ProductCategory, 'Tất cả'>>('Đèn kiến trúc');
  const [referenceProductId, setReferenceProductId] = useState('');
  const [dimensions, setDimensions] = useState('');
  const [materialNote, setMaterialNote] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [budgetRange, setBudgetRange] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [myQuotes, setMyQuotes] = useState<CustomQuoteRecord[]>([]);
  const [loadingQuotes, setLoadingQuotes] = useState(false);
  const [respondingId, setRespondingId] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setCustomerName((prev) => prev || profile.fullName || profile.displayName || '');
      setCustomerPhone((prev) => prev || profile.phone || '');
    } else if (user?.displayName) {
      setCustomerName((prev) => prev || user.displayName || '');
    }
  }, [profile, user]);

  useEffect(() => {
    if (!user || isLocked) {
      setMyQuotes([]);
      setLoadingQuotes(false);
      return;
    }
    setLoadingQuotes(true);
    const unsub = onSnapshot(
      query(
        collection(db, 'custom_quotes'),
        where('userId', '==', user.uid),
        limit(30),
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => mapQuoteDoc(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
        setMyQuotes(list);
        setLoadingQuotes(false);
      },
      (err) => {
        console.warn('My quotes listener error:', err);
        setLoadingQuotes(false);
      },
    );
    return unsub;
  }, [user, isLocked]);

  const refProducts = useMemo(
    () => products.filter((p) => p.isPublished !== false && p.active !== false),
    [products],
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      onToast('Vui lòng đăng nhập để gửi và theo dõi yêu cầu báo giá chế tác.');
      navigate('/login', { state: { from: '/bespoke' } });
      return;
    }
    if (isLocked) {
      onToast('Tài khoản đang bị khóa, không thể gửi yêu cầu mới.');
      return;
    }

    const cleanName = customerName.trim();
    const cleanPhone = customerPhone.trim();
    const cleanDim = dimensions.trim();
    const parsedQty = Math.round(Number(quantity));
    const cleanMaterial = materialNote.trim();
    const cleanBudget = budgetRange.trim();
    const cleanTarget = targetDate.trim();
    const cleanDesc = description.trim();

    if (cleanName.length < 2) {
      onToast('Họ tên hoặc đơn vị liên hệ cần tối thiểu 2 ký tự.');
      return;
    }
    if (cleanPhone.length < 8 || cleanPhone.length > 24) {
      onToast('Số điện thoại liên hệ cần từ 8 đến 24 ký tự.');
      return;
    }
    if (cleanDim.length < 2) {
      onToast('Vui lòng ghi kích thước mong muốn (tối thiểu 2 ký tự).');
      return;
    }
    if (!Number.isInteger(parsedQty) || parsedQty < 1 || parsedQty > 10000) {
      onToast('Số lượng phải là số nguyên từ 1 đến 10.000.');
      return;
    }

    const selectedRef = refProducts.find((p) => p.id === referenceProductId);
    const quoteId = `bq_${Date.now()}_${Math.floor(100 + Math.random() * 899)}`;
    const quoteCode = `BQ${String(Date.now()).slice(-6)}`;

    setSubmitting(true);
    try {
      await setDoc(doc(db, 'custom_quotes', quoteId), {
        id: quoteId,
        quoteCode,
        userId: user.uid,
        customerName: cleanName.slice(0, 100),
        customerPhone: cleanPhone.slice(0, 24),
        customerEmail: (profile?.email || user.email || '').trim().slice(0, 160),
        category,
        ...(selectedRef
          ? {
              referenceProductId: selectedRef.id.slice(0, 64),
              referenceProductName: selectedRef.name.slice(0, 120),
            }
          : {}),
        dimensions: cleanDim.slice(0, 160),
        ...(cleanMaterial ? { materialNote: cleanMaterial.slice(0, 200) } : {}),
        quantity: parsedQty,
        ...(cleanBudget ? { budgetRange: cleanBudget.slice(0, 120) } : {}),
        ...(cleanTarget ? { targetDate: cleanTarget.slice(0, 48) } : {}),
        ...(cleanDesc ? { description: cleanDesc.slice(0, 1000) } : {}),
        status: 'SUBMITTED',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      void pushNotification({
        recipientUid: STAFF_ADMIN_INBOX,
        senderUid: user.uid,
        type: 'QUOTE_NEW',
        title: `Yêu cầu báo giá mới #${quoteCode}`,
        body: `${cleanName} · ${category} · SL ${parsedQty} · KT ${cleanDim}`,
        linkPath: '/staff/quotes',
      });

      setDimensions('');
      setMaterialNote('');
      setQuantity('1');
      setBudgetRange('');
      setTargetDate('');
      setDescription('');
      setReferenceProductId('');
      onToast(`Đã gửi yêu cầu chế tác #${quoteCode}. Xưởng sẽ phản hồi báo giá sớm.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể gửi yêu cầu báo giá.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRespondQuote = async (
    quote: CustomQuoteRecord,
    decision: 'APPROVED' | 'DECLINED',
  ) => {
    if (!user || isLocked) return;
    setRespondingId(quote.id);
    try {
      await updateDoc(doc(db, 'custom_quotes', quote.id), {
        status: decision,
        updatedAt: serverTimestamp(),
      });
      void pushNotification({
        recipientUid: STAFF_ADMIN_INBOX,
        senderUid: user.uid,
        type: 'QUOTE_UPDATED',
        title:
          decision === 'APPROVED'
            ? `Khách đã duyệt báo giá #${quote.quoteCode}`
            : `Khách đã từ chối báo giá #${quote.quoteCode}`,
        body: `${quote.customerName} phản hồi cho hạng mục ${quote.category}.`,
        linkPath: '/staff/quotes',
      });
      onToast(
        decision === 'APPROVED'
          ? `Đã đồng ý báo giá #${quote.quoteCode}. Xưởng sẽ liên hệ chốt tiến độ.`
          : `Đã từ chối báo giá #${quote.quoteCode}.`,
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể cập nhật phản hồi báo giá.');
    } finally {
      setRespondingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1320px] px-4 sm:px-8 py-8 sm:py-12 space-y-8">
      <div className="border-b border-[#DCDCD6] pb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-mono-tabular text-[#1B43D6] font-semibold">
            ĐẶT CHẾ TÁC &amp; DỰ ÁN B2B
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-semibold text-[#141413] tracking-tight">
            Chế tác theo yêu cầu
          </h1>
          <p className="text-sm text-[#4A4A44] leading-relaxed">
            Gửi thông số kích thước, chất liệu hoặc số lượng dự án cho studio kiến trúc, khách
            sạn và không gian nhà ở. Xưởng báo giá trực tiếp và cập nhật trạng thái ngay tại đây.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenChat}
          className="w-full sm:w-auto h-10 px-4 border border-[#141413] bg-white text-[#141413] text-xs font-medium hover:bg-[#141413] hover:text-white transition-colors inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
        >
          <MessageSquare className="w-4 h-4" />
          <span>Trao đổi qua Chat</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Request Form */}
        <section className="lg:col-span-7 bg-white border border-[#DCDCD6] p-4 sm:p-7 space-y-5">
          <div className="flex items-center gap-2 border-b border-[#E5E5DF] pb-3">
            <Ruler className="w-4 h-4 text-[#1B43D6]" />
            <h2 className="text-base font-semibold text-[#141413]">
              Thông tin yêu cầu báo giá
            </h2>
          </div>

          {!user && (
            <div className="p-4 bg-[#F4F4F1] border border-[#DCDCD6] flex flex-wrap items-center justify-between gap-3 text-xs">
              <p className="text-[#4A4A44]">
                Đăng nhập tài khoản để gửi yêu cầu và theo dõi báo giá theo thời gian thực.
              </p>
              <button
                type="button"
                onClick={() => navigate('/login', { state: { from: '/bespoke' } })}
                className="h-9 px-4 bg-[#141413] text-white font-medium hover:bg-[#1B43D6] transition-colors cursor-pointer whitespace-nowrap"
              >
                Đăng nhập
              </button>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#141413]">
                  Họ tên / Đơn vị liên hệ *
                </label>
                <input
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Ví dụ: Nguyễn Minh / Studio ABC"
                  className="w-full h-10 px-3 bg-white border border-[#DCDCD6] text-xs focus:outline-none focus:border-[#141413]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#141413]">
                  Số điện thoại *
                </label>
                <input
                  required
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="0901 234 567"
                  className="w-full h-10 px-3 bg-white border border-[#DCDCD6] text-xs font-mono-tabular focus:outline-none focus:border-[#141413]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#141413]">Hạng mục chế tác *</label>
                <select
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as Exclude<ProductCategory, 'Tất cả'>)
                  }
                  className="w-full h-10 px-3 bg-white border border-[#DCDCD6] text-xs cursor-pointer focus:outline-none focus:border-[#141413]"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#141413]">
                  Sản phẩm mẫu tham khảo (tùy chọn)
                </label>
                <select
                  value={referenceProductId}
                  onChange={(e) => setReferenceProductId(e.target.value)}
                  className="w-full h-10 px-3 bg-white border border-[#DCDCD6] text-xs cursor-pointer focus:outline-none focus:border-[#141413]"
                >
                  <option value="">Thiết kế mới hoàn toàn</option>
                  {refProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} · {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-medium text-[#141413]">
                  Kích thước mong muốn *
                </label>
                <input
                  required
                  value={dimensions}
                  onChange={(e) => setDimensions(e.target.value)}
                  placeholder="Ví dụ: Dài 120cm x Cao 35cm"
                  className="w-full h-10 px-3 bg-white border border-[#DCDCD6] text-xs focus:outline-none focus:border-[#141413]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#141413]">Số lượng *</label>
                <input
                  required
                  type="number"
                  min={1}
                  max={10000}
                  step={1}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full h-10 px-3 bg-white border border-[#DCDCD6] text-xs font-mono-tabular focus:outline-none focus:border-[#141413]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#141413]">
                  Chất liệu / màu men mong muốn
                </label>
                <input
                  value={materialNote}
                  onChange={(e) => setMaterialNote(e.target.value)}
                  placeholder="Gỗ sồi hun khói, men tro nhám..."
                  className="w-full h-10 px-3 bg-white border border-[#DCDCD6] text-xs focus:outline-none focus:border-[#141413]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#141413]">
                  Ngân sách dự kiến
                </label>
                <input
                  value={budgetRange}
                  onChange={(e) => setBudgetRange(e.target.value)}
                  placeholder="Ví dụ: 15 – 25 triệu VNĐ"
                  className="w-full h-10 px-3 bg-white border border-[#DCDCD6] text-xs focus:outline-none focus:border-[#141413]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-[#141413]">
                Thời gian bàn giao dự kiến
              </label>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="w-full sm:w-64 h-10 px-3 bg-white border border-[#DCDCD6] text-xs font-mono-tabular focus:outline-none focus:border-[#141413]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-[#141413]">
                Mô tả chi tiết &amp; lưu ý không gian
              </label>
              <textarea
                rows={4}
                maxLength={1000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ghi chú ánh sáng, vị trí lắp đặt, yêu cầu đóng kiện dự án hoặc xuất hóa đơn VAT..."
                className="w-full p-3 bg-white border border-[#DCDCD6] text-xs focus:outline-none focus:border-[#141413]"
              />
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[11px] text-[#5A5A54]">
                Không phát sinh chi phí khi nhận báo giá sơ bộ từ xưởng.
              </p>
              <button
                type="submit"
                disabled={submitting || isLocked}
                className="w-full sm:w-auto h-11 px-6 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? 'Đang gửi...' : 'Gửi yêu cầu báo giá'}</span>
              </button>
            </div>
          </form>
        </section>

        {/* Right: Process + My Quotes */}
        <aside className="lg:col-span-5 space-y-6">
          <div className="bg-[#141413] text-[#F4F4F1] p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-2xl font-semibold text-white">
              Quy trình xưởng 3 bước
            </h2>
            <ol className="space-y-3 text-xs leading-relaxed text-[#D4D4CC]">
              <li className="border-t border-[#2D2D2A] pt-3">
                <span className="font-mono-tabular text-[#7E9BFF] font-semibold">01.</span>{' '}
                Tiếp nhận kích thước, chất liệu và số lượng dự án.
              </li>
              <li className="border-t border-[#2D2D2A] pt-3">
                <span className="font-mono-tabular text-[#7E9BFF] font-semibold">02.</span>{' '}
                Xưởng tính định mức vật tư và gửi báo giá kèm tiến độ sản xuất.
              </li>
              <li className="border-t border-[#2D2D2A] pt-3">
                <span className="font-mono-tabular text-[#7E9BFF] font-semibold">03.</span>{' '}
                Khách hàng bấm duyệt báo giá ngay trên trang để chốt lịch chế tác.
              </li>
            </ol>
          </div>

          <div className="bg-white border border-[#DCDCD6] p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E5E5DF] pb-3">
              <h2 className="text-sm font-semibold text-[#141413]">
                Yêu cầu chế tác của tôi ({myQuotes.length})
              </h2>
            </div>

            {!user ? (
              <p className="text-xs text-[#5A5A54] leading-relaxed">
                Đăng nhập để xem lịch sử báo giá và duyệt báo giá trực tiếp từ xưởng.
              </p>
            ) : loadingQuotes ? (
              <p className="text-xs text-[#5A5A54]">Đang tải danh sách yêu cầu...</p>
            ) : myQuotes.length === 0 ? (
              <p className="text-xs text-[#5A5A54]">
                Bạn chưa gửi yêu cầu chế tác nào.
              </p>
            ) : (
              <div className="space-y-4 max-h-[540px] overflow-y-auto pr-1">
                {myQuotes.map((q) => (
                  <article
                    key={q.id}
                    className="border border-[#DCDCD6] bg-[#F4F4F1]/40 p-4 space-y-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono-tabular font-semibold text-[#141413]">
                        #{q.quoteCode}
                      </span>
                      <span className={`font-semibold ${QUOTE_STATUS_COLORS[q.status]}`}>
                        {QUOTE_STATUS_LABELS[q.status]}
                      </span>
                    </div>
                    <div className="space-y-1 text-[#4A4A44]">
                      <p className="font-medium text-[#141413]">
                        {q.category} · SL {q.quantity}
                      </p>
                      <p className="break-words">Kích thước: {q.dimensions}</p>
                      {q.referenceProductName && (
                        <p className="break-words">Mẫu tham khảo: {q.referenceProductName}</p>
                      )}
                      <p className="font-mono-tabular text-[11px] text-[#5A5A54]">
                        Gửi lúc {formatDateTime(q.createdAtIso)}
                      </p>
                    </div>

                    {(q.quotedPrice !== undefined || q.quotedLeadTime || q.workshopNote) && (
                      <div className="border-t border-[#DCDCD6] pt-2.5 space-y-1 bg-white p-3">
                        <p className="text-[11px] font-semibold text-[#1B43D6]">
                          Phản hồi từ xưởng
                        </p>
                        {q.quotedPrice !== undefined && (
                          <p className="font-mono-tabular text-sm font-semibold text-[#141413]">
                            {formatVnd(q.quotedPrice)}
                          </p>
                        )}
                        {q.quotedLeadTime && (
                          <p className="text-[#4A4A44]">Tiến độ: {q.quotedLeadTime}</p>
                        )}
                        {q.workshopNote && (
                          <p className="text-[#4A4A44] break-words">{q.workshopNote}</p>
                        )}
                      </div>
                    )}

                    {q.status === 'QUOTED' && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          disabled={respondingId === q.id}
                          onClick={() => void handleRespondQuote(q, 'APPROVED')}
                          className="h-9 px-3 bg-[#16A34A] text-white font-medium hover:bg-[#15803D] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Đồng ý báo giá</span>
                        </button>
                        <button
                          type="button"
                          disabled={respondingId === q.id}
                          onClick={() => void handleRespondQuote(q, 'DECLINED')}
                          className="h-9 px-3 border border-[#DC2626] text-[#DC2626] bg-white font-medium hover:bg-[#FEF2F2] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Từ chối</span>
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
