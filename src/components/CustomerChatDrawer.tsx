import {
  AlertCircle,
  Film,
  ImagePlus,
  Loader2,
  MessageSquare,
  Package,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { detectMediaKind, formatFileSize } from '../lib/chatMedia';
import { formatDateTime, formatVnd } from '../lib/format';
import type { ChatMessageRecord, ChatOrderRef, OrderRecord } from '../types/store';
import { ChatMediaGallery, ChatOrderCard } from './ChatMediaViewer';

interface QueuedMediaFile {
  key: string;
  file: File;
  kind: 'image' | 'video';
  previewUrl: string;
}

interface CustomerChatDrawerProps {
  open: boolean;
  isSignedIn: boolean;
  isEmailVerified: boolean;
  chatId: string;
  messages: ChatMessageRecord[];
  orders: OrderRecord[];
  preselectedOrder: OrderRecord | null;
  onClose: () => void;
  onSignIn: () => void;
  onOpenAccountVerify: () => void;
  onOpenOrdersTab: () => void;
  onClearPreselectedOrder: () => void;
  onSendMessage: (input: {
    text: string;
    files: File[];
    order?: OrderRecord | null;
    onFileProgress?: (index: number, pct: number) => void;
  }) => Promise<void>;
}

const SUPPORT_QUICK_TOPICS = [
  'Kiểm tra tình trạng đơn hàng giúp tôi',
  'Tôi cần đổi phiên bản / chỉnh sửa đơn',
  'Kiểm tra giao dịch chuyển khoản VietQR',
  'Gửi ảnh / video kiểm tra sản phẩm',
];

export function CustomerChatDrawer({
  open,
  isSignedIn,
  isEmailVerified,
  chatId,
  messages,
  orders,
  preselectedOrder,
  onClose,
  onSignIn,
  onOpenAccountVerify,
  onOpenOrdersTab,
  onClearPreselectedOrder,
  onSendMessage,
}: CustomerChatDrawerProps) {
  const [text, setText] = useState('');
  const [queuedFiles, setQueuedFiles] = useState<QueuedMediaFile[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [showOrderPicker, setShowOrderPicker] = useState(false);
  const [sending, setSending] = useState(false);
  const [progressByIdx, setProgressByIdx] = useState<Record<number, number>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const backdropMouseDownRef = useRef(false);

  useEffect(() => {
    if (open && preselectedOrder) {
      setSelectedOrder(preselectedOrder);
      setShowOrderPicker(false);
      onClearPreselectedOrder();
    }
  }, [open, preselectedOrder, onClearPreselectedOrder]);

  useEffect(() => {
    if (open) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, messages.length]);

  useEffect(() => {
    return () => {
      queuedFiles.forEach((qf) => URL.revokeObjectURL(qf.previewUrl));
    };
  }, [queuedFiles]);

  const sortedOrders = useMemo(
    () =>
      [...orders].sort(
        (a, b) =>
          new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime(),
      ),
    [orders],
  );

  if (!open) return null;

  const enqueueFiles = (list: FileList | File[]) => {
    const arr = Array.from(list).filter(
      (f) =>
        f.type.startsWith('image/') ||
        f.type.startsWith('video/') ||
        /\.(jpg|jpeg|png|gif|webp|heic|heif|bmp|svg|avif|mp4|mov|webm|mkv|avi|m4v|3gp|ogv)$/i.test(
          f.name,
        ),
    );
    if (arr.length === 0) return;

    const additions: QueuedMediaFile[] = arr.map((file) => ({
      key: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      file,
      kind: detectMediaKind(file),
      previewUrl: URL.createObjectURL(file),
    }));
    setQueuedFiles((prev) => [...prev, ...additions]);
    setErrorMsg(null);
  };

  const removeQueuedFile = (key: string) => {
    setQueuedFiles((prev) => {
      const target = prev.find((p) => p.key === key);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.key !== key);
    });
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!isSignedIn || !isEmailVerified || sending) return;
    const trimmed = text.trim();
    if (!trimmed && queuedFiles.length === 0 && !selectedOrder) return;

    setSending(true);
    setErrorMsg(null);
    setProgressByIdx({});
    const filesToSend = queuedFiles.map((q) => q.file);
    const orderToSend = selectedOrder;

    try {
      await onSendMessage({
        text: trimmed,
        files: filesToSend,
        order: orderToSend,
        onFileProgress: (idx, pct) => {
          setProgressByIdx((prev) => ({ ...prev, [idx]: pct }));
        },
      });
      queuedFiles.forEach((qf) => URL.revokeObjectURL(qf.previewUrl));
      setQueuedFiles([]);
      setText('');
      setSelectedOrder(null);
      setShowOrderPicker(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Không thể gửi tin nhắn lúc này. Vui lòng thử lại.',
      );
    } finally {
      setSending(false);
      setProgressByIdx({});
    }
  };

  const handleInspectOrder = (_ref: ChatOrderRef) => {
    onClose();
    onOpenOrdersTab();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#141413]/45 backdrop-blur-xs flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Chat với HIÊN STUDIO"
      onMouseDown={(e) => {
        backdropMouseDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropMouseDownRef.current && e.target === e.currentTarget) onClose();
        backdropMouseDownRef.current = false;
      }}
    >
      <div
        className="w-full max-w-lg h-[100dvh] bg-[#F4F4F1] border-l border-[#141413] flex flex-col shadow-2xl"
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (e.dataTransfer.files?.length) {
            enqueueFiles(e.dataTransfer.files);
          }
        }}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3 sm:py-4 bg-white border-b border-[#DCDCD6] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 bg-[#141413] text-white flex items-center justify-center shrink-0">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-xl font-semibold text-[#141413] truncate">
                Chat với HIÊN STUDIO
              </h2>
              <p className="text-[11px] text-[#5A5A54] truncate">
                Trao đổi trực tiếp · Gửi ảnh, video &amp; đơn hàng cần hỗ trợ
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng khung chat"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center border border-[#DCDCD6] hover:border-[#141413] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Auth Gate or Message Thread */}
        {!isSignedIn ? (
          <div className="flex-1 p-6 flex flex-col items-center justify-center text-center space-y-4">
            <MessageSquare className="w-9 h-9 text-[#1B43D6]" />
            <div className="space-y-1.5 max-w-sm">
              <h3 className="font-display text-2xl font-semibold text-[#141413]">
                Đăng nhập để trò chuyện với xưởng
              </h3>
              <p className="text-xs text-[#5A5A54] leading-relaxed">
                Lịch sử trao đổi, ảnh, video và các đơn hàng bạn gửi hỗ trợ sẽ được đồng bộ bảo mật theo tài khoản.
              </p>
            </div>
            <button
              type="button"
              onClick={onSignIn}
              className="h-11 px-6 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] transition-colors cursor-pointer"
            >
              Đăng nhập ngay
            </button>
          </div>
        ) : !isEmailVerified ? (
          <div className="flex-1 p-6 flex flex-col items-center justify-center text-center space-y-4">
            <ShieldCheck className="w-9 h-9 text-amber-600" />
            <div className="space-y-1.5 max-w-sm">
              <h3 className="font-display text-2xl font-semibold text-[#141413]">
                Cần xác thực email tài khoản
              </h3>
              <p className="text-xs text-[#5A5A54] leading-relaxed">
                Vui lòng xác thực địa chỉ email trước khi gửi tin nhắn, hình ảnh hoặc đơn hàng tới quản trị viên.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAccountVerify();
              }}
              className="h-11 px-6 bg-[#1B43D6] text-white text-xs font-medium hover:bg-[#141413] transition-colors cursor-pointer"
            >
              Mở xác thực email
            </button>
          </div>
        ) : (
          <>
            {/* Drag Overlay */}
            {dragOver && (
              <div className="mx-4 mt-3 p-4 border-2 border-dashed border-[#1B43D6] bg-[#1B43D6]/10 text-center text-xs font-medium text-[#1B43D6]">
                Thả ảnh hoặc video vào đây để đính kèm (không giới hạn số lượng &amp; dung lượng)
              </div>
            )}

            {/* Messages Area */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {messages.length === 0 ? (
                <div className="bg-white border border-[#DCDCD6] p-5 space-y-3 text-xs">
                  <p className="font-semibold text-[#141413]">
                    Xin chào! HIÊN STUDIO sẵn sàng hỗ trợ bạn.
                  </p>
                  <p className="text-[#5A5A54] leading-relaxed">
                    Bạn có thể nhắn tin hỏi thông số sản phẩm, kéo thả hoặc chọn gửi nhiều ảnh/video thực tế không giới hạn, hoặc chọn đơn hàng cần hỗ trợ để gửi thẳng sang Admin.
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {SUPPORT_QUICK_TOPICS.map((topic) => (
                      <button
                        key={topic}
                        type="button"
                        onClick={() => setText(topic)}
                        className="px-2.5 py-1.5 border border-[#DCDCD6] bg-[#F9F9F7] hover:border-[#141413] text-[11px] text-[#141413] cursor-pointer text-left"
                      >
                        {topic}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => {
                  const isMine = msg.senderRole === 'CUSTOMER';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${
                        isMine ? 'items-end' : 'items-start'
                      }`}
                    >
                      <div
                        className={`max-w-[86%] p-3.5 text-xs space-y-1.5 ${
                          isMine
                            ? 'bg-[#141413] text-white'
                            : 'bg-white border border-[#DCDCD6] text-[#141413]'
                        }`}
                      >
                        <div
                          className={`flex items-center justify-between gap-3 text-[10px] ${
                            isMine ? 'text-white/70' : 'text-[#5A5A54]'
                          }`}
                        >
                          <span className="font-semibold">
                            {isMine ? 'Bạn' : 'HIÊN STUDIO · Admin'}
                          </span>
                          <span className="font-mono-tabular">
                            {formatDateTime(msg.createdAtIso)}
                          </span>
                        </div>

                        {msg.text && (
                          <p className="whitespace-pre-wrap leading-relaxed text-[13px]">
                            {msg.text}
                          </p>
                        )}

                        {msg.orderRef && (
                          <ChatOrderCard
                            orderRef={msg.orderRef}
                            darkSurface={isMine}
                            actionLabel="Xem trong Đơn hàng"
                            onInspectOrder={handleInspectOrder}
                          />
                        )}

                        {msg.attachments && msg.attachments.length > 0 && (
                          <ChatMediaGallery
                            chatId={chatId}
                            attachments={msg.attachments}
                          />
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Order Picker Tray */}
            {showOrderPicker && (
              <div className="mx-4 mb-2 bg-white border border-[#141413] max-h-60 overflow-y-auto shadow-lg shrink-0">
                <div className="px-3.5 py-2.5 border-b border-[#DCDCD6] flex items-center justify-between sticky top-0 bg-white">
                  <span className="text-xs font-semibold text-[#141413]">
                    Chọn đơn hàng gửi Admin hỗ trợ ({sortedOrders.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowOrderPicker(false)}
                    className="text-xs text-[#5A5A54] hover:text-[#141413] cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>
                {sortedOrders.length === 0 ? (
                  <p className="p-4 text-xs text-[#5A5A54]">
                    Bạn chưa có đơn hàng nào để đính kèm.
                  </p>
                ) : (
                  <div className="divide-y divide-[#ECECE7]">
                    {sortedOrders.map((ord) => {
                      const isChosen = selectedOrder?.id === ord.id;
                      return (
                        <button
                          key={ord.id}
                          type="button"
                          onClick={() => {
                            setSelectedOrder(ord);
                            setShowOrderPicker(false);
                          }}
                          className={`w-full px-3.5 py-2.5 text-left text-xs hover:bg-[#F4F4F1] flex items-center justify-between gap-3 cursor-pointer ${
                            isChosen ? 'bg-[#1B43D6]/10' : ''
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-mono-tabular font-semibold text-[#141413]">
                              #{ord.orderCode} · {formatVnd(ord.totalAmount)}
                            </p>
                            <p className="text-[11px] text-[#5A5A54] truncate">
                              {ord.items.map((i) => `${i.name} ×${i.quantity}`).join(', ')}
                            </p>
                          </div>
                          <span className="shrink-0 text-[11px] font-medium text-[#1B43D6]">
                            {isChosen ? 'Đã chọn' : 'Chọn gửi'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Composer */}
            <form
              onSubmit={(e) => void handleSubmit(e)}
              className="p-3 sm:p-4 bg-white border-t border-[#DCDCD6] space-y-2.5 shrink-0"
            >
              {/* Selected Order Banner */}
              {selectedOrder && (
                <div className="p-2.5 bg-[#F4F4F1] border border-[#1B43D6] flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0 flex items-center gap-2">
                    <Package className="w-4 h-4 text-[#1B43D6] shrink-0" />
                    <div className="min-w-0">
                      <p className="font-mono-tabular font-semibold text-[#141413] truncate">
                        Đính kèm đơn #{selectedOrder.orderCode} ({formatVnd(selectedOrder.totalAmount)})
                      </p>
                      <p className="text-[11px] text-[#5A5A54] truncate">
                        {selectedOrder.items.map((i) => `${i.name} ×${i.quantity}`).join(', ')}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedOrder(null)}
                    className="p-1 text-[#5A5A54] hover:text-red-700 cursor-pointer shrink-0"
                    aria-label="Bỏ chọn đơn hàng"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Queued Photos & Videos Preview */}
              {queuedFiles.length > 0 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {queuedFiles.map((qf, idx) => {
                    const pct = progressByIdx[idx];
                    return (
                      <div
                        key={qf.key}
                        className="relative w-20 h-20 shrink-0 border border-[#DCDCD6] bg-[#F4F4F1] overflow-hidden"
                      >
                        {qf.kind === 'video' ? (
                          <div className="w-full h-full flex flex-col items-center justify-center bg-[#141413] text-white p-1">
                            <Film className="w-5 h-5 mb-1" />
                            <span className="text-[9px] font-mono-tabular truncate w-full text-center">
                              {formatFileSize(qf.file.size)}
                            </span>
                          </div>
                        ) : (
                          <img
                            src={qf.previewUrl}
                            alt={qf.file.name}
                            className="w-full h-full object-cover"
                          />
                        )}
                        {sending && typeof pct === 'number' && (
                          <div className="absolute inset-x-0 bottom-0 bg-black/75 text-white text-[10px] font-mono-tabular text-center py-0.5">
                            {pct}%
                          </div>
                        )}
                        {!sending && (
                          <button
                            type="button"
                            onClick={() => removeQueuedFile(qf.key)}
                            className="absolute top-0.5 right-0.5 w-5 h-5 bg-black/75 text-white flex items-center justify-center cursor-pointer"
                            aria-label="Xóa tệp đính kèm"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {errorMsg && (
                <p className="text-xs text-red-700 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{errorMsg}</span>
                </p>
              )}

              <div className="flex items-end gap-1.5 sm:gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,video/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) {
                      enqueueFiles(e.target.files);
                    }
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => fileInputRef.current?.click()}
                  title="Gửi ảnh hoặc video (không giới hạn)"
                  className="h-10 px-2 sm:px-2.5 border border-[#DCDCD6] bg-[#F9F9F7] text-[#141413] hover:border-[#141413] inline-flex items-center gap-1 text-xs cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <ImagePlus className="w-4 h-4" />
                  <span className="hidden sm:inline">Ảnh/Video</span>
                </button>
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => setShowOrderPicker((prev) => !prev)}
                  title="Gửi đơn hàng cần hỗ trợ sang Admin"
                  className={`h-10 px-2 sm:px-2.5 border inline-flex items-center gap-1 text-xs cursor-pointer shrink-0 disabled:opacity-50 ${
                    showOrderPicker || selectedOrder
                      ? 'border-[#1B43D6] bg-[#1B43D6]/10 text-[#1B43D6]'
                      : 'border-[#DCDCD6] bg-[#F9F9F7] text-[#141413] hover:border-[#141413]'
                  }`}
                >
                  <Package className="w-4 h-4" />
                  <span className="hidden sm:inline">Đơn hàng</span>
                </button>
                <textarea
                  rows={1}
                  maxLength={2000}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onPaste={(e) => {
                    const files = e.clipboardData?.files;
                    if (files && files.length > 0) {
                      enqueueFiles(files);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSubmit();
                    }
                  }}
                  placeholder="Nhắn tin, dán ảnh hoặc kéo thả ảnh/video..."
                  className="flex-1 min-w-0 min-h-[40px] max-h-28 px-2.5 sm:px-3 py-2 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413] resize-none"
                />
                <button
                  type="submit"
                  disabled={
                    sending ||
                    (!text.trim() && queuedFiles.length === 0 && !selectedOrder)
                  }
                  className="h-10 px-3 sm:px-4 bg-[#1B43D6] text-white text-xs font-medium hover:bg-[#141413] transition-colors inline-flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {sending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span className="hidden sm:inline">
                    {sending ? 'Đang gửi' : 'Gửi'}
                  </span>
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
