import { Minus, Plus, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Product, ProductVariant } from '../types/store';

interface ProductVisualProps {
  product: Product;
  activeVariant?: ProductVariant;
  className?: string;
  aspectClass?: string;
  zoomable?: boolean;
}

function BlueprintSvg({
  code,
  activeVariant,
}: {
  code: 'ARCH-07' | 'ARCH-08';
  activeVariant?: ProductVariant;
}) {
  const accentColor = activeVariant?.swatchHex || '#1B43D6';
  const isDarkVariant =
    activeVariant?.id === 'arc07-cobalt' ||
    activeVariant?.id === 'arc07-charcoal-alu' ||
    activeVariant?.id === 'arc08-walnut' ||
    activeVariant?.id === 'arc08-smoked-ironwood';
  const primaryFill = activeVariant?.swatchHex || '#F8F8F5';
  const variantTag = activeVariant?.label ? activeVariant.label.toUpperCase() : 'TIÊU CHUẨN';

  if (code === 'ARCH-07') {
    return (
      <div className="relative h-full w-full bg-[#ECECE7] p-6 flex flex-col justify-between overflow-hidden select-none transition-colors duration-200">
        <div className="flex items-center justify-between text-[11px] font-mono-tabular tracking-wider text-[#5A5A54]">
          <span>BẢN VẼ KỸ THUẬT · TỶ LỆ 1:5</span>
          <span>ARCH-07 / {variantTag}</span>
        </div>
        <svg viewBox="0 0 320 220" className="w-full h-44 text-[#141413]" fill="none">
          <line x1="20" y1="30" x2="300" y2="30" stroke="#D2D2CA" strokeDasharray="3 3" />
          <line x1="20" y1="190" x2="300" y2="190" stroke="#D2D2CA" strokeDasharray="3 3" />
          <line
            x1="160"
            y1="15"
            x2="160"
            y2="205"
            stroke={accentColor}
            strokeOpacity="0.45"
            strokeDasharray="4 4"
          />
          <rect
            x="85"
            y="42"
            width="52"
            height="136"
            stroke="currentColor"
            strokeWidth="1.5"
            fill={primaryFill}
            fillOpacity={isDarkVariant ? 0.85 : 1}
          />
          <line
            x1="100"
            y1="42"
            x2="100"
            y2="178"
            stroke={isDarkVariant ? '#FFFFFF' : 'currentColor'}
            strokeWidth="0.75"
            strokeOpacity="0.45"
          />
          <line
            x1="122"
            y1="42"
            x2="122"
            y2="178"
            stroke={isDarkVariant ? '#FFFFFF' : 'currentColor'}
            strokeWidth="0.75"
            strokeOpacity="0.45"
          />
          <rect
            x="200"
            y="42"
            width="14"
            height="136"
            stroke="currentColor"
            strokeWidth="1.5"
            fill={isDarkVariant ? '#141413' : '#DCDCD6'}
          />
          <rect
            x="214"
            y="54"
            width="22"
            height="112"
            stroke="currentColor"
            strokeWidth="1.5"
            fill={primaryFill}
          />
          <path d="M216 42 L202 18 L244 18 L234 42" stroke={accentColor} strokeWidth="1.2" strokeDasharray="2 2" />
          <path d="M216 178 L202 202 L244 202 L234 178" stroke={accentColor} strokeWidth="1.2" strokeDasharray="2 2" />
          <line x1="65" y1="42" x2="65" y2="178" stroke="#5A5A54" strokeWidth="0.8" />
          <text x="34" y="114" fill="#5A5A54" fontSize="9" fontFamily="JetBrains Mono, monospace">480mm</text>
          <text x="95" y="196" fill="#5A5A54" fontSize="9" fontFamily="JetBrains Mono, monospace">180mm</text>
          <text x="206" y="196" fill="#5A5A54" fontSize="9" fontFamily="JetBrains Mono, monospace">95mm</text>
        </svg>
        <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[#5A5A54] border-t border-[#D6D6CE] pt-2">
          <span>{activeVariant?.material || 'LED 2700K · IP44'}</span>
          <span style={{ color: isDarkVariant ? accentColor : '#1B43D6' }}>CHẾ TÁC THEO ĐƠN</span>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full bg-[#ECECE7] p-6 flex flex-col justify-between overflow-hidden select-none transition-colors duration-200">
      <div className="flex items-center justify-between text-[11px] font-mono-tabular tracking-wider text-[#5A5A54]">
        <span>BẢN VẼ KẾT CẤU · TỶ LỆ 1:10</span>
        <span>ARCH-08 / {variantTag}</span>
      </div>
      <svg viewBox="0 0 320 220" className="w-full h-44 text-[#141413]" fill="none">
        <line x1="20" y1="180" x2="300" y2="180" stroke="#C8C8C0" strokeWidth="1" />
        <polygon
          points="44,58 276,58 268,69 52,69"
          stroke="currentColor"
          strokeWidth="1.5"
          fill={primaryFill}
          fillOpacity={0.9}
        />
        <rect
          x="78"
          y="69"
          width="22"
          height="111"
          stroke="currentColor"
          strokeWidth="1.5"
          fill={primaryFill}
          fillOpacity={0.78}
        />
        <rect
          x="220"
          y="69"
          width="22"
          height="111"
          stroke="currentColor"
          strokeWidth="1.5"
          fill={primaryFill}
          fillOpacity={0.78}
        />
        <rect
          x="70"
          y="132"
          width="180"
          height="12"
          stroke="currentColor"
          strokeWidth="1.25"
          fill={primaryFill}
          fillOpacity={0.95}
        />
        <rect x="85" y="135" width="8" height="6" fill="#1B43D6" />
        <rect x="227" y="135" width="8" height="6" fill="#1B43D6" />
        <line x1="44" y1="42" x2="276" y2="42" stroke="#5A5A54" strokeWidth="0.8" />
        <text x="142" y="36" fill="#5A5A54" fontSize="9" fontFamily="JetBrains Mono, monospace">1450mm</text>
        <text x="278" y="128" fill="#5A5A54" fontSize="9" fontFamily="JetBrains Mono, monospace">760</text>
      </svg>
      <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[#5A5A54] border-t border-[#D6D6CE] pt-2">
        <span>{activeVariant?.material || 'MỘNG GỖ NGUYÊN KHỐI 36MM'}</span>
        <span className="text-[#1B43D6]">CHẾ TÁC THEO ĐƠN</span>
      </div>
    </div>
  );
}

export function ProductVisual({
  product,
  activeVariant,
  className = '',
  aspectClass = 'aspect-[4/3]',
  zoomable = false,
}: ProductVisualProps) {
  const [imgFailed, setImgFailed] = useState(false);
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

  const resolvedSrc = activeVariant?.image || product.image;

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedSrc]);

  // Reset pan when scale returns to 1
  useEffect(() => {
    if (zoomScale <= 1) {
      setPan({ x: 0, y: 0 });
    }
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

  if (product.blueprintCode) {
    return (
      <div className={`${aspectClass} w-full overflow-hidden ${className}`}>
        <BlueprintSvg code={product.blueprintCode} activeVariant={activeVariant} />
      </div>
    );
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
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
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!zoomable || !isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.clientX;
    const dy = e.clientY - dragStartRef.current.clientY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      dragStartRef.current.moved = true;
    }
    setPan(clampPan(dragStartRef.current.startX + dx, dragStartRef.current.startY + dy, zoomScale));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!zoomable) return;
    if ((e.target as HTMLElement).closest('button')) return;

    const wasMoved = dragStartRef.current?.moved ?? false;
    setIsDragging(false);
    dragStartRef.current = null;

    if (!wasMoved) {
      if (zoomScale === 1) {
        setZoomScale(2.2);
      } else {
        setZoomScale(1);
      }
    }
  };

  const adjustZoom = (nextScale: number) => {
    const clampedScale = Math.max(1, Math.min(3.2, Number(nextScale.toFixed(1))));
    setZoomScale(clampedScale);
    setPan((prev) => clampPan(prev.x, prev.y, clampedScale));
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        setIsDragging(false);
        dragStartRef.current = null;
      }}
      className={`relative ${aspectClass} w-full overflow-hidden bg-[#EAEAE5] select-none ${
        zoomable
          ? zoomScale > 1
            ? isDragging
              ? 'cursor-grabbing touch-none'
              : 'cursor-grab touch-none'
            : 'cursor-zoom-in'
          : ''
      } ${className}`}
      title={
        zoomable
          ? zoomScale > 1
            ? 'Kéo để di chuyển vùng quan sát · Nhấp để thu nhỏ'
            : 'Nhấp để phóng to và kéo di chuyển'
          : undefined
      }
    >
      {resolvedSrc && !imgFailed ? (
        <>
          <img
            key={resolvedSrc}
            src={resolvedSrc}
            alt={
              activeVariant
                ? `${product.name} — ${activeVariant.label}`
                : product.name
            }
            referrerPolicy="no-referrer"
            draggable={false}
            onError={() => setImgFailed(true)}
            style={{
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoomScale})`,
            }}
            className={`h-full w-full object-cover ${
              isDragging
                ? 'transition-none'
                : 'transition-all duration-300 ease-out'
            } ${!zoomable ? 'group-hover:scale-[1.03]' : ''}`}
          />

          {/* Active Finish Indicator Tag on Visual */}
          {activeVariant && (
            <div className="pointer-events-none absolute bottom-3 left-3 bg-[#141413]/80 backdrop-blur-xs text-white px-2.5 py-1 flex items-center gap-2 text-[11px]">
              <span
                className="w-2.5 h-2.5 border border-white/50 shrink-0"
                style={{ backgroundColor: activeVariant.swatchHex }}
              />
              <span className="truncate max-w-[170px]">{activeVariant.label}</span>
            </div>
          )}

          {/* Interactive Pan & Zoom Toolbar */}
          {zoomable && (
            <div
              className="absolute bottom-3 right-3 z-10 flex items-center gap-1 bg-white/95 border border-[#DCDCD6] p-1 shadow-sm"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                aria-label="Thu nhỏ ảnh"
                disabled={zoomScale <= 1}
                onClick={() => adjustZoom(zoomScale - 0.6)}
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
                onClick={() => adjustZoom(zoomScale + 0.6)}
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
            </div>
          )}
        </>
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center bg-[#E7E7E1] p-6 text-center">
          <span className="font-mono-tabular text-xs text-[#6B6B64]">{product.sku}</span>
          <p className="mt-2 font-display text-xl text-[#141413]">{product.name}</p>
        </div>
      )}
    </div>
  );
}
