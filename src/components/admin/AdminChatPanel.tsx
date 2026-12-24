import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  AlertCircle,
  Film,
  ImagePlus,
  Loader2,
  MessageSquare,
  Search,
  Send,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { detectMediaKind, formatFileSize } from '../../lib/chatMedia';
import { db } from '../../lib/firebase';
import { formatDateTime } from '../../lib/format';
import type {
  ChatAttachment,
  ChatMessageRecord,
  ChatOrderRef,
  ChatThreadRecord,
} from '../../types/store';
import { ChatMediaGallery, ChatOrderCard } from '../ChatMediaViewer';

interface QueuedAdminFile {
  key: string;
  file: File;
  kind: 'image' | 'video';
  previewUrl: string;
}

interface AdminChatPanelProps {
  chats: ChatThreadRecord[];
  onMarkChatRead: (chatId: string) => Promise<void>;
  onSendAdminReply: (input: {
    chatId: string;
    text: string;
    files: File[];
    onFileProgress?: (index: number, pct: number) => void;
  }) => Promise<void>;
  onJumpToOrder: (orderCode: string, orderId: string) => void;
}

function timestampToIso(ts: unknown): string {
  if (ts && typeof ts === 'object' && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

export function AdminChatPanel({
  chats,
  onMarkChatRead,
  onSendAdminReply,
  onJumpToOrder,
}: AdminChatPanelProps) {
  const [search, setSearch] = useState('');
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);

  const [replyText, setReplyText] = useState('');
  const [queuedFiles, setQueuedFiles] = useState<QueuedAdminFile[]>([]);
  const [sending, setSending] = useState(false);
  const [progressByIdx, setProgressByIdx] = useState<Record<number, number>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const filteredChats = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return chats;
    return chats.filter(
      (c) =>
        c.customerName.toLowerCase().includes(q) ||
        c.customerEmail.toLowerCase().includes(q) ||
        (c.customerPhone || '').toLowerCase().includes(q) ||
        c.lastMessageText.toLowerCase().includes(q),
    );
  }, [chats, search]);

  useEffect(() => {
    if (!selectedChatId && chats.length > 0) {
      setSelectedChatId(chats[0].id);
    }
  }, [chats, selectedChatId]);

  const activeThread = useMemo(
    () => chats.find((c) => c.id === selectedChatId) || null,
    [chats, selectedChatId],
  );

  // Subscribe only to the selected conversation's messages
  useEffect(() => {
    if (!selectedChatId) {
      setMessages([]);
      return;
    }
    setLoadingMsgs(true);
    const unsub = onSnapshot(
      query(
        collection(db, 'chats', selectedChatId, 'messages'),
        orderBy('createdAt', 'asc'),
        limit(150),
      ),
      (snap) => {
        const list: ChatMessageRecord[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            chatId: String(data.chatId || selectedChatId),
            senderId: String(data.senderId || ''),
            senderRole: data.senderRole === 'ADMIN' ? 'ADMIN' : 'CUSTOMER',
            senderName: String(data.senderName || 'Khách hàng'),
            text: data.text ? String(data.text) : undefined,
            attachments: Array.isArray(data.attachments)
              ? (data.attachments as ChatAttachment[])
              : undefined,
            orderRef: data.orderRef as ChatOrderRef | undefined,
            createdAtIso: timestampToIso(data.createdAt),
          };
        });
        setMessages(list);
        setLoadingMsgs(false);
      },
      () => {
        setLoadingMsgs(false);
      },
    );
    return () => unsub();
  }, [selectedChatId]);

  useEffect(() => {
    if (activeThread && activeThread.unreadByAdmin > 0) {
      void onMarkChatRead(activeThread.id);
    }
  }, [activeThread, onMarkChatRead]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, selectedChatId]);

  useEffect(() => {
    return () => {
      queuedFiles.forEach((qf) => URL.revokeObjectURL(qf.previewUrl));
    };
  }, [queuedFiles]);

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

    const additions: QueuedAdminFile[] = arr.map((file) => ({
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

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!selectedChatId || sending) return;
    const trimmed = replyText.trim();
    if (!trimmed && queuedFiles.length === 0) return;

    setSending(true);
    setErrorMsg(null);
    setProgressByIdx({});
    const filesToSend = queuedFiles.map((q) => q.file);

    try {
      await onSendAdminReply({
        chatId: selectedChatId,
        text: trimmed,
        files: filesToSend,
        onFileProgress: (idx, pct) => {
          setProgressByIdx((prev) => ({ ...prev, [idx]: pct }));
        },
      });
      queuedFiles.forEach((qf) => URL.revokeObjectURL(qf.previewUrl));
      setQueuedFiles([]);
      setReplyText('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể gửi phản hồi lúc này.',
      );
    } finally {
      setSending(false);
      setProgressByIdx({});
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 border border-[#DCDCD6] bg-white min-h-[520px] lg:max-h-[76vh]">
      {/* Left Thread List */}
      <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[#DCDCD6] flex flex-col max-h-[260px] lg:max-h-[76vh]">
        <div className="p-3 border-b border-[#DCDCD6] bg-[#F9F9F7]">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#5A5A54] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm khách hàng, email, tin nhắn..."
              className="w-full h-9 pl-8 pr-3 bg-white border border-[#DCDCD6] text-xs focus:outline-none focus:border-[#141413]"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#ECECE7]">
          {filteredChats.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#5A5A54]">
              Chưa có hội thoại nào từ khách hàng.
            </div>
          ) : (
            filteredChats.map((thread) => {
              const isSelected = thread.id === selectedChatId;
              return (
                <button
                  key={thread.id}
                  type="button"
                  onClick={() => setSelectedChatId(thread.id)}
                  className={`w-full p-3.5 text-left transition-colors cursor-pointer space-y-1 ${
                    isSelected
                      ? 'bg-[#141413] text-white'
                      : 'hover:bg-[#F4F4F1] text-[#141413]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold truncate">
                      {thread.customerName}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {thread.unreadByAdmin > 0 && (
                        <span className="px-1.5 py-0.5 bg-[#1B43D6] text-white font-mono-tabular text-[10px] font-semibold">
                          {thread.unreadByAdmin} mới
                        </span>
                      )}
                      <span
                        className={`text-[10px] font-mono-tabular ${
                          isSelected ? 'text-white/70' : 'text-[#5A5A54]'
                        }`}
                      >
                        {formatDateTime(thread.lastMessageAtIso)}
                      </span>
                    </div>
                  </div>
                  <p
                    className={`text-[11px] truncate ${
                      isSelected ? 'text-white/75' : 'text-[#5A5A54]'
                    }`}
                  >
                    {thread.customerEmail}
                    {thread.customerPhone ? ` · ${thread.customerPhone}` : ''}
                  </p>
                  <p
                    className={`text-xs truncate ${
                      isSelected ? 'text-white/95' : 'text-[#3A3A35]'
                    }`}
                  >
                    {thread.lastSenderRole === 'ADMIN' ? 'Admin: ' : ''}
                    {thread.lastMessageText}
                  </p>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Active Conversation */}
      <div
        className="lg:col-span-8 flex flex-col min-h-[420px] max-h-[76vh] bg-[#F9F9F7]"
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
        {!activeThread ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-xs text-[#5A5A54] space-y-2">
            <MessageSquare className="w-8 h-8 text-[#8A8A82]" />
            <p>Chọn một khách hàng ở cột bên trái để xem tin nhắn, ảnh, video và đơn hàng cần hỗ trợ.</p>
          </div>
        ) : (
          <>
            <div className="px-5 py-3.5 bg-white border-b border-[#DCDCD6] flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div>
                <h3 className="text-sm font-semibold text-[#141413]">
                  {activeThread.customerName}
                </h3>
                <p className="text-[11px] font-mono-tabular text-[#5A5A54]">
                  {activeThread.customerEmail}
                  {activeThread.customerPhone ? ` · ${activeThread.customerPhone}` : ''}
                </p>
              </div>
              <span className="text-[11px] font-mono-tabular text-[#5A5A54]">
                {messages.length} tin nhắn
              </span>
            </div>

            {dragOver && (
              <div className="mx-4 mt-3 p-3 border-2 border-dashed border-[#1B43D6] bg-[#1B43D6]/10 text-center text-xs font-medium text-[#1B43D6]">
                Thả ảnh hoặc video vào đây để gửi cho khách hàng
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5">
              {loadingMsgs ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#5A5A54]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#1B43D6]" />
                  <span>Đang tải hội thoại...</span>
                </div>
              ) : (
                messages.map((msg) => {
                  const isAdminMsg = msg.senderRole === 'ADMIN';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${
                        isAdminMsg ? 'items-end' : 'items-start'
                      }`}
                    >
                      <div
                        className={`max-w-[85%] p-3.5 text-xs space-y-1.5 ${
                          isAdminMsg
                            ? 'bg-[#141413] text-white'
                            : 'bg-white border border-[#DCDCD6] text-[#141413]'
                        }`}
                      >
                        <div
                          className={`flex items-center justify-between gap-3 text-[10px] ${
                            isAdminMsg ? 'text-white/70' : 'text-[#5A5A54]'
                          }`}
                        >
                          <span className="font-semibold">
                            {isAdminMsg ? 'HIÊN STUDIO (Admin)' : msg.senderName}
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
                            darkSurface={isAdminMsg}
                            actionLabel={`Mở & xử lý đơn #${msg.orderRef.orderCode}`}
                            onInspectOrder={(ref) =>
                              onJumpToOrder(ref.orderCode, ref.orderId)
                            }
                          />
                        )}

                        {msg.attachments && msg.attachments.length > 0 && (
                          <ChatMediaGallery
                            chatId={activeThread.id}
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

            <form
              onSubmit={(e) => void handleSend(e)}
              className="p-3.5 bg-white border-t border-[#DCDCD6] space-y-2.5 shrink-0"
            >
              {queuedFiles.length > 0 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {queuedFiles.map((qf, idx) => {
                    const pct = progressByIdx[idx];
                    return (
                      <div
                        key={qf.key}
                        className="relative w-18 h-18 shrink-0 border border-[#DCDCD6] bg-[#F4F4F1] overflow-hidden"
                      >
                        {qf.kind === 'video' ? (
                          <div className="w-full h-full flex flex-col items-center justify-center bg-[#141413] text-white p-1">
                            <Film className="w-4 h-4 mb-0.5" />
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
                  title="Gửi ảnh hoặc video cho khách hàng (không giới hạn)"
                  className="h-10 px-2.5 sm:px-3 border border-[#DCDCD6] bg-[#F9F9F7] text-[#141413] hover:border-[#141413] inline-flex items-center gap-1.5 text-xs cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <ImagePlus className="w-4 h-4" />
                  <span className="hidden sm:inline">Ảnh / Video</span>
                </button>
                <textarea
                  rows={1}
                  maxLength={2000}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onPaste={(e) => {
                    const files = e.clipboardData?.files;
                    if (files && files.length > 0) {
                      enqueueFiles(files);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSend();
                    }
                  }}
                  placeholder="Phản hồi khách hàng hoặc kéo thả ảnh/video..."
                  className="flex-1 min-w-0 min-h-[40px] max-h-28 px-2.5 sm:px-3 py-2 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413] resize-none"
                />
                <button
                  type="submit"
                  disabled={sending || (!replyText.trim() && queuedFiles.length === 0)}
                  className="h-10 px-3 sm:px-4 bg-[#1B43D6] text-white text-xs font-medium hover:bg-[#141413] transition-colors inline-flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {sending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span className="hidden sm:inline">{sending ? 'Đang gửi' : 'Gửi'}</span>
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
