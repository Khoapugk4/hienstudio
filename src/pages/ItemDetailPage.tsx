import { doc, getDoc } from 'firebase/firestore';
import { ArrowLeft, Heart, ShoppingBag } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ProductGallery } from '../components/ProductGallery';
import { db } from '../lib/firebase';
import { formatDateTime, formatVnd } from '../lib/format';
import type { Product, ProductReview } from '../types/store';

interface ItemDetailPageProps {
  products: Product[];
  reviews: ProductReview[];
  wishlistIds: string[];
  onAddToCart: (product: Product, variantId: string, qty: number, customSpec?: string) => void;
  onBuyNow: (product: Product, variantId: string, qty: number, customSpec?: string) => void;
  onToggleWishlist: (productId: string) => void;
}

export function ItemDetailPage({
  products,
  reviews,
  wishlistIds,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
}: ItemDetailPageProps) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [fetchedDoc, setFetchedDoc] = useState<Product | null>(null);
  const [fetching, setFetching] = useState(false);
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [qty, setQty] = useState(1);

  const matchedProduct = useMemo(
    () => products.find((p) => p.id === id) || fetchedDoc,
    [products, id, fetchedDoc],
  );

  useEffect(() => {
    setSelectedVariantId('');
    setQty(1);
    setFetchedDoc(null);
  }, [id]);

  useEffect(() => {
    if (!id) return;
    const existsInList = products.some((p) => p.id === id);
    if (existsInList) {
      setFetching(false);
      return;
    }
    let cancelled = false;
    setFetching(true);
    void getDoc(doc(db, 'products', id))
      .then((snap) => {
        if (cancelled) return;
        if (!snap.exists()) {
          setFetchedDoc(null);
          return;
        }
        const d = snap.data();
        setFetchedDoc({
          id: snap.id,
          sku: String(d.sku || ''),
          name: String(d.name || ''),
          subtitle: String(d.subtitle || ''),
          category: d.category as Product['category'],
          price: Number(d.price || 0),
          compareAtPrice: d.compareAtPrice ? Number(d.compareAtPrice) : undefined,
          image: d.image ? String(d.image) : undefined,
          blueprintCode:
            d.blueprintCode === 'ARCH-07' || d.blueprintCode === 'ARCH-08'
              ? d.blueprintCode
              : undefined,
          dimensions: String(d.dimensions || 'Theo tiêu chuẩn xưởng'),
          weight: String(d.weight || '2.0 kg'),
          leadTime: String(d.leadTime || 'Giao trong 2–4 ngày'),
          careGuide: String(d.careGuide || 'Lau khô bằng khăn mềm.'),
          description: String(d.description || ''),
          craftStory: String(d.craftStory || 'Chế tác thủ công trực tiếp tại xưởng HIÊN STUDIO.'),
          editionNote: d.editionNote ? String(d.editionNote) : undefined,
          active: d.active !== false,
          isPublished: d.isPublished !== false,
          featuredRank: typeof d.featuredRank === 'number' ? d.featuredRank : 99,
          materials:
            Array.isArray(d.materials) && d.materials.length > 0
              ? d.materials.map(String)
              : ['Thủ công'],
          variants: Array.isArray(d.variants) ? (d.variants as Product['variants']) : [],
          specs: Array.isArray(d.specs) ? (d.specs as Product['specs']) : [],
          baseRating: 5,
          baseReviewCount: 0,
        });
      })
      .catch(() => {
        if (!cancelled) setFetchedDoc(null);
      })
      .finally(() => {
        if (!cancelled) setFetching(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id, products]);

  const activeVariant = useMemo(() => {
    if (!matchedProduct) return null;
    return (
      matchedProduct.variants.find((v) => v.id === selectedVariantId) ||
      matchedProduct.variants[0] ||
      null
    );
  }, [matchedProduct, selectedVariantId]);

  const productReviews = useMemo(
    () => reviews.filter((r) => r.productId === id),
    [reviews, id],
  );

  if (fetching && !matchedProduct) {
    return (
      <div className="mx-auto max-w-[1320px] px-4 sm:px-8 py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 animate-pulse">
          <div className="lg:col-span-7 h-[460px] bg-[#EAEAE5]" />
          <div className="lg:col-span-5 space-y-4">
            <div className="h-4 w-32 bg-[#EAEAE5]" />
            <div className="h-10 w-3/4 bg-[#EAEAE5]" />
            <div className="h-6 w-40 bg-[#EAEAE5]" />
          </div>
        </div>
      </div>
    );
  }

  if (!matchedProduct) {
    return (
      <div className="mx-auto max-w-[1320px] px-4 sm:px-8 py-20 text-center space-y-4">
        <h1 className="font-display text-3xl text-[#141413]">Không tìm thấy sản phẩm</h1>
        <p className="text-sm text-[#5A5A54]">Sản phẩm có thể đã được gỡ hoặc không tồn tại.</p>
        <Link
          to="/explore"
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại Khám phá</span>
        </Link>
      </div>
    );
  }

  const displayPrice = matchedProduct.price + (activeVariant?.priceDelta ?? 0);
  const stock = activeVariant?.stock ?? 0;
  const isWishlisted = wishlistIds.includes(matchedProduct.id);

  return (
    <div className="mx-auto max-w-[1320px] px-4 sm:px-8 py-8 sm:py-12 space-y-12">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="inline-flex items-center gap-2 text-xs font-medium text-[#5A5A54] hover:text-[#141413] cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Quay lại</span>
      </button>

      {/* Contiguous Purchase Module */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-7 lg:sticky lg:top-24 min-w-0">
          <ProductGallery
            product={matchedProduct}
            activeVariant={activeVariant ?? undefined}
            aspectClass="aspect-[4/3]"
            zoomable
          />
        </div>

        <div className="lg:col-span-5 bg-white border border-[#DCDCD6] p-4 sm:p-6 lg:p-8 space-y-6 lg:sticky lg:top-24 min-w-0">
          <div className="space-y-2 border-b border-[#E5E5DF] pb-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tabular text-[#5A5A54]">
              <span className="break-words">{matchedProduct.category.toUpperCase()}</span>
              <span className="shrink-0">{matchedProduct.sku}</span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#141413] leading-tight break-words">
              {matchedProduct.name}
            </h1>
            <p className="text-sm text-[#4A4A44] break-words">{matchedProduct.subtitle}</p>
            <div className="pt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="font-mono-tabular text-2xl font-semibold text-[#141413]">
                {formatVnd(displayPrice)}
              </span>
              {matchedProduct.compareAtPrice && matchedProduct.compareAtPrice > displayPrice && (
                <span className="font-mono-tabular text-sm text-[#6B6B64] line-through">
                  {formatVnd(matchedProduct.compareAtPrice)}
                </span>
              )}
            </div>
          </div>

          {matchedProduct.variants.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-[#141413]">
                Phiên bản:{' '}
                <span className="text-[#4A4A44] font-normal">{activeVariant?.label}</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {matchedProduct.variants.map((v) => {
                  const selected = activeVariant?.id === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVariantId(v.id)}
                      className={`px-3 py-2 border text-xs flex items-center gap-2 transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#141413] bg-[#F4F4F1] font-semibold text-[#141413]'
                          : 'border-[#DCDCD6] bg-white text-[#4A4A44] hover:border-[#141413]'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full border border-[#DCDCD6]"
                        style={{ backgroundColor: v.swatchHex }}
                      />
                      <span>{v.label}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-xs font-mono-tabular text-[#5A5A54]">
                {stock > 0 ? `Còn ${stock} sản phẩm · ${matchedProduct.leadTime}` : 'Tạm hết hàng'}
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <div className="inline-flex items-center border border-[#DCDCD6] h-11 shrink-0">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="w-9 h-full hover:bg-[#F4F4F1] cursor-pointer"
              >
                -
              </button>
              <span className="w-9 sm:w-10 text-center font-mono-tabular text-sm">{qty}</span>
              <button
                type="button"
                onClick={() => setQty((q) => Math.min(Math.max(1, stock), q + 1))}
                className="w-9 h-full hover:bg-[#F4F4F1] cursor-pointer"
              >
                +
              </button>
            </div>

            <button
              type="button"
              disabled={!activeVariant || stock <= 0}
              onClick={() => {
                if (activeVariant) onAddToCart(matchedProduct, activeVariant.id, qty);
              }}
              className="flex-1 min-w-[140px] h-11 px-3 sm:px-4 bg-[#141413] text-white text-sm font-medium hover:bg-[#1B43D6] disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <ShoppingBag className="w-4 h-4 shrink-0" />
              <span>Thêm vào giỏ</span>
            </button>

            <button
              type="button"
              aria-label="Lưu yêu thích"
              onClick={() => onToggleWishlist(matchedProduct.id)}
              className={`w-11 h-11 shrink-0 border flex items-center justify-center transition-colors cursor-pointer ${
                isWishlisted
                  ? 'border-[#DC2626] text-[#DC2626]'
                  : 'border-[#DCDCD6] text-[#4A4A44] hover:border-[#141413]'
              }`}
            >
              <Heart className="w-4 h-4" fill={isWishlisted ? 'currentColor' : 'none'} />
            </button>
          </div>

          <button
            type="button"
            disabled={!activeVariant || stock <= 0}
            onClick={() => {
              if (activeVariant) {
                onBuyNow(matchedProduct, activeVariant.id, qty);
                navigate('/checkout');
              }
            }}
            className="w-full h-11 border border-[#141413] bg-white text-[#141413] text-sm font-medium hover:bg-[#1B43D6] hover:text-white hover:border-[#1B43D6] disabled:opacity-50 transition-colors cursor-pointer"
          >
            Mua ngay &amp; Thanh toán
          </button>

          <div className="pt-4 border-t border-[#E5E5DF] space-y-3 text-sm text-[#4A4A44] leading-relaxed break-words">
            <p className="whitespace-pre-line">{matchedProduct.description}</p>
            {matchedProduct.craftStory && (
              <p className="text-xs text-[#5A5A54] whitespace-pre-line">
                {matchedProduct.craftStory}
              </p>
            )}
            <p className="text-xs text-[#5A5A54]">
              Kích thước: {matchedProduct.dimensions} · Khối lượng: {matchedProduct.weight}
            </p>
            {matchedProduct.careGuide && (
              <p className="text-xs text-[#5A5A54]">Bảo quản: {matchedProduct.careGuide}</p>
            )}
          </div>
        </div>
      </div>

      {/* Specs & Reviews */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 border-t border-[#DCDCD6] pt-10">
        <div className="lg:col-span-5 space-y-4">
          <h2 className="font-display text-2xl font-semibold text-[#141413]">Thông số kỹ thuật</h2>
          <div className="border-t border-[#DCDCD6] divide-y divide-[#E5E5DF] bg-white px-5">
            {matchedProduct.specs.map((spec) => (
              <div key={spec.label} className="py-3 flex justify-between gap-4 text-xs">
                <span className="text-[#5A5A54] min-w-0 break-words">{spec.label}</span>
                <span className="font-medium text-[#141413] text-right min-w-0 break-words">{spec.value}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 space-y-4">
          <h2 className="font-display text-2xl font-semibold text-[#141413]">
            Đánh giá khách hàng ({productReviews.length})
          </h2>
          {productReviews.length === 0 ? (
            <div className="bg-white border border-[#DCDCD6] p-6 text-sm text-[#5A5A54]">
              Chưa có đánh giá nào cho sản phẩm này.
            </div>
          ) : (
            <div className="space-y-3">
              {productReviews.map((rev) => (
                <div key={rev.id} className="bg-white border border-[#DCDCD6] p-4 sm:p-5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#141413]">{rev.authorName}</span>
                    <span className="font-mono-tabular text-[#5A5A54]">
                      {rev.rating}/5 · {formatDateTime(rev.createdAtIso)}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-[#141413]">{rev.title}</p>
                  <p className="text-xs text-[#4A4A44] leading-relaxed">{rev.comment}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
