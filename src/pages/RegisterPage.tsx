import { ArrowRight, Lock, Mail, User as UserIcon } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

interface RegisterPageProps {
  onToast: (msg: string) => void;
}

export function RegisterPage({ onToast }: RegisterPageProps) {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (fullName.trim().length < 2) {
      setError('Vui lòng nhập họ tên đầy đủ (tối thiểu 2 ký tự).');
      return;
    }
    if (password.length < 6) {
      setError('Mật khẩu cần tối thiểu 6 ký tự.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }

    setSubmitting(true);
    try {
      await register({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
      });
      onToast('Tạo tài khoản thành công! Chào mừng bạn đến với HIÊN STUDIO.');
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đăng ký tài khoản.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1320px] px-4 sm:px-8 py-10 sm:py-16 flex items-center justify-center">
      <div className="w-full max-w-md bg-white border border-[#DCDCD6] p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5 border-b border-[#E5E5DF] pb-5">
          <p className="text-xs font-mono-tabular tracking-wider text-[#5A5A54] uppercase">
            HIÊN STUDIO · Khách hàng mới
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#141413]">
            Đăng ký tài khoản
          </h1>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3.5 border border-[#DC2626] bg-[#FEF2F2] text-xs text-[#991B1B] leading-relaxed"
          >
            {error}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="reg-fullname" className="text-xs font-medium text-[#141413]">
              Họ và tên
            </label>
            <div className="relative">
              <UserIcon className="w-4 h-4 text-[#6B6B64] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="reg-fullname"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full h-11 pl-10 pr-3.5 bg-[#F4F4F1]/50 border border-[#DCDCD6] text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="reg-email" className="text-xs font-medium text-[#141413]">
              Địa chỉ email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#6B6B64] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="reg-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-11 pl-10 pr-3.5 bg-[#F4F4F1]/50 border border-[#DCDCD6] text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="reg-password" className="text-xs font-medium text-[#141413]">
              Mật khẩu
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#6B6B64] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="reg-password"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full h-11 pl-10 pr-3.5 bg-[#F4F4F1]/50 border border-[#DCDCD6] text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="reg-confirm" className="text-xs font-medium text-[#141413]">
              Xác nhận mật khẩu
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#6B6B64] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="reg-confirm"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full h-11 pl-10 pr-3.5 bg-[#F4F4F1]/50 border border-[#DCDCD6] text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 bg-[#141413] text-white text-sm font-medium hover:bg-[#1B43D6] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {submitting ? (
              <span>Đang tạo tài khoản...</span>
            ) : (
              <>
                <span>Tạo tài khoản</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <p className="text-center text-xs text-[#5A5A54] pt-2">
          Đã có tài khoản?{' '}
          <Link to="/login" className="font-medium text-[#1B43D6] hover:underline">
            Đăng nhập ngay
          </Link>
        </p>
      </div>
    </div>
  );
}
