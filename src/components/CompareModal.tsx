import { Trash2, X } from 'lucide-react';
import { useRef } from 'react';
import { formatVnd } from '../lib/format';
import type { Product } from '../types/store';
import { ProductVisual } from './ProductVisual';

interface CompareModalProps {
  open: boolean;
  allProducts: Product[];
  compareIds: string[];
  onClose: () => void;
  onRemoveCompare: (productId: string) => void;
  onClearCompare: () => void;
  onAddToCart: (product: Product, variantId: string) => void;
  onOpenDetail: (product: Product) => void;
}

export function CompareModal({
  open,
  allProducts,
  compareIds,
  onClose,
  onRemoveCompare,
  onClearCompare,
  onAddToCart,
  onOpenDetail,
}: CompareModalProps) {
  const backdropMouseDownRef = useRef(false);
  if (!open) return null;

  const products = compareIds
    .map((id) => allProducts.find((p) => p.id === id))
    .filter((p): p is Product => Boolean(p));

  return (
    <div
      className="fixed inset-0 z-50 bg-[#141413]/55 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="So sánh sản phẩm"
      onMouseDown={(e) => {
        backdropMouseDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropMouseDownRef.current && e.target === e.currentTarget) onClose();
        backdropMouseDownRef.current = false;
      }}
    >
      <div className="mx-auto max-w-[1160px] my-0 sm:my-10 bg-white border-x-0 sm:border-x border-y border-[#DCDCD6] shadow-2xl">
        <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-[#DCDCD6] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#141413] truncate">
              So sánh thông số ({products.length}/3)
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {products.length > 0 && (
              <button
                type="button"
                onClick={onClearCompare}
                className="px-3 py-2 text-xs text-[#5A5A54] hover:text-[#141413] cursor-pointer"
              >
                Xóa tất cả
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng so sánh"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center border border-[#DCDCD6] hover:border-[#141413] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {products.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="font-display text-2xl text-[#141413]">Chưa có sản phẩm nào để so sánh</p>
            <p className="text-sm text-[#5A5A54]">
              Chọn biểu tượng so sánh trên tối đa 3 sản phẩm trong danh mục để đối chiếu kích thước, chất liệu và giá.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-[#DCDCD6]">
                  <th className="sticky left-0 z-20 w-28 sm:w-44 p-3 sm:p-5 align-top text-xs uppercase tracking-wider text-[#5A5A54] font-medium bg-[#F9F9F7] shadow-[1px_0_0_#DCDCD6]">
                    Tiêu chí
                  </th>
                  {products.map((product) => (
                    <th key={product.id} className="p-5 align-top border-l border-[#DCDCD6]">
                      <div className="relative mb-3 border border-[#EAEAE5]">
                        <button
                          type="button"
                          onClick={() => onRemoveCompare(product.id)}
                          aria-label={`Bỏ ${product.name}`}
                          className="absolute top-2 right-2 z-10 h-8 w-8 bg-white/90 border border-[#DCDCD6] flex items-center justify-center hover:border-[#141413] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <ProductVisual product={product} aspectClass="aspect-[4/3]" />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenDetail(product);
                        }}
                        className="text-left font-sans text-sm font-semibold text-[#141413] hover:text-[#1B43D6] cursor-pointer"
                      >
                        {product.name}
                      </button>
                      <p className="mt-1 font-mono-tabular text-sm font-medium text-[#141413]">
                        {formatVnd(product.price)}
                      </p>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECECE7] text-sm">
                <tr>
                  <td className="sticky left-0 z-10 p-3 sm:p-4 text-xs font-medium text-[#5A5A54] bg-[#F9F9F7] shadow-[1px_0_0_#DCDCD6]">Danh mục</td>
                  {products.map((p) => (
                    <td key={p.id} className="p-3 sm:p-4 border-l border-[#DCDCD6]">{p.category}</td>
                  ))}
                </tr>
                <tr>
                  <td className="sticky left-0 z-10 p-3 sm:p-4 text-xs font-medium text-[#5A5A54] bg-[#F9F9F7] shadow-[1px_0_0_#DCDCD6]">Chất liệu</td>
                  {products.map((p) => (
                    <td key={p.id} className="p-3 sm:p-4 border-l border-[#DCDCD6]">
                      {p.materials.join(' · ')}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="sticky left-0 z-10 p-3 sm:p-4 text-xs font-medium text-[#5A5A54] bg-[#F9F9F7] shadow-[1px_0_0_#DCDCD6]">Kích thước</td>
                  {products.map((p) => (
                    <td key={p.id} className="p-3 sm:p-4 border-l border-[#DCDCD6] font-mono-tabular">
                      {p.dimensions}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="sticky left-0 z-10 p-3 sm:p-4 text-xs font-medium text-[#5A5A54] bg-[#F9F9F7] shadow-[1px_0_0_#DCDCD6]">Khối lượng</td>
                  {products.map((p) => (
                    <td key={p.id} className="p-3 sm:p-4 border-l border-[#DCDCD6] font-mono-tabular">
                      {p.weight}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="sticky left-0 z-10 p-3 sm:p-4 text-xs font-medium text-[#5A5A54] bg-[#F9F9F7] shadow-[1px_0_0_#DCDCD6]">Thời gian giao</td>
                  {products.map((p) => (
                    <td key={p.id} className="p-3 sm:p-4 border-l border-[#DCDCD6]">{p.leadTime}</td>
                  ))}
                </tr>
                <tr>
                  <td className="sticky left-0 z-10 p-3 sm:p-4 text-xs font-medium text-[#5A5A54] bg-[#F9F9F7] shadow-[1px_0_0_#DCDCD6]">Đánh giá</td>
                  {products.map((p) => (
                    <td key={p.id} className="p-3 sm:p-4 border-l border-[#DCDCD6] font-mono-tabular">
                      ★ {p.baseRating.toFixed(1)} ({p.baseReviewCount})
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="sticky left-0 z-10 p-3 sm:p-4 text-xs font-medium text-[#5A5A54] bg-[#F9F9F7] shadow-[1px_0_0_#DCDCD6]">Thao tác</td>
                  {products.map((p) => (
                    <td key={p.id} className="p-4 border-l border-[#DCDCD6]">
                      <button
                        type="button"
                        onClick={() => onAddToCart(p, p.variants[0].id)}
                        className="w-full h-10 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] transition-colors cursor-pointer"
                      >
                        Thêm bản tiêu chuẩn
                      </button>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
