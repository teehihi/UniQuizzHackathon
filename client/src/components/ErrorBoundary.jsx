import React from 'react';
import { isLazyChunkError, recoverLazyChunk } from '../utils/recoverLazyChunk';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, checkingUpdate: false };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
    if (isLazyChunkError(error)) {
      this.setState({ checkingUpdate: true });
      recoverLazyChunk(error).then(reloading => {
        if (!reloading) this.setState({ checkingUpdate: false });
      });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#fff7f0] dark:bg-gray-900 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-8 max-w-md">
            <div className="text-center">
              <div className="text-6xl mb-4">⚠️</div>
              <h1 className="text-2xl font-bold text-gray-800 dark:text-gray-100 mb-2">
                {this.state.checkingUpdate ? "Đang cập nhật…" : "Không thể mở trang"}
              </h1>
              <p className="text-gray-600 dark:text-gray-400 mb-4">
                {this.state.checkingUpdate ? 'Đang kiểm tra phiên bản mới của UniQuizz…' : isLazyChunkError(this.state.error) ? 'Không tải được trang. Hãy kiểm tra kết nối và tải lại để dùng phiên bản mới nhất.' : 'Đã xảy ra lỗi không mong muốn. Vui lòng thử tải lại trang.'}
              </p>
              <button
                onClick={() => window.location.reload()}
                className="px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition"
              >
                Tải lại trang
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
