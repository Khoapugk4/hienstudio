import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ProductCard } from '../components/ProductCard';
import { MATERIAL_FILTERS, PRODUCT_CATEGORIES } from '../data/catalog';
import type { Product, ProductCategory } from '../types/store';

interface ExplorePageProps {
  products: Product[];
  loading: boolean;
  wishlistIds: string[];
  compareIds: string[];
  reviewStatsByProduct: Map<string, { avg: number; count: number }>;
  onQuickAdd: (product: Product, variantId: string) => void;
  onToggleWishlist: (productId: string) => void;
  onToggleCompare: (productId: string) => void;
}

type SortKey = 'featured' | 'price_asc' | 'price_desc';

export function ExplorePage({
  products,
  loading,
  wishlistIds,
  compareIds,
  reviewStatsByProduct,
  onQuickAdd,
  onToggleWishlist,
  onToggleCompare,
}: ExplorePageProps) {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState<ProductCategory>('Tất cả');
  const [material, setMaterial] = useState<string>('Tất cả chất liệu');
  const [sortBy, setSortBy] = useState<SortKey>('featured');

  const publicProducts = useMemo(
    () => products.filter((p) => p.active !== false && p.isPublished !== false),
    [products],
  );

  const dynamicCategories = useMemo(() => {
    const set = new Set<string>(PRODUCT_CATEGORIES);
    publicProducts.forEach((p) => {
      if (p.category?.trim()) set.add(p.category.trim());
    });
    return Array.from(set);
  }, [publicProducts]);

  const dynamicMaterials = useMemo(() => {
    const set = new Set<string>(MATERIAL_FILTERS);
    publicProducts.forEach((p) => {
      p.materials?.forEach((m) => {
        if (m?.trim()) set.add(m.trim());
      });
    });
    return Array.from(set);
  }, [publicProducts]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = publicProducts.filter((p) => {
      if (category !== 'Tất cả' && p.category !== category) return false;
      if (material !== 'Tất cả chất liệu' && !p.materials.includes(material)) return false;
      if (q) {
        const hay = `${p.name} ${p.sku} ${p.subtitle} ${p.category} ${p.materials.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'price_asc') return [...list].sort((a, b) => a.price - b.price);
    if (sortBy === 'price_desc') return [...list].sort((a, b) => b.price - a.price);
    return [...list].sort((a, b) => a.featuredRank - b.featuredRank);
  }, [publicProducts, category, material, searchQuery, sortBy]);

  return (
    <div className="mx-auto max-w-[1320px] px-4 sm:px-8 py-10 sm:py-14 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#DCDCD6] pb-6">
        <div className="space-y-1">
          <p className="text-xs font-mono-tabular uppercase tracking-wider text-[#5A5A54]">
            HIÊN STUDIO · Danh mục trực tuyến
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-semibold text-[#141413]">
            Khám phá sản phẩm
          </h1>
          <p className="text-xs font-mono-tabular text-[#5A5A54]">
            {filtered.length} / {publicProducts.length} sản phẩm đang mở bán
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative sm:w-72">
            <Search className="w-4 h-4 text-[#6B6B64] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm tên sản phẩm, mã SKU..."
              aria-label="Tìm kiếm sản phẩm"
              className="w-full h-11 pl-10 pr-4 bg-white border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
            />
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            aria-label="Sắp xếp sản phẩm"
            className="h-11 px-3.5 bg-white border border-[#DCDCD6] text-sm text-[#141413] cursor-pointer"
          >
            <option value="featured">Nổi bật</option>
            <option value="price_asc">Giá: Thấp đến Cao</option>
            <option value="price_desc">Giá: Cao đến Thấp</option>
          </select>
        </div>
      </div>

      {/* Category & Material Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar w-full sm:w-auto sm:flex-wrap sm:overflow-visible sm:pb-0" role="tablist" aria-label="Danh mục">
          {dynamicCategories.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(cat)}
                className={`min-h-[40px] px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#141413] text-white'
                    : 'bg-[#EAEAE5] text-[#4A4A44] hover:text-[#141413]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <select
          value={material}
          onChange={(e) => setMaterial(e.target.value)}
          aria-label="Lọc theo chất liệu"
          className="w-full sm:w-auto h-10 px-3 bg-white border border-[#DCDCD6] text-xs font-medium text-[#141413] cursor-pointer"
        >
          {dynamicMaterials.map((mat) => (
            <option key={mat} value={mat}>
              {mat}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
          {[1, 2, 3, 4, 5, 6].map((idx) => (
            <div
              key={idx}
              className="bg-white border border-[#DCDCD6] h-[420px] animate-pulse p-5 flex flex-col justify-between"
            >
              <div className="w-full h-64 bg-[#EAEAE5]" />
              <div className="space-y-3">
                <div className="h-3 w-24 bg-[#EAEAE5]" />
                <div className="h-5 w-3/4 bg-[#EAEAE5]" />
                <div className="h-4 w-32 bg-[#EAEAE5]" />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-8 sm:p-14 bg-white border border-[#DCDCD6] text-center space-y-3">
          <p className="font-display text-2xl text-[#141413]">
            Không tìm thấy sản phẩm phù hợp
          </p>
          <p className="text-sm text-[#5A5A54]">
            Thử đổi từ khóa tìm kiếm hoặc chọn lại danh mục.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setCategory('Tất cả');
              setMaterial('Tất cả chất liệu');
            }}
            className="px-5 py-2.5 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] cursor-pointer"
          >
            Đặt lại bộ lọc
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
          {filtered.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              isWishlisted={wishlistIds.includes(product.id)}
              isCompared={compareIds.includes(product.id)}
              reviewStats={
                reviewStatsByProduct.get(product.id) ?? {
                  avg: product.baseRating,
                  count: product.baseReviewCount,
                }
              }
              onOpenDetail={(p) => navigate(`/items/${p.id}`)}
              onQuickAdd={onQuickAdd}
              onToggleWishlist={onToggleWishlist}
              onToggleCompare={onToggleCompare}
            />
          ))}
        </div>
      )}
    </div>
  );
}
