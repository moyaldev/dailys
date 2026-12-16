import * as XLSX from 'xlsx';
import { LifeSyncData } from '../types/lifesync';
import { formatDate, getTodayISO } from './storage';
import { AppLanguage as UiLanguage } from './i18n';
import { translateStoredCategory } from './activitySync';

type SheetRow = Record<string, string | number>;

function appendStyledSheet(
  wb: XLSX.WorkBook,
  sheetName: string,
  rows: SheetRow[],
  emptyLabel: string,
  isEn: boolean
) {
  const safeRows: SheetRow[] =
    rows.length > 0 ? rows : [isEn ? { Notes: emptyLabel } : { Keterangan: emptyLabel }];
  const ws = XLSX.utils.json_to_sheet(safeRows);

  const keys = Object.keys(safeRows[0]);
  ws['!cols'] = keys.map((key) => {
    let maxLen = key.length;
    for (const r of safeRows) {
      const val = r[key] === null || r[key] === undefined ? '' : String(r[key]);
      if (val.length > maxLen) maxLen = val.length;
    }
    return { wch: Math.min(Math.max(maxLen + 3, 12), 48) };
  });

  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
}

export function exportLifeSyncToXlsx(data: LifeSyncData, lang: UiLanguage = 'id'): string {
  const isEn = lang === 'en';
  const wb = XLSX.utils.book_new();
  const fmt = data.settings.dateFormat;
  const walletNameMap = new Map(data.finance.wallets.map((w) => [w.id, w.name]));

  const totalBalance =
    data.finance.wallets.reduce((a, w) => a + (w.initialBalance || 0), 0) +
    data.finance.transactions.reduce((a, t) => a + (t.type === 'pemasukan' ? t.amount : -t.amount), 0);

  // 1. Summary & Profile
  appendStyledSheet(
    wb,
    isEn ? 'Summary & Profile' : 'Ringkasan & Profil',
    isEn
      ? [
          { Section: 'Profile', Detail: 'User Name', Value: data.settings.userName || '-' },
          {
            Section: 'Profile',
            Detail: 'Birthday',
            Value: data.settings.birthday ? formatDate(data.settings.birthday, fmt, lang) : '-',
          },
          { Section: 'Profile', Detail: 'Theme', Value: data.settings.theme === 'dark' ? 'Dark' : 'Light' },
          { Section: 'Profile', Detail: 'Date Format', Value: data.settings.dateFormat },
          { Section: 'Profile', Detail: 'Export Date', Value: formatDate(getTodayISO(), fmt, lang) },
          { Section: 'Summary', Detail: 'Total Tasks', Value: data.tasks.length },
          {
            Section: 'Summary',
            Detail: 'Completed Tasks',
            Value: data.tasks.filter((t) => t.status === 'selesai').length,
          },
          { Section: 'Summary', Detail: 'Total Focus Sessions', Value: data.focusSessions.length },
          { Section: 'Summary', Detail: 'Total Calendar Events', Value: data.events.length },
          { Section: 'Summary', Detail: 'Total Habits', Value: data.habits.length },
          { Section: 'Summary', Detail: 'Total Goals', Value: data.goals.length },
          { Section: 'Summary', Detail: 'Total Notes & Journals', Value: data.notes.length },
          { Section: 'Summary', Detail: 'Total Finance Transactions', Value: data.finance.transactions.length },
          { Section: 'Summary', Detail: 'Total Balance Across Wallets', Value: totalBalance },
          { Section: 'Summary', Detail: 'Items in Trash', Value: (data.trash || []).length },
        ]
      : [
          { Bagian: 'Profil', Keterangan: 'Nama Pengguna', Nilai: data.settings.userName || '-' },
          {
            Bagian: 'Profil',
            Keterangan: 'Tanggal Ulang Tahun',
            Nilai: data.settings.birthday ? formatDate(data.settings.birthday, fmt, lang) : '-',
          },
          { Bagian: 'Profil', Keterangan: 'Tema', Nilai: data.settings.theme === 'dark' ? 'Gelap' : 'Terang' },
          { Bagian: 'Profil', Keterangan: 'Format Tanggal', Nilai: data.settings.dateFormat },
          { Bagian: 'Profil', Keterangan: 'Tanggal Ekspor', Nilai: formatDate(getTodayISO(), fmt, lang) },
          { Bagian: 'Ringkasan', Keterangan: 'Total Tugas', Nilai: data.tasks.length },
          {
            Bagian: 'Ringkasan',
            Keterangan: 'Tugas Selesai',
            Nilai: data.tasks.filter((t) => t.status === 'selesai').length,
          },
          { Bagian: 'Ringkasan', Keterangan: 'Total Sesi Fokus', Nilai: data.focusSessions.length },
          { Bagian: 'Ringkasan', Keterangan: 'Total Acara Kalender', Nilai: data.events.length },
          { Bagian: 'Ringkasan', Keterangan: 'Total Kebiasaan', Nilai: data.habits.length },
          { Bagian: 'Ringkasan', Keterangan: 'Total Tujuan', Nilai: data.goals.length },
          { Bagian: 'Ringkasan', Keterangan: 'Total Catatan & Jurnal', Nilai: data.notes.length },
          { Bagian: 'Ringkasan', Keterangan: 'Total Transaksi Keuangan', Nilai: data.finance.transactions.length },
          { Bagian: 'Ringkasan', Keterangan: 'Saldo Total Semua Dompet', Nilai: totalBalance },
          { Bagian: 'Ringkasan', Keterangan: 'Item di Sampah', Nilai: (data.trash || []).length },
        ],
    isEn ? 'No data available' : 'Belum ada data',
    isEn
  );

  // 2. Tasks
  appendStyledSheet(
    wb,
    isEn ? 'Tasks' : 'Tugas',
    data.tasks.map(
      (t): SheetRow =>
        isEn
          ? {
              Title: t.title,
              Status: translateStoredCategory(t.status, lang),
              Priority: translateStoredCategory(t.priority, lang),
              Quadrant: t.eisenhower || '-',
              Category: translateStoredCategory(t.category, lang),
              Project: t.project || '-',
              Deadline: t.deadlineDate || '-',
              Time: t.deadlineTime || '-',
              Recurrence: translateStoredCategory(t.recurrence || 'sekali', lang),
              EstimatedMinutes: t.estimatedMinutes || 0,
              Subtasks: (t.subtasks || []).map((s) => `${s.done ? '[x]' : '[ ]'} ${s.title}`).join('; ') || '-',
              Description: t.description || '-',
              CompletedAt: t.completedAt ? t.completedAt.slice(0, 10) : '-',
            }
          : {
              Judul: t.title,
              Status: t.status,
              Prioritas: t.priority,
              Kuadran: t.eisenhower || '-',
              Kategori: t.category,
              Proyek: t.project || '-',
              Tenggat: t.deadlineDate || '-',
              Jam: t.deadlineTime || '-',
              Pengulangan: t.recurrence || 'sekali',
              EstimasiMenit: t.estimatedMinutes || 0,
              Subtugas: (t.subtasks || []).map((s) => `${s.done ? '[x]' : '[ ]'} ${s.title}`).join('; ') || '-',
              Deskripsi: t.description || '-',
              SelesaiPada: t.completedAt ? t.completedAt.slice(0, 10) : '-',
            }
    ),
    isEn ? 'No tasks recorded' : 'Belum ada tugas',
    isEn
  );

  // 3. Focus Sessions
  appendStyledSheet(
    wb,
    isEn ? 'Focus Sessions' : 'Sesi Fokus',
    data.focusSessions.map(
      (f): SheetRow =>
        isEn
          ? {
              Label: f.label,
              Date: f.date,
              DurationMinutes: f.durationMinutes,
              Created: f.createdAt.slice(0, 10),
            }
          : {
              Label: f.label,
              Tanggal: f.date,
              DurasiMenit: f.durationMinutes,
              Dibuat: f.createdAt.slice(0, 10),
            }
    ),
    isEn ? 'No focus sessions recorded' : 'Belum ada sesi fokus',
    isEn
  );

  // 4. Calendar & Events
  const calendarRows: SheetRow[] = [
    ...data.events.map(
      (ev): SheetRow =>
        isEn
          ? {
              Type: 'Event',
              Title: ev.title,
              Date: ev.date,
              StartTime: ev.startTime || '-',
              EndTime: ev.endTime || '-',
              Category: translateStoredCategory(ev.category, lang),
              YearlyRepeat: 'No',
              Notes: ev.description || '-',
            }
          : {
              Jenis: 'Acara',
              Judul: ev.title,
              Tanggal: ev.date,
              JamMulai: ev.startTime || '-',
              JamSelesai: ev.endTime || '-',
              Kategori: ev.category,
              UlangTahunan: 'Tidak',
              Catatan: ev.description || '-',
            }
    ),
    ...data.personal.importantDates.map(
      (d): SheetRow =>
        isEn
          ? {
              Type: 'Important Date',
              Title: d.title,
              Date: d.date,
              StartTime: '-',
              EndTime: '-',
              Category: 'Personal',
              YearlyRepeat: d.recurringYearly ? 'Yes' : 'No',
              Notes: d.note || '-',
            }
          : {
              Jenis: 'Tanggal Penting',
              Judul: d.title,
              Tanggal: d.date,
              JamMulai: '-',
              JamSelesai: '-',
              Kategori: 'Pribadi',
              UlangTahunan: d.recurringYearly ? 'Ya' : 'Tidak',
              Catatan: d.note || '-',
            }
    ),
  ];
  if (data.settings.birthday) {
    calendarRows.push(
      isEn
        ? {
            Type: 'Birthday',
            Title: `${data.settings.userName || 'User'}'s Birthday`,
            Date: data.settings.birthday,
            StartTime: '-',
            EndTime: '-',
            Category: 'Profile',
            YearlyRepeat: 'Yes',
            Notes: 'Birthday from Settings',
          }
        : {
            Jenis: 'Ulang Tahun',
            Judul: `Ulang Tahun ${data.settings.userName || 'Pengguna'}`,
            Tanggal: data.settings.birthday,
            JamMulai: '-',
            JamSelesai: '-',
            Kategori: 'Profil',
            UlangTahunan: 'Ya',
            Catatan: 'Tanggal lahir dari Pengaturan',
          }
    );
  }
  appendStyledSheet(
    wb,
    isEn ? 'Calendar & Events' : 'Kalender & Acara',
    calendarRows,
    isEn ? 'No events or important dates' : 'Belum ada acara atau tanggal penting',
    isEn
  );

  // 5. Habits
  appendStyledSheet(
    wb,
    isEn ? 'Habits' : 'Kebiasaan',
    data.habits.map(
      (h): SheetRow =>
        isEn
          ? {
              Name: h.name,
              Category: translateStoredCategory(h.category, lang),
              Frequency: translateStoredCategory(h.frequency, lang),
              WeeklyTarget: h.targetCount,
              Cue: h.cue || '-',
              TotalCompleted: h.completedDates.length,
              DateHistory: h.completedDates.join(', ') || '-',
              Description: h.description || '-',
            }
          : {
              Nama: h.name,
              Kategori: h.category,
              Frekuensi: h.frequency,
              TargetMingguan: h.targetCount,
              Pemicu: h.cue || '-',
              TotalSelesai: h.completedDates.length,
              RiwayatTanggal: h.completedDates.join(', ') || '-',
              Deskripsi: h.description || '-',
            }
    ),
    isEn ? 'No habits recorded' : 'Belum ada kebiasaan',
    isEn
  );

  // 6. Health
  const healthRows: SheetRow[] = [
    ...data.health.waterLogs.map(
      (w): SheetRow =>
        isEn
          ? {
              Type: 'Water Intake',
              Date: w.date,
              Value: `${w.amountMl} ml`,
              Detail: `Target ${data.health.targets.waterMl} ml`,
              Intensity: '-',
            }
          : {
              Jenis: 'Air Minum',
              Tanggal: w.date,
              Nilai: `${w.amountMl} ml`,
              Detail: `Target ${data.health.targets.waterMl} ml`,
              Intensitas: '-',
            }
    ),
    ...data.health.sleepLogs.map(
      (s): SheetRow =>
        isEn
          ? {
              Type: 'Sleep',
              Date: s.date,
              Value: `${s.hours} hrs`,
              Detail: `${s.bedtime} - ${s.wakeTime}`,
              Intensity: '-',
            }
          : {
              Jenis: 'Tidur',
              Tanggal: s.date,
              Nilai: `${s.hours} jam`,
              Detail: `${s.bedtime} - ${s.wakeTime}`,
              Intensitas: '-',
            }
    ),
    ...data.health.exerciseLogs.map(
      (ex): SheetRow =>
        isEn
          ? {
              Type: 'Exercise',
              Date: ex.date,
              Value: `${ex.durationMinutes} min`,
              Detail: ex.activity,
              Intensity: translateStoredCategory(ex.intensity, lang),
            }
          : {
              Jenis: 'Olahraga',
              Tanggal: ex.date,
              Nilai: `${ex.durationMinutes} menit`,
              Detail: ex.activity,
              Intensitas: ex.intensity,
            }
    ),
  ];
  appendStyledSheet(
    wb,
    isEn ? 'Health' : 'Kesehatan',
    healthRows,
    isEn ? 'No health logs recorded' : 'Belum ada catatan kesehatan',
    isEn
  );

  // 7. Goals
  appendStyledSheet(
    wb,
    isEn ? 'Goals' : 'Tujuan',
    data.goals.map(
      (g): SheetRow =>
        isEn
          ? {
              Title: g.title,
              Timeframe: g.term === 'jangka_pendek' ? 'Short Term' : 'Long Term',
              Category: translateStoredCategory(g.category, lang),
              Status: translateStoredCategory(g.status, lang),
              ProgressPercent: g.progress,
              TargetDate: g.targetDate || '-',
              Milestones: (g.milestones || []).map((m) => `${m.done ? '[x]' : '[ ]'} ${m.title}`).join('; ') || '-',
              NextStep: g.nextStep || '-',
            }
          : {
              Judul: g.title,
              Jangka: g.term === 'jangka_pendek' ? 'Jangka Pendek' : 'Jangka Panjang',
              Kategori: g.category,
              Status: g.status,
              CapaianPersen: g.progress,
              TargetTanggal: g.targetDate || '-',
              Tahapan: (g.milestones || []).map((m) => `${m.done ? '[x]' : '[ ]'} ${m.title}`).join('; ') || '-',
              LangkahSelanjutnya: g.nextStep || '-',
            }
    ),
    isEn ? 'No goals recorded' : 'Belum ada tujuan',
    isEn
  );

  // 8. Notes & Mood
  const noteRows: SheetRow[] = [
    ...data.notes.map(
      (n): SheetRow =>
        isEn
          ? {
              Type: n.type === 'jurnal' ? 'Journal' : 'Note',
              Date: n.date,
              Title: n.title,
              Group: translateStoredCategory(n.paraType || 'resources', lang),
              Category: translateStoredCategory(n.category, lang),
              Favorite: n.favorite ? 'Yes' : 'No',
              MoodScore: '-',
              Content: n.content,
            }
          : {
              Jenis: n.type === 'jurnal' ? 'Jurnal' : 'Catatan',
              Tanggal: n.date,
              Judul: n.title,
              Kelompok: n.paraType || 'resources',
              Kategori: n.category,
              Favorit: n.favorite ? 'Ya' : 'Tidak',
              SkorMood: '-',
              Isi: n.content,
            }
    ),
    ...data.wellness.map(
      (w): SheetRow =>
        isEn
          ? {
              Type: 'Mood',
              Date: w.date,
              Title: 'Daily Reflection',
              Group: '-',
              Category: 'Mental Wellness',
              Favorite: '-',
              MoodScore: `${w.mood}/5`,
              Content: [w.reflection, ...(w.gratitude || [])].filter(Boolean).join(' | ') || '-',
            }
          : {
              Jenis: 'Suasana Hati',
              Tanggal: w.date,
              Judul: 'Refleksi Harian',
              Kelompok: '-',
              Kategori: 'Kesehatan Mental',
              Favorit: '-',
              SkorMood: `${w.mood}/5`,
              Isi: [w.reflection, ...(w.gratitude || [])].filter(Boolean).join(' | ') || '-',
            }
    ),
  ];
  appendStyledSheet(
    wb,
    isEn ? 'Notes & Mood' : 'Catatan & Mood',
    noteRows,
    isEn ? 'No notes or journal entries' : 'Belum ada catatan atau jurnal',
    isEn
  );

  // 9. Links
  appendStyledSheet(
    wb,
    isEn ? 'Links' : 'Tautan',
    data.bookmarks.map(
      (b): SheetRow =>
        isEn
          ? {
              Title: b.title,
              URL: b.url,
              Category: translateStoredCategory(b.category, lang),
              Description: b.description || '-',
              Created: b.createdAt.slice(0, 10),
            }
          : {
              Judul: b.title,
              URL: b.url,
              Kategori: b.category,
              Deskripsi: b.description || '-',
              Dibuat: b.createdAt.slice(0, 10),
            }
    ),
    isEn ? 'No saved links' : 'Belum ada tautan tersimpan',
    isEn
  );

  // 10. Finance Transactions
  appendStyledSheet(
    wb,
    isEn ? 'Finance Transactions' : 'Transaksi Keuangan',
    data.finance.transactions.map(
      (t): SheetRow =>
        isEn
          ? {
              Date: t.date,
              Type: t.type === 'pemasukan' ? 'Income' : 'Expense',
              Category: translateStoredCategory(t.category, lang),
              Wallet: walletNameMap.get(t.walletId) || '-',
              Amount: t.amount,
              Notes: t.note || '-',
            }
          : {
              Tanggal: t.date,
              Jenis: t.type === 'pemasukan' ? 'Pemasukan' : 'Pengeluaran',
              Kategori: t.category,
              Dompet: walletNameMap.get(t.walletId) || '-',
              Nominal: t.amount,
              Catatan: t.note || '-',
            }
    ),
    isEn ? 'No finance transactions' : 'Belum ada transaksi keuangan',
    isEn
  );

  // 11. Wallets & Budgets
  const finPlanRows: SheetRow[] = [
    ...data.finance.wallets.map(
      (w): SheetRow =>
        isEn
          ? {
              Section: 'Wallet',
              Name: w.name,
              Detail: translateStoredCategory(w.type, lang),
              InitialOrSavedAmount: w.initialBalance,
              TargetOrLimit: '-',
              StatusOrDate: '-',
            }
          : {
              Bagian: 'Dompet',
              Nama: w.name,
              Detail: w.type,
              NominalAwalAtauTerkumpul: w.initialBalance,
              TargetAtauBatas: '-',
              StatusAtauTanggal: '-',
            }
    ),
    ...data.finance.budgets.map(
      (b): SheetRow =>
        isEn
          ? {
              Section: 'Budget',
              Name: translateStoredCategory(b.category, lang),
              Detail: `Month ${b.month}`,
              InitialOrSavedAmount: '-',
              TargetOrLimit: b.limitAmount,
              StatusOrDate: b.month,
            }
          : {
              Bagian: 'Anggaran',
              Nama: b.category,
              Detail: `Bulan ${b.month}`,
              NominalAwalAtauTerkumpul: '-',
              TargetAtauBatas: b.limitAmount,
              StatusAtauTanggal: b.month,
            }
    ),
    ...data.finance.savingsGoals.map(
      (sg): SheetRow =>
        isEn
          ? {
              Section: 'Savings Goal',
              Name: sg.name,
              Detail: sg.note || '-',
              InitialOrSavedAmount: sg.savedAmount,
              TargetOrLimit: sg.targetAmount,
              StatusOrDate: sg.targetDate || '-',
            }
          : {
              Bagian: 'Target Tabungan',
              Nama: sg.name,
              Detail: sg.note || '-',
              NominalAwalAtauTerkumpul: sg.savedAmount,
              TargetAtauBatas: sg.targetAmount,
              StatusAtauTanggal: sg.targetDate || '-',
            }
    ),
    ...data.finance.debts.map(
      (d): SheetRow =>
        isEn
          ? {
              Section: d.type === 'utang' ? 'Debt' : 'Receivable',
              Name: d.person,
              Detail: d.note || '-',
              InitialOrSavedAmount: d.amount,
              TargetOrLimit: d.amount,
              StatusOrDate: d.isPaid ? 'Paid' : d.dueDate || 'Unpaid',
            }
          : {
              Bagian: d.type === 'utang' ? 'Utang' : 'Piutang',
              Nama: d.person,
              Detail: d.note || '-',
              NominalAwalAtauTerkumpul: d.amount,
              TargetAtauBatas: d.amount,
              StatusAtauTanggal: d.isPaid ? 'Lunas' : d.dueDate || 'Belum Lunas',
            }
    ),
    ...data.finance.subscriptions.map(
      (sub): SheetRow =>
        isEn
          ? {
              Section: 'Recurring Bill',
              Name: sub.name,
              Detail: `${translateStoredCategory(sub.cycle, lang)} (${walletNameMap.get(sub.walletId) || 'No Wallet'})`,
              InitialOrSavedAmount: sub.amount,
              TargetOrLimit: '-',
              StatusOrDate: `${sub.status === 'aktif' ? 'Active' : 'Inactive'} · ${sub.nextDate}`,
            }
          : {
              Bagian: 'Tagihan Rutin',
              Nama: sub.name,
              Detail: `${sub.cycle} (${walletNameMap.get(sub.walletId) || 'Tanpa Dompet'})`,
              NominalAwalAtauTerkumpul: sub.amount,
              TargetAtauBatas: '-',
              StatusAtauTanggal: `${sub.status} · ${sub.nextDate}`,
            }
    ),
  ];
  appendStyledSheet(
    wb,
    isEn ? 'Wallets & Budgets' : 'Dompet & Anggaran',
    finPlanRows,
    isEn ? 'No wallets, budgets, or savings goals' : 'Belum ada data dompet, anggaran, atau tabungan',
    isEn
  );

  // 12. Shopping & Home Chores
  const homeRows: SheetRow[] = [
    ...data.personal.shopping.map(
      (s): SheetRow =>
        isEn
          ? {
              Section: 'Shopping',
              Name: s.name,
              QuantityOrRoom: s.quantity,
              CategoryOrFrequency: translateStoredCategory(s.category, lang),
              EstimatedPrice: s.estimatedPrice,
              Status: s.purchased ? 'Purchased' : 'Not Purchased',
            }
          : {
              Bagian: 'Belanja',
              Nama: s.name,
              JumlahAtauRuangan: s.quantity,
              KategoriAtauFrekuensi: s.category,
              PerkiraanHarga: s.estimatedPrice,
              Status: s.purchased ? 'Sudah Dibeli' : 'Belum Dibeli',
            }
    ),
    ...data.personal.chores.map(
      (c): SheetRow =>
        isEn
          ? {
              Section: 'Home Chore',
              Name: c.title,
              QuantityOrRoom: translateStoredCategory(c.room, lang),
              CategoryOrFrequency: translateStoredCategory(c.frequency, lang),
              EstimatedPrice: '-',
              Status: c.done ? 'Done' : 'Pending',
            }
          : {
              Bagian: 'Pekerjaan Rumah',
              Nama: c.title,
              JumlahAtauRuangan: c.room,
              KategoriAtauFrekuensi: c.frequency,
              PerkiraanHarga: '-',
              Status: c.done ? 'Selesai' : 'Belum Selesai',
            }
    ),
  ];
  appendStyledSheet(
    wb,
    isEn ? 'Shopping & Home' : 'Belanja & Rumah',
    homeRows,
    isEn ? 'No shopping items or home chores' : 'Belum ada daftar belanja atau pekerjaan rumah',
    isEn
  );

  // 13. Trash
  appendStyledSheet(
    wb,
    isEn ? 'Trash' : 'Sampah',
    (data.trash || []).map(
      (tr): SheetRow =>
        isEn
          ? {
              Type: tr.type,
              Module: tr.module,
              Title: tr.title,
              Subtitle: tr.subtitle || '-',
              DeletedAt: tr.deletedAt.slice(0, 10),
            }
          : {
              Jenis: tr.type,
              Modul: tr.module,
              Judul: tr.title,
              Keterangan: tr.subtitle || '-',
              DihapusPada: tr.deletedAt.slice(0, 10),
            }
    ),
    isEn ? 'Trash is empty' : 'Sampah kosong',
    isEn
  );

  const fileName = `LifeSync-Data-${getTodayISO()}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}
