import { Lock, LogOut } from 'lucide-react';
import type { ReactNode } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import type { UserRole } from '../types/store';

interface ProtectedRouteProps {
  allowedRoles: UserRole[];
  children: ReactNode;
}

export function ProtectedRoute({ allowedRoles, children }: ProtectedRouteProps) {
  const { user, role, isLocked, loading, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4 px-4">
        <div
          className="w-8 h-8 border-2 border-[#DCDCD6] border-t-[#1B43D6] rounded-full animate-spin"
          aria-hidden="true"
        />
        <p className="text-xs font-mono-tabular text-[#5A5A54]">
          Đang xác thực quyền truy cập...
        </p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (isLocked) {
    return (
      <div className="min-h-[65vh] flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md bg-white border border-[#DCDCD6] p-8 text-center space-y-5">
          <div className="w-12 h-12 mx-auto flex items-center justify-center border border-[#DC2626] text-[#DC2626]">
            <Lock className="w-5 h-5" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-3xl font-semibold text-[#141413]">
              Tài khoản đã bị khóa
            </h1>
            <p className="text-sm text-[#4A4A44] leading-relaxed">
              Tài khoản <span className="font-medium text-[#141413]">{user.email}</span> hiện
              đang bị tạm khóa bởi quản trị viên. Vui lòng liên hệ xưởng HIÊN STUDIO để được hỗ
              trợ mở khóa.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              void logout().then(() => navigate('/login', { replace: true }));
            }}
            className="w-full h-11 bg-[#141413] text-white text-sm font-medium hover:bg-[#DC2626] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </div>
    );
  }

  if (!allowedRoles.includes(role)) {
    return <Navigate to="/403" replace />;
  }

  return <>{children}</>;
}
