import { ArrowLeft, ShieldX } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { getHomePathForRole, ROLE_LABELS } from '../lib/rbac';

export function ForbiddenPage() {
  const { user, role } = useAuth();

  return (
    <div className="mx-auto max-w-[1320px] px-4 sm:px-8 py-12 sm:py-24 flex items-center justify-center">
      <div className="w-full max-w-lg bg-white border border-[#DCDCD6] p-6 sm:p-10 text-center space-y-6">
        <div className="w-14 h-14 mx-auto flex items-center justify-center border border-[#DC2626] text-[#DC2626]">
          <ShieldX className="w-6 h-6" />
        </div>
        <div className="space-y-2">
          <p className="font-mono-tabular text-xs font-semibold tracking-wider text-[#DC2626]">
            LỖI 403 · TỪ CHỐI TRUY CẬP
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#141413]">
            Bạn không có quyền truy cập trang này
          </h1>
          <p className="text-sm text-[#4A4A44] leading-relaxed">
            {user ? (
              <>
                Tài khoản hiện tại (<span className="font-medium text-[#141413]">{ROLE_LABELS[role]}</span>)
                không đủ thẩm quyền để mở khu vực được yêu cầu. Nếu bạn cho rằng đây là nhầm lẫn,
                vui lòng liên hệ quản trị viên.
              </>
            ) : (
              'Khu vực này yêu cầu quyền hạn nội bộ hoặc quản trị viên.'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            to="/"
            className="min-h-[44px] px-6 bg-[#141413] text-white text-sm font-medium hover:bg-[#1B43D6] transition-colors inline-flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay về Trang chủ</span>
          </Link>
          {user && role !== 'customer' && (
            <Link
              to={getHomePathForRole(role)}
              className="min-h-[44px] px-5 border border-[#DCDCD6] bg-white text-[#141413] text-sm font-medium hover:border-[#141413] transition-colors inline-flex items-center"
            >
              Về không gian làm việc
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
