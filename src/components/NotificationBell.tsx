import {
  collection,
  limit,
  onSnapshot,
  query,
  Timestamp,
  where,
} from 'firebase/firestore';
import { Bell, CheckCheck, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../lib/firebase';
import { formatDateTime } from '../lib/format';
import {
  markAllNotificationsRead,
  markNotificationRead,
  NOTIFICATION_TYPE_LABELS,
  STAFF_ADMIN_INBOX,
} from '../lib/notifications';
import type { AppNotificationRecord, AppNotificationType } from '../types/store';

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (val && typeof val === 'object' && 'seconds' in val) {
    return new Date((val as { seconds: number }).seconds * 1000).toISOString();
  }
  return new Date().toISOString();
}

function mapDoc(id: string, data: Record<string, unknown>): AppNotificationRecord {
  const rawType = String(data.type || 'ORDER_STATUS');
  const type: AppNotificationType =
    rawType === 'ORDER_NEW' ||
    rawType === 'ORDER_STATUS' ||
    rawType === 'PAYMENT' ||
    rawType === 'CHAT' ||
    rawType === 'QUOTE_NEW' ||
    rawType === 'QUOTE_UPDATED'
      ? rawType
      : 'ORDER_STATUS';

  return {
    id,
    recipientUid: String(data.recipientUid || ''),
    senderUid: String(data.senderUid || ''),
    type,
    title: String(data.title || 'Thông báo'),
    body: String(data.body || ''),
    linkPath: String(data.linkPath || '/'),
    isRead: Boolean(data.isRead),
    createdAtIso: tsToIso(data.createdAt),
  };
}

export function NotificationBell() {
  const { user, isAdmin, isStaffOrAdmin, isLocked } = useAuth();
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement>(null);

  const [open, setOpen] = useState(false);
  const [personalItems, setPersonalItems] = useState<AppNotificationRecord[]>([]);
  const [inboxItems, setInboxItems] = useState<AppNotificationRecord[]>([]);
  const [markingAll, setMarkingAll] = useState(false);

  useEffect(() => {
    if (!user || isLocked) {
      setPersonalItems([]);
      setInboxItems([]);
      return;
    }

    const unsubPersonal = onSnapshot(
      query(
        collection(db, 'notifications'),
        where('recipientUid', '==', user.uid),
        limit(30),
      ),
      (snap) => {
        setPersonalItems(
          snap.docs.map((d) => mapDoc(d.id, d.data() as Record<string, unknown>)),
        );
      },
      (err) => {
        console.warn('Personal notifications listener error:', err);
      },
    );

    let unsubInbox: (() => void) | undefined;
    if (isStaffOrAdmin) {
      unsubInbox = onSnapshot(
        query(
          collection(db, 'notifications'),
          where('recipientUid', '==', STAFF_ADMIN_INBOX),
          limit(30),
        ),
        (snap) => {
          setInboxItems(
            snap.docs.map((d) => mapDoc(d.id, d.data() as Record<string, unknown>)),
          );
        },
        (err) => {
          console.warn('Staff/Admin notifications listener error:', err);
        },
      );
    } else {
      setInboxItems([]);
    }

    return () => {
      unsubPersonal();
      unsubInbox?.();
    };
  }, [user, isStaffOrAdmin, isLocked]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const notifications = useMemo(() => {
    const map = new Map<string, AppNotificationRecord>();
    [...personalItems, ...inboxItems].forEach((n) => {
      if (!isAdmin && n.recipientUid === STAFF_ADMIN_INBOX && n.linkPath.startsWith('/admin')) {
        return;
      }
      map.set(n.id, n);
    });
    return Array.from(map.values())
      .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso))
      .slice(0, 30);
  }, [personalItems, inboxItems, isAdmin]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications],
  );

  if (!user || isLocked) return null;

  const handleOpenItem = (item: AppNotificationRecord) => {
    if (!item.isRead) {
      void markNotificationRead(item.id);
    }
    setOpen(false);
    navigate(item.linkPath);
  };

  const handleMarkAll = () => {
    if (unreadCount === 0) return;
    setMarkingAll(true);
    void markAllNotificationsRead(notifications).finally(() => {
      setMarkingAll(false);
    });
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        aria-label={`Thông báo (${unreadCount} chưa đọc)`}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="relative min-h-[40px] min-w-[40px] px-2 flex items-center justify-center border border-[#DCDCD6] bg-white text-[#141413] hover:border-[#141413] transition-colors cursor-pointer"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 bg-[#1B43D6] text-white font-mono-tabular text-[10px] font-semibold flex items-center justify-center leading-none">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Trung tâm thông báo"
          className="fixed sm:absolute inset-x-3 sm:inset-x-auto sm:right-0 top-16 sm:top-full sm:mt-2 sm:w-96 max-h-[calc(100dvh-5rem)] sm:max-h-[75vh] flex flex-col bg-white border border-[#DCDCD6] z-50 shadow-sm"
        >
          <div className="px-4 py-3 border-b border-[#E5E5DF] flex items-center justify-between gap-2 shrink-0">
            <div>
              <h2 className="text-sm font-semibold text-[#141413]">Thông báo</h2>
              <p className="text-[11px] font-mono-tabular text-[#5A5A54]">
                {unreadCount} chưa đọc · {notifications.length} gần nhất
              </p>
            </div>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  disabled={markingAll}
                  onClick={handleMarkAll}
                  className="text-[11px] font-medium text-[#1B43D6] hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Đọc tất cả</span>
                </button>
              )}
              <button
                type="button"
                aria-label="Đóng thông báo"
                onClick={() => setOpen(false)}
                className="p-1 text-[#5A5A54] hover:text-[#141413] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="overflow-y-auto divide-y divide-[#E5E5DF] flex-1">
            {notifications.length === 0 ? (
              <div className="px-5 py-10 text-center space-y-1.5">
                <p className="text-sm font-medium text-[#141413]">Chưa có thông báo mới</p>
                <p className="text-xs text-[#5A5A54]">
                  Các cập nhật đơn hàng, thanh toán, báo giá và chat sẽ hiển thị tại đây.
                </p>
              </div>
            ) : (
              notifications.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleOpenItem(item)}
                  className={`w-full text-left px-4 py-3.5 transition-colors hover:bg-[#F4F4F1] cursor-pointer space-y-1 ${
                    item.isRead ? 'bg-white' : 'bg-[#F4F4F1]/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#5A5A54]">
                    <span className={item.isRead ? '' : 'font-semibold text-[#1B43D6]'}>
                      {NOTIFICATION_TYPE_LABELS[item.type]}
                    </span>
                    <span className="font-mono-tabular shrink-0">
                      {formatDateTime(item.createdAtIso)}
                    </span>
                  </div>
                  <p
                    className={`text-xs leading-snug ${
                      item.isRead ? 'text-[#4A4A44] font-medium' : 'text-[#141413] font-semibold'
                    }`}
                  >
                    {item.title}
                  </p>
                  <p className="text-xs text-[#5A5A54] leading-relaxed break-words">
                    {item.body}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
