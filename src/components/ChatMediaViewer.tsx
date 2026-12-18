import { Download, ExternalLink, Film, Loader2, Package, Play, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatFileSize, resolveChunkedMediaUrl } from '../lib/chatMedia';
import { formatDateTime, formatVnd } from '../lib/format';
import type { ChatAttachment, ChatOrderRef, OrderStatus } from '../types/store';

const AUTO_LOAD_CHUNKED_MAX_BYTES = 25 * 1024 * 1024;

const ORDER_STATUS_VI: Record<OrderStatus, string> = {
  PENDING: 'Chờ admin xác nhận',
  CONFIRMED: 'Đã xác nhận',
  PREPARING: 'Đang chuẩn bị',
  SHIPPING: 'Đang giao hàng',
  DELIVERED: 'Đã giao thành công',
  CANCELLED: 'Đã hủy',
};

export function ChatMediaGallery({
  chatId,
  attachments,
}: {
  chatId: string;
  attachments: ChatAttachment[];
}) {
  const [lightbox, setLightbox] = useState<{
    kind: 'image' | 'video';
    src: string;
    name: string;
  } | null>(null);

  if (!attachments || attachments.length === 0) return null;

  return (
    <>
      <div
        className={`grid gap-2 mt-2 ${
          attachments.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
        }`}
      >
        {attachments.map((att) => (
          <SingleMediaItem
            key={att.id}
            chatId={chatId}
            attachment={att}
            onOpenLightbox={(src) =>
              setLightbox({ kind: att.kind, src, name: att.name })
            }
          />
        ))}
      </div>

      {lightbox && (
        <div
          className="fixed inset-0 z-[80] bg-black/85 flex flex-col items-center justify-center p-4"
          onClick={() => setLightbox(null)}
        >
          <div
            className="w-full max-w-4xl flex items-center justify-between text-white text-xs mb-3"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="truncate font-mono-tabular pr-4">{lightbox.name}</span>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={lightbox.src}
                download={lightbox.name}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 border border-white/40 hover:bg-white hover:text-black inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Tải về</span>
              </a>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                className="p-1.5 border border-white/40 hover:bg-white hover:text-black cursor-pointer"
                aria-label="Đóng xem trước"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div
            className="max-w-4xl max-h-[82vh] flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            {lightbox.kind === 'video' ? (
              <video
                src={lightbox.src}
                controls
                autoPlay
                playsInline
                className="max-h-[80vh] max-w-full bg-black"
              />
            ) : (
              <img
                src={lightbox.src}
                alt={lightbox.name}
                className="max-h-[80vh] max-w-full object-contain"
              />
            )}
          </div>
        </div>
      )}
    </>
  );
}

function SingleMediaItem({
  chatId,
  attachment,
  onOpenLightbox,
}: {
  chatId: string;
  attachment: ChatAttachment;
  onOpenLightbox: (src: string) => void;
}) {
  const [src, setSrc] = useState<string | null>(
    attachment.storageType === 'url' ? attachment.url || null : null,
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const shouldAutoLoad =
    attachment.storageType === 'firestore_chunked' &&
    Boolean(attachment.mediaId) &&
    (attachment.kind === 'image' || attachment.size <= AUTO_LOAD_CHUNKED_MAX_BYTES);

  useEffect(() => {
    if (attachment.storageType === 'url') {
      setSrc(attachment.url || null);
      return;
    }
    if (!shouldAutoLoad || !attachment.mediaId || src) return;

    let cancelled = false;
    setLoading(true);
    resolveChunkedMediaUrl(chatId, attachment.mediaId, attachment.mimeType)
      .then((url) => {
        if (!cancelled) setSrc(url);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [attachment, chatId, shouldAutoLoad, src]);

  const handleManualLoad = () => {
    if (!attachment.mediaId || loading) return;
    setLoading(true);
    setError(false);
    resolveChunkedMediaUrl(chatId, attachment.mediaId, attachment.mimeType)
      .then((url) => setSrc(url))
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  };

  if (error) {
    return (
      <div className="p-2.5 border border-red-300 bg-red-50 text-[11px] text-red-700">
        Không thể tải {attachment.name}
      </div>
    );
  }

  if (!src) {
    return (
      <div className="border border-[#DCDCD6] bg-[#F4F4F1] p-3 text-xs text-[#141413] flex items-center justify-between gap-2">
        <div className="min-w-0 flex items-center gap-2">
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin text-[#1B43D6] shrink-0" />
          ) : (
            <Film className="w-4 h-4 text-[#1B43D6] shrink-0" />
          )}
          <div className="min-w-0">
            <p className="truncate font-medium">{attachment.name}</p>
            <p className="text-[10px] font-mono-tabular text-[#5A5A54]">
              {formatFileSize(attachment.size)}
            </p>
          </div>
        </div>
        {!loading && attachment.storageType === 'firestore_chunked' && (
          <button
            type="button"
            onClick={handleManualLoad}
            className="px-2.5 py-1 bg-[#141413] text-white text-[11px] hover:bg-[#1B43D6] inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <Play className="w-3 h-3" />
            <span>Tải video</span>
          </button>
        )}
      </div>
    );
  }

  if (attachment.kind === 'video') {
    return (
      <div className="border border-[#DCDCD6] bg-black overflow-hidden">
        <video
          src={src}
          controls
          playsInline
          preload="metadata"
          className="w-full max-h-60 object-contain bg-black"
        />
        <div className="px-2 py-1 bg-[#141413] text-white flex items-center justify-between gap-2 text-[10px]">
          <span className="truncate font-mono-tabular">{attachment.name}</span>
          <button
            type="button"
            onClick={() => onOpenLightbox(src)}
            className="underline shrink-0 cursor-pointer"
          >
            Phóng to
          </button>
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onOpenLightbox(src)}
      className="block w-full border border-[#DCDCD6] bg-[#F4F4F1] overflow-hidden cursor-zoom-in group text-left"
      title={`${attachment.name} (${formatFileSize(attachment.size)})`}
    >
      <img
        src={src}
        alt={attachment.name}
        className="w-full max-h-56 object-cover group-hover:opacity-95 transition-opacity"
      />
    </button>
  );
}

export function ChatOrderCard({
  orderRef,
  onInspectOrder,
  actionLabel,
  darkSurface = false,
}: {
  orderRef: ChatOrderRef;
  onInspectOrder?: (orderRef: ChatOrderRef) => void;
  actionLabel?: string;
  darkSurface?: boolean;
}) {
  return (
    <div
      className={`mt-2 p-3 border text-xs space-y-1.5 ${
        darkSurface
          ? 'bg-white/10 border-white/25 text-white'
          : 'bg-[#F4F4F1] border-[#141413]/25 text-[#141413]'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-mono-tabular font-semibold">
          <Package className={`w-3.5 h-3.5 ${darkSurface ? 'text-white' : 'text-[#1B43D6]'}`} />
          <span>Đơn #{orderRef.orderCode}</span>
        </span>
        <span
          className={`text-[11px] font-medium ${
            darkSurface ? 'text-white/90' : 'text-[#1B43D6]'
          }`}
        >
          {ORDER_STATUS_VI[orderRef.status] || orderRef.status}
        </span>
      </div>

      {orderRef.itemsSummary && (
        <p className={`text-[11px] leading-snug ${darkSurface ? 'text-white/85' : 'text-[#3A3A35]'}`}>
          {orderRef.itemsSummary}
        </p>
      )}

      <div
        className={`flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t text-[11px] ${
          darkSurface ? 'border-white/20 text-white/90' : 'border-[#DCDCD6] text-[#5A5A54]'
        }`}
      >
        <span className="font-mono-tabular">
          {orderRef.itemCount} món ·{' '}
          <strong className={darkSurface ? 'text-white' : 'text-[#141413]'}>
            {formatVnd(orderRef.totalAmount)}
          </strong>
          {orderRef.trackingCode ? ` · ${orderRef.trackingCode}` : ''}
        </span>
        {orderRef.createdAtIso && (
          <span className="font-mono-tabular">{formatDateTime(orderRef.createdAtIso)}</span>
        )}
      </div>

      {onInspectOrder && (
        <button
          type="button"
          onClick={() => onInspectOrder(orderRef)}
          className={`mt-1 w-full py-1.5 px-2.5 text-[11px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            darkSurface
              ? 'bg-white text-[#141413] hover:bg-[#ECECE7]'
              : 'bg-[#141413] text-white hover:bg-[#1B43D6]'
          }`}
        >
          <ExternalLink className="w-3 h-3" />
          <span>{actionLabel || 'Mở đơn hàng'}</span>
        </button>
      )}
    </div>
  );
}
