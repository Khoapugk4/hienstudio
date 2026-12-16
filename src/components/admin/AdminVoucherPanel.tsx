import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { formatVnd } from '../../lib/format';
import type { VoucherRecord } from '../../types/store';

interface AdminVoucherPanelProps {
  vouchers: VoucherRecord[];
  onSaveVoucher: (voucher: VoucherRecord) => Promise<void>;
  onDeleteVoucher: (code: string) => Promise<void>;
}

export function AdminVoucherPanel({
  vouchers,
  onSaveVoucher,
  onDeleteVoucher,
}: AdminVoucherPanelProps) {
  const [showForm, setShowForm] = useState(false);
  const [code, setCode] = useState('');
  const [label, setLabel] = useState('');
  const [type, setType] = useState<'percent' | 'fixed' | 'shipping'>('percent');
  const [value, setValue] = useState('15');
  const [minSubtotal, setMinSubtotal] = useState('2000000');
  const [maxUses, setMaxUses] = useState('50');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedCode = code.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
    if (normalizedCode.length < 2 || label.trim().length < 2) {
      setNotice('Mã ưu đãi phải từ 2 ký tự chữ/số in hoa và có mô tả rõ ràng.');
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      await onSaveVoucher({
        code: normalizedCode,
        label: label.trim().slice(0, 120),
        type,
        value: type === 'shipping' ? 0 : Math.max(0, Number(value) || 0),
        minSubtotal: Math.max(0, Number(minSubtotal) || 0),
        maxUses: Math.max(0, Math.round(Number(maxUses) || 0)),
        usedCount: 0,
        active: true,
      });
      setCode('');
      setLabel('');
      setShowForm(false);
      setNotice(`Đã phát hành mã ưu đãi ${normalizedCode}.`);
    } catch {
      setNotice('Không thể lưu mã ưu đãi. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#141413]">
            Quản lý mã giảm giá &amp; Ưu đãi
          </h2>
          <p className="text-xs text-[#5A5A54]">
            Tạo mới, bật/tắt hoặc kiểm soát số lượt dùng mã khuyến mãi trên toàn cửa hàng.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="h-10 px-4 bg-[#1B43D6] text-white text-xs font-medium hover:bg-[#141413] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showForm ? 'Đóng biểu mẫu' : 'Tạo mã ưu đãi mới'}</span>
        </button>
      </div>

      {notice && (
        <div className="p-3 bg-white border border-[#1B43D6] text-xs text-[#1B43D6]">
          {notice}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleCreate} className="bg-white border border-[#141413] p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                Mã code (chữ/số viết hoa) *
              </label>
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                maxLength={32}
                className="w-full h-10 px-3 border border-[#DCDCD6] text-sm font-mono-tabular uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                Loại ưu đãi
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as 'percent' | 'fixed' | 'shipping')}
                className="w-full h-10 px-3 border border-[#DCDCD6] text-sm bg-white"
              >
                <option value="percent">Giảm theo %</option>
                <option value="fixed">Giảm số tiền cố định (VND)</option>
                <option value="shipping">Miễn phí vận chuyển</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                {type === 'percent'
                  ? 'Phần trăm giảm (%)'
                  : type === 'fixed'
                    ? 'Số tiền giảm (VND)'
                    : 'Giá trị (0)'}
              </label>
              <input
                type="number"
                min={0}
                max={type === 'percent' ? 90 : 50000000}
                disabled={type === 'shipping'}
                value={type === 'shipping' ? '0' : value}
                onChange={(e) => setValue(e.target.value)}
                className="w-full h-10 px-3 border border-[#DCDCD6] text-sm font-mono-tabular disabled:bg-[#F4F4F1]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                Đơn tối thiểu (VND)
              </label>
              <input
                type="number"
                min={0}
                value={minSubtotal}
                onChange={(e) => setMinSubtotal(e.target.value)}
                className="w-full h-10 px-3 border border-[#DCDCD6] text-sm font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                Giới hạn lượt dùng (0 = không giới hạn)
              </label>
              <input
                type="number"
                min={0}
                value={maxUses}
                onChange={(e) => setMaxUses(e.target.value)}
                className="w-full h-10 px-3 border border-[#DCDCD6] text-sm font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                Mô tả hiển thị *
              </label>
              <input
                type="text"
                required
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                maxLength={120}
                className="w-full h-10 px-3 border border-[#DCDCD6] text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="h-10 px-5 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Đang lưu...' : 'Lưu mã ưu đãi'}
          </button>
        </form>
      )}

      <div className="bg-white border border-[#DCDCD6] divide-y divide-[#ECECE7]">
        {vouchers.map((v) => (
          <div
            key={v.code}
            className="p-5 flex flex-wrap items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-mono-tabular font-semibold text-sm text-[#141413]">
                  {v.code}
                </span>
                <span className="text-[#8A8A82]">·</span>
                <span className={v.active ? 'text-[#1B43D6] font-medium' : 'text-[#8A8A82]'}>
                  {v.active ? 'Đang hoạt động' : 'Tạm ngưng'}
                </span>
              </div>
              <p className="text-sm text-[#3A3A35]">{v.label}</p>
              <p className="font-mono-tabular text-xs text-[#5A5A54]">
                Đơn tối thiểu: {formatVnd(v.minSubtotal)} · Đã dùng: {v.usedCount}
                {v.maxUses > 0 ? ` / ${v.maxUses}` : ' (không giới hạn)'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void onSaveVoucher({ ...v, active: !v.active })}
                className="h-9 px-3 border border-[#DCDCD6] hover:border-[#141413] text-xs font-medium cursor-pointer"
              >
                {v.active ? 'Tạm ngưng' : 'Kích hoạt'}
              </button>
              <button
                type="button"
                onClick={() => void onDeleteVoucher(v.code)}
                aria-label={`Xóa mã ${v.code}`}
                className="h-9 px-3 border border-[#DCDCD6] text-xs text-[#5A5A54] hover:text-red-700 hover:border-red-700 inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xóa</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
