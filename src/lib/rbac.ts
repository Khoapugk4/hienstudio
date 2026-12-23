import type { AccountStatus, OrderStatus, UserRole } from '../types/store';

export const ADMIN_EMAIL = 'traigautchin1983@gmail.com';

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Quản trị viên',
  user: 'Nhân viên',
  customer: 'Khách hàng',
};

export const ROLE_COLORS: Record<UserRole, string> = {
  admin: 'text-[#1B43D6]',
  user: 'text-[#D97706]',
  customer: 'text-[#4A4A44]',
};

export const ACCOUNT_STATUS_LABELS: Record<AccountStatus, string> = {
  active: 'Hoạt động',
  locked: 'Đã khóa',
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING: 'Chờ tiếp nhận',
  CONFIRMED: 'Đã xác nhận',
  PREPARING: 'Đang xử lý',
  SHIPPING: 'Đang giao',
  DELIVERED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
};

export const ORDER_STATUS_COLOR: Record<OrderStatus, string> = {
  PENDING: 'text-[#D97706]',
  CONFIRMED: 'text-[#1B43D6]',
  PREPARING: 'text-[#1B43D6]',
  SHIPPING: 'text-[#1B43D6]',
  DELIVERED: 'text-[#16A34A]',
  CANCELLED: 'text-[#DC2626]',
};

export function getHomePathForRole(role: UserRole): string {
  if (role === 'admin') return '/admin/dashboard';
  if (role === 'user') return '/staff/dashboard';
  return '/';
}

export function mapFirebaseAuthMessage(code: string): string {
  switch (code) {
    case 'auth/email-already-in-use':
      return 'Email này đã được đăng ký tài khoản. Vui lòng chuyển sang trang Đăng nhập.';
    case 'auth/invalid-email':
      return 'Địa chỉ email không đúng định dạng.';
    case 'auth/weak-password':
      return 'Mật khẩu quá yếu. Vui lòng dùng tối thiểu 6 ký tự.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Email hoặc mật khẩu không chính xác.';
    case 'auth/too-many-requests':
      return 'Bạn đã thử quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.';
    case 'auth/requires-recent-login':
      return 'Vì lý do bảo mật, vui lòng đăng xuất rồi đăng nhập lại trước khi đổi mật khẩu.';
    case 'auth/operation-not-allowed':
      return 'Phương thức đăng nhập Email/Mật khẩu chưa được bật trong Firebase Authentication.';
    case 'auth/unauthorized-domain':
      return 'Tên miền hiện tại chưa được cấp phép trong Firebase Authentication (Authorized domains).';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Cửa sổ đăng nhập Google đã bị đóng. Vui lòng thử lại.';
    case 'auth/network-request-failed':
      return 'Lỗi kết nối mạng. Vui lòng kiểm tra Internet rồi thử lại.';
    default:
      return `Xác thực không thành công (${code}). Vui lòng thử lại.`;
  }
}
