import { GitCompare, Heart, Plus } from 'lucide-react';
import { useState } from 'react';
import { formatVnd } from '../lib/format';
import type { Product } from '../types/store';
import { ProductVisual } from './ProductVisual';

interface ProductCardProps {
  product: Product;
  isWishlisted: boolean;
  isCompared: boolean;
  reviewStats: { avg: number; count: number };
  onOpenDetail: (product: Product, variantId?: string) => void;
  onQuickAdd: (product: Product, variantId: string) => void;
  onToggleWishlist: (productId: string) => void;
  onToggleCompare: (productId: string) => void;
}

export function ProductCard({
  product,
  isWishlisted,
  isCompared,
  reviewStats,
  onOpenDetail,
  onQuickAdd,
  onToggleWishlist,
  onToggleCompare,
}: ProductCardProps) {
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);
  const activeVariant = product.variants[selectedVariantIdx] ?? product.variants[0];
  const finalPrice = product.price + (activeVariant?.priceDelta ?? 0);
  const maxSwatches = 9;
  const visibleVariants = product.variants.slice(0, maxSwatches);
  const extraVariantCount = Math.max(0, product.variants.length - maxSwatches);

  return (
    <article className="group h-full bg-white border border-[#DCDCD6] flex flex-col transition-transform duration-200 hover:-translate-y-0.5 hover:border-[#141413]">
      {/* Image Frame (65-75% visual presence) */}
      <div className="relative overflow-hidden border-b border-[#EAEAE5]">
        <button
          type="button"
          onClick={() => onOpenDetail(product, activeVariant?.id)}
          className="block w-full text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#1B43D6]"
        >
          <ProductVisual
            product={product}
            activeVariant={activeVariant}
            aspectClass="aspect-[4/3]"
          />
        </button>

        {/* Top-Right Utility Affordances (Wishlist & Compare) */}
        <div className="absolute top-3 right-3 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onToggleCompare(product.id)}
            aria-label={isCompared ? 'Bỏ khỏi so sánh' : 'So sánh sản phẩm'}
            title={isCompared ? 'Đang trong danh sách so sánh' : 'So sánh'}
            className={`h-9 w-9 flex items-center justify-center border transition-colors cursor-pointer ${
              isCompared
                ? 'bg-[#1B43D6] border-[#1B43D6] text-white'
                : 'bg-white/90 border-[#DCDCD6] text-[#141413] hover:border-[#141413]'
            }`}
          >
            <GitCompare className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onToggleWishlist(product.id)}
            aria-label={isWishlisted ? 'Xóa khỏi yêu thích' : 'Lưu vào yêu thích'}
            title={isWishlisted ? 'Đã lưu yêu thích' : 'Lưu yêu thích'}
            className={`h-9 w-9 flex items-center justify-center border transition-colors cursor-pointer ${
              isWishlisted
                ? 'bg-[#141413] border-[#141413] text-white'
                : 'bg-white/90 border-[#DCDCD6] text-[#141413] hover:border-[#141413]'
            }`}
          >
            <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>

      {/* Card Body: Identical Field Order Across All Cards */}
      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4 min-w-0">
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-2 text-xs text-[#64645E]">
            <span className="truncate min-w-0">
              {product.category}
              {product.editionNote ? ` · ${product.editionNote}` : ''}
            </span>
            <span className="font-mono-tabular shrink-0">
              ★ {reviewStats.avg.toFixed(1)} ({reviewStats.count})
            </span>
          </div>

          <button
            type="button"
            onClick={() => onOpenDetail(product, activeVariant?.id)}
            className="mt-1.5 block text-left w-full cursor-pointer"
          >
            <h3 className="text-base font-semibold text-[#141413] group-hover:text-[#1B43D6] transition-colors leading-snug line-clamp-2 break-words">
              {product.name}
            </h3>
          </button>
        </div>

        {/* Finish Swatches + Price + Quick Add */}
        <div className="pt-3 border-t border-[#F0F0EC] flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0" role="group" aria-label="Chọn hoàn thiện">
              {visibleVariants.map((variant, idx) => (
                <button
                  key={variant.id}
                  type="button"
                  onClick={() => setSelectedVariantIdx(idx)}
                  aria-label={variant.label}
                  title={variant.label}
                  className={`h-5 w-5 border cursor-pointer transition-transform shrink-0 ${
                    idx === selectedVariantIdx
                      ? 'border-[#141413] scale-110 ring-1 ring-[#141413] ring-offset-1'
                      : 'border-[#C6C6BE] hover:scale-105'
                  }`}
                  style={{ backgroundColor: variant.swatchHex }}
                />
              ))}
              {extraVariantCount > 0 && (
                <button
                  type="button"
                  onClick={() => onOpenDetail(product, activeVariant?.id)}
                  className="h-5 px-1.5 text-[10px] font-mono-tabular border border-[#C6C6BE] text-[#4A4A44] hover:border-[#141413] cursor-pointer"
                  title={`Xem thêm ${extraVariantCount} biến thể`}
                >
                  +{extraVariantCount}
                </button>
              )}
            </div>
            <span className="text-[11px] font-mono-tabular text-[#5A5A54] shrink-0">
              Còn {activeVariant?.stock ?? 0}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
              <span className="font-mono-tabular text-[15px] font-medium text-[#141413]">
                {formatVnd(finalPrice)}
              </span>
              {product.compareAtPrice && product.compareAtPrice > finalPrice && (
                <span className="font-mono-tabular text-xs text-[#8A8A82] line-through">
                  {formatVnd(product.compareAtPrice)}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => activeVariant && onQuickAdd(product, activeVariant.id)}
              disabled={!activeVariant || activeVariant.stock === 0}
              className="min-h-[40px] px-3 sm:px-3.5 py-2 border border-[#141413] text-xs font-medium text-[#141413] hover:bg-[#141413] hover:text-white transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Thêm nhanh</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
