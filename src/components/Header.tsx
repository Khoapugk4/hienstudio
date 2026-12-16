import { Menu, X } from 'lucide-react';
import { useState } from 'react';

interface HeaderProps {
  cartCount: number;
  compareCount: number;
  isSignedIn: boolean;
  isAdmin: boolean;
  isAdminView: boolean;
  onNavigateSection: (sectionId: string) => void;
  onOpenCompare: () => void;
  onOpenAdmin: () => void;
  onOpenAccount: (tab?: 'profile' | 'wishlist' | 'orders') => void;
  onOpenCart: () => void;
}

export function Header({
  cartCount,
  compareCount,
  isSignedIn,
  isAdmin,
  isAdminView,
  onNavigateSection,
  onOpenCompare,
  onOpenAdmin,
  onOpenAccount,
  onOpenCart,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 bg-[#F4F4F1]/95 backdrop-blur-sm border-b border-[#DCDCD6]">
      <div className="mx-auto max-w-[1320px] px-4 sm:px-8 h-14 sm:h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Wordmark (Single Text Element) */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            if (isAdminView) {
              onNavigateSection('catalog');
            } else {
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }}
          className="font-display text-2xl font-semibold tracking-tight text-[#141413] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1B43D6]"
        >
          HIÊN STUDIO
        </a>

        {/* Zone 2: 5 Clean Single-Line Nav Links */}
        <nav
          aria-label="Điều hướng chính"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-[#4A4A44]"
        >
          <a
            href="#catalog"
            onClick={(e) => {
              e.preventDefault();
              onNavigateSection('catalog');
            }}
            className="hover:text-[#141413] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 py-1"
          >
            Bộ sưu tập
          </a>
          <button
            type="button"
            onClick={onOpenCompare}
            className="hover:text-[#141413] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 py-1 cursor-pointer"
          >
            So sánh ({compareCount})
          </button>
          <button
            type="button"
            onClick={() => onOpenAccount('orders')}
            className="hover:text-[#141413] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 py-1 cursor-pointer"
          >
            Đơn hàng
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className={`hover:text-[#141413] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 py-1 cursor-pointer ${
                isAdminView ? 'text-[#1B43D6] underline' : ''
              }`}
            >
              Trang Admin
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenAccount('profile')}
            className="hover:text-[#141413] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 py-1 cursor-pointer"
          >
            {isSignedIn ? 'Tài khoản' : 'Đăng nhập'}
          </button>
        </nav>

        {/* Zone 3: 1 Primary Action + Mobile Menu Trigger */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenCart}
            className="min-h-[40px] px-4 py-2 bg-[#141413] text-white text-xs sm:text-sm font-medium hover:bg-[#1B43D6] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B43D6]"
          >
            Giỏ hàng ({cartCount})
          </button>
          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở menu'}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden min-h-[40px] min-w-[40px] flex items-center justify-center border border-[#DCDCD6] text-[#141413] cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[#DCDCD6] bg-[#F4F4F1] px-4 py-4 flex flex-col gap-3 text-sm font-medium">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onNavigateSection('catalog');
            }}
            className="text-left py-2 border-b border-[#E5E5DF]"
          >
            Bộ sưu tập
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onOpenCompare();
            }}
            className="text-left py-2 border-b border-[#E5E5DF]"
          >
            So sánh sản phẩm ({compareCount})
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onOpenAccount('orders');
            }}
            className="text-left py-2 border-b border-[#E5E5DF]"
          >
            Đơn hàng &amp; Theo dõi
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenAdmin();
              }}
              className="text-left py-2 border-b border-[#E5E5DF] text-[#1B43D6]"
            >
              Trang Admin
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onOpenAccount('profile');
            }}
            className="text-left py-2"
          >
            {isSignedIn ? 'Tài khoản & Yêu thích' : 'Đăng nhập / Tạo tài khoản'}
          </button>
        </div>
      )}
    </header>
  );
}
