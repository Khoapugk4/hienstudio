import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Đã xảy ra lỗi không mong muốn.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Storefront ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F4F4F1] text-[#141413] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#DCDCD6] p-8">
            <p className="font-mono-tabular text-xs uppercase tracking-widest text-[#1B43D6]">
              Thông báo hệ thống
            </p>
            <h1 className="mt-2 font-display text-3xl font-semibold">
              Phiên làm việc gặp gián đoạn
            </h1>
            <p className="mt-3 text-sm text-[#5A5A54] leading-relaxed">
              Vui lòng tải lại trang để đồng bộ lại dữ liệu cửa hàng và phiên đăng nhập của bạn.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 px-5 py-2.5 bg-[#141413] text-white text-sm font-medium hover:bg-[#1B43D6] transition-colors"
            >
              Tải lại trang
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
