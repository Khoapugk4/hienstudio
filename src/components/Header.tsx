import { Menu, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import type { UserRole } from '../types/store';
import { NotificationBell } from './NotificationBell';

interface HeaderProps {
  brandName?: string;
  cartCount: number;
  isSignedIn: boolean;
  role: UserRole;
  isLocked: boolean;
  onOpenCart: () => void;
  onSignOut: () => void;
}

interface NavItem {
  label: string;
  to: string;
}

export function Header({
  brandName,
  cartCount,
  isSignedIn,
  role,
  isLocked,
  onOpenCart,
  onSignOut,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  const navItems: NavItem[] = !isSignedIn
    ? [
        { label: 'Khám phá', to: '/explore' },
        { label: 'Chế tác', to: '/bespoke' },
        { label: 'Đăng nhập', to: '/login' },
        { label: 'Đăng ký', to: '/register' },
      ]
    : isLocked
      ? [{ label: 'Khám phá', to: '/explore' }]
      : role === 'admin'
        ? [
            { label: 'Tổng quan', to: '/admin/dashboard' },
            { label: 'Quản lý người dùng', to: '/admin/users' },
            { label: 'Kho hàng', to: '/admin/items' },
            { label: 'Đơn hàng', to: '/admin/orders' },
            { label: 'Báo giá', to: '/admin/quotes' },
          ]
        : role === 'user'
          ? [
              { label: 'Bàn làm việc', to: '/staff/dashboard' },
              { label: 'Quản lý nội dung', to: '/staff/items' },
              { label: 'Xử lý đơn hàng', to: '/staff/orders' },
              { label: 'Báo giá', to: '/staff/quotes' },
              { label: 'Hồ sơ cá nhân', to: '/profile' },
            ]
          : [
              { label: 'Khám phá', to: '/explore' },
              { label: 'Chế tác', to: '/bespoke' },
              { label: 'Đơn hàng của tôi', to: '/my-orders' },
              { label: 'Hồ sơ cá nhân', to: '/profile' },
            ];

  const isActive = (to: string) =>
    location.pathname === to || (to !== '/' && location.pathname.startsWith(to));

  const showCartButton = !isSignedIn || role === 'customer';

  return (
    <header className="sticky top-0 z-40 bg-[#F4F4F1]/95 backdrop-blur-sm border-b border-[#DCDCD6]">
      <div className="mx-auto max-w-[1320px] px-3 sm:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-6">
        {/* Zone 1: Brand Wordmark */}
        <Link
          to="/"
          onClick={() => setMobileMenuOpen(false)}
          className="font-display text-lg sm:text-2xl font-semibold tracking-tight text-[#141413] whitespace-nowrap min-w-0 max-w-[140px] min-[400px]:max-w-[190px] sm:max-w-[260px] lg:max-w-[280px] truncate focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1B43D6]"
        >
          {brandName?.trim() || 'HIÊN STUDIO'}
        </Link>

        {/* Zone 2: Dynamic Role-Aware Single-Line Nav Links */}
        <nav
          aria-label="Điều hướng chính"
          className="hidden lg:flex items-center gap-5 xl:gap-6 text-sm font-medium text-[#4A4A44]"
        >
          {navItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={`hover:text-[#141413] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 py-1 ${
                isActive(item.to) ? 'text-[#1B43D6] underline' : ''
              }`}
            >
              {item.label}
            </Link>
          ))}
          {isSignedIn && (
            <button
              type="button"
              onClick={() => {
                onSignOut();
                navigate('/');
              }}
              className="hover:text-[#DC2626] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 py-1 cursor-pointer"
            >
              Đăng xuất
            </button>
          )}
        </nav>

        {/* Zone 3: Notification Bell + Primary Action + Mobile/Tablet Menu Trigger */}
        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          {isSignedIn && !isLocked && <NotificationBell />}
          {showCartButton ? (
            <button
              type="button"
              onClick={onOpenCart}
              className="min-h-[40px] px-2.5 sm:px-4 py-2 bg-[#141413] text-white text-xs sm:text-sm font-medium hover:bg-[#1B43D6] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B43D6]"
            >
              <span className="sm:hidden">Giỏ ({cartCount})</span>
              <span className="hidden sm:inline">Giỏ hàng ({cartCount})</span>
            </button>
          ) : (
            <Link
              to="/explore"
              className="hidden sm:inline-flex min-h-[40px] px-4 py-2 border border-[#DCDCD6] bg-white text-[#141413] text-xs sm:text-sm font-medium hover:border-[#141413] transition-colors whitespace-nowrap shrink-0 items-center"
            >
              Xem cửa hàng
            </Link>
          )}
          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center border border-[#DCDCD6] text-[#141413] cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile & Tablet Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-[#DCDCD6] bg-[#F4F4F1] px-4 py-4 flex flex-col gap-2 text-sm font-medium">
          {navItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMobileMenuOpen(false)}
              className={`py-2.5 border-b border-[#E5E5DF] ${
                isActive(item.to) ? 'text-[#1B43D6] font-semibold' : 'text-[#141413]'
              }`}
            >
              {item.label}
            </Link>
          ))}
          {!showCartButton && (
            <Link
              to="/explore"
              onClick={() => setMobileMenuOpen(false)}
              className="py-2.5 border-b border-[#E5E5DF] text-[#141413]"
            >
              Xem cửa hàng
            </Link>
          )}
          {isSignedIn && (
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onSignOut();
                navigate('/');
              }}
              className="text-left py-2.5 text-[#DC2626] cursor-pointer"
            >
              Đăng xuất
            </button>
          )}
        </div>
      )}
    </header>
  );
}
