import {
  AlertCircle,
  CheckCircle2,
  Copy,
  ExternalLink,
  KeyRound,
  LogOut,
  MailCheck,
  MessageSquare,
  Package,
  Pencil,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Truck,
  User,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import firebaseConfig from '../../firebase-applet-config.json';
import { formatDateTime, formatShortDate, formatVnd } from '../lib/format';
import type {
  AfterSalesStatus,
  AfterSalesType,
  AuthErrorState,
  OrderRecord,
  OrderStatus,
  Product,
  UserProfileData,
  VoucherRecord,
} from '../types/store';
import { EditOrderModal, type EditPendingOrderPayload } from './EditOrderModal';
import { ProductVisual } from './ProductVisual';

interface AccountModalProps {
  open: boolean;
  initialTab: 'profile' | 'wishlist' | 'orders';
  isSignedIn: boolean;
  isEmailVerified: boolean;
  hasPasswordProvider: boolean;
  isAdmin: boolean;
  userEmail: string;
  authError: AuthErrorState | null;
  products: Product[];
  vouchers: VoucherRecord[];
  profile: UserProfileData | null;
  wishlistIds: string[];
  orders: OrderRecord[];
  onClose: () => void;
  onSignIn: () => void;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailSignUp: (input: {
    displayName: string;
    phone: string;
    email: string;
    password: string;
  }) => Promise<void>;
  onResendVerification: () => Promise<void>;
  onCheckEmailVerified: () => Promise<boolean>;
  onSendPasswordReset: (email: string) => Promise<void>;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  onClearAuthError: () => void;
  onSignOut: () => void;
  onOpenAdminPage: () => void;
  onSaveProfile: (data: {
    displayName: string;
    phone: string;
    defaultAddress: string;
    defaultCity: string;
  }) => Promise<void>;
  onEditPendingOrder: (orderId: string, payload: EditPendingOrderPayload) => Promise<void>;
  onCancelOrder: (orderId: string) => Promise<void>;
  onSubmitAfterSalesRequest: (
    orderId: string,
    payload: {
      type: AfterSalesType;
      reason: string;
      exchangeChoice?: string;
      refundBankInfo?: string;
    },
  ) => Promise<void>;
  onToggleWishlist: (productId: string) => void;
  onAddToCart: (product: Product, variantId: string) => void;
  onOpenDetail: (product: Product) => void;
  onOpenOrderTracking: (prefill?: { orderCode: string; phoneLast4: string }) => void;
  onOpenOrderSupportChat: (order: OrderRecord) => void;
}

const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING: 'Chờ admin xác nhận',
  CONFIRMED: 'Đã xác nhận',
  PREPARING: 'Đang chuẩn bị tại xưởng',
  SHIPPING: 'Đang giao hàng',
  DELIVERED: 'Đã giao thành công',
  CANCELLED: 'Đã hủy',
};

const ORDER_STEPS: OrderStatus[] = [
  'PENDING',
  'CONFIRMED',
  'PREPARING',
  'SHIPPING',
  'DELIVERED',
];

const AFTER_SALES_STATUS_LABEL: Record<AfterSalesStatus, string> = {
  REQUESTED: 'Đang chờ xưởng duyệt',
  APPROVED: 'Đã chấp nhận xử lý',
  COMPLETED: 'Đã hoàn tất',
  REJECTED: 'Từ chối yêu cầu',
};

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export function AccountModal({
  open,
  initialTab,
  isSignedIn,
  isEmailVerified,
  hasPasswordProvider,
  isAdmin,
  userEmail,
  authError,
  products,
  vouchers,
  profile,
  wishlistIds,
  orders,
  onClose,
  onSignIn,
  onEmailSignIn,
  onEmailSignUp,
  onResendVerification,
  onCheckEmailVerified,
  onSendPasswordReset,
  onChangePassword,
  onClearAuthError,
  onSignOut,
  onOpenAdminPage,
  onSaveProfile,
  onEditPendingOrder,
  onCancelOrder,
  onSubmitAfterSalesRequest,
  onToggleWishlist,
  onAddToCart,
  onOpenDetail,
  onOpenOrderTracking,
  onOpenOrderSupportChat,
}: AccountModalProps) {
  const [tab, setTab] = useState<'profile' | 'wishlist' | 'orders'>(initialTab);
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'reset'>('login');

  // Auth form fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authFormError, setAuthFormError] = useState<string | null>(null);
  const [authFormSuccess, setAuthFormSuccess] = useState<string | null>(null);

  // Email verification actions
  const [resendingEmail, setResendingEmail] = useState(false);
  const [checkingVerify, setCheckingVerify] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);

  // Profile fields
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [defaultAddress, setDefaultAddress] = useState('');
  const [defaultCity, setDefaultCity] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);

  // Change password fields
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmNewPw, setConfirmNewPw] = useState('');
  const [changingPw, setChangingPw] = useState(false);
  const [pwNotice, setPwNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // After-sales (Exchange / Return & Refund) form state per order
  const [activeAfterSalesOrderId, setActiveAfterSalesOrderId] = useState<string | null>(null);
  const [afterSalesType, setAfterSalesType] = useState<AfterSalesType>('EXCHANGE');
  const [afterSalesReason, setAfterSalesReason] = useState('');
  const [afterSalesExchangeChoice, setAfterSalesExchangeChoice] = useState('');
  const [afterSalesRefundBank, setAfterSalesRefundBank] = useState('');
  const [submittingAfterSales, setSubmittingAfterSales] = useState(false);
  const [afterSalesError, setAfterSalesError] = useState<string | null>(null);
  const [editingOrder, setEditingOrder] = useState<OrderRecord | null>(null);
  const backdropMouseDownRef = useRef(false);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setSaveNotice(null);
      setPwNotice(null);
      setAuthFormError(null);
      setAuthFormSuccess(null);
      setVerifyNotice(null);
      setAfterSalesError(null);
      setEditingOrder(null);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setPhone(profile.phone || '');
      setDefaultAddress(profile.defaultAddress || '');
      setDefaultCity(profile.defaultCity || '');
    }
  }, [profile]);

  if (!open) return null;

  const wishlistProducts = wishlistIds
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is Product => Boolean(p));

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthFormError(null);
    setAuthFormSuccess(null);
    setAuthBusy(true);
    try {
      await onEmailSignIn(loginEmail, loginPassword);
      setLoginPassword('');
    } catch (err) {
      setAuthFormError(err instanceof Error ? err.message : 'Đăng nhập không thành công.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthFormError(null);
    setAuthFormSuccess(null);

    if (regName.trim().length < 2) {
      setAuthFormError('Vui lòng nhập họ và tên đầy đủ.');
      return;
    }
    const phoneDigits = regPhone.replace(/\D/g, '');
    if (phoneDigits.length < 8) {
      setAuthFormError('Vui lòng nhập số điện thoại hợp lệ (tối thiểu 8 chữ số).');
      return;
    }
    if (regPassword.length < 6) {
      setAuthFormError('Mật khẩu phải có tối thiểu 6 ký tự.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setAuthFormError('Mật khẩu nhập lại chưa khớp.');
      return;
    }

    setAuthBusy(true);
    try {
      await onEmailSignUp({
        displayName: regName.trim(),
        phone: regPhone.trim(),
        email: regEmail.trim(),
        password: regPassword,
      });
      setRegPassword('');
      setRegConfirmPassword('');
      setVerifyNotice(
        `Chúng tôi đã gửi liên kết xác thực tới ${regEmail.trim()}. Hãy kiểm tra hộp thư (kể cả mục Spam) và bấm vào liên kết để kích hoạt tài khoản.`,
      );
    } catch (err) {
      setAuthFormError(err instanceof Error ? err.message : 'Không thể tạo tài khoản.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthFormError(null);
    setAuthFormSuccess(null);
    setAuthBusy(true);
    try {
      await onSendPasswordReset(resetEmail);
      setAuthFormSuccess(
        `Đã gửi email hướng dẫn đặt lại mật khẩu tới ${resetEmail.trim()}.`,
      );
    } catch (err) {
      setAuthFormError(
        err instanceof Error ? err.message : 'Không thể gửi email đặt lại mật khẩu.',
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const phoneDigits = phone.replace(/\D/g, '');
    if (phone.trim() && phoneDigits.length < 8) {
      setSaveNotice('Số điện thoại cần tối thiểu 8 chữ số.');
      return;
    }
    setSaving(true);
    setSaveNotice(null);
    try {
      await onSaveProfile({
        displayName: displayName.trim() || 'Khách hàng',
        phone: phone.trim(),
        defaultAddress: defaultAddress.trim(),
        defaultCity: defaultCity.trim(),
      });
      setSaveNotice(
        isEmailVerified
          ? 'Đã lưu thông tin & số điện thoại tài khoản.'
          : 'Đã lưu tạm thông tin. Hãy xác thực email để đồng bộ lên hệ thống.',
      );
    } catch {
      setSaveNotice('Không thể lưu thay đổi. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwNotice(null);
    if (newPw.length < 6) {
      setPwNotice({ ok: false, text: 'Mật khẩu mới phải có tối thiểu 6 ký tự.' });
      return;
    }
    if (newPw !== confirmNewPw) {
      setPwNotice({ ok: false, text: 'Xác nhận mật khẩu mới chưa khớp.' });
      return;
    }
    setChangingPw(true);
    try {
      await onChangePassword(currentPw, newPw);
      setCurrentPw('');
      setNewPw('');
      setConfirmNewPw('');
      setPwNotice({ ok: true, text: 'Đã đổi mật khẩu thành công.' });
    } catch (err) {
      setPwNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Không thể đổi mật khẩu.',
      });
    } finally {
      setChangingPw(false);
    }
  };

  const openAfterSalesForm = (orderId: string) => {
    setActiveAfterSalesOrderId(orderId);
    setAfterSalesType('EXCHANGE');
    setAfterSalesReason('');
    setAfterSalesExchangeChoice('');
    setAfterSalesRefundBank('');
    setAfterSalesError(null);
  };

  const handleAfterSalesSubmit = async (e: React.FormEvent, orderId: string) => {
    e.preventDefault();
    setAfterSalesError(null);
    if (afterSalesReason.trim().length < 3) {
      setAfterSalesError('Vui lòng mô tả ngắn gọn lý do (tối thiểu 3 ký tự).');
      return;
    }
    if (afterSalesType === 'EXCHANGE' && !afterSalesExchangeChoice.trim()) {
      setAfterSalesError('Vui lòng nhập sản phẩm / phiên bản muốn đổi.');
      return;
    }
    if (afterSalesType === 'RETURN_REFUND' && !afterSalesRefundBank.trim()) {
      setAfterSalesError('Vui lòng nhập thông tin tài khoản ngân hàng nhận tiền hoàn.');
      return;
    }

    setSubmittingAfterSales(true);
    try {
      await onSubmitAfterSalesRequest(orderId, {
        type: afterSalesType,
        reason: afterSalesReason.trim(),
        ...(afterSalesType === 'EXCHANGE'
          ? { exchangeChoice: afterSalesExchangeChoice.trim() }
          : { refundBankInfo: afterSalesRefundBank.trim() }),
      });
      setActiveAfterSalesOrderId(null);
    } catch (err) {
      setAfterSalesError(
        err instanceof Error ? err.message : 'Không thể gửi yêu cầu đổi/trả hàng.',
      );
    } finally {
      setSubmittingAfterSales(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#141413]/55 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Tài khoản và đơn hàng"
      onMouseDown={(e) => {
        backdropMouseDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropMouseDownRef.current && e.target === e.currentTarget) onClose();
        backdropMouseDownRef.current = false;
      }}
    >
      <div className="mx-auto max-w-[1040px] my-4 sm:my-10 bg-[#F4F4F1] border border-[#DCDCD6] shadow-2xl">
        {/* Top Bar */}
        <div className="px-6 py-4 bg-white border-b border-[#DCDCD6] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <User className="w-5 h-5 text-[#141413]" />
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#141413]">
                {isSignedIn
                  ? profile?.displayName || 'Tài khoản khách hàng'
                  : 'Tài khoản HIÊN STUDIO'}
              </h2>
              {isSignedIn && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#5A5A54]">
                  <span>{userEmail}</span>
                  {isEmailVerified ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Email đã xác thực</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>Chưa xác thực email</span>
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isSignedIn ? (
              <button
                type="button"
                onClick={onSignOut}
                className="h-10 px-3.5 border border-[#DCDCD6] text-xs font-medium text-[#141413] hover:border-[#141413] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Đăng xuất</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="h-10 px-4 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] transition-colors cursor-pointer"
              >
                Đăng nhập Google
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng tài khoản"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center border border-[#DCDCD6] hover:border-[#141413] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 py-3 bg-[#ECECE7] border-b border-[#DCDCD6] flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('profile')}
            className={`px-4 py-2 text-xs font-medium cursor-pointer transition-colors ${
              tab === 'profile'
                ? 'bg-[#141413] text-white'
                : 'bg-white text-[#4A4A44] hover:text-[#141413]'
            }`}
          >
            {isSignedIn ? 'Hồ sơ, SĐT & Mật khẩu' : 'Đăng nhập / Tạo tài khoản'}
          </button>
          <button
            type="button"
            onClick={() => setTab('wishlist')}
            className={`px-4 py-2 text-xs font-medium cursor-pointer transition-colors ${
              tab === 'wishlist'
                ? 'bg-[#141413] text-white'
                : 'bg-white text-[#4A4A44] hover:text-[#141413]'
            }`}
          >
            Yêu thích ({wishlistProducts.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('orders')}
            className={`px-4 py-2 text-xs font-medium cursor-pointer transition-colors ${
              tab === 'orders'
                ? 'bg-[#141413] text-white'
                : 'bg-white text-[#4A4A44] hover:text-[#141413]'
            }`}
          >
            Đơn hàng &amp; Đổi trả ({orders.length})
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAdminPage();
              }}
              className="px-4 py-2 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors bg-white text-[#1B43D6] border border-[#1B43D6]/30 hover:bg-[#1B43D6] hover:text-white"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Mở Trang Admin</span>
            </button>
          )}
        </div>

        {/* Tab Body */}
        <div className="p-6 sm:p-8 bg-white min-h-[380px]">
          {/* Email Verification Banner for unverified Email/Password accounts */}
          {isSignedIn && !isEmailVerified && (
            <div className="mb-6 p-5 border border-amber-500 bg-amber-50/75 space-y-3 text-xs text-[#141413]">
              <div className="flex items-start gap-2.5">
                <MailCheck className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold text-sm text-amber-900">
                    Xác thực địa chỉ email để kích hoạt đầy đủ tài khoản
                  </p>
                  <p className="text-[#3A3A35] leading-relaxed">
                    {verifyNotice ||
                      `Tài khoản ${userEmail} chưa xác thực email. Vui lòng mở email xác thực từ HIÊN STUDIO (kiểm tra cả Hộp thư đến & Spam), bấm vào liên kết xác thực rồi nhấn nút kiểm tra bên dưới.`}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={checkingVerify}
                  onClick={() => {
                    setCheckingVerify(true);
                    void onCheckEmailVerified().finally(() => setCheckingVerify(false));
                  }}
                  className="h-9 px-4 bg-[#141413] text-white font-medium hover:bg-[#1B43D6] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${checkingVerify ? 'animate-spin' : ''}`} />
                  <span>
                    {checkingVerify ? 'Đang kiểm tra...' : 'Tôi đã xác thực — Kiểm tra ngay'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={resendingEmail}
                  onClick={() => {
                    setResendingEmail(true);
                    void onResendVerification()
                      .then(() =>
                        setVerifyNotice(
                          `Đã gửi lại email xác thực tới ${userEmail}. Vui lòng kiểm tra hộp thư.`,
                        ),
                      )
                      .catch(() => undefined)
                      .finally(() => setResendingEmail(false));
                  }}
                  className="h-9 px-3.5 bg-white border border-[#141413] font-medium hover:bg-[#F4F4F1] cursor-pointer disabled:opacity-50"
                >
                  {resendingEmail ? 'Đang gửi...' : 'Gửi lại email xác thực'}
                </button>
              </div>
            </div>
          )}

          {authError && !isSignedIn && (
            <div className="mb-6 p-4 border border-red-300 bg-red-50/70 space-y-2.5 text-xs text-[#141413]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-red-800">
                  Không thể đăng nhập ({authError.code})
                </span>
                <button
                  type="button"
                  onClick={onClearAuthError}
                  className="text-[#5A5A54] hover:text-[#141413] cursor-pointer"
                >
                  Đóng
                </button>
              </div>
              <p className="text-[#3A3A35] leading-relaxed">{authError.message}</p>
              {authError.code === 'auth/unauthorized-domain' && (
                <div className="pt-2 border-t border-red-200 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[#5A5A54]">Tên miền cần thêm:</span>
                    <code className="px-2 py-1 bg-white border border-[#DCDCD6] font-mono-tabular">
                      {authError.domain}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(authError.domain);
                        setCopiedDomain(true);
                        setTimeout(() => setCopiedDomain(false), 1800);
                      }}
                      className="px-2.5 py-1 bg-white border border-[#DCDCD6] hover:border-[#141413] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{copiedDomain ? 'Đã chép' : 'Chép tên miền'}</span>
                    </button>
                  </div>
                  <a
                    href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-[#1B43D6] font-medium hover:underline"
                  >
                    <span>Mở Firebase Authentication → Authorized domains</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
              {authError.code === 'auth/operation-not-allowed' && (
                <div className="pt-2 border-t border-red-200">
                  <a
                    href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-[#1B43D6] font-medium hover:underline"
                  >
                    <span>Mở Firebase Authentication → Bật Email/Password Provider</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
            </div>
          )}

          {tab === 'profile' &&
            (!isSignedIn ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                <div className="lg:col-span-7 space-y-5">
                  {/* Switch between Login / Register / Reset */}
                  <div className="flex border-b border-[#DCDCD6] gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('login');
                        setAuthFormError(null);
                        setAuthFormSuccess(null);
                      }}
                      className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                        authMode === 'login'
                          ? 'border-[#141413] text-[#141413]'
                          : 'border-transparent text-[#6B6B64] hover:text-[#141413]'
                      }`}
                    >
                      Đăng nhập
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('register');
                        setAuthFormError(null);
                        setAuthFormSuccess(null);
                      }}
                      className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                        authMode === 'register'
                          ? 'border-[#141413] text-[#141413]'
                          : 'border-transparent text-[#6B6B64] hover:text-[#141413]'
                      }`}
                    >
                      Tạo tài khoản mới
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('reset');
                        setAuthFormError(null);
                        setAuthFormSuccess(null);
                      }}
                      className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                        authMode === 'reset'
                          ? 'border-[#141413] text-[#141413]'
                          : 'border-transparent text-[#6B6B64] hover:text-[#141413]'
                      }`}
                    >
                      Quên mật khẩu
                    </button>
                  </div>

                  {authFormError && (
                    <div className="p-3 border border-red-200 bg-red-50/70 text-xs text-red-800">
                      {authFormError}
                    </div>
                  )}
                  {authFormSuccess && (
                    <div className="p-3 border border-emerald-200 bg-emerald-50/70 text-xs text-emerald-800">
                      {authFormSuccess}
                    </div>
                  )}

                  {authMode === 'login' && (
                    <form onSubmit={handleLoginSubmit} className="space-y-4">
                      <div>
                        <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                          Email *
                        </label>
                        <input
                          type="email"
                          required
                          value={loginEmail}
                          onChange={(e) => setLoginEmail(e.target.value)}
                          placeholder="email@cuaban.vn"
                          className="w-full h-10 px-3 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                          Mật khẩu *
                        </label>
                        <input
                          type="password"
                          required
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="Nhập mật khẩu"
                          className="w-full h-10 px-3 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <button
                          type="submit"
                          disabled={authBusy}
                          className="h-10 px-6 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {authBusy ? 'Đang đăng nhập...' : 'Đăng nhập bằng Email'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetEmail(loginEmail);
                            setAuthMode('reset');
                          }}
                          className="text-xs text-[#1B43D6] hover:underline cursor-pointer"
                        >
                          Quên mật khẩu?
                        </button>
                      </div>
                    </form>
                  )}

                  {authMode === 'register' && (
                    <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                            Họ và tên *
                          </label>
                          <input
                            type="text"
                            required
                            value={regName}
                            onChange={(e) => setRegName(e.target.value)}
                            maxLength={80}
                            placeholder="Nguyễn Văn A"
                            className="w-full h-10 px-3 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                            Số điện thoại *
                          </label>
                          <input
                            type="tel"
                            required
                            value={regPhone}
                            onChange={(e) => setRegPhone(e.target.value)}
                            maxLength={24}
                            placeholder="09xxxxxxxx"
                            className="w-full h-10 px-3 border border-[#DCDCD6] text-sm font-mono-tabular focus:outline-none focus:border-[#141413]"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                          Email * (Dùng để xác thực tài khoản)
                        </label>
                        <input
                          type="email"
                          required
                          value={regEmail}
                          onChange={(e) => setRegEmail(e.target.value)}
                          placeholder="email@cuaban.vn"
                          className="w-full h-10 px-3 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                            Mật khẩu * (tối thiểu 6 ký tự)
                          </label>
                          <input
                            type="password"
                            required
                            minLength={6}
                            value={regPassword}
                            onChange={(e) => setRegPassword(e.target.value)}
                            className="w-full h-10 px-3 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                            Nhập lại mật khẩu *
                          </label>
                          <input
                            type="password"
                            required
                            minLength={6}
                            value={regConfirmPassword}
                            onChange={(e) => setRegConfirmPassword(e.target.value)}
                            className="w-full h-10 px-3 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={authBusy}
                        className="h-10 px-6 bg-[#1B43D6] text-white text-xs font-medium hover:bg-[#141413] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {authBusy ? 'Đang tạo tài khoản...' : 'Tạo tài khoản & Gửi mail xác thực'}
                      </button>
                    </form>
                  )}

                  {authMode === 'reset' && (
                    <form onSubmit={handleResetSubmit} className="space-y-4">
                      <p className="text-xs text-[#5A5A54] leading-relaxed">
                        Nhập email bạn đã đăng ký. Hệ thống sẽ gửi liên kết để bạn tạo mật khẩu mới.
                      </p>
                      <div>
                        <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                          Email tài khoản *
                        </label>
                        <input
                          type="email"
                          required
                          value={resetEmail}
                          onChange={(e) => setResetEmail(e.target.value)}
                          placeholder="email@cuaban.vn"
                          className="w-full h-10 px-3 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={authBusy}
                        className="h-10 px-6 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {authBusy ? 'Đang gửi...' : 'Gửi email đặt lại mật khẩu'}
                      </button>
                    </form>
                  )}
                </div>

                <div className="lg:col-span-5 p-5 bg-[#F9F9F7] border border-[#DCDCD6] space-y-4">
                  <h3 className="font-display text-xl font-semibold text-[#141413]">
                    Hoặc đăng nhập nhanh
                  </h3>
                  <p className="text-xs text-[#5A5A54] leading-relaxed">
                    Đăng nhập bằng Google hoặc tài khoản Email đã xác thực để lưu số điện thoại, địa chỉ mặc định, đồng bộ giỏ hàng và quản lý đổi trả đơn hàng trong 30 ngày.
                  </p>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="w-full h-11 px-5 bg-white border border-[#141413] text-[#141413] text-xs font-semibold hover:bg-[#141413] hover:text-white transition-colors cursor-pointer"
                  >
                    Tiếp tục với Google
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* Left: Profile & Phone Update */}
                <form onSubmit={handleProfileSubmit} className="lg:col-span-7 space-y-4">
                  <h3 className="font-display text-2xl font-semibold text-[#141413]">
                    Thông tin cá nhân &amp; Số điện thoại
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                        Họ và tên
                      </label>
                      <input
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        maxLength={80}
                        className="w-full h-10 px-3 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                        Số điện thoại
                      </label>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        maxLength={24}
                        placeholder="Nhập SĐT liên hệ"
                        className="w-full h-10 px-3 border border-[#DCDCD6] text-sm font-mono-tabular focus:outline-none focus:border-[#141413]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                      Địa chỉ nhận hàng mặc định
                    </label>
                    <input
                      type="text"
                      value={defaultAddress}
                      onChange={(e) => setDefaultAddress(e.target.value)}
                      maxLength={240}
                      className="w-full h-10 px-3 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                      Tỉnh / Thành phố
                    </label>
                    <input
                      type="text"
                      value={defaultCity}
                      onChange={(e) => setDefaultCity(e.target.value)}
                      maxLength={80}
                      className="w-full h-10 px-3 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
                    />
                  </div>
                  {saveNotice && <p className="text-xs text-[#1B43D6]">{saveNotice}</p>}
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2.5 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {saving ? 'Đang lưu...' : 'Lưu hồ sơ & Số điện thoại'}
                  </button>
                </form>

                {/* Right: Password Security */}
                <div className="lg:col-span-5 p-5 bg-[#F9F9F7] border border-[#DCDCD6] space-y-4">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#141413]" />
                    <h3 className="font-display text-xl font-semibold text-[#141413]">
                      Bảo mật &amp; Đổi mật khẩu
                    </h3>
                  </div>

                  {hasPasswordProvider ? (
                    <form onSubmit={handlePasswordChangeSubmit} className="space-y-3">
                      <div>
                        <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                          Mật khẩu hiện tại *
                        </label>
                        <input
                          type="password"
                          required
                          value={currentPw}
                          onChange={(e) => setCurrentPw(e.target.value)}
                          className="w-full h-9 px-3 bg-white border border-[#DCDCD6] text-xs focus:outline-none focus:border-[#141413]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                          Mật khẩu mới * (tối thiểu 6 ký tự)
                        </label>
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={newPw}
                          onChange={(e) => setNewPw(e.target.value)}
                          className="w-full h-9 px-3 bg-white border border-[#DCDCD6] text-xs focus:outline-none focus:border-[#141413]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                          Xác nhận mật khẩu mới *
                        </label>
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={confirmNewPw}
                          onChange={(e) => setConfirmNewPw(e.target.value)}
                          className="w-full h-9 px-3 bg-white border border-[#DCDCD6] text-xs focus:outline-none focus:border-[#141413]"
                        />
                      </div>
                      {pwNotice && (
                        <p
                          className={`text-xs ${
                            pwNotice.ok ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {pwNotice.text}
                        </p>
                      )}
                      <button
                        type="submit"
                        disabled={changingPw}
                        className="w-full h-9 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {changingPw ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
                      </button>
                    </form>
                  ) : (
                    <p className="text-xs text-[#5A5A54] leading-relaxed">
                      Tài khoản này đang đăng nhập qua Google ({userEmail}), nên mật khẩu được quản lý trực tiếp bởi Google. Bạn vẫn có thể cập nhật Số điện thoại và Địa chỉ nhận hàng ở bên cạnh.
                    </p>
                  )}
                </div>
              </div>
            ))}

          {tab === 'wishlist' &&
            (wishlistProducts.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <p className="font-display text-2xl text-[#141413]">
                  Danh sách yêu thích đang trống
                </p>
                <p className="text-sm text-[#5A5A54]">
                  Nhấp vào biểu tượng trái tim trên sản phẩm để lưu các tác phẩm bạn quan tâm.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {wishlistProducts.map((product) => (
                  <div
                    key={product.id}
                    className="border border-[#DCDCD6] bg-[#F9F9F7] flex flex-col"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenDetail(product);
                      }}
                      className="block w-full text-left cursor-pointer"
                    >
                      <ProductVisual product={product} aspectClass="aspect-[4/3]" />
                    </button>
                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[#141413]">{product.name}</p>
                        <p className="mt-1 font-mono-tabular text-xs text-[#5A5A54]">
                          {formatVnd(product.price)}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => onAddToCart(product, product.variants[0].id)}
                          className="flex-1 h-9 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] cursor-pointer"
                        >
                          Thêm vào giỏ
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleWishlist(product.id)}
                          className="h-9 px-3 border border-[#DCDCD6] bg-white text-xs text-[#5A5A54] hover:text-[#141413] cursor-pointer"
                        >
                          Xóa
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ))}

          {tab === 'orders' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#ECECE7]">
                <p className="text-xs text-[#5A5A54]">
                  {isSignedIn && isEmailVerified
                    ? 'Đơn hàng đồng bộ theo tài khoản của bạn. Hỗ trợ đổi hàng & trả hàng hoàn tiền trong vòng 30 ngày.'
                    : 'Đơn hàng đặt trên thiết bị này. Cần tra cứu đơn từ thiết bị khác?'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenOrderTracking();
                  }}
                  className="px-3 py-1.5 border border-[#141413] bg-white text-xs font-medium hover:bg-[#141413] hover:text-white transition-colors cursor-pointer"
                >
                  Tra cứu theo Mã đơn + SĐT
                </button>
              </div>
              {orders.length === 0 ? (
                <div className="py-10 text-center space-y-3">
                  <Package className="w-8 h-8 text-[#8A8A82] mx-auto" />
                  <p className="font-display text-2xl text-[#141413]">Chưa có đơn hàng nào</p>
                  <p className="text-sm text-[#5A5A54]">
                    {isSignedIn
                      ? 'Các đơn hàng bạn đặt sẽ hiển thị cùng trạng thái thanh toán, vận chuyển & đổi trả tại đây.'
                      : 'Đặt hàng hoặc đăng nhập để đồng bộ lịch sử đơn hàng của bạn.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  {orders.map((order) => {
                    const activeStepIdx = ORDER_STEPS.indexOf(order.status);
                    const isPaid = order.paymentStatus === 'PAID';
                    const isRefunded = order.paymentStatus === 'REFUNDED';
                    const isPrepaidSettled = isPaid || isRefunded;
                    const canEditOrder =
                      order.status === 'PENDING' && !order.trackingCode && !isPrepaidSettled;
                    // Paid orders cannot be cancelled directly; only unpaid COD / unpaid bank-transfer before shipping can cancel
                    const canCancel =
                      (order.status === 'PENDING' ||
                        order.status === 'CONFIRMED' ||
                        order.status === 'PREPARING') &&
                      !isPrepaidSettled;

                    const orderAgeMs = Math.max(
                      0,
                      Date.now() - new Date(order.createdAtIso).getTime(),
                    );
                    const orderAgeDays = Math.floor(orderAgeMs / (24 * 60 * 60 * 1000));
                    const within30Days = orderAgeMs <= THIRTY_DAYS_MS;
                    const remainingReturnDays = Math.max(0, 30 - orderAgeDays);

                    const eligibleAfterSalesOrder =
                      order.status !== 'CANCELLED' &&
                      (order.status === 'DELIVERED' || isPaid);

                    const fullAddr = [
                      order.shippingAddress,
                      order.shippingWardName,
                      order.shippingDistrictName,
                      order.city,
                    ]
                      .filter(Boolean)
                      .join(', ');
                    const phoneLast4 = order.customerPhone.replace(/\D/g, '').slice(-4);
                    const isFormOpen = activeAfterSalesOrderId === order.id;

                    return (
                      <div
                        key={order.id}
                        className="border border-[#DCDCD6] p-5 bg-[#F9F9F7] space-y-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E5E5DF]">
                          <div className="space-y-1">
                            <div>
                              <span className="font-mono-tabular text-sm font-semibold text-[#141413]">
                                #{order.orderCode}
                              </span>
                              <span className="mx-2 text-[#8A8A82]">·</span>
                              <span className="text-xs text-[#5A5A54]">
                                {formatShortDate(order.createdAtIso)}
                              </span>
                            </div>
                            <div className="text-xs flex flex-wrap items-center gap-2">
                              <span className="text-[#5A5A54]">
                                {order.paymentMethod === 'BANK_TRANSFER'
                                  ? 'VietinBank VietQR'
                                  : 'Thu hộ COD'}
                              </span>
                              <span className="text-[#8A8A82]">·</span>
                              {isRefunded ? (
                                <span className="text-[#1B43D6] font-semibold inline-flex items-center gap-1">
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>Đã hoàn tiền</span>
                                </span>
                              ) : isPaid ? (
                                <span className="text-emerald-700 font-semibold inline-flex items-center gap-1">
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  <span>
                                    Đã thanh toán trước
                                    {order.paymentReferenceCode
                                      ? ` (${order.paymentReferenceCode})`
                                      : ''}
                                  </span>
                                </span>
                              ) : order.paymentMethod === 'BANK_TRANSFER' ? (
                                <span className="text-amber-700 font-medium">
                                  Chờ chuyển khoản VietinBank
                                </span>
                              ) : (
                                <span className="text-[#5A5A54]">Thanh toán khi nhận hàng</span>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`text-xs font-medium ${
                                order.status === 'CANCELLED'
                                  ? 'text-red-700'
                                  : 'text-[#1B43D6]'
                              }`}
                            >
                              {ORDER_STATUS_LABEL[order.status]}
                            </span>
                            {canEditOrder && (
                              <button
                                type="button"
                                onClick={() => setEditingOrder(order)}
                                className="px-2.5 py-1 border border-[#141413] bg-white text-xs font-medium text-[#141413] hover:bg-[#141413] hover:text-white inline-flex items-center gap-1 cursor-pointer transition-colors"
                              >
                                <Pencil className="w-3 h-3" />
                                <span>Chỉnh sửa đơn</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenOrderSupportChat(order);
                              }}
                              className="px-2.5 py-1 border border-[#1B43D6] bg-white text-xs font-medium text-[#1B43D6] hover:bg-[#1B43D6] hover:text-white inline-flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <MessageSquare className="w-3 h-3" />
                              <span>Chat hỗ trợ</span>
                            </button>
                            {canCancel && (
                              <button
                                type="button"
                                onClick={() => onCancelOrder(order.id)}
                                className="px-2.5 py-1 border border-[#DCDCD6] bg-white text-xs text-[#5A5A54] hover:text-red-700 hover:border-red-700 cursor-pointer"
                              >
                                Hủy đơn
                              </button>
                            )}
                          </div>
                        </div>

                        {order.status !== 'CANCELLED' && (
                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px]">
                            {ORDER_STEPS.map((st, idx) => (
                              <div key={st} className="space-y-1.5">
                                <div
                                  className={`h-1 ${
                                    idx <= activeStepIdx ? 'bg-[#1B43D6]' : 'bg-[#DCDCD6]'
                                  }`}
                                />
                                <p
                                  className={
                                    idx <= activeStepIdx
                                      ? 'text-[#141413] font-medium'
                                      : 'text-[#8A8A82]'
                                  }
                                >
                                  {ORDER_STATUS_LABEL[st]}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="divide-y divide-[#ECECE7] text-xs">
                          {order.items.map((item, idx) => (
                            <div
                              key={`${item.productId}-${item.variantId}-${idx}`}
                              className="py-2 flex justify-between gap-2"
                            >
                              <span>
                                {item.name} ({item.variantLabel}) × {item.quantity}
                              </span>
                              <span className="font-mono-tabular">
                                {formatVnd(item.unitPrice * item.quantity)}
                              </span>
                            </div>
                          ))}
                        </div>

                        <div className="pt-2 border-t border-[#E5E5DF] flex flex-wrap justify-between items-end gap-3 text-xs">
                          <div className="space-y-1">
                            <span className="text-[#5A5A54] block">
                              Giao tới: {order.customerName} ({order.customerPhone}) · {fullAddr}
                            </span>
                            {canEditOrder && (
                              <span className="text-[11px] text-[#1B43D6] block">
                                Đơn chưa được Admin xác nhận — bạn có thể chỉnh sửa toàn bộ sản phẩm, địa chỉ, ghi chú, mã ưu đãi, VAT &amp; thanh toán.
                              </span>
                            )}
                            {!canEditOrder && order.status !== 'CANCELLED' && (
                              <span className="text-[11px] text-[#5A5A54] block">
                                {isPaid &&
                                (order.status === 'CONFIRMED' || order.status === 'PREPARING')
                                  ? 'Đơn đã thanh toán trước nên không hỗ trợ tự hủy; bạn có thể yêu cầu Đổi hàng hoặc Trả hàng hoàn tiền bên dưới.'
                                  : 'Đơn đã được xác nhận hoặc đã xử lý — thông tin đơn hàng đã khóa chỉnh sửa.'}
                              </span>
                            )}
                            {(order.carrier || order.trackingCode) && (
                              <div className="flex flex-wrap items-center gap-2 text-[#1B43D6]">
                                <Truck className="w-3.5 h-3.5 shrink-0" />
                                <span className="font-mono-tabular">
                                  {order.carrier || 'Giao Hàng Nhanh (GHN)'}
                                  {order.trackingCode ? ` · Mã vận đơn: ${order.trackingCode}` : ''}
                                </span>
                                {order.expectedDeliveryIso && (
                                  <span className="text-[#5A5A54]">
                                    (Dự kiến: {formatDateTime(order.expectedDeliveryIso)})
                                  </span>
                                )}
                                {order.trackingCode && phoneLast4.length === 4 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onClose();
                                      onOpenOrderTracking({
                                        orderCode: order.orderCode,
                                        phoneLast4,
                                      });
                                    }}
                                    className="underline underline-offset-2 text-[#141413] hover:text-[#1B43D6] cursor-pointer"
                                  >
                                    Xem hành trình GHN
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                          <span className="font-mono-tabular text-sm font-semibold text-[#141413]">
                            Tổng: {formatVnd(order.totalAmount)}
                          </span>
                        </div>

                        {/* After-Sales Exchange / Return & Refund (30-Day Window) */}
                        {order.afterSalesRequest ? (
                          <div className="p-4 bg-white border border-[#DCDCD6] space-y-2 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-[#141413] inline-flex items-center gap-1.5">
                                <RotateCcw className="w-3.5 h-3.5 text-[#1B43D6]" />
                                <span>
                                  {order.afterSalesRequest.type === 'EXCHANGE'
                                    ? 'Yêu cầu Đổi hàng'
                                    : 'Yêu cầu Trả hàng & Hoàn tiền'}
                                </span>
                              </span>
                              <span
                                className={`font-semibold ${
                                  order.afterSalesRequest.status === 'COMPLETED'
                                    ? 'text-emerald-700'
                                    : order.afterSalesRequest.status === 'REJECTED'
                                      ? 'text-red-700'
                                      : 'text-[#1B43D6]'
                                }`}
                              >
                                {AFTER_SALES_STATUS_LABEL[order.afterSalesRequest.status]}
                              </span>
                            </div>
                            <p className="text-[#4A4A44]">
                              <strong>Lý do:</strong> {order.afterSalesRequest.reason}
                            </p>
                            {order.afterSalesRequest.exchangeChoice && (
                              <p className="text-[#4A4A44]">
                                <strong>Muốn đổi sang:</strong>{' '}
                                {order.afterSalesRequest.exchangeChoice}
                              </p>
                            )}
                            {order.afterSalesRequest.refundBankInfo && (
                              <p className="text-[#4A4A44] font-mono-tabular">
                                <strong>Tài khoản hoàn tiền:</strong>{' '}
                                {order.afterSalesRequest.refundBankInfo}
                              </p>
                            )}
                            {order.afterSalesRequest.adminResponse && (
                              <p className="pt-2 border-t border-[#ECECE7] text-[#1B43D6]">
                                <strong>Phản hồi từ xưởng:</strong>{' '}
                                {order.afterSalesRequest.adminResponse}
                              </p>
                            )}
                          </div>
                        ) : (
                          eligibleAfterSalesOrder && (
                            <div className="pt-3 border-t border-[#E5E5DF] space-y-3">
                              {!within30Days ? (
                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6B6B64]">
                                  <span>
                                    Đơn hàng đã quá 30 ngày ({orderAgeDays} ngày kể từ ngày đặt) — Không thể đổi hàng hoặc trả hàng hoàn tiền.
                                  </span>
                                  <button
                                    type="button"
                                    disabled
                                    className="px-3 py-1.5 border border-[#DCDCD6] bg-[#ECECE7] text-[#8A8A82] cursor-not-allowed"
                                  >
                                    Quá hạn đổi/trả (30 ngày)
                                  </button>
                                </div>
                              ) : !isFormOpen ? (
                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                  <span className="text-[#5A5A54]">
                                    Hỗ trợ đổi hàng hoặc trả hàng hoàn tiền trong 30 ngày (Còn{' '}
                                    <strong className="text-[#141413] font-mono-tabular">
                                      {remainingReturnDays} ngày
                                    </strong>
                                    )
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => openAfterSalesForm(order.id)}
                                    className="px-3.5 py-1.5 border border-[#141413] bg-white text-[#141413] font-medium hover:bg-[#141413] hover:text-white transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>Đổi hàng / Trả hàng hoàn tiền</span>
                                  </button>
                                </div>
                              ) : (
                                <form
                                  onSubmit={(e) => void handleAfterSalesSubmit(e, order.id)}
                                  className="p-4 bg-white border border-[#141413] space-y-3.5 text-xs"
                                >
                                  <div className="flex items-center justify-between">
                                    <p className="font-semibold text-[#141413]">
                                      Gửi yêu cầu Đổi hàng / Trả hàng hoàn tiền (#{order.orderCode})
                                    </p>
                                    <button
                                      type="button"
                                      onClick={() => setActiveAfterSalesOrderId(null)}
                                      className="text-[#5A5A54] hover:text-[#141413] cursor-pointer"
                                    >
                                      Đóng
                                    </button>
                                  </div>

                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <button
                                      type="button"
                                      onClick={() => setAfterSalesType('EXCHANGE')}
                                      className={`p-3 border text-left cursor-pointer transition-colors ${
                                        afterSalesType === 'EXCHANGE'
                                          ? 'border-[#141413] bg-[#F4F4F1] font-semibold'
                                          : 'border-[#DCDCD6] bg-white'
                                      }`}
                                    >
                                      <p className="text-[#141413]">Đổi hàng</p>
                                      <p className="mt-0.5 font-normal text-[#5A5A54]">
                                        Đổi sang màu sắc, kích thước hoặc sản phẩm khác
                                      </p>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setAfterSalesType('RETURN_REFUND')}
                                      className={`p-3 border text-left cursor-pointer transition-colors ${
                                        afterSalesType === 'RETURN_REFUND'
                                          ? 'border-[#141413] bg-[#F4F4F1] font-semibold'
                                          : 'border-[#DCDCD6] bg-white'
                                      }`}
                                    >
                                      <p className="text-[#141413]">Trả hàng &amp; Hoàn tiền</p>
                                      <p className="mt-0.5 font-normal text-[#5A5A54]">
                                        Gửi trả sản phẩm về xưởng và nhận tiền hoàn
                                      </p>
                                    </button>
                                  </div>

                                  <div>
                                    <label className="block font-medium text-[#5A5A54] mb-1">
                                      Lý do yêu cầu *
                                    </label>
                                    <textarea
                                      rows={2}
                                      required
                                      maxLength={400}
                                      value={afterSalesReason}
                                      onChange={(e) => setAfterSalesReason(e.target.value)}
                                      placeholder="VD: Sản phẩm bị trầy xước khi vận chuyển, muốn đổi màu men khác, hoặc không còn nhu cầu..."
                                      className="w-full p-2.5 border border-[#DCDCD6] focus:outline-none focus:border-[#141413]"
                                    />
                                  </div>

                                  {afterSalesType === 'EXCHANGE' ? (
                                    <div>
                                      <label className="block font-medium text-[#5A5A54] mb-1">
                                        Sản phẩm / Phiên bản muốn đổi sang *
                                      </label>
                                      <input
                                        type="text"
                                        required
                                        maxLength={180}
                                        value={afterSalesExchangeChoice}
                                        onChange={(e) => setAfterSalesExchangeChoice(e.target.value)}
                                        placeholder="VD: Đổi sang phiên bản men Tro Bếp hoặc mẫu Đèn Nori 01..."
                                        className="w-full h-9 px-3 border border-[#DCDCD6] focus:outline-none focus:border-[#141413]"
                                      />
                                    </div>
                                  ) : (
                                    <div>
                                      <label className="block font-medium text-[#5A5A54] mb-1">
                                        Tài khoản ngân hàng nhận tiền hoàn *
                                      </label>
                                      <input
                                        type="text"
                                        required
                                        maxLength={180}
                                        value={afterSalesRefundBank}
                                        onChange={(e) => setAfterSalesRefundBank(e.target.value)}
                                        placeholder="VD: Vietcombank - 0123456789 - NGUYEN VAN A"
                                        className="w-full h-9 px-3 border border-[#DCDCD6] font-mono-tabular focus:outline-none focus:border-[#141413]"
                                      />
                                    </div>
                                  )}

                                  {afterSalesError && (
                                    <p className="text-red-700">{afterSalesError}</p>
                                  )}

                                  <div className="flex gap-2">
                                    <button
                                      type="submit"
                                      disabled={submittingAfterSales}
                                      className="h-9 px-4 bg-[#1B43D6] text-white font-medium hover:bg-[#141413] cursor-pointer disabled:opacity-50"
                                    >
                                      {submittingAfterSales ? 'Đang gửi...' : 'Gửi yêu cầu tới xưởng'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setActiveAfterSalesOrderId(null)}
                                      className="h-9 px-3 border border-[#DCDCD6] text-[#5A5A54] hover:text-[#141413] cursor-pointer"
                                    >
                                      Hủy bỏ
                                    </button>
                                  </div>
                                </form>
                              )}
                            </div>
                          )
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <EditOrderModal
        open={Boolean(editingOrder)}
        order={editingOrder}
        products={products}
        vouchers={vouchers}
        onClose={() => setEditingOrder(null)}
        onSave={onEditPendingOrder}
      />
    </div>
  );
}
