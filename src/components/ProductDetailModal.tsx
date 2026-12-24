import { BellRing, Check, GitCompare, Heart, Minus, Plus, Star, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatShortDate, formatVnd } from '../lib/format';
import type { Product, ProductReview } from '../types/store';
import { ProductGallery } from './ProductGallery';

interface ProductDetailModalProps {
  product: Product | null;
  allProducts: Product[];
  initialVariantId?: string;
  reviews: ProductReview[];
  isWishlisted: boolean;
  isCompared: boolean;
  isSignedIn: boolean;
  userDisplayName: string;
  userEmail: string;
  onClose: () => void;
  onSelectRelated: (product: Product) => void;
  onAddToCart: (product: Product, variantId: string, quantity: number, customSpec?: string) => void;
  onBuyNow: (product: Product, variantId: string, quantity: number, customSpec?: string) => void;
  onToggleWishlist: (productId: string) => void;
  onToggleCompare: (productId: string) => void;
  onSubmitReview: (input: {
    productId: string;
    rating: number;
    title: string;
    comment: string;
    variantLabel: string;
  }) => Promise<void>;
  onRequestRestockAlert: (input: {
    email: string;
    productId: string;
    productName: string;
    variantLabel: string;
  }) => Promise<void>;
  onRequireSignIn: () => void;
}

export function ProductDetailModal({
  product,
  allProducts,
  initialVariantId,
  reviews,
  isWishlisted,
  isCompared,
  isSignedIn,
  userDisplayName,
  userEmail,
  onClose,
  onSelectRelated,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
  onToggleCompare,
  onSubmitReview,
  onRequestRestockAlert,
  onRequireSignIn,
}: ProductDetailModalProps) {
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [quantity, setQuantity] = useState(1);
  const [activeTab, setActiveTab] = useState<'specs' | 'craft' | 'care'>('specs');
  const backdropMouseDownRef = useRef(false);

  // Custom Configurator state
  const [lightTemp, setLightTemp] = useState<'2700K' | '3000K'>('2700K');
  const [cordLength, setCordLength] = useState<'2.2m chuẩn' | '3.5m trần cao'>('2.2m chuẩn');
  const [engravingNote, setEngravingNote] = useState('');

  // Restock Alert state
  const [restockEmail, setRestockEmail] = useState('');
  const [restockSent, setRestockSent] = useState(false);

  // Review form state
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewFeedback, setReviewFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!product) return;
    setSelectedVariantId(initialVariantId || product.variants[0].id);
    setQuantity(1);
    setActiveTab('specs');
    setLightTemp('2700K');
    setCordLength('2.2m chuẩn');
    setEngravingNote('');
    setRestockEmail(userEmail || '');
    setRestockSent(false);
    setReviewFeedback(null);
  }, [product, initialVariantId, userEmail]);

  const productReviews = useMemo(() => {
    if (!product) return [];
    return reviews.filter((r) => r.productId === product.id);
  }, [product, reviews]);

  const relatedProducts = useMemo(() => {
    if (!product) return [];
    return allProducts
      .filter((p) => p.id !== product.id && p.active !== false)
      .sort((a, b) => {
        const aMatch = a.materials.some((m) => product.materials.includes(m)) ? 1 : 0;
        const bMatch = b.materials.some((m) => product.materials.includes(m)) ? 1 : 0;
        return bMatch - aMatch;
      })
      .slice(0, 2);
  }, [product, allProducts]);

  const ratingStats = useMemo(() => {
    if (!product) return { avg: 5, total: 0, breakdown: [0, 0, 0, 0, 0] };
    const total = product.baseReviewCount + productReviews.length;
    const sum =
      product.baseRating * product.baseReviewCount +
      productReviews.reduce((acc, r) => acc + r.rating, 0);
    const avg = total > 0 ? sum / total : product.baseRating;
    const breakdown = [5, 4, 3, 2, 1].map((star) => {
      const customCount = productReviews.filter((r) => r.rating === star).length;
      const seedWeight =
        star === 5
          ? Math.round(product.baseReviewCount * 0.86)
          : star === 4
            ? Math.round(product.baseReviewCount * 0.14)
            : 0;
      return customCount + seedWeight;
    });
    return { avg, total, breakdown };
  }, [product, productReviews]);

  if (!product) return null;

  const activeVariant =
    product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0];
  const unitPrice = product.price + activeVariant.priceDelta;
  const isLighting = product.category === 'Đèn kiến trúc';

  const buildCustomSpec = (): string | undefined => {
    const parts: string[] = [];
    if (isLighting) {
      if (lightTemp !== '2700K') parts.push(`Ánh sáng ${lightTemp}`);
      if (cordLength !== '2.2m chuẩn') parts.push(`Dây ${cordLength}`);
    }
    if (engravingNote.trim()) {
      parts.push(`Khắc dấu: ${engravingNote.trim()}`);
    }
    return parts.length > 0 ? parts.join(' · ').slice(0, 140) : undefined;
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    if (reviewTitle.trim().length < 2 || reviewComment.trim().length < 5) {
      setReviewFeedback(
        'Vui lòng nhập tiêu đề (tối thiểu 2 ký tự) và nhận xét (tối thiểu 5 ký tự).',
      );
      return;
    }
    setSubmittingReview(true);
    setReviewFeedback(null);
    try {
      await onSubmitReview({
        productId: product.id,
        rating: reviewRating,
        title: reviewTitle.trim(),
        comment: reviewComment.trim(),
        variantLabel: activeVariant.label,
      });
      setReviewTitle('');
      setReviewComment('');
      setReviewRating(5);
      setReviewFeedback('Cảm ơn bạn! Đánh giá đã được lưu và hiển thị công khai.');
    } catch {
      setReviewFeedback('Không thể gửi đánh giá lúc này. Vui lòng thử lại.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleRestockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restockEmail.trim()) return;
    await onRequestRestockAlert({
      email: restockEmail.trim(),
      productId: product.id,
      productName: product.name,
      variantLabel: activeVariant.label,
    });
    setRestockSent(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#141413]/55 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={product.name}
      onMouseDown={(e) => {
        backdropMouseDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropMouseDownRef.current && e.target === e.currentTarget) onClose();
        backdropMouseDownRef.current = false;
      }}
    >
      <div className="mx-auto max-w-[1200px] my-0 sm:my-10 bg-[#F4F4F1] border-x-0 sm:border-x border-y border-[#DCDCD6] shadow-2xl">
        {/* Top Modal Bar */}
        <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-[#DCDCD6] bg-white flex items-center justify-between gap-3 sticky top-0 z-10">
          <div className="flex items-center gap-1.5 sm:gap-2 text-xs text-[#5A5A54] min-w-0 flex-1 overflow-hidden">
            <span className="font-mono-tabular shrink-0">{product.sku}</span>
            <span aria-hidden="true" className="hidden sm:inline">/</span>
            <span className="hidden sm:inline shrink-0">{product.category}</span>
            <span aria-hidden="true">/</span>
            <span className="text-[#141413] font-medium truncate min-w-0">
              {product.name}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết sản phẩm"
            className="min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center border border-[#DCDCD6] hover:border-[#141413] text-[#141413] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Contiguous Purchase Module: Sticky Left Gallery + Right Purchase Info */}
        <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-[#DCDCD6]">
          {/* Left Visual Column */}
          <div className="lg:col-span-7 bg-white p-4 sm:p-6 lg:p-8 border-b lg:border-b-0 lg:border-r border-[#DCDCD6] min-w-0">
            <ProductGallery
              product={product}
              activeVariant={activeVariant}
              aspectClass="aspect-[4/3]"
              zoomable
            />
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#5A5A54]">
              <span>
                {product.blueprintCode
                  ? 'Bản vẽ kỹ thuật kiến trúc kèm hồ sơ chế tác'
                  : 'Nhấp hoặc dùng nút +/- để phóng to, kéo ảnh hoặc mở toàn màn hình'}
              </span>
              <span className="font-mono-tabular">Kích thước: {product.dimensions}</span>
            </div>

            {/* Detail Tabs: Specs / Craft / Care */}
            <div className="mt-8 border-t border-[#E5E5DF] pt-6">
              <div className="flex items-center gap-2 border-b border-[#E5E5DF] pb-3 overflow-x-auto no-scrollbar">
                {(
                  [
                    { key: 'specs', label: 'Thông số kỹ thuật' },
                    { key: 'craft', label: 'Câu chuyện chế tác' },
                    { key: 'care', label: 'Hướng dẫn bảo quản' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`px-3 sm:px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeTab === tab.key
                        ? 'bg-[#141413] text-white'
                        : 'text-[#5A5A54] hover:text-[#141413]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {activeTab === 'specs' && (
                <dl className="mt-4 divide-y divide-[#ECECE7]">
                  <div className="py-2.5 flex justify-between gap-4 text-sm">
                    <dt className="text-[#5A5A54] shrink-0">Kích thước tổng thể</dt>
                    <dd className="font-mono-tabular text-[#141413] text-right min-w-0 break-words">
                      {product.dimensions}
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-4 text-sm">
                    <dt className="text-[#5A5A54] shrink-0">Khối lượng tịnh</dt>
                    <dd className="font-mono-tabular text-[#141413] text-right min-w-0 break-words">{product.weight}</dd>
                  </div>
                  {product.specs.map((spec) => (
                    <div key={spec.label} className="py-2.5 flex justify-between gap-4 text-sm">
                      <dt className="text-[#5A5A54] min-w-0 break-words">{spec.label}</dt>
                      <dd className="text-[#141413] text-right font-medium min-w-0 break-words">{spec.value}</dd>
                    </div>
                  ))}
                </dl>
              )}

              {activeTab === 'craft' && (
                <div className="mt-4 space-y-3 text-sm text-[#3A3A35] leading-relaxed">
                  <p>{product.craftStory}</p>
                  <p className="text-xs text-[#5A5A54]">
                    Chất liệu chính: {product.materials.join(' · ')}
                  </p>
                </div>
              )}

              {activeTab === 'care' && (
                <div className="mt-4 space-y-3 text-sm text-[#3A3A35] leading-relaxed">
                  <p>{product.careGuide}</p>
                  <p className="text-xs text-[#5A5A54]">
                    Thời gian giao hàng dự kiến: {product.leadTime}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Right Contiguous Purchase Module */}
          <div className="lg:col-span-5 p-4 sm:p-6 lg:p-8 flex flex-col justify-between bg-[#F4F4F1] min-w-0">
            <div>
              <div className="flex items-center gap-2 text-xs text-[#5A5A54]">
                <span>{product.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  ★ {ratingStats.avg.toFixed(1)} ({ratingStats.total} đánh giá)
                </span>
              </div>

              <h2 className="mt-2 font-display text-3xl sm:text-4xl font-semibold text-[#141413] leading-tight break-words">
                {product.name}
              </h2>
              <p className="mt-2 text-sm text-[#5A5A54] leading-relaxed break-words whitespace-pre-line">
                {product.description}
              </p>

              {/* Price Block */}
              <div className="mt-6 pb-6 border-b border-[#DCDCD6] flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-mono-tabular text-2xl font-medium text-[#141413]">
                  {formatVnd(unitPrice)}
                </span>
                {product.compareAtPrice && product.compareAtPrice > unitPrice && (
                  <span className="font-mono-tabular text-sm text-[#8A8A82] line-through">
                    {formatVnd(product.compareAtPrice)}
                  </span>
                )}
                <span
                  className={`ml-auto text-xs font-medium ${
                    activeVariant.stock > 0 ? 'text-[#1B43D6]' : 'text-red-700'
                  }`}
                >
                  {activeVariant.stock > 0
                    ? `Sẵn kho (${activeVariant.stock})`
                    : 'Tạm hết hàng'}
                </span>
              </div>

              {/* Variant Selector */}
              <div className="mt-5">
                <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                  <span className="font-medium text-[#141413]">Phiên bản hoàn thiện</span>
                  <span className="text-[#5A5A54] break-words">{activeVariant.material}</span>
                </div>
                <div className="mt-2.5 grid grid-cols-1 gap-2">
                  {product.variants.map((variant) => {
                    const selected = variant.id === activeVariant.id;
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        onClick={() => setSelectedVariantId(variant.id)}
                        className={`p-3 border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer min-w-0 ${
                          selected
                            ? 'bg-white border-[#141413]'
                            : 'bg-[#ECECE7] border-[#DCDCD6] hover:border-[#8A8A82]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className="w-5 h-5 border border-[#B0B0A8] shrink-0"
                            style={{ backgroundColor: variant.swatchHex }}
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#141413] break-words">{variant.label}</p>
                            <p className="text-xs text-[#5A5A54] break-words">{variant.material}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="font-mono-tabular text-xs text-[#141413] whitespace-nowrap">
                            {variant.priceDelta === 0
                              ? 'Tiêu chuẩn'
                              : `${variant.priceDelta > 0 ? '+' : ''}${formatVnd(variant.priceDelta)}`}
                          </span>
                          {selected && <Check className="w-4 h-4 text-[#1B43D6] shrink-0" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Configurator (Light Temp / Cord / Engraving) */}
              <div className="mt-5 p-3.5 bg-white border border-[#DCDCD6] space-y-3">
                <p className="text-xs font-semibold text-[#141413]">
                  Tùy chỉnh chi tiết tại xưởng (Miễn phí)
                </p>
                {isLighting && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="block text-[11px] text-[#5A5A54] mb-1">Nhiệt độ màu</span>
                      <div className="flex border border-[#DCDCD6]">
                        {(['2700K', '3000K'] as const).map((temp) => (
                          <button
                            key={temp}
                            type="button"
                            onClick={() => setLightTemp(temp)}
                            className={`flex-1 py-1.5 font-mono-tabular cursor-pointer ${
                              lightTemp === temp
                                ? 'bg-[#141413] text-white'
                                : 'bg-white text-[#5A5A54]'
                            }`}
                          >
                            {temp}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <span className="block text-[11px] text-[#5A5A54] mb-1">Độ dài dây</span>
                      <select
                        value={cordLength}
                        onChange={(e) =>
                          setCordLength(e.target.value as '2.2m chuẩn' | '3.5m trần cao')
                        }
                        className="w-full h-[30px] px-2 border border-[#DCDCD6] bg-white text-[11px]"
                      >
                        <option value="2.2m chuẩn">2.2m chuẩn</option>
                        <option value="3.5m trần cao">3.5m trần cao</option>
                      </select>
                    </div>
                  </div>
                )}
                <div>
                  <label className="block text-[11px] text-[#5A5A54] mb-1">
                    Khắc tên / ký hiệu đáy hoặc tem đồng (tùy chọn)
                  </label>
                  <input
                    type="text"
                    value={engravingNote}
                    onChange={(e) => setEngravingNote(e.target.value)}
                    maxLength={24}
                    placeholder="VD: H.N 2026"
                    className="w-full h-8 px-2.5 border border-[#DCDCD6] text-xs"
                  />
                </div>
              </div>

              {/* Restock Alert OR Quantity & Buy Actions */}
              {activeVariant.stock === 0 ? (
                <form
                  onSubmit={handleRestockSubmit}
                  className="mt-5 p-4 bg-white border border-[#1B43D6] space-y-2.5"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#1B43D6]">
                    <BellRing className="w-4 h-4" />
                    <span>Nhận thông báo khi xưởng ra mẻ mới</span>
                  </div>
                  {restockSent ? (
                    <p className="text-xs text-[#141413]">
                      Đã đăng ký. Xưởng sẽ gửi email ngay khi phiên bản {activeVariant.label} có hàng trở lại.
                    </p>
                  ) : (
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="email"
                        required
                        value={restockEmail}
                        onChange={(e) => setRestockEmail(e.target.value)}
                        placeholder="Email nhận thông báo..."
                        className="flex-1 min-w-0 h-9 px-3 border border-[#DCDCD6] text-xs"
                      />
                      <button
                        type="submit"
                        className="h-9 px-3.5 bg-[#1B43D6] text-white text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Báo tôi
                      </button>
                    </div>
                  )}
                </form>
              ) : (
                <div className="mt-5 space-y-3">
                  <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                    <div className="flex items-center border border-[#141413] bg-white h-11 shrink-0">
                      <button
                        type="button"
                        aria-label="Giảm số lượng"
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        className="w-10 h-full flex items-center justify-center hover:bg-[#EAEAE5] cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-10 text-center font-mono-tabular text-sm font-medium">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        aria-label="Tăng số lượng"
                        onClick={() =>
                          setQuantity((q) => Math.min(activeVariant.stock || 10, q + 1))
                        }
                        className="w-10 h-full flex items-center justify-center hover:bg-[#EAEAE5] cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        onAddToCart(product, activeVariant.id, quantity, buildCustomSpec())
                      }
                      className="flex-1 min-w-[160px] h-11 px-4 sm:px-5 bg-[#141413] text-white text-sm font-medium hover:bg-[#1B43D6] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Thêm vào giỏ hàng
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onBuyNow(product, activeVariant.id, quantity, buildCustomSpec())
                    }
                    className="w-full h-11 px-5 border border-[#1B43D6] text-[#1B43D6] bg-white text-sm font-medium hover:bg-[#1B43D6] hover:text-white transition-colors cursor-pointer"
                  >
                    Mua ngay — Thanh toán nhanh
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => onToggleWishlist(product.id)}
                  className={`h-10 px-2 sm:px-3 border text-[11px] sm:text-xs font-medium inline-flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer transition-colors ${
                    isWishlisted
                      ? 'bg-[#141413] border-[#141413] text-white'
                      : 'bg-white border-[#DCDCD6] text-[#141413] hover:border-[#141413]'
                  }`}
                >
                  <Heart className={`w-3.5 h-3.5 shrink-0 ${isWishlisted ? 'fill-current' : ''}`} />
                  <span className="truncate">{isWishlisted ? 'Đã lưu yêu thích' : 'Lưu yêu thích'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleCompare(product.id)}
                  className={`h-10 px-2 sm:px-3 border text-[11px] sm:text-xs font-medium inline-flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer transition-colors ${
                    isCompared
                      ? 'bg-[#1B43D6] border-[#1B43D6] text-white'
                      : 'bg-white border-[#DCDCD6] text-[#141413] hover:border-[#141413]'
                  }`}
                >
                  <GitCompare className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{isCompared ? 'Đang so sánh' : 'So sánh mẫu'}</span>
                </button>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-[#DCDCD6] text-xs text-[#5A5A54] space-y-1">
              <p>Miễn phí giao hàng toàn quốc cho đơn từ 3.000.000₫</p>
              <p>Hỗ trợ thanh toán COD &amp; chuyển khoản VietinBank VietQR</p>
            </div>
          </div>
        </div>

        {/* Companion Pairings */}
        {relatedProducts.length > 0 && (
          <div className="px-4 sm:px-8 py-5 bg-[#ECECE7] border-b border-[#DCDCD6] flex flex-wrap items-center justify-between gap-3 sm:gap-4">
            <span className="text-xs font-semibold text-[#141413]">
              Thường được phối hợp cùng:
            </span>
            <div className="flex flex-wrap gap-2 sm:gap-3">
              {relatedProducts.map((rel) => (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => onSelectRelated(rel)}
                  className="px-3 sm:px-3.5 py-2 bg-white border border-[#DCDCD6] hover:border-[#141413] text-xs flex flex-wrap items-center gap-x-3 gap-y-1 max-w-full cursor-pointer"
                >
                  <span className="font-medium text-[#141413] break-words text-left">{rel.name}</span>
                  <span className="font-mono-tabular text-[#1B43D6] shrink-0">{formatVnd(rel.price)}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Customer Reviews & Write Review */}
        <div className="p-4 sm:p-8 bg-white grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8">
          <div className="lg:col-span-5 space-y-6">
            <div>
              <h3 className="font-display text-2xl font-semibold text-[#141413]">
                Đánh giá từ khách hàng
              </h3>
              <div className="mt-3 flex items-baseline gap-3">
                <span className="font-mono-tabular text-4xl font-semibold text-[#141413]">
                  {ratingStats.avg.toFixed(1)}
                </span>
                <span className="text-sm text-[#5A5A54]">
                  / 5.0 dựa trên {ratingStats.total} nhận xét
                </span>
              </div>
              <div className="mt-4 space-y-1.5">
                {[5, 4, 3, 2, 1].map((star, idx) => {
                  const count = ratingStats.breakdown[idx];
                  const pct =
                    ratingStats.total > 0 ? Math.round((count / ratingStats.total) * 100) : 0;
                  return (
                    <div key={star} className="flex items-center gap-3 text-xs">
                      <span className="w-10 font-mono-tabular text-[#5A5A54]">{star} sao</span>
                      <div className="flex-1 h-2 bg-[#ECECE7] overflow-hidden">
                        <div className="h-full bg-[#141413]" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="w-8 text-right font-mono-tabular text-[#5A5A54]">
                        {pct}%
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Write a Review Form */}
            <form
              onSubmit={handleReviewSubmit}
              className="border border-[#DCDCD6] bg-[#F9F9F7] p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-[#141413]">Viết đánh giá của bạn</h4>
                {isSignedIn && (
                  <span className="text-xs text-[#5A5A54]">{userDisplayName}</span>
                )}
              </div>

              {!isSignedIn ? (
                <div className="space-y-3">
                  <p className="text-xs text-[#5A5A54]">
                    Đăng nhập bằng Google để gửi đánh giá xác thực cho sản phẩm này.
                  </p>
                  <button
                    type="button"
                    onClick={onRequireSignIn}
                    className="px-4 py-2 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] transition-colors cursor-pointer"
                  >
                    Đăng nhập để đánh giá
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        aria-label={`Chọn ${star} sao`}
                        onClick={() => setReviewRating(star)}
                        className="p-1 cursor-pointer"
                      >
                        <Star
                          className={`w-4 h-4 ${
                            star <= reviewRating
                              ? 'fill-[#1B43D6] text-[#1B43D6]'
                              : 'text-[#C2C2BA]'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={reviewTitle}
                    onChange={(e) => setReviewTitle(e.target.value)}
                    placeholder="Tiêu đề ngắn gọn..."
                    maxLength={120}
                    className="w-full px-3 py-2 bg-white border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
                  />
                  <textarea
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder="Trải nghiệm về ánh sáng, chất liệu hoặc độ hoàn thiện..."
                    rows={3}
                    maxLength={800}
                    className="w-full px-3 py-2 bg-white border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
                  />
                  {reviewFeedback && <p className="text-xs text-[#1B43D6]">{reviewFeedback}</p>}
                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="px-4 py-2 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {submittingReview ? 'Đang gửi...' : 'Gửi đánh giá'}
                  </button>
                </>
              )}
            </form>
          </div>

          <div className="lg:col-span-7 divide-y divide-[#ECECE7]">
            {productReviews.length === 0 ? (
              <div className="py-8 text-sm text-[#5A5A54]">
                Chưa có nhận xét chi tiết cho mẫu này. Hãy là người đầu tiên chia sẻ trải nghiệm thực tế.
              </div>
            ) : (
              productReviews.map((rev) => (
                <article key={rev.id} className="py-5 first:pt-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs text-[#5A5A54]">
                      <span className="font-semibold text-[#141413]">{rev.authorName}</span>
                      {rev.verifiedPurchase && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#1B43D6]">Đã mua hàng</span>
                        </>
                      )}
                      {rev.variantLabel && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{rev.variantLabel}</span>
                        </>
                      )}
                    </div>
                    <span className="font-mono-tabular text-xs text-[#6B6B64]">
                      {formatShortDate(rev.createdAtIso)}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-1 text-[#141413]">
                    {Array.from({ length: rev.rating }).map((_, idx) => (
                      <Star key={idx} className="w-3.5 h-3.5 fill-current" />
                    ))}
                  </div>
                  <h4 className="mt-2 text-sm font-semibold text-[#141413]">{rev.title}</h4>
                  <p className="mt-1 text-sm text-[#4A4A44] leading-relaxed">{rev.comment}</p>
                </article>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
