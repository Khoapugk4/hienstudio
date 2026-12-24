import {
  ChevronLeft,
  ChevronRight,
  Film,
  Loader2,
  Maximize2,
  Minus,
  Play,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  formatFileSize,
  getEmbedVideoInfo,
  isDirectVideoUrl,
  listProductMedia,
  parseHienMediaUri,
  productMediaToUri,
  resolveProductMediaUrl,
} from '../lib/productMedia';
import type { Product, ProductMediaItem, ProductVariant } from '../types/store';
import { ProductVisual } from './ProductVisual';

interface GallerySlide {
  key: string;
  src: string;
  kind: 'image' | 'video' | 'embed' | 'blueprint';
  caption?: string;
  name?: string;
  sizeBytes?: number;
  variantLabel?: string;
}

const AUTO_LOAD_VIDEO_BYTES = 25 * 1024 * 1024; // 25 MB threshold before showing manual load button for chunked videos

interface ResolvedSlideMediaProps {
  slide: GallerySlide;
  alt: string;
  zoomable?: boolean;
  inLightbox?: boolean;
  onRequestLightbox?: () => void;
}

function ResolvedSlideMedia({
  slide,
  alt,
  zoomable = false,
  inLightbox = false,
  onRequestLightbox,
}: ResolvedSlideMediaProps) {
  const hienRef = useMemo(() => parseHienMediaUri(slide.src), [slide.src]);
  const embedInfo = useMemo(() => getEmbedVideoInfo(slide.src), [slide.src]);
  const isLargeChunkedVideo =
    Boolean(hienRef) &&
    hienRef?.kind === 'video' &&
    typeof slide.sizeBytes === 'number' &&
    slide.sizeBytes > AUTO_LOAD_VIDEO_BYTES;

  const [resolvedUrl, setResolvedUrl] = useState<string | null>(
    hienRef ? null : slide.src || null,
  );
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(Boolean(hienRef && !isLargeChunkedVideo));
  const [userAuthorizedLargeVideo, setUserAuthorizedLargeVideo] = useState(false);
  const [embedActive, setEmbedActive] = useState(inLightbox);

  // Pan & Zoom state for images
  const [zoomScale, setZoomScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragStartRef = useRef<{
    clientX: number;
    clientY: number;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    setZoomScale(1);
    setPan({ x: 0, y: 0 });
    setFailed(false);
    setUserAuthorizedLargeVideo(false);
    setEmbedActive(inLightbox);
  }, [slide.key, slide.src, inLightbox]);

  useEffect(() => {
    if (!hienRef) {
      setResolvedUrl(slide.src || null);
      setLoading(false);
      return;
    }
    if (isLargeChunkedVideo && !userAuthorizedLargeVideo) {
      setResolvedUrl(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    resolveProductMediaUrl(hienRef.productId, hienRef.mediaId, hienRef.mimeType)
      .then((url) => {
        if (!cancelled) {
          setResolvedUrl(url);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFailed(true);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [hienRef, slide.src, isLargeChunkedVideo, userAuthorizedLargeVideo]);

  useEffect(() => {
    if (zoomScale <= 1) setPan({ x: 0, y: 0 });
  }, [zoomScale]);

  const clampPan = (nx: number, ny: number, scale: number) => {
    const el = containerRef.current;
    if (!el || scale <= 1) return { x: 0, y: 0 };
    const maxX = ((scale - 1) * el.clientWidth) / 2;
    const maxY = ((scale - 1) * el.clientHeight) / 2;
    return {
      x: Math.max(-maxX, Math.min(maxX, nx)),
      y: Math.max(-maxY, Math.min(maxY, ny)),
    };
  };

  if (embedInfo) {
    if (!embedActive && embedInfo.thumbnailUrl) {
      return (
        <button
          type="button"
          onClick={() => setEmbedActive(true)}
          className="relative w-full h-full bg-[#141413] flex items-center justify-center group cursor-pointer"
          aria-label={`Phát video ${slide.name || alt}`}
        >
          <img
            src={embedInfo.thumbnailUrl}
            alt={alt}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-85 group-hover:opacity-100 transition-opacity"
          />
          <span className="absolute inset-0 flex items-center justify-center bg-black/25">
            <span className="h-16 w-16 bg-[#141413]/90 text-white border border-white/40 flex items-center justify-center group-hover:bg-[#1B43D6] transition-colors">
              <Play className="w-7 h-7 fill-current ml-0.5" />
            </span>
          </span>
          <span className="absolute top-3 left-3 bg-[#141413]/85 text-white px-2.5 py-1 text-[11px] font-mono-tabular uppercase tracking-wide">
            {embedInfo.provider}
          </span>
        </button>
      );
    }

    return (
      <iframe
        src={embedInfo.embedUrl}
        title={slide.name || alt}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
        allowFullScreen
        className="w-full h-full bg-black border-0"
      />
    );
  }

  if (isLargeChunkedVideo && !userAuthorizedLargeVideo) {
    return (
      <div className="w-full h-full bg-[#141413] text-white flex flex-col items-center justify-center p-6 text-center gap-3">
        <div className="h-14 w-14 border border-white/30 flex items-center justify-center">
          <Film className="w-6 h-6" />
        </div>
        <div className="space-y-1 max-w-sm">
          <p className="text-sm font-medium break-words">{slide.name || 'Video sản phẩm'}</p>
          <p className="text-xs text-white/70 font-mono-tabular">
            Dung lượng {formatFileSize(slide.sizeBytes || 0)} · Nhấn để tải &amp; phát mượt mà
          </p>
        </div>
        <button
          type="button"
          onClick={() => setUserAuthorizedLargeVideo(true)}
          className="h-10 px-5 bg-[#1B43D6] text-white text-xs font-medium hover:bg-white hover:text-[#141413] transition-colors inline-flex items-center gap-2 cursor-pointer"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>Tải &amp; phát video</span>
        </button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="w-full h-full bg-[#EAEAE5] flex flex-col items-center justify-center gap-2 text-xs text-[#5A5A54]">
        <Loader2 className="w-6 h-6 animate-spin text-[#1B43D6]" />
        <span>Đang tải nội dung...</span>
      </div>
    );
  }

  if (failed || !resolvedUrl) {
    return (
      <div className="w-full h-full bg-[#E7E7E1] flex flex-col items-center justify-center p-6 text-center text-[#5A5A54]">
        <p className="text-sm font-medium text-[#141413]">Không thể hiển thị tệp phương tiện</p>
        {slide.name && <p className="mt-1 text-xs break-words">{slide.name}</p>}
      </div>
    );
  }

  if (slide.kind === 'video' || isDirectVideoUrl(slide.src)) {
    return (
      <div className="relative w-full h-full bg-black flex items-center justify-center">
        <video
          key={resolvedUrl}
          src={resolvedUrl}
          controls
          playsInline
          preload="metadata"
          onError={() => setFailed(true)}
          className={`w-full h-full ${inLightbox ? 'object-contain max-h-[82vh]' : 'object-contain'}`}
        />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onPointerDown={(e) => {
        if (!zoomable || zoomScale <= 1) return;
        if ((e.target as HTMLElement).closest('button')) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setIsDragging(true);
        dragStartRef.current = {
          clientX: e.clientX,
          clientY: e.clientY,
          startX: pan.x,
          startY: pan.y,
          moved: false,
        };
      }}
      onPointerMove={(e) => {
        if (!zoomable || !isDragging || !dragStartRef.current) return;
        const dx = e.clientX - dragStartRef.current.clientX;
        const dy = e.clientY - dragStartRef.current.clientY;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) dragStartRef.current.moved = true;
        setPan(clampPan(dragStartRef.current.startX + dx, dragStartRef.current.startY + dy, zoomScale));
      }}
      onPointerUp={(e) => {
        if (!zoomable) return;
        if ((e.target as HTMLElement).closest('button')) return;
        const wasMoved = dragStartRef.current?.moved ?? false;
        setIsDragging(false);
        dragStartRef.current = null;
        if (!wasMoved) {
          setZoomScale((prev) => (prev === 1 ? 2.2 : 1));
        }
      }}
      onPointerCancel={() => {
        setIsDragging(false);
        dragStartRef.current = null;
      }}
      className={`relative w-full h-full overflow-hidden bg-[#EAEAE5] select-none flex items-center justify-center ${
        zoomable
          ? zoomScale > 1
            ? isDragging
              ? 'cursor-grabbing touch-none'
              : 'cursor-grab touch-none'
            : 'cursor-zoom-in'
          : ''
      }`}
    >
      <img
        key={resolvedUrl}
        src={resolvedUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        draggable={false}
        onError={() => setFailed(true)}
        style={{
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoomScale})`,
        }}
        className={`w-full h-full ${inLightbox ? 'object-contain max-h-[82vh]' : 'object-cover'} ${
          isDragging ? 'transition-none' : 'transition-all duration-300 ease-out'
        }`}
      />

      {zoomable && (
        <div
          className="absolute bottom-3 right-3 z-10 flex items-center gap-1 bg-white/95 border border-[#DCDCD6] p-1 shadow-sm"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            aria-label="Thu nhỏ ảnh"
            disabled={zoomScale <= 1}
            onClick={() => {
              const next = Math.max(1, Number((zoomScale - 0.6).toFixed(1)));
              setZoomScale(next);
              setPan((prev) => clampPan(prev.x, prev.y, next));
            }}
            className="h-7 w-7 flex items-center justify-center text-[#141413] hover:bg-[#EAEAE5] disabled:opacity-35 cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono-tabular text-[11px] px-1.5 text-[#141413] min-w-[38px] text-center">
            {zoomScale.toFixed(1)}×
          </span>
          <button
            type="button"
            aria-label="Phóng to ảnh"
            disabled={zoomScale >= 3.2}
            onClick={() => {
              const next = Math.min(3.2, Number((zoomScale + 0.6).toFixed(1)));
              setZoomScale(next);
              setPan((prev) => clampPan(prev.x, prev.y, next));
            }}
            className="h-7 w-7 flex items-center justify-center text-[#141413] hover:bg-[#EAEAE5] disabled:opacity-35 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          {zoomScale > 1 && (
            <button
              type="button"
              aria-label="Đặt lại góc nhìn"
              onClick={() => {
                setZoomScale(1);
                setPan({ x: 0, y: 0 });
              }}
              className="h-7 w-7 flex items-center justify-center text-[#1B43D6] hover:bg-[#EAEAE5] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
          {!inLightbox && onRequestLightbox && (
            <button
              type="button"
              aria-label="Xem toàn màn hình"
              onClick={onRequestLightbox}
              className="h-7 w-7 flex items-center justify-center text-[#141413] hover:bg-[#EAEAE5] cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function SlideThumb({ slide }: { slide: GallerySlide }) {
  const hienRef = useMemo(() => parseHienMediaUri(slide.src), [slide.src]);
  const embedInfo = useMemo(() => getEmbedVideoInfo(slide.src), [slide.src]);
  const isLargeChunkedVideo =
    Boolean(hienRef) &&
    hienRef?.kind === 'video' &&
    typeof slide.sizeBytes === 'number' &&
    slide.sizeBytes > AUTO_LOAD_VIDEO_BYTES;
  const [resolved, setResolved] = useState<string | null>(hienRef ? null : slide.src || null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (!hienRef) {
      setResolved(slide.src || null);
      return;
    }
    if (isLargeChunkedVideo) {
      setResolved(null);
      return;
    }
    let cancelled = false;
    resolveProductMediaUrl(hienRef.productId, hienRef.mediaId, hienRef.mimeType)
      .then((url) => {
        if (!cancelled) setResolved(url);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [hienRef, slide.src, isLargeChunkedVideo]);

  if (slide.kind === 'blueprint') {
    return (
      <div className="w-full h-full bg-[#ECECE7] flex items-center justify-center text-[9px] font-mono-tabular text-[#141413] px-1 text-center">
        BẢN VẼ
      </div>
    );
  }

  if (embedInfo) {
    return embedInfo.thumbnailUrl ? (
      <div className="relative w-full h-full bg-black">
        <img src={embedInfo.thumbnailUrl} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
        <span className="absolute inset-0 flex items-center justify-center bg-black/35 text-white">
          <Play className="w-4 h-4 fill-current" />
        </span>
      </div>
    ) : (
      <div className="w-full h-full bg-[#141413] text-white flex items-center justify-center">
        <Play className="w-4 h-4 fill-current" />
      </div>
    );
  }

  if (slide.kind === 'video' || isDirectVideoUrl(slide.src)) {
    return (
      <div className="relative w-full h-full bg-[#141413] flex items-center justify-center text-white">
        {resolved && !isLargeChunkedVideo ? (
          <video src={resolved} muted playsInline preload="metadata" className="w-full h-full object-cover opacity-80" />
        ) : (
          <Film className="w-4 h-4 text-white/80" />
        )}
        <span className="absolute inset-0 flex items-center justify-center bg-black/25">
          <Play className="w-4 h-4 fill-current" />
        </span>
      </div>
    );
  }

  if (failed || !resolved) {
    return <div className="w-full h-full bg-[#E7E7E1]" />;
  }

  return (
    <img
      src={resolved}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-full h-full object-cover"
    />
  );
}

interface ProductGalleryProps {
  product: Product;
  activeVariant?: ProductVariant;
  zoomable?: boolean;
  aspectClass?: string;
  className?: string;
}

export function ProductGallery({
  product,
  activeVariant,
  zoomable = true,
  aspectClass = 'aspect-[4/3]',
  className = '',
}: ProductGalleryProps) {
  const [cloudMedia, setCloudMedia] = useState<ProductMediaItem[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setCloudMedia([]);
    listProductMedia(product.id)
      .then((items) => {
        if (!cancelled) setCloudMedia(items);
      })
      .catch(() => {
        if (!cancelled) setCloudMedia([]);
      });
    return () => {
      cancelled = true;
    };
  }, [product.id]);

  const slides = useMemo<GallerySlide[]>(() => {
    const out: GallerySlide[] = [];
    const seen = new Set<string>();

    const classify = (src: string, explicitKind?: 'image' | 'video'): GallerySlide['kind'] => {
      if (getEmbedVideoInfo(src)) return 'embed';
      if (explicitKind === 'video' || isDirectVideoUrl(src)) return 'video';
      return 'image';
    };

    const push = (slide: GallerySlide) => {
      if (!slide.src || seen.has(slide.src)) return;
      seen.add(slide.src);
      out.push(slide);
    };

    if (product.blueprintCode) {
      out.push({
        key: `bp_${product.id}`,
        src: '',
        kind: 'blueprint',
        caption: `Bản vẽ kỹ thuật ${product.blueprintCode}`,
        name: product.name,
      });
    }

    // 1. Primary product image/video first so card & detail always match
    if (product.image) {
      push({
        key: `primary_${product.id}`,
        src: product.image,
        kind: classify(product.image),
        name: product.name,
      });
    }

    // 2. Cloud gallery items ordered by sortOrder
    cloudMedia.forEach((m) => {
      const uri = productMediaToUri(m);
      if (!uri) return;
      push({
        key: m.id,
        src: uri,
        kind: m.storageType === 'embed' ? 'embed' : classify(uri, m.kind),
        caption: m.caption,
        name: m.name,
        sizeBytes: m.size,
      });
    });

    // 3. Variant-specific media not already in the gallery
    product.variants.forEach((v) => {
      if (!v.image) return;
      push({
        key: `var_${v.id}`,
        src: v.image,
        kind: classify(v.image),
        caption: v.label,
        name: `${product.name} — ${v.label}`,
        variantLabel: v.label,
      });
    });

    return out;
  }, [product, cloudMedia]);

  // Sync active slide when selected variant changes
  useEffect(() => {
    if (slides.length === 0) {
      setActiveIdx(0);
      return;
    }
    if (activeVariant?.image) {
      const matched = slides.findIndex((s) => s.src === activeVariant.image);
      if (matched >= 0) {
        setActiveIdx(matched);
        return;
      }
    }
    if (product.blueprintCode) {
      setActiveIdx(0);
      return;
    }
    setActiveIdx((prev) => (prev < slides.length ? prev : 0));
  }, [activeVariant?.id, activeVariant?.image, product.blueprintCode, slides]);

  // Keyboard nav in lightbox
  useEffect(() => {
    if (!lightboxOpen || slides.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
      if (e.key === 'ArrowRight') setActiveIdx((i) => (i + 1) % slides.length);
      if (e.key === 'ArrowLeft') setActiveIdx((i) => (i - 1 + slides.length) % slides.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxOpen, slides.length]);

  if (slides.length === 0) {
    return (
      <div className={className}>
        <ProductVisual product={product} activeVariant={activeVariant} aspectClass={aspectClass} zoomable={zoomable} />
      </div>
    );
  }

  const current = slides[Math.min(activeIdx, slides.length - 1)];
  const goPrev = () => setActiveIdx((i) => (i - 1 + slides.length) % slides.length);
  const goNext = () => setActiveIdx((i) => (i + 1) % slides.length);

  return (
    <div className={`space-y-3 ${className}`}>
      {/* Main Media Frame */}
      <div className={`relative ${aspectClass} w-full bg-[#EAEAE5] overflow-hidden border border-[#DCDCD6]`}>
        {current.kind === 'blueprint' ? (
          <ProductVisual
            product={product}
            activeVariant={activeVariant}
            aspectClass="h-full w-full"
          />
        ) : (
          <ResolvedSlideMedia
            slide={current}
            alt={
              current.caption ||
              (activeVariant ? `${product.name} — ${activeVariant.label}` : product.name)
            }
            zoomable={zoomable}
            onRequestLightbox={() => setLightboxOpen(true)}
          />
        )}

        {/* Active Variant Indicator Tag */}
        {activeVariant && current.kind !== 'blueprint' && (
          <div className="pointer-events-none absolute bottom-3 left-3 bg-[#141413]/80 backdrop-blur-xs text-white px-2.5 py-1 flex items-center gap-2 text-[11px] max-w-[52%] sm:max-w-[60%]">
            <span
              className="w-2.5 h-2.5 border border-white/50 shrink-0"
              style={{ backgroundColor: activeVariant.swatchHex }}
            />
            <span className="truncate">{activeVariant.label}</span>
          </div>
        )}

        {/* Slide Counter */}
        {slides.length > 1 && (
          <div className="pointer-events-none absolute top-3 right-3 bg-[#141413]/80 text-white px-2 py-0.5 text-[11px] font-mono-tabular">
            {activeIdx + 1} / {slides.length}
          </div>
        )}

        {/* Lightbox trigger for videos/blueprint or quick open */}
        {(current.kind === 'video' || current.kind === 'embed') && (
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            aria-label="Phóng to toàn màn hình"
            className="absolute top-3 left-3 h-8 px-2.5 bg-[#141413]/80 text-white text-[11px] inline-flex items-center gap-1.5 hover:bg-[#1B43D6] cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Toàn màn hình</span>
          </button>
        )}

        {/* Prev / Next Arrows */}
        {slides.length > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Ảnh/video trước"
              className="absolute left-2.5 top-1/2 -translate-y-1/2 h-9 w-9 bg-white/90 border border-[#DCDCD6] text-[#141413] hover:bg-[#141413] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Ảnh/video tiếp theo"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 h-9 w-9 bg-white/90 border border-[#DCDCD6] text-[#141413] hover:bg-[#141413] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </>
        )}
      </div>

      {/* Caption */}
      {current.caption && (
        <p className="text-xs text-[#4A4A44] leading-relaxed break-words">
          {current.caption}
        </p>
      )}

      {/* Horizontal Thumbnail Strip */}
      {slides.length > 1 && (
        <div
          className="flex items-center gap-2 overflow-x-auto pb-1"
          role="tablist"
          aria-label="Thư viện ảnh và video"
        >
          {slides.map((slide, idx) => {
            const active = idx === activeIdx;
            return (
              <button
                key={slide.key}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={`Xem mục ${idx + 1}: ${slide.caption || slide.name || product.name}`}
                onClick={() => setActiveIdx(idx)}
                className={`relative w-16 h-16 sm:w-20 sm:h-16 shrink-0 border-2 overflow-hidden transition-all cursor-pointer ${
                  active
                    ? 'border-[#1B43D6] opacity-100'
                    : 'border-[#DCDCD6] opacity-70 hover:opacity-100 hover:border-[#141413]'
                }`}
              >
                <SlideThumb slide={slide} />
              </button>
            );
          })}
        </div>
      )}

      {/* Fullscreen Lightbox Modal */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-[70] h-[100dvh] bg-black/92 flex flex-col justify-between p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Xem toàn màn hình ${product.name}`}
          onClick={() => setLightboxOpen(false)}
        >
          <div
            className="flex items-center justify-between gap-4 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-w-0">
              <p className="text-sm font-medium truncate">{product.name}</p>
              <p className="text-xs text-white/70 font-mono-tabular">
                {activeIdx + 1} / {slides.length}
                {current.caption ? ` · ${current.caption}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label="Đóng xem toàn màn hình"
              className="h-10 w-10 border border-white/30 text-white hover:bg-white hover:text-[#141413] flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div
            className="relative flex-1 flex items-center justify-center my-4 min-h-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full h-full max-w-6xl max-h-[82vh] flex items-center justify-center">
              {current.kind === 'blueprint' ? (
                <div className="w-full max-w-3xl aspect-[4/3]">
                  <ProductVisual product={product} activeVariant={activeVariant} aspectClass="w-full h-full" />
                </div>
              ) : (
                <ResolvedSlideMedia
                  slide={current}
                  alt={current.caption || product.name}
                  zoomable={current.kind === 'image'}
                  inLightbox
                />
              )}
            </div>

            {slides.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Mục trước"
                  className="absolute left-1 sm:left-4 top-1/2 -translate-y-1/2 h-10 w-10 sm:h-11 sm:w-11 bg-black/70 border border-white/40 text-white hover:bg-white hover:text-[#141413] flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Mục tiếp theo"
                  className="absolute right-1 sm:right-4 top-1/2 -translate-y-1/2 h-10 w-10 sm:h-11 sm:w-11 bg-black/70 border border-white/40 text-white hover:bg-white hover:text-[#141413] flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
