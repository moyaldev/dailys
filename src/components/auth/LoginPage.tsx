import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  HelpCircle,
  History,
  Lock,
  MessageCircle,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { LifeSyncLogo } from '../ui/LifeSyncLogo';
import { DropdownSelect } from '../ui/DropdownSelect';
import {
  getLoginHistory,
  normalizeRegistrationId,
  removeLoginHistoryEntry,
} from '../../lib/authService';
import { LoginHistoryItem } from '../../types/auth';
import {
  AppLanguage,
  CS_WHATSAPP_NUMBER,
  CS_WHATSAPP_URL,
  getStoredUiLanguage,
  saveUiLanguagePreference,
} from '../../utils/i18n';

type AuthTab = 'signin' | 'activate';

export const LoginPage: React.FC = () => {
  const { signInCustomer, activateCustomer, authNotice, clearAuthNotice } = useAuth();
  const [tab, setTab] = useState<AuthTab>('signin');
  const [lang, setLang] = useState<AppLanguage>(() => getStoredUiLanguage());

  const [regId, setRegId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [forgotOpen, setForgotOpen] = useState(false);
  const [history, setHistory] = useState<LoginHistoryItem[]>(() => getLoginHistory());

  const isEn = lang === 'en';

  const handleToggleLanguage = (nextLang: AppLanguage) => {
    setLang(nextLang);
    saveUiLanguagePreference(nextLang);
    document.documentElement.lang = nextLang;
  };

  const switchTab = (next: AuthTab) => {
    setTab(next);
    setErrorMsg('');
    setForgotOpen(false);
    clearAuthNotice();
  };

  const handleSelectHistory = (item: LoginHistoryItem) => {
    setTab('signin');
    setRegId(item.registrationId);
    setErrorMsg('');
  };

  const handleRemoveHistory = (e: React.MouseEvent, targetId: string) => {
    e.stopPropagation();
    setHistory(removeLoginHistoryEntry(targetId));
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    clearAuthNotice();
    setLoading(true);
    try {
      await signInCustomer({
        rawRegId: regId,
        password,
        rememberMe,
      });
    } catch (err) {
      const eObj = err as Error;
      setErrorMsg(
        eObj.message ||
          (isEn
            ? 'Sign in failed. Check your Registration ID and password.'
            : 'Gagal masuk. Periksa ID Registrasi dan password Anda.')
      );
    } finally {
      setLoading(false);
    }
  };

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    clearAuthNotice();

    if (password.length < 8 || password.length > 128) {
      setErrorMsg(
        isEn
          ? 'Password must be 8 to 128 characters.'
          : 'Password harus terdiri dari 8 hingga 128 karakter.'
      );
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg(
        isEn ? 'Password confirmation does not match.' : 'Konfirmasi password tidak cocok.'
      );
      return;
    }

    setLoading(true);
    try {
      await activateCustomer({
        rawRegId: regId,
        password,
        rememberMe,
      });
    } catch (err) {
      const eObj = err as Error;
      setErrorMsg(
        eObj.message ||
          (isEn ? 'Failed to activate Registration ID.' : 'Gagal mengaktifkan ID Registrasi.')
      );
    } finally {
      setLoading(false);
    }
  };

  const activeBanner = errorMsg || authNotice;

  return (
    <div
      className="relative min-h-screen flex flex-col items-center justify-center px-5 py-10 sm:p-8 bg-[#F4F8F5] dark:bg-[#0E1412]"
      style={{
        backgroundImage:
          'radial-gradient(circle at 14% 12%, rgba(251, 191, 36, 0.14), transparent 38%), radial-gradient(circle at 86% 14%, rgba(56, 189, 248, 0.14), transparent 40%), radial-gradient(circle at 50% 90%, rgba(27, 122, 86, 0.10), transparent 44%)',
      }}
    >
      {/* Top-right compact language dropdown */}
      <div className="absolute top-4 right-4 sm:top-6 sm:right-6 flex items-center">
        <DropdownSelect
          value={lang}
          onChange={(val) => handleToggleLanguage(val as AppLanguage)}
          ariaLabel={isEn ? 'Language' : 'Bahasa'}
          align="right"
          leadingIcon={<Globe className="w-3.5 h-3.5 text-[#62756C] dark:text-[#84998F]" />}
          className="px-3 py-1.5 text-xs font-semibold rounded-full shadow-xs"
          options={[
            { value: 'id', label: 'Bahasa Indonesia' },
            { value: 'en', label: 'English' },
          ]}
        />
      </div>

      {/* Main Centered Clean Card */}
      <div className="w-full max-w-[440px] space-y-6">
        <div className="flex flex-col items-center text-center gap-2.5">
          <LifeSyncLogo markClassName="w-11 h-11" textClassName="text-xl" tone="badge" />
          <p className="text-xs sm:text-sm text-[#586B62] dark:text-[#98ABA2]">
            {isEn
              ? 'Private workspace for your daily clarity.'
              : 'Ruang pribadi yang tenang untuk hari Anda.'}
          </p>
        </div>

        <div className="paper-card p-6 sm:p-8 space-y-6 shadow-[0_20px_50px_-24px_rgba(19,64,48,0.18)]">
          {/* Strictly 2 Mode Tabs: Masuk & Buat Password */}
          <div className="paper-rule-box grid grid-cols-2 p-1 gap-1">
            <button
              type="button"
              onClick={() => switchTab('signin')}
              className={`py-2 px-3 rounded-full text-xs font-semibold cursor-pointer transition-all active:scale-95 ${
                tab === 'signin'
                  ? 'tab-pill-active'
                  : 'text-[#707872] dark:text-[#8B958F] hover:text-[#161A18] dark:hover:text-[#EEF1EF]'
              }`}
            >
              {isEn ? 'Sign In' : 'Masuk'}
            </button>
            <button
              type="button"
              onClick={() => switchTab('activate')}
              className={`py-2 px-3 rounded-full text-xs font-semibold cursor-pointer transition-all active:scale-95 ${
                tab === 'activate'
                  ? 'tab-pill-active'
                  : 'text-[#707872] dark:text-[#8B958F] hover:text-[#161A18] dark:hover:text-[#EEF1EF]'
              }`}
            >
              {isEn ? 'Create Password' : 'Buat Password'}
            </button>
          </div>

          {activeBanner && (
            <div className="rounded-2xl border border-[#E7C0C5] dark:border-[#52272D] bg-[#FBF1F2] dark:bg-[#2B171A] px-3.5 py-2.5 text-xs text-[#992A34] dark:text-[#F0A3AA] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="leading-relaxed">{activeBanner}</p>
            </div>
          )}

          {tab === 'signin' && (
            <form onSubmit={handleSignIn} className="space-y-5">
              {history.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#707872] dark:text-[#8B958F]">
                    <History className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Recent on this device' : 'Terakhir di perangkat ini'}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {history.map((item) => (
                      <div
                        key={item.registrationId}
                        onClick={() => handleSelectHistory(item)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleSelectHistory(item);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full border border-[#DDE2DC] dark:border-[#29312D] bg-[#F5F7F5] dark:bg-[#1C211F] hover:border-[#276749] dark:hover:border-[#6EC29B] text-[11px] cursor-pointer transition-colors"
                      >
                        <span className="font-mono font-semibold text-[#161A18] dark:text-[#EEF1EF]">
                          {item.registrationId}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => handleRemoveHistory(e, item.registrationId)}
                          className="p-0.5 rounded-full text-[#707872] hover:text-[#B53742] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                          aria-label={isEn ? `Remove ${item.registrationId}` : `Hapus ${item.registrationId}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#4B534E] dark:text-[#BFC7C2] mb-1.5">
                  {isEn ? 'Registration ID' : 'ID Registrasi'}
                </label>
                <input
                  type="text"
                  required
                  value={regId}
                  onChange={(e) => setRegId(e.target.value.toUpperCase())}
                  onBlur={() => {
                    if (regId.trim()) setRegId(normalizeRegistrationId(regId));
                  }}
                  placeholder="LS-XXXX-XXXX-XXXX"
                  className="editorial-input w-full px-4 py-3 text-sm font-mono uppercase tracking-wide"
                  autoComplete="username"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-[#4B534E] dark:text-[#BFC7C2]">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setForgotOpen((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] dark:text-[#7FB0E3] hover:underline cursor-pointer"
                  >
                    <HelpCircle className="w-3 h-3" />
                    <span>{isEn ? 'Forgot password?' : 'Lupa password?'}</span>
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    maxLength={128}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={isEn ? 'Minimum 8 characters' : 'Minimal 8 karakter'}
                    className="editorial-input w-full pl-4 pr-10 py-3 text-sm"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#707872] hover:text-[#161A18] dark:hover:text-[#EEF1EF] cursor-pointer"
                    aria-label={
                      showPassword
                        ? isEn
                          ? 'Hide password'
                          : 'Sembunyikan password'
                        : isEn
                        ? 'Show password'
                        : 'Tampilkan password'
                    }
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {forgotOpen && (
                <div className="rounded-2xl border border-[#C6D9ED] dark:border-[#2C4563] bg-[#F2F7FC] dark:bg-[#16212E] p-3.5 text-xs text-[#2B4E77] dark:text-[#BBD5F2] space-y-2">
                  <p className="leading-relaxed">
                    {isEn
                      ? 'Contact Customer Service with your Registration ID to request a password reset. All your saved data remains safe.'
                      : 'Hubungi Customer Service (CS) dengan menyertakan ID Registrasi Anda untuk reset password. Seluruh data Anda tetap aman.'}
                  </p>
                  <a
                    href={CS_WHATSAPP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-semibold text-[#1B7A56] dark:text-[#6EC29B] hover:underline"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp CS ({CS_WHATSAPP_NUMBER})</span>
                  </a>
                </div>
              )}

              <label className="inline-flex items-center gap-2 text-xs text-[#4B534E] dark:text-[#BFC7C2] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#276749]"
                />
                <span>{isEn ? 'Remember me on this device' : 'Ingat saya di perangkat ini'}</span>
              </label>

              <button
                type="submit"
                disabled={loading}
                className="editorial-btn editorial-primary w-full py-2.5 text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                <Lock className="w-4 h-4" />
                <span>
                  {loading
                    ? isEn
                      ? 'Signing in...'
                      : 'Memproses...'
                    : isEn
                    ? 'Sign In'
                    : 'Masuk'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {tab === 'activate' && (
            <form onSubmit={handleActivate} className="space-y-5">
              <p className="text-xs text-[#62756C] dark:text-[#84998F] leading-relaxed">
                {isEn
                  ? 'Enter your Registration ID to set a new password (for first-time activation or after a reset).'
                  : 'Masukkan ID Registrasi Anda untuk membuat password pribadi (aktivasi awal maupun setelah reset).'}
              </p>

              <div>
                <label className="block text-xs font-semibold text-[#4B534E] dark:text-[#BFC7C2] mb-1.5">
                  {isEn ? 'Registration ID' : 'ID Registrasi'}
                </label>
                <input
                  type="text"
                  required
                  value={regId}
                  onChange={(e) => setRegId(e.target.value.toUpperCase())}
                  onBlur={() => {
                    if (regId.trim()) setRegId(normalizeRegistrationId(regId));
                  }}
                  placeholder="LS-XXXX-XXXX-XXXX"
                  className="editorial-input w-full px-4 py-3 text-sm font-mono uppercase tracking-wide"
                  autoComplete="username"
                />
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[#4B534E] dark:text-[#BFC7C2] mb-1.5">
                    {isEn ? 'New Password' : 'Password Baru'}
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      maxLength={128}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={isEn ? 'Minimum 8 characters' : 'Minimal 8 karakter'}
                      className="editorial-input w-full pl-4 pr-10 py-3 text-sm"
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#707872] hover:text-[#161A18] dark:hover:text-[#EEF1EF] cursor-pointer"
                      aria-label={
                        showPassword
                          ? isEn
                            ? 'Hide password'
                            : 'Sembunyikan password'
                          : isEn
                          ? 'Show password'
                          : 'Tampilkan password'
                      }
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#4B534E] dark:text-[#BFC7C2] mb-1.5">
                    {isEn ? 'Confirm Password' : 'Ulangi Password'}
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    maxLength={128}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={isEn ? 'Retype your password' : 'Ketik ulang password'}
                    className="editorial-input w-full px-4 py-3 text-sm"
                    autoComplete="new-password"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-[#4B534E] dark:text-[#BFC7C2] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#276749]"
                />
                <span>{isEn ? 'Remember me on this device' : 'Ingat saya di perangkat ini'}</span>
              </label>

              <button
                type="submit"
                disabled={loading}
                className="editorial-btn editorial-primary w-full py-2.5 text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {loading
                    ? isEn
                      ? 'Activating...'
                      : 'Mengaktifkan...'
                    : isEn
                    ? 'Save Password & Sign In'
                    : 'Simpan Password & Masuk'}
                </span>
              </button>
            </form>
          )}
        </div>

        <p className="text-center text-[11px] text-[#707872] dark:text-[#8B958F]">
          {isEn
            ? 'LifeSync Pro · Private & Isolated Access'
            : 'LifeSync Pro · Akses Privat & Terlindungi'}
        </p>
      </div>

      {/* Bottom-Right Floating Customer Service Button */}
      <a
        href={CS_WHATSAPP_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 inline-flex items-center gap-2.5 pl-3.5 pr-4 py-2.5 rounded-full bg-[#15342B] hover:bg-[#1B4A3C] text-white border border-[#28594D] shadow-[0_12px_28px_-8px_rgba(14,42,35,0.45)] transition-all duration-150 hover:scale-[1.03] active:scale-95"
        aria-label={isEn ? 'Contact WhatsApp Customer Service' : 'Hubungi Customer Service WhatsApp'}
      >
        <span className="w-7 h-7 rounded-full bg-[#239468] flex items-center justify-center shrink-0">
          <MessageCircle className="w-4 h-4 text-white" />
        </span>
        <span className="text-left leading-tight">
          <span className="block text-[11px] font-bold">
            {isEn ? 'Customer Service' : 'Layanan CS'}
          </span>
          <span className="block text-[10px] font-mono text-[#A8D8BE]">{CS_WHATSAPP_NUMBER}</span>
        </span>
      </a>
    </div>
  );
};
