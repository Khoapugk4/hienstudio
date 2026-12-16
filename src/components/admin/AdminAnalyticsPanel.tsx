import { useMemo, useState } from 'react';
import { formatShortDate, formatVnd } from '../../lib/format';
import type { OrderRecord, Product } from '../../types/store';

interface AdminAnalyticsPanelProps {
  orders: OrderRecord[];
  products: Product[];
  onJumpToProduct: (productId: string) => void;
}

export function AdminAnalyticsPanel({
  orders,
  products,
  onJumpToProduct,
}: AdminAnalyticsPanelProps) {
  const [rangeDays, setRangeDays] = useState<7 | 30 | 365>(30);
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);

  const analytics = useMemo(() => {
    const now = Date.now();
    const cutoff = rangeDays >= 365 ? 0 : now - rangeDays * 86400000;
    const scopedOrders = orders.filter(
      (o) => new Date(o.createdAtIso).getTime() >= cutoff,
    );
    const validOrders = scopedOrders.filter((o) => o.status !== 'CANCELLED');
    const deliveredOrders = scopedOrders.filter((o) => o.status === 'DELIVERED');
    const totalRevenue = validOrders.reduce((s, o) => s + o.totalAmount, 0);
    const aov = validOrders.length > 0 ? totalRevenue / validOrders.length : 0;
    const completionRate =
      scopedOrders.length > 0
        ? Math.round((deliveredOrders.length / scopedOrders.length) * 100)
        : 0;

    // Daily revenue series (up to 10 recent buckets or days)
    const bucketCount = rangeDays === 7 ? 7 : 10;
    const dayMs = rangeDays === 7 ? 86400000 : Math.ceil(rangeDays / bucketCount) * 86400000;
    const series: { label: string; revenue: number; count: number }[] = [];
    for (let i = bucketCount - 1; i >= 0; i--) {
      const end = now - i * dayMs;
      const start = end - dayMs;
      const inBucket = validOrders.filter((o) => {
        const t = new Date(o.createdAtIso).getTime();
        return t >= start && t <= end;
      });
      const d = new Date(end);
      const label = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
      series.push({
        label,
        revenue: inBucket.reduce((s, o) => s + o.totalAmount, 0),
        count: inBucket.length,
      });
    }
    const maxSeriesRevenue = Math.max(1, ...series.map((s) => s.revenue));

    // Category revenue breakdown
    const catMap = new Map<string, { revenue: number; units: number }>();
    validOrders.forEach((ord) => {
      ord.items.forEach((item) => {
        const prod = products.find((p) => p.id === item.productId);
        const cat = prod?.category || 'Khác';
        const cur = catMap.get(cat) ?? { revenue: 0, units: 0 };
        catMap.set(cat, {
          revenue: cur.revenue + item.unitPrice * item.quantity,
          units: cur.units + item.quantity,
        });
      });
    });
    const categoryStats = Array.from(catMap.entries())
      .map(([category, val]) => ({ category, ...val }))
      .sort((a, b) => b.revenue - a.revenue);
    const maxCatRev = Math.max(1, ...categoryStats.map((c) => c.revenue));

    // Top selling products
    const prodSales = new Map<
      string,
      { productId: string; name: string; sku: string; units: number; revenue: number }
    >();
    validOrders.forEach((ord) => {
      ord.items.forEach((item) => {
        const cur = prodSales.get(item.productId) ?? {
          productId: item.productId,
          name: item.name,
          sku: item.sku,
          units: 0,
          revenue: 0,
        };
        prodSales.set(item.productId, {
          ...cur,
          units: cur.units + item.quantity,
          revenue: cur.revenue + item.unitPrice * item.quantity,
        });
      });
    });
    const topProducts = Array.from(prodSales.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);

    // Payment method share
    const payMap = { COD: 0, BANK_TRANSFER: 0 };
    validOrders.forEach((o) => {
      if (o.paymentMethod === 'BANK_TRANSFER') {
        payMap.BANK_TRANSFER += 1;
      } else {
        payMap.COD += 1;
      }
    });

    // Low stock alerts
    const lowStock = products.flatMap((p) =>
      p.variants
        .filter((v) => v.stock <= 3)
        .map((v) => ({
          productId: p.id,
          sku: p.sku,
          productName: p.name,
          variantLabel: v.label,
          stock: v.stock,
        })),
    );

    return {
      scopedCount: scopedOrders.length,
      validCount: validOrders.length,
      totalRevenue,
      aov,
      completionRate,
      series,
      maxSeriesRevenue,
      categoryStats,
      maxCatRev,
      topProducts,
      payMap,
      lowStock,
      latestOrderDate: validOrders[0]?.createdAtIso,
    };
  }, [orders, products, rangeDays]);

  return (
    <div className="space-y-6">
      {/* Range Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#141413]">
            Hiệu suất kinh doanh &amp; Tồn kho
          </h2>
          <p className="text-xs text-[#5A5A54]">
            Dữ liệu tổng hợp trực tiếp từ đơn hàng Firestore
            {analytics.latestOrderDate
              ? ` · Đơn gần nhất: ${formatShortDate(analytics.latestOrderDate)}`
              : ''}
          </p>
        </div>

        <div className="flex items-center border border-[#DCDCD6] bg-white">
          {(
            [
              { days: 7, label: '7 ngày qua' },
              { days: 30, label: '30 ngày qua' },
              { days: 365, label: 'Toàn thời gian' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.days}
              type="button"
              onClick={() => setRangeDays(opt.days)}
              className={`px-3.5 py-2 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                rangeDays === opt.days
                  ? 'bg-[#141413] text-white'
                  : 'text-[#5A5A54] hover:text-[#141413]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Secondary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#DCDCD6] bg-white divide-y lg:divide-y-0 sm:divide-x divide-[#DCDCD6]">
        <div className="p-5">
          <p className="text-xs text-[#5A5A54]">Doanh thu kỳ chọn</p>
          <p className="mt-1.5 font-mono-tabular text-xl font-semibold text-[#141413]">
            {formatVnd(analytics.totalRevenue)}
          </p>
          <p className="mt-1 text-[11px] text-[#5A5A54]">{analytics.validCount} đơn hợp lệ</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#5A5A54]">Giá trị đơn trung bình (AOV)</p>
          <p className="mt-1.5 font-mono-tabular text-xl font-semibold text-[#141413]">
            {formatVnd(analytics.aov)}
          </p>
          <p className="mt-1 text-[11px] text-[#5A5A54]">Trên mỗi đơn không hủy</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#5A5A54]">Tỷ lệ giao hoàn tất</p>
          <p className="mt-1.5 font-mono-tabular text-xl font-semibold text-[#1B43D6]">
            {analytics.completionRate}%
          </p>
          <p className="mt-1 text-[11px] text-[#5A5A54]">Trên tổng {analytics.scopedCount} đơn</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#5A5A54]">Thanh toán VietinBank VietQR</p>
          <p className="mt-1.5 font-mono-tabular text-xl font-semibold text-[#141413]">
            {analytics.payMap.BANK_TRANSFER} / {analytics.validCount}
          </p>
          <p className="mt-1 text-[11px] text-[#5A5A54]">
            VietinBank VietQR: {analytics.payMap.BANK_TRANSFER} · COD: {analytics.payMap.COD}
          </p>
        </div>
      </div>

      {/* Revenue Chart + Category Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#DCDCD6] p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#141413]">Biểu đồ doanh thu theo chu kỳ</h3>
            {hoveredDayIdx !== null && analytics.series[hoveredDayIdx] && (
              <span className="font-mono-tabular text-xs text-[#1B43D6]">
                {analytics.series[hoveredDayIdx].label}:{' '}
                {formatVnd(analytics.series[hoveredDayIdx].revenue)} (
                {analytics.series[hoveredDayIdx].count} đơn)
              </span>
            )}
          </div>

          <div className="h-52 flex items-end gap-2 pt-4 border-b border-[#DCDCD6]">
            {analytics.series.map((bar, idx) => {
              const heightPct =
                bar.revenue > 0
                  ? Math.max(8, Math.round((bar.revenue / analytics.maxSeriesRevenue) * 100))
                  : 2;
              return (
                <div
                  key={`${bar.label}-${idx}`}
                  onMouseEnter={() => setHoveredDayIdx(idx)}
                  onMouseLeave={() => setHoveredDayIdx(null)}
                  className="flex-1 h-full flex flex-col justify-end items-center gap-1.5 group cursor-pointer"
                >
                  <div
                    className={`w-full transition-colors ${
                      bar.revenue > 0
                        ? hoveredDayIdx === idx
                          ? 'bg-[#1B43D6]'
                          : 'bg-[#141413]'
                        : 'bg-[#ECECE7]'
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
              );
            })}
          </div>
          <div className="flex items-center gap-2 text-[10px] font-mono-tabular text-[#5A5A54]">
            {analytics.series.map((bar, idx) => (
              <span key={`${bar.label}-lbl-${idx}`} className="flex-1 text-center truncate">
                {bar.label}
              </span>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#DCDCD6] p-6 space-y-4">
          <h3 className="text-sm font-semibold text-[#141413]">Doanh thu theo danh mục</h3>
          {analytics.categoryStats.length === 0 ? (
            <p className="text-xs text-[#5A5A54] py-10 text-center">
              Chưa có dữ liệu đơn hàng trong kỳ đã chọn để thống kê danh mục.
            </p>
          ) : (
            <div className="space-y-4">
              {analytics.categoryStats.map((item) => {
                const pct = Math.max(6, Math.round((item.revenue / analytics.maxCatRev) * 100));
                return (
                  <div key={item.category} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#141413]">{item.category}</span>
                      <span className="font-mono-tabular text-[#5A5A54]">
                        {formatVnd(item.revenue)} · {item.units} sp
                      </span>
                    </div>
                    <div className="h-2 bg-[#ECECE7]">
                      <div className="h-full bg-[#1B43D6]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Top Selling Products + Low Stock Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#DCDCD6] p-6 space-y-4">
          <h3 className="text-sm font-semibold text-[#141413]">Sản phẩm bán chạy</h3>
          {analytics.topProducts.length === 0 ? (
            <p className="text-xs text-[#5A5A54] py-8 text-center">
              Chưa ghi nhận đơn hàng hợp lệ trong khoảng thời gian này.
            </p>
          ) : (
            <div className="divide-y divide-[#ECECE7]">
              {analytics.topProducts.map((item, idx) => (
                <div
                  key={item.productId}
                  className="py-2.5 flex items-center justify-between gap-4 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-mono-tabular text-[#1B43D6] mr-2">
                      0{idx + 1}.
                    </span>
                    <span className="font-medium text-[#141413]">{item.name}</span>
                    <span className="ml-2 font-mono-tabular text-[#6B6B64]">{item.sku}</span>
                  </div>
                  <div className="font-mono-tabular text-right shrink-0">
                    <span className="text-[#5A5A54] mr-3">{item.units} chiếc</span>
                    <span className="font-semibold text-[#141413]">{formatVnd(item.revenue)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-[#DCDCD6] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#141413]">
              Cảnh báo sắp hết hàng ({analytics.lowStock.length})
            </h3>
            <span className="text-[11px] text-[#5A5A54]">Tồn kho ≤ 3</span>
          </div>
          {analytics.lowStock.length === 0 ? (
            <p className="text-xs text-[#5A5A54] py-8 text-center">
              Tất cả phiên bản sản phẩm đều còn tồn kho an toàn.
            </p>
          ) : (
            <div className="divide-y divide-[#ECECE7] max-h-60 overflow-y-auto">
              {analytics.lowStock.map((item) => (
                <div
                  key={`${item.productId}-${item.variantLabel}`}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[#141413] truncate">{item.productName}</p>
                    <p className="text-[11px] text-[#5A5A54] truncate">{item.variantLabel}</p>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span
                      className={`font-mono-tabular font-semibold ${
                        item.stock === 0 ? 'text-red-700' : 'text-amber-700'
                      }`}
                    >
                      Còn {item.stock}
                    </span>
                    <button
                      type="button"
                      onClick={() => onJumpToProduct(item.productId)}
                      className="px-2.5 py-1 border border-[#DCDCD6] hover:border-[#141413] text-[11px] cursor-pointer"
                    >
                      Nhập kho
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
