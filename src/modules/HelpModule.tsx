import React, { useState } from 'react';
import {
  ChevronDown,
  FileSpreadsheet,
  HelpCircle,
  KeyRound,
  MessageCircle,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useLifeSync } from '../context/LifeSyncContext';
import { CS_WHATSAPP_NUMBER, CS_WHATSAPP_URL } from '../utils/i18n';

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export const HelpModule: React.FC = () => {
  const { resolvedLanguage, setActiveModule } = useLifeSync();
  const isEn = resolvedLanguage === 'en';
  const [openId, setOpenId] = useState<string>('faq-reset');

  const faqs: FaqItem[] = isEn
    ? [
        {
          id: 'faq-reset',
          question: 'What should I do if I forget my password?',
          answer:
            'Contact Customer Service via WhatsApp (+62 819-9752-5144) and share your Registration ID. Once reset, open the "Create Password" tab, enter your Registration ID, and set a new password—or even reuse your previous password. All of your saved tasks, notes, schedules, and financial records stay 100% intact.',
        },
        {
          id: 'faq-activate',
          question: 'How do I activate a new Registration ID?',
          answer:
            'On the sign-in screen, select the "Create Password" tab, type your official Registration ID (e.g. LS-XXXX-XXXX-XXXX), create a password of at least 8 characters, and click Save Password & Sign In.',
        },
        {
          id: 'faq-export',
          question: 'What is the difference between .xlsx and .json exports in Settings?',
          answer:
            '.xlsx (Excel) creates a multi-sheet spreadsheet ideal for reading, printing, or analyzing reports in Excel/Google Sheets, and cannot be imported back. .json is a complete structured backup file that can be restored anytime using "Import JSON" in Settings.',
        },
        {
          id: 'faq-privacy',
          question: 'Is my personal data safe and private?',
          answer:
            'Yes. Each Registration ID has an isolated private workspace with strict access controls. No other user can view or access your tasks, journals, habits, or financial records, and local session caches are automatically cleared when you sign out.',
        },
        {
          id: 'faq-undo',
          question: 'Can I recover accidentally deleted items?',
          answer:
            'Yes. Whenever you delete an item, an instant Undo notification appears at the bottom-right corner. You can also restore or permanently clear deleted items anytime from the Trash menu.',
        },
        {
          id: 'faq-language',
          question: 'How do I switch between Bahasa Indonesia and English?',
          answer:
            'Go to Settings, choose Bahasa Indonesia or English under Language, and click Save (or toggle directly on the sign-in screen).',
        },
      ]
    : [
        {
          id: 'faq-reset',
          question: 'Bagaimana jika saya lupa password akun LifeSync?',
          answer:
            'Hubungi Layanan Pelanggan (CS) melalui WhatsApp (+62 819-9752-5144) sambil menyertakan ID Registrasi Anda. Setelah direset oleh Admin, buka tab "Buat Password", masukkan ID Registrasi Anda, lalu buat password baru—atau gunakan kembali password yang sama. Seluruh data tugas, jadwal, catatan, dan keuangan Anda tetap aman 100%.',
        },
        {
          id: 'faq-activate',
          question: 'Bagaimana cara mengaktifkan ID Registrasi baru?',
          answer:
            'Pada halaman awal masuk, pilih tab "Buat Password", masukkan ID Registrasi resmi Anda (misalnya LS-XXXX-XXXX-XXXX), buat password minimal 8 karakter, lalu tekan "Simpan Password & Masuk".',
        },
        {
          id: 'faq-export',
          question: 'Apa perbedaan ekspor file .xlsx dan .json di menu Pengaturan?',
          answer:
            'File .xlsx (Excel) dirancang untuk laporan, mencetak, dan mengolah data secara rapi di Microsoft Excel atau Google Sheets (bersifat satu arah, tidak dapat diimpor kembali). File .json adalah cadangan penuh seluruh data LifeSync yang dapat diimpor kembali kapan saja lewat tombol "Impor JSON" untuk memulihkan atau memindahkan data.',
        },
        {
          id: 'faq-privacy',
          question: 'Apakah data pribadi dan keuangan saya aman?',
          answer:
            'Ya. Setiap ID Registrasi memiliki ruang kerja privat yang terisolasi dengan perlindungan akses ketat. Pengguna lain tidak dapat melihat data Anda, dan salinan cache di browser otomatis dibersihkan setiap kali Anda keluar akun.',
        },
        {
          id: 'faq-undo',
          question: 'Apakah item yang tidak sengaja terhapus bisa dikembalikan?',
          answer:
            'Bisa. Saat Anda menghapus item apa pun, notifikasi dengan tombol Undo akan muncul langsung di kanan bawah. Anda juga selalu dapat memulihkan atau menghapus permanen dari menu Sampah.',
        },
        {
          id: 'faq-language',
          question: 'Bagaimana cara mengganti bahasa ke Bahasa Indonesia atau Bahasa Inggris?',
          answer:
            'Buka menu Pengaturan, pilih bahasa yang diinginkan pada bagian Bahasa (Bahasa Indonesia atau English), lalu simpan preferensi Anda.',
        },
      ];

  return (
    <div className="space-y-5 sm:space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg sm:text-2xl font-bold text-[#13201B] dark:text-[#EEF4F0] tracking-tight">
            {isEn ? 'FAQ & Customer Support' : 'FAQ & Bantuan Layanan'}
          </h2>
          <p className="text-xs sm:text-sm text-[#62756C] dark:text-[#84998F] mt-0.5">
            {isEn
              ? 'Answers to common questions and direct Customer Service support.'
              : 'Panduan penggunaan cepat dan layanan bantuan Customer Service resmi.'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Left: FAQ Accordion */}
        <div className="lg:col-span-8 paper-card p-5 sm:p-7 space-y-4">
          <div className="flex items-center gap-2 pb-1">
            <HelpCircle className="w-4 h-4 text-[#1B7A56] dark:text-[#5AC89C]" />
            <h3 className="font-display text-sm sm:text-base font-bold text-[#13201B] dark:text-[#EEF4F0]">
              {isEn ? 'Frequently Asked Questions' : 'Pertanyaan yang Sering Diajukan'}
            </h3>
          </div>

          <div className="divide-y divide-[#DDE2DC] dark:divide-[#273630]">
            {faqs.map((item) => {
              const expanded = openId === item.id;
              return (
                <div key={item.id} className="py-3.5 first:pt-1 last:pb-1">
                  <button
                    type="button"
                    onClick={() => setOpenId(expanded ? '' : item.id)}
                    className="w-full flex items-center justify-between gap-3 text-left py-1 cursor-pointer group"
                    aria-expanded={expanded}
                  >
                    <span className="text-xs sm:text-sm font-semibold text-[#13201B] dark:text-[#EEF4F0] group-hover:text-[#1B7A56] dark:group-hover:text-[#5AC89C] transition-colors">
                      {item.question}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 text-[#62756C] transition-transform duration-150 ${
                        expanded ? 'rotate-180 text-[#1B7A56]' : ''
                      }`}
                    />
                  </button>
                  {expanded && (
                    <p className="mt-2 text-xs sm:text-[13px] text-[#4B534E] dark:text-[#BFC7C2] leading-relaxed pr-4">
                      {item.answer}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Customer Service & Quick Shortcuts */}
        <div className="lg:col-span-4 space-y-5">
          <div className="paper-card p-5 sm:p-7 space-y-5 bg-gradient-to-br from-white via-[#F4FBF6] to-[#EEF6FF] dark:from-[#161E1B] dark:via-[#14221C] dark:to-[#131F2B]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#E5F5EC] dark:bg-[#163428] text-[#1B7A56] dark:text-[#5AC89C] flex items-center justify-center shrink-0">
                <MessageCircle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-sm sm:text-base font-bold text-[#13201B] dark:text-[#EEF4F0]">
                  {isEn ? 'Customer Service' : 'Layanan Pelanggan (CS)'}
                </h3>
                <p className="text-xs font-mono text-[#1B7A56] dark:text-[#5AC89C] font-semibold">
                  {CS_WHATSAPP_NUMBER}
                </p>
              </div>
            </div>

            <p className="text-xs text-[#4B534E] dark:text-[#BFC7C2] leading-relaxed">
              {isEn
                ? 'Need a password reset, Registration ID assistance, or technical support? Reach our support team directly on WhatsApp.'
                : 'Butuh bantuan reset password, kendala ID Registrasi, atau pertanyaan fitur? Hubungi tim layanan kami langsung via WhatsApp.'}
            </p>

            <a
              href={CS_WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="editorial-btn editorial-primary w-full py-2.5 px-4 text-xs sm:text-sm font-semibold justify-center"
            >
              <MessageCircle className="w-4 h-4" />
              <span>{isEn ? 'Chat CS on WhatsApp' : 'Hubungi CS via WhatsApp'}</span>
            </a>
          </div>

          <div className="paper-card p-5 sm:p-6 space-y-3.5">
            <h4 className="font-display text-xs sm:text-sm font-bold text-[#13201B] dark:text-[#EEF4F0]">
              {isEn ? 'Quick Shortcuts' : 'Pintasan Cepat'}
            </h4>
            <div className="space-y-2.5 text-xs">
              <button
                type="button"
                onClick={() => setActiveModule('settings')}
                className="w-full flex items-center gap-2.5 p-3 rounded-xl border border-[#DDE2DC] dark:border-[#273630] hover:border-[#239468] text-left transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#1B7A56] dark:text-[#5AC89C] shrink-0" />
                <span className="font-medium text-[#13201B] dark:text-[#EEF4F0]">
                  {isEn ? 'Backup, Export & Language Settings' : 'Pengaturan Bahasa & Cadangan Data'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveModule('trash')}
                className="w-full flex items-center gap-2.5 p-3 rounded-xl border border-[#DDE2DC] dark:border-[#273630] hover:border-[#239468] text-left transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 text-[#2563EB] dark:text-[#82B6FA] shrink-0" />
                <span className="font-medium text-[#13201B] dark:text-[#EEF4F0]">
                  {isEn ? 'Restore Deleted Items in Trash' : 'Pulihkan Data Terhapus di Sampah'}
                </span>
              </button>
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#F5F7F5] dark:bg-[#19221E] text-[#4B534E] dark:text-[#BFC7C2]">
                <ShieldCheck className="w-4 h-4 text-[#1B7A56] dark:text-[#5AC89C] shrink-0 mt-0.5" />
                <span>
                  {isEn
                    ? 'Tip: Press Ctrl+K (or Cmd+K) anywhere to jump quickly to any feature.'
                    : 'Tips: Tekan Ctrl+K (atau Cmd+K) di mana saja untuk membuka pencarian cepat.'}
                </span>
              </div>
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#FFFDF5] dark:bg-[#231E12] text-[#764F12] dark:text-[#E5C17B]">
                <KeyRound className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {isEn
                    ? 'Keep your Registration ID safe in case you need a password reset later.'
                    : 'Simpan ID Registrasi Anda dengan baik untuk keperluan login atau reset password.'}
                </span>
              </div>
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#F2FBF5] dark:bg-[#14231B] text-[#1B7A56] dark:text-[#5AC89C]">
                <Sparkles className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {isEn
                    ? 'LifeSync Pro Plan is active for your workspace.'
                    : 'Lisensi Paket Pro aktif penuh pada akun Anda.'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
