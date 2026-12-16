import type { VoucherRecord } from '../types/store';

export function formatVnd(amount: number): string {
  return new Intl.NumberFormat('vi-VN').format(Math.round(amount)) + '₫';
}

export function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function generateOrderCode(): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `HS-${yy}${mm}${dd}-${rand}`;
}

export const FREE_SHIPPING_THRESHOLD = 3000000;

export const STORE_VOUCHERS: VoucherRecord[] = [
  {
    code: 'HIEN10',
    label: 'Giảm 10% giá trị đơn hàng',
    minSubtotal: 1000000,
    type: 'percent',
    value: 10,
    maxUses: 0,
    usedCount: 14,
    active: true,
  },
  {
    code: 'ARCHITECT500',
    label: 'Giảm 500.000₫ cho đơn từ 4.000.000₫',
    minSubtotal: 4000000,
    type: 'fixed',
    value: 500000,
    maxUses: 50,
    usedCount: 6,
    active: true,
  },
  {
    code: 'FREESHIP',
    label: 'Miễn phí vận chuyển toàn quốc',
    minSubtotal: 0,
    type: 'shipping',
    value: 0,
    maxUses: 0,
    usedCount: 9,
    active: true,
  },
];

export function evaluateVoucher(
  codeInput: string,
  subtotal: number,
  baseShipping: number,
  vouchers: VoucherRecord[] = STORE_VOUCHERS,
): {
  valid: boolean;
  code: string;
  discountAmount: number;
  shippingOverride: number | null;
  message: string;
} {
  const normalized = codeInput.trim().toUpperCase();
  if (!normalized) {
    return {
      valid: false,
      code: '',
      discountAmount: 0,
      shippingOverride: null,
      message: 'Vui lòng nhập mã ưu đãi.',
    };
  }
  const found = vouchers.find((v) => v.code === normalized);
  if (!found || !found.active) {
    return {
      valid: false,
      code: '',
      discountAmount: 0,
      shippingOverride: null,
      message: 'Mã ưu đãi không hợp lệ hoặc đã tạm ngưng.',
    };
  }
  if (found.maxUses > 0 && found.usedCount >= found.maxUses) {
    return {
      valid: false,
      code: '',
      discountAmount: 0,
      shippingOverride: null,
      message: `Mã ${found.code} đã đạt giới hạn lượt sử dụng.`,
    };
  }
  if (subtotal < found.minSubtotal) {
    return {
      valid: false,
      code: '',
      discountAmount: 0,
      shippingOverride: null,
      message: `Mã ${found.code} áp dụng cho đơn từ ${formatVnd(found.minSubtotal)}.`,
    };
  }
  if (found.type === 'percent') {
    return {
      valid: true,
      code: found.code,
      discountAmount: Math.round((subtotal * found.value) / 100),
      shippingOverride: null,
      message: `Đã áp dụng ${found.code} (${found.label}).`,
    };
  }
  if (found.type === 'fixed') {
    return {
      valid: true,
      code: found.code,
      discountAmount: Math.min(found.value, subtotal),
      shippingOverride: null,
      message: `Đã áp dụng ${found.code} (${found.label}).`,
    };
  }
  return {
    valid: true,
    code: found.code,
    discountAmount: 0,
    shippingOverride: baseShipping === 0 ? 0 : 0,
    message: `Đã áp dụng ${found.code} (${found.label}).`,
  };
}
