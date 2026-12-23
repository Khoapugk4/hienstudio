import { ArrowRight, Lock, Mail } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { getHomePathForRole } from '../lib/rbac';

interface LoginPageProps {
  onToast: (msg: string) => void;
}

export function LoginPage({ onToast }: LoginPageProps) {
  const { user, role, loading, login, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath = (location.state as { from?: string } | null)?.from;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && user) {
      if (role === 'customer' && fromPath && !fromPath.startsWith('/admin') && !fromPath.startsWith('/staff')) {
        navigate(fromPath, { replace: true });
      } else {
        navigate(getHomePathForRole(role), { replace: true });
      }
    }
  }, [loading, user, role, fromPath, navigate]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const resolvedRole = await login(email, password);
      onToast('Đăng nhập thành công.');
      if (
        resolvedRole === 'customer' &&
        fromPath &&
        !fromPath.startsWith('/admin') &&
        !fromPath.startsWith('/staff')
      ) {
        navigate(fromPath, { replace: true });
      } else {
        navigate(getHomePathForRole(resolvedRole), { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setGoogleSubmitting(true);
    try {
      const resolvedRole = await loginWithGoogle();
      onToast('Đăng nhập Google thành công.');
      navigate(getHomePathForRole(resolvedRole), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng nhập Google thất bại.');
    } finally {
      setGoogleSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1320px] px-4 sm:px-8 py-10 sm:py-16 flex items-center justify-center">
      <div className="w-full max-w-md bg-white border border-[#DCDCD6] p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5 border-b border-[#E5E5DF] pb-5">
          <p className="text-xs font-mono-tabular tracking-wider text-[#5A5A54] uppercase">
            HIÊN STUDIO · Xác thực
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#141413]">
            Đăng nhập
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
            <label htmlFor="login-email" className="text-xs font-medium text-[#141413]">
              Địa chỉ email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#6B6B64] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="login-email"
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
            <label htmlFor="login-password" className="text-xs font-medium text-[#141413]">
              Mật khẩu
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#6B6B64] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="login-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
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
              <span>Đang đăng nhập...</span>
            ) : (
              <>
                <span>Đăng nhập</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <div className="relative flex items-center justify-center py-1">
          <div className="w-full border-t border-[#E5E5DF]" />
          <span className="bg-white px-3 text-xs text-[#6B6B64] absolute">hoặc</span>
        </div>

        <button
          type="button"
          onClick={() => void handleGoogle()}
          disabled={googleSubmitting}
          className="w-full h-11 border border-[#DCDCD6] bg-white text-[#141413] text-sm font-medium hover:border-[#141413] disabled:opacity-60 transition-colors cursor-pointer"
        >
          {googleSubmitting ? 'Đang kết nối Google...' : 'Tiếp tục với Google'}
        </button>

        <p className="text-center text-xs text-[#5A5A54] pt-2">
          Chưa có tài khoản khách hàng?{' '}
          <Link to="/register" className="font-medium text-[#1B43D6] hover:underline">
            Đăng ký tài khoản mới
          </Link>
        </p>
      </div>
    </div>
  );
}
