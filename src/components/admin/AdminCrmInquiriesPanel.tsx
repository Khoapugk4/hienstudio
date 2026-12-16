import { Download, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatShortDate, formatVnd } from '../../lib/format';
import type { InquiryRecord, InquiryStatus, OrderRecord } from '../../types/store';

interface AdminCrmInquiriesPanelProps {
  orders: OrderRecord[];
  inquiries: InquiryRecord[];
  onUpdateInquiryStatus: (inquiryId: string, status: InquiryStatus) => Promise<void>;
  onDeleteInquiry: (inquiryId: string) => Promise<void>;
}

const INQUIRY_TYPE_LABEL: Record<InquiryRecord['type'], string> = {
  NEWSLETTER: 'Đăng ký Catalogue',
  RESTOCK_ALERT: 'Báo khi có hàng lại',
  BESPOKE: 'Đặt làm kích thước riêng',
};

const INQUIRY_STATUS_LABEL: Record<InquiryStatus, string> = {
  NEW: 'Mới tiếp nhận',
  CONTACTED: 'Đã liên hệ',
  RESOLVED: 'Hoàn tất',
};

export function AdminCrmInquiriesPanel({
  orders,
  inquiries,
  onUpdateInquiryStatus,
  onDeleteInquiry,
}: AdminCrmInquiriesPanelProps) {
  const [subView, setSubView] = useState<'customers' | 'inquiries'>('customers');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | InquiryRecord['type']>('ALL');

  const customers = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        name: string;
        phone: string;
        city: string;
        orderCount: number;
        totalSpent: number;
        lastOrderIso: string;
      }
    >();

    orders.forEach((o) => {
      const key = o.customerPhone.replace(/\s+/g, '') || o.userId;
      const cur = map.get(key);
      const validAmount = o.status !== 'CANCELLED' ? o.totalAmount : 0;
      if (!cur) {
        map.set(key, {
          key,
          name: o.customerName,
          phone: o.customerPhone,
          city: o.city,
          orderCount: 1,
          totalSpent: validAmount,
          lastOrderIso: o.createdAtIso,
        });
      } else {
        map.set(key, {
          ...cur,
          orderCount: cur.orderCount + 1,
          totalSpent: cur.totalSpent + validAmount,
          lastOrderIso:
            new Date(o.createdAtIso).getTime() > new Date(cur.lastOrderIso).getTime()
              ? o.createdAtIso
              : cur.lastOrderIso,
        });
      }
    });

    const q = search.trim().toLowerCase();
    return Array.from(map.values())
      .filter((c) => {
        if (!q) return true;
        return `${c.name} ${c.phone} ${c.city}`.toLowerCase().includes(q);
      })
      .sort((a, b) => b.totalSpent - a.totalSpent);
  }, [orders, search]);

  const filteredInquiries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inquiries.filter((inq) => {
      if (typeFilter !== 'ALL' && inq.type !== typeFilter) return false;
      if (!q) return true;
      return `${inq.email} ${inq.name || ''} ${inq.phone || ''} ${inq.productName || ''} ${inq.message || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [inquiries, search, typeFilter]);

  const handleExportCustomersCsv = () => {
    const header = ['Khach hang', 'So dien thoai', 'Thanh pho', 'So don', 'Tong chi tieu', 'Don gan nhat'];
    const rows = customers.map((c) => [
      `"${c.name.replace(/"/g, '""')}"`,
      `"${c.phone}"`,
      `"${c.city.replace(/"/g, '""')}"`,
      c.orderCount,
      c.totalSpent,
      formatShortDate(c.lastOrderIso),
    ]);
    const csv = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hien-studio-khach-hang.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center border border-[#DCDCD6] bg-white">
          <button
            type="button"
            onClick={() => setSubView('customers')}
            className={`px-4 py-2 text-xs font-medium cursor-pointer ${
              subView === 'customers' ? 'bg-[#141413] text-white' : 'text-[#5A5A54]'
            }`}
          >
            Khách hàng ({customers.length})
          </button>
          <button
            type="button"
            onClick={() => setSubView('inquiries')}
            className={`px-4 py-2 text-xs font-medium cursor-pointer ${
              subView === 'inquiries' ? 'bg-[#141413] text-white' : 'text-[#5A5A54]'
            }`}
          >
            Yêu cầu tư vấn &amp; Catalogue ({inquiries.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-[#6B6B64] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên, email, SĐT..."
              className="w-full h-9 pl-8 pr-3 bg-white border border-[#DCDCD6] text-xs focus:outline-none focus:border-[#141413]"
            />
          </div>

          {subView === 'customers' ? (
            <button
              type="button"
              onClick={handleExportCustomersCsv}
              className="h-9 px-3.5 border border-[#141413] bg-white text-xs font-medium hover:bg-[#141413] hover:text-white transition-colors inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Xuất CSV</span>
            </button>
          ) : (
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'ALL' | InquiryRecord['type'])}
              className="h-9 px-3 bg-white border border-[#DCDCD6] text-xs cursor-pointer"
            >
              <option value="ALL">Tất cả loại yêu cầu</option>
              <option value="BESPOKE">Đặt kích thước riêng</option>
              <option value="RESTOCK_ALERT">Báo có hàng lại</option>
              <option value="NEWSLETTER">Nhận Catalogue</option>
            </select>
          )}
        </div>
      </div>

      {subView === 'customers' ? (
        customers.length === 0 ? (
          <div className="bg-white border border-[#DCDCD6] p-10 text-center text-sm text-[#5A5A54]">
            Chưa có hồ sơ khách hàng từ đơn hàng nào.
          </div>
        ) : (
          <div className="bg-white border border-[#DCDCD6] overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#DCDCD6] bg-[#F9F9F7] text-[#5A5A54]">
                  <th className="py-3 px-4 font-medium">Khách hàng</th>
                  <th className="py-3 px-4 font-medium">Số điện thoại</th>
                  <th className="py-3 px-4 font-medium">Khu vực</th>
                  <th className="py-3 px-4 font-medium text-right">Số đơn</th>
                  <th className="py-3 px-4 font-medium text-right">Tổng chi tiêu</th>
                  <th className="py-3 px-4 font-medium text-right">Đơn gần nhất</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECECE7]">
                {customers.map((c) => (
                  <tr key={c.key} className="hover:bg-[#F9F9F7]">
                    <td className="py-3 px-4 font-medium text-[#141413]">{c.name}</td>
                    <td className="py-3 px-4 font-mono-tabular text-[#5A5A54]">{c.phone}</td>
                    <td className="py-3 px-4 text-[#5A5A54]">{c.city}</td>
                    <td className="py-3 px-4 font-mono-tabular text-right">{c.orderCount}</td>
                    <td className="py-3 px-4 font-mono-tabular font-semibold text-right text-[#141413]">
                      {formatVnd(c.totalSpent)}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-right text-[#5A5A54]">
                      {formatShortDate(c.lastOrderIso)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : filteredInquiries.length === 0 ? (
        <div className="bg-white border border-[#DCDCD6] p-10 text-center text-sm text-[#5A5A54]">
          Chưa có yêu cầu tư vấn, đặt riêng hoặc đăng ký Catalogue nào.
        </div>
      ) : (
        <div className="bg-white border border-[#DCDCD6] divide-y divide-[#ECECE7]">
          {filteredInquiries.map((inq) => (
            <div
              key={inq.id}
              className="p-5 flex flex-wrap items-start justify-between gap-4"
            >
              <div className="space-y-1 max-w-2xl text-xs">
                <div className="flex flex-wrap items-center gap-2 text-[#5A5A54]">
                  <span className="font-semibold text-[#1B43D6]">
                    {INQUIRY_TYPE_LABEL[inq.type]}
                  </span>
                  <span>·</span>
                  <span className="font-mono-tabular">{formatShortDate(inq.createdAtIso)}</span>
                  {inq.productName && (
                    <>
                      <span>·</span>
                      <span className="text-[#141413] font-medium">
                        {inq.productName}
                        {inq.variantLabel ? ` (${inq.variantLabel})` : ''}
                      </span>
                    </>
                  )}
                </div>
                <p className="text-sm font-medium text-[#141413]">
                  {inq.name ? `${inq.name} — ` : ''}
                  <span className="font-mono-tabular">{inq.email}</span>
                  {inq.phone ? ` · ${inq.phone}` : ''}
                </p>
                {inq.message && (
                  <p className="text-[#4A4A44] leading-relaxed">{inq.message}</p>
                )}
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={inq.status}
                  onChange={(e) =>
                    void onUpdateInquiryStatus(inq.id, e.target.value as InquiryStatus)
                  }
                  className="h-9 px-3 border border-[#DCDCD6] bg-[#F4F4F1] text-xs font-medium cursor-pointer"
                >
                  {Object.entries(INQUIRY_STATUS_LABEL).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void onDeleteInquiry(inq.id)}
                  aria-label="Xóa yêu cầu"
                  className="h-9 px-2.5 border border-[#DCDCD6] text-[#5A5A54] hover:text-red-700 hover:border-red-700 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
