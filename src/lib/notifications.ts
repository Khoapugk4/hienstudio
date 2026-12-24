import {
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import type {
  AppNotificationRecord,
  AppNotificationType,
  CustomQuoteStatus,
} from '../types/store';

export const STAFF_ADMIN_INBOX = 'STAFF_ADMIN';

export const QUOTE_STATUS_LABELS: Record<CustomQuoteStatus, string> = {
  SUBMITTED: 'Chờ tiếp nhận',
  QUOTING: 'Đang tính báo giá',
  QUOTED: 'Đã gửi báo giá',
  APPROVED: 'Đã duyệt báo giá',
  DECLINED: 'Đã từ chối',
};

export const QUOTE_STATUS_COLORS: Record<CustomQuoteStatus, string> = {
  SUBMITTED: 'text-[#D97706]',
  QUOTING: 'text-[#1B43D6]',
  QUOTED: 'text-[#1B43D6]',
  APPROVED: 'text-[#16A34A]',
  DECLINED: 'text-[#DC2626]',
};

export const NOTIFICATION_TYPE_LABELS: Record<AppNotificationType, string> = {
  ORDER_NEW: 'Đơn hàng mới',
  ORDER_STATUS: 'Trạng thái đơn',
  PAYMENT: 'Thanh toán',
  CHAT: 'Tin nhắn hỗ trợ',
  QUOTE_NEW: 'Báo giá mới',
  QUOTE_UPDATED: 'Cập nhật báo giá',
};

export async function pushNotification(input: {
  recipientUid: string;
  senderUid: string;
  type: AppNotificationType;
  title: string;
  body: string;
  linkPath: string;
}): Promise<void> {
  if (!input.recipientUid || !input.senderUid) return;
  const safeRecipient = input.recipientUid.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128);
  if (!safeRecipient) return;

  const id = `ntf_${Date.now()}_${Math.floor(1000 + Math.random() * 8999)}`;
  const safeLink = (input.linkPath.startsWith('/') ? input.linkPath : `/${input.linkPath}`).slice(
    0,
    160,
  );
  const safeTitle = input.title.trim().slice(0, 120) || 'Thông báo mới';
  const safeBody = input.body.trim().slice(0, 300) || 'Bạn có cập nhật mới từ HIÊN STUDIO.';

  try {
    await setDoc(doc(db, 'notifications', id), {
      id,
      recipientUid: safeRecipient,
      senderUid: input.senderUid.slice(0, 128),
      type: input.type,
      title: safeTitle,
      body: safeBody,
      linkPath: safeLink,
      isRead: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    // Non-blocking: never fail primary order/chat/quote workflow if notification write is denied
    console.warn('Could not push notification:', err);
  }
}

export async function markNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notifId), { isRead: true });
  } catch (err) {
    console.warn('Could not mark notification read:', err);
  }
}

export async function markAllNotificationsRead(
  items: AppNotificationRecord[],
): Promise<void> {
  const unread = items.filter((n) => !n.isRead).slice(0, 50);
  if (unread.length === 0) return;
  const batch = writeBatch(db);
  unread.forEach((n) => {
    batch.update(doc(db, 'notifications', n.id), { isRead: true });
  });
  await batch.commit();
}
