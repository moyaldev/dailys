import React from 'react';
import { LifeSyncLogo } from './LifeSyncLogo';
import { getStoredUiLanguage } from '../../utils/i18n';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const raw = error instanceof Error ? error.message : String(error);
    const isEn = getStoredUiLanguage() === 'en';
    let friendly = isEn
      ? 'Something went wrong while loading or syncing your data.'
      : 'Terjadi gangguan saat memuat atau menyinkronkan data.';
    if (raw.includes('Missing or insufficient permissions') || raw.includes('permission-denied')) {
      friendly = isEn
        ? 'Your session access was denied or account permissions changed. Please reload or sign in again.'
        : 'Akses sesi ditolak atau izin akun Anda telah berubah. Silakan muat ulang atau masuk kembali.';
    } else if (raw.includes('Quota exceeded')) {
      friendly = isEn
        ? 'Temporary usage limit reached. Please try again later.'
        : 'Batas pemakaian sementara tercapai. Silakan coba kembali nanti.';
    }
    return { hasError: true, message: friendly };
  }

  render() {
    if (this.state.hasError) {
      const isEn = getStoredUiLanguage() === 'en';
      return (
        <div className="min-h-screen flex items-center justify-center p-4 bg-[#F5F6F4] dark:bg-[#101312]">
          <div className="paper-card max-w-md w-full p-6 space-y-4 text-center">
            <div className="flex justify-center">
              <LifeSyncLogo markClassName="w-10 h-10" textClassName="text-lg" tone="badge" />
            </div>
            <h2 className="font-display text-lg font-bold text-[#161A18] dark:text-[#EEF1EF]">
              {isEn ? 'Session Needs Refresh' : 'Sesi Perlu Dimuat Ulang'}
            </h2>
            <p className="text-sm text-[#4B534E] dark:text-[#BFC7C2] leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="editorial-btn editorial-primary px-5 py-2.5 text-sm font-semibold cursor-pointer mx-auto"
            >
              {isEn ? 'Reload Page' : 'Muat Ulang Halaman'}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
