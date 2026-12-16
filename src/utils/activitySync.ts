import { ActivityEntry, LifeSyncData, ModuleId } from '../types/lifesync';
import { AppLanguage } from './i18n';
import { formatCurrency, formatDate, getActivitySuppressionKeys } from './storage';

export interface SyncedActivityItem {
  id: string;
  date: string;
  module: ModuleId;
  moduleLabel: string;
  action: string;
  title: string;
  detail?: string;
  refId?: string;
}

const ACTION_EN_MAP: Record<string, string> = {
  'Menambah tugas': 'Added task',
  'Membuat tugas': 'Created task',
  'Memperbarui tugas': 'Updated task',
  'Menyelesaikan tugas': 'Completed task',
  'Selesai saat review': 'Completed during review',
  'Menambah belanja': 'Added shopping item',
  'Menambah rutinitas rumah': 'Added home chore',
  'Memasang contoh kebiasaan': 'Added starter habits',
  'Membuat kebiasaan': 'Created habit',
  'Memperbarui kebiasaan': 'Updated habit',
  'Menandai kebiasaan selesai': 'Completed habit',
  'Menandai kebiasaan': 'Completed habit',
  'Tandai kebiasaan': 'Completed habit',
  'Minum air': 'Drank water',
  'Mencatat minum': 'Logged water intake',
  'Mencatat air minum': 'Logged water intake',
  'Memperbarui catatan air minum': 'Updated water log',
  'Mencatat tidur': 'Logged sleep',
  'Memperbarui catatan tidur': 'Updated sleep log',
  'Mencatat olahraga': 'Logged workout',
  'Memperbarui catatan olahraga': 'Updated workout log',
  'Memperbarui target kesehatan': 'Updated health targets',
  'Menambah acara kalender': 'Added calendar event',
  'Memperbarui acara kalender': 'Updated calendar event',
  'Menambah acara': 'Added event',
  'Memperbarui acara': 'Updated event',
  'Jadwal per jam': 'Hourly schedule',
  'Menambah tanggal penting': 'Added important date',
  'Memperbarui tanggal penting': 'Updated important date',
  'Mengubah tanggal penting': 'Updated important date',
  'Membuat tujuan': 'Created goal',
  'Memperbarui tujuan': 'Updated goal',
  'Memperbarui capaian tujuan': 'Updated goal progress',
  'Memperbarui tahapan tujuan': 'Updated goal milestones',
  'Mencapai tujuan': 'Achieved goal',
  'Menulis jurnal': 'Wrote journal',
  'Membuat catatan': 'Created note',
  'Menambah catatan': 'Added note',
  'Menambah jurnal': 'Added journal',
  'Memperbarui jurnal': 'Updated journal',
  'Memperbarui catatan': 'Updated note',
  'Mencatat suasana hati': 'Logged mood',
  'Mencatat suasana hati & syukur': 'Logged mood & gratitude',
  'Memperbarui refleksi suasana hati': 'Updated mood reflection',
  'Menyimpan tautan': 'Saved bookmark',
  'Memperbarui tautan': 'Updated bookmark',
  'Menambah dompet': 'Added wallet',
  'Memperbarui dompet': 'Updated wallet',
  'Menambah transaksi': 'Added transaction',
  'Menambah pemasukan': 'Added income',
  'Menambah pengeluaran': 'Added expense',
  'Mencatat pemasukan': 'Recorded income',
  'Mencatat pengeluaran': 'Recorded expense',
  'Memperbarui transaksi': 'Updated transaction',
  'Menambah anggaran': 'Added budget',
  'Memperbarui anggaran': 'Updated budget',
  'Menambah target tabungan': 'Added savings goal',
  'Setor tabungan': 'Deposited to savings',
  'Tarik tabungan': 'Withdrew from savings',
  'Mencatat utang': 'Recorded debt',
  'Mencatat piutang': 'Recorded receivable',
  'Melunasi catatan utang/piutang': 'Settled debt/receivable',
  'Menambah tagihan rutin': 'Added recurring bill',
  'Menyelesaikan Review Mingguan': 'Completed Weekly Review',
  'Mengunggah foto profil': 'Uploaded profile photo',
  'Memperbarui pengaturan': 'Updated settings',
  Aktivitas: 'Activity',
};

export function translateActivityAction(action: string, lang: AppLanguage): string {
  if (lang !== 'en') return action;
  if (ACTION_EN_MAP[action]) return ACTION_EN_MAP[action];
  const focusMatch = action.match(/^Fokus\s+(\d+)\s*mnt$/i);
  if (focusMatch) return `Focus ${focusMatch[1]}m`;
  return action;
}

export function translateStoredCategory(val: string, lang: AppLanguage): string {
  if (lang !== 'en') return val;
  const map: Record<string, string> = {
    'Makanan & Minuman': 'Food & Drink',
    Transportasi: 'Transportation',
    'Tagihan & Utilitas': 'Bills & Utilities',
    Belanja: 'Shopping',
    Kesehatan: 'Health',
    Hiburan: 'Entertainment',
    Pendidikan: 'Education',
    Lainnya: 'Others',
    Gaji: 'Salary',
    Freelance: 'Freelance',
    Usaha: 'Business',
    Investasi: 'Investment',
    Hadiah: 'Gift',
    Produktivitas: 'Productivity',
    Pembelajaran: 'Learning',
    'Pengembangan Diri': 'Self Growth',
    Pribadi: 'Personal',
    Umum: 'General',
    Kerja: 'Work',
    Rumah: 'Home',
    Tugas: 'Tasks',
    Acara: 'Event',
    Keluarga: 'Family',
    Karier: 'Career',
    Keuangan: 'Finance',
    'Review Mingguan': 'Weekly Review',
    Tunai: 'Cash',
    Bank: 'Bank',
    'E-Wallet': 'E-Wallet',
    Tabungan: 'Savings',
    Catatan: 'Note',
    Jurnal: 'Journal',
    rendah: 'Low',
    ringan: 'Light',
    sedang: 'Moderate',
    tinggi: 'High',
    berat: 'Intense',
    sekali: 'Once',
    harian: 'Daily',
    mingguan: 'Weekly',
    bulanan: 'Monthly',
    tahunan: 'Yearly',
  };
  return map[val] || val;
}

export function translateTrashSubtitle(subtitle: string | undefined, lang: AppLanguage): string {
  if (!subtitle) return '';
  if (lang !== 'en') return subtitle;
  return subtitle
    .split(' · ')
    .map((part) => {
      const p = part.trim();
      if (p.startsWith('Riwayat')) return p.replace(/^Riwayat/, 'History');
      if (p.startsWith('Prioritas ')) return `Priority ${translateStoredCategory(p.slice(10), lang)}`;
      if (p.startsWith('Target ')) return `Goal ${p.slice(7)}`;
      if (p === 'Tugas') return 'Task';
      if (p === 'Belanja') return 'Shopping';
      if (p === 'Rutinitas Rumah') return 'Home Chore';
      if (p === 'Olahraga') return 'Workout';
      if (p === 'Air Minum') return 'Water';
      if (p === 'Tidur') return 'Sleep';
      if (p === 'Sesi Fokus') return 'Focus Session';
      if (p === 'Tanggal Penting') return 'Important Date';
      if (p === 'Acara Kalender') return 'Calendar Event';
      if (p === 'Pemasukan') return 'Income';
      if (p === 'Pengeluaran') return 'Expense';
      if (p === 'Dompet') return 'Wallet';
      if (p === 'Anggaran') return 'Budget';
      if (p === 'Tabungan') return 'Savings';
      if (p === 'Utang') return 'Debt';
      if (p === 'Piutang') return 'Receivable';
      if (p === 'Tagihan Rutin') return 'Recurring Bill';
      return translateActivityAction(translateStoredCategory(p, lang), lang);
    })
    .join(' · ');
}

export function buildSuppressedActivityLookup(data: LifeSyncData): Set<string> {
  const suppressed = new Set<string>(data.suppressedActivities || []);
  for (const t of data.trash || []) {
    if (t.type === 'activity' && t.payload && typeof t.payload === 'object') {
      const keys = getActivitySuppressionKeys(t.payload as Partial<ActivityEntry>);
      for (const k of keys) suppressed.add(k);
    }
  }
  return suppressed;
}

export function isRecordActivitySuppressed(
  suppressed: Set<string>,
  keyPrefix: string,
  refId: string | undefined,
  dateISO: string
): boolean {
  if (!refId || !dateISO) return false;
  if (suppressed.has(`${keyPrefix}:${refId}|${dateISO}`)) return true;
  if (suppressed.has(`ref:${refId}|${dateISO}`)) return true;
  return false;
}

export function isActivityIdSuppressed(suppressed: Set<string>, actId: string): boolean {
  return suppressed.has(`act:${actId}`);
}

export function collectActivitiesForDate(
  data: LifeSyncData,
  dateISO: string,
  lang: AppLanguage = data.settings.language === 'en' ? 'en' : 'id'
): SyncedActivityItem[] {
  const isEn = lang === 'en';
  const items: SyncedActivityItem[] = [];
  const fmt = data.settings.dateFormat;
  const suppressed = buildSuppressedActivityLookup(data);

  const isSuppressed = (prefix: string, refId?: string) =>
    isRecordActivitySuppressed(suppressed, prefix, refId, dateISO);

  const coveredRefIds = new Set<string>();

  // 1. Tugas & Fokus
  for (const t of data.tasks) {
    const createdDate = t.createdAt?.slice(0, 10);
    const completedDate = t.status === 'selesai' && t.completedAt ? t.completedAt.slice(0, 10) : '';
    const taskGlobalSuppressed = isSuppressed('task', t.id);

    if (createdDate === dateISO && !taskGlobalSuppressed && !isSuppressed('task-create', t.id)) {
      coveredRefIds.add(t.id);
      items.push({
        id: `task-create-${t.id}`,
        date: dateISO,
        module: 'tasks',
        moduleLabel: isEn ? 'Tasks' : 'Tugas',
        action: isEn ? 'Created task' : 'Membuat tugas',
        title: t.title,
        detail: t.project || translateStoredCategory(t.category || 'Tugas', lang),
        refId: t.id,
      });
    }
    if (completedDate === dateISO && !taskGlobalSuppressed && !isSuppressed('task-done', t.id)) {
      coveredRefIds.add(t.id);
      items.push({
        id: `task-done-${t.id}`,
        date: dateISO,
        module: 'tasks',
        moduleLabel: isEn ? 'Tasks' : 'Tugas',
        action: isEn ? 'Completed task' : 'Menyelesaikan tugas',
        title: t.title,
        detail: t.project || (t.category ? translateStoredCategory(t.category, lang) : isEn ? 'Done' : 'Selesai'),
        refId: t.id,
      });
    }
  }

  for (const fs of data.focusSessions) {
    if (fs.date !== dateISO || isSuppressed('focus', fs.id)) continue;
    coveredRefIds.add(fs.id);
    items.push({
      id: `focus-${fs.id}`,
      date: dateISO,
      module: 'tasks',
      moduleLabel: isEn ? 'Focus' : 'Fokus',
      action: isEn ? 'Focus session' : 'Sesi fokus',
      title: fs.label,
      detail: isEn ? `${fs.durationMinutes} min` : `${fs.durationMinutes} menit`,
      refId: fs.id,
    });
  }

  for (const sh of data.personal.shopping) {
    if (sh.createdAt?.slice(0, 10) !== dateISO || isSuppressed('shopping', sh.id)) continue;
    coveredRefIds.add(sh.id);
    items.push({
      id: `shop-${sh.id}`,
      date: dateISO,
      module: 'tasks',
      moduleLabel: isEn ? 'Shopping' : 'Belanja',
      action: sh.purchased ? (isEn ? 'Item purchased' : 'Belanja dibeli') : isEn ? 'Shopping list' : 'Daftar belanja',
      title: sh.name,
      detail: [sh.quantity, sh.estimatedPrice > 0 ? formatCurrency(sh.estimatedPrice) : ''].filter(Boolean).join(' · '),
      refId: sh.id,
    });
  }

  for (const ch of data.personal.chores) {
    const isDoneToday = ch.lastDoneDate === dateISO;
    const isCreatedToday = ch.createdAt?.slice(0, 10) === dateISO;
    if ((!isDoneToday && !isCreatedToday) || isSuppressed('chore', ch.id)) continue;
    coveredRefIds.add(ch.id);
    items.push({
      id: `chore-${ch.id}`,
      date: dateISO,
      module: 'tasks',
      moduleLabel: isEn ? 'Home' : 'Rumah',
      action: isDoneToday
        ? isEn
          ? 'Completed home chore'
          : 'Menyelesaikan rutinitas rumah'
        : isEn
        ? 'Added home chore'
        : 'Menambah rutinitas rumah',
      title: ch.title,
      detail: ch.room || (isEn ? 'Home' : 'Rumah'),
      refId: ch.id,
    });
  }

  // 2. Kalender
  for (const ev of data.events) {
    if (ev.date !== dateISO || isSuppressed('event', ev.id)) continue;
    coveredRefIds.add(ev.id);
    items.push({
      id: `event-${ev.id}`,
      date: dateISO,
      module: 'calendar',
      moduleLabel: isEn ? 'Calendar' : 'Kalender',
      action: isEn ? 'Calendar event' : 'Acara kalender',
      title: ev.title,
      detail: ev.startTime ? `${ev.startTime}–${ev.endTime || ''}` : translateStoredCategory(ev.category || (isEn ? 'Event' : 'Acara'), lang),
      refId: ev.id,
    });
  }

  for (const imp of data.personal.importantDates) {
    const matchCreated = imp.createdAt?.slice(0, 10) === dateISO;
    const matchDate = imp.date === dateISO;
    if ((!matchCreated && !matchDate) || isSuppressed('importantDate', imp.id)) continue;
    coveredRefIds.add(imp.id);
    items.push({
      id: `imp-${imp.id}`,
      date: dateISO,
      module: 'calendar',
      moduleLabel: isEn ? 'Calendar' : 'Kalender',
      action: isEn ? 'Important date' : 'Tanggal penting',
      title: imp.title,
      detail: imp.note || formatDate(imp.date, fmt, lang),
      refId: imp.id,
    });
  }

  // 3. Kebiasaan & Sehat
  for (const h of data.habits) {
    if (!h.completedDates.includes(dateISO) || isSuppressed('habit', h.id)) continue;
    coveredRefIds.add(h.id);
    items.push({
      id: `habit-${h.id}`,
      date: dateISO,
      module: 'habits',
      moduleLabel: isEn ? 'Habits' : 'Kebiasaan',
      action: isEn ? 'Completed habit' : 'Menandai kebiasaan',
      title: h.name,
      detail: translateStoredCategory(h.category, lang),
      refId: h.id,
    });
  }

  for (const w of data.health.waterLogs) {
    if (w.date !== dateISO || isSuppressed('water', w.id)) continue;
    coveredRefIds.add(w.id);
    items.push({
      id: `water-${w.id}`,
      date: dateISO,
      module: 'habits',
      moduleLabel: isEn ? 'Health' : 'Kesehatan',
      action: isEn ? 'Water intake' : 'Minum air',
      title: `${w.amountMl} ml`,
      detail: isEn ? 'Hydration' : 'Hidrasi',
      refId: w.id,
    });
  }

  for (const s of data.health.sleepLogs) {
    if (s.date !== dateISO || isSuppressed('sleep', s.id)) continue;
    coveredRefIds.add(s.id);
    items.push({
      id: `sleep-${s.id}`,
      date: dateISO,
      module: 'habits',
      moduleLabel: isEn ? 'Health' : 'Kesehatan',
      action: isEn ? 'Sleep log' : 'Catatan tidur',
      title: isEn ? `${s.hours} hrs` : `${s.hours} jam`,
      detail: s.bedtime && s.wakeTime ? `${s.bedtime}–${s.wakeTime}` : isEn ? 'Sleep' : 'Tidur',
      refId: s.id,
    });
  }

  for (const ex of data.health.exerciseLogs) {
    if (ex.date !== dateISO || isSuppressed('exercise', ex.id)) continue;
    coveredRefIds.add(ex.id);
    items.push({
      id: `ex-${ex.id}`,
      date: dateISO,
      module: 'habits',
      moduleLabel: isEn ? 'Health' : 'Kesehatan',
      action: isEn ? 'Workout' : 'Olahraga',
      title: ex.activity,
      detail: `${ex.durationMinutes} ${isEn ? 'min' : 'mnt'} · ${translateStoredCategory(ex.intensity, lang)}`,
      refId: ex.id,
    });
  }

  // 4. Tujuan
  for (const g of data.goals) {
    const matchCreated = g.createdAt?.slice(0, 10) === dateISO;
    const matchUpdated = g.updatedAt?.slice(0, 10) === dateISO;
    if ((!matchCreated && !matchUpdated) || isSuppressed('goal', g.id)) continue;
    coveredRefIds.add(g.id);
    items.push({
      id: `goal-${g.id}`,
      date: dateISO,
      module: 'goals',
      moduleLabel: isEn ? 'Goals' : 'Tujuan',
      action:
        g.status === 'tercapai'
          ? isEn
            ? 'Goal achieved'
            : 'Tujuan tercapai'
          : matchCreated
          ? isEn
            ? 'Created goal'
            : 'Membuat tujuan'
          : isEn
          ? 'Goal progress'
          : 'Progres tujuan',
      title: g.title,
      detail: `${g.progress}% · ${translateStoredCategory(g.category, lang)}`,
      refId: g.id,
    });
  }

  // 5. Jurnal & Catatan
  for (const n of data.notes) {
    if (n.date !== dateISO || isSuppressed('note', n.id)) continue;
    coveredRefIds.add(n.id);
    items.push({
      id: `note-${n.id}`,
      date: dateISO,
      module: 'notes',
      moduleLabel: n.type === 'jurnal' ? (isEn ? 'Journal' : 'Jurnal') : isEn ? 'Notes' : 'Catatan',
      action: n.type === 'jurnal' ? (isEn ? 'Wrote journal' : 'Menulis jurnal') : isEn ? 'Created note' : 'Membuat catatan',
      title: n.title,
      detail: translateStoredCategory(n.category, lang),
      refId: n.id,
    });
  }

  for (const wl of data.wellness) {
    if (wl.date !== dateISO || isSuppressed('wellness', wl.id)) continue;
    coveredRefIds.add(wl.id);
    items.push({
      id: `well-${wl.id}`,
      date: dateISO,
      module: 'notes',
      moduleLabel: isEn ? 'Reflection' : 'Refleksi',
      action: isEn ? 'Mood & gratitude' : 'Suasana hati & syukur',
      title: isEn ? `Mood ${wl.mood}/5` : `Suasana hati ${wl.mood}/5`,
      detail: wl.reflection || wl.gratitude.join(', ') || (isEn ? 'Daily reflection' : 'Refleksi harian'),
      refId: wl.id,
    });
  }

  for (const bm of data.bookmarks) {
    if (bm.createdAt?.slice(0, 10) !== dateISO || isSuppressed('bookmark', bm.id)) continue;
    coveredRefIds.add(bm.id);
    items.push({
      id: `bm-${bm.id}`,
      date: dateISO,
      module: 'notes',
      moduleLabel: isEn ? 'Links' : 'Tautan',
      action: isEn ? 'Saved link' : 'Menyimpan tautan',
      title: bm.title,
      detail: translateStoredCategory(bm.category || bm.url, lang),
      refId: bm.id,
    });
  }

  // 6. Keuangan
  const walletNames = new Map(data.finance.wallets.map((w) => [w.id, w.name]));
  for (const tx of data.finance.transactions) {
    if (tx.date !== dateISO || isSuppressed('transaction', tx.id)) continue;
    coveredRefIds.add(tx.id);
    const wName = walletNames.get(tx.walletId);
    const typeLabel = tx.type === 'pemasukan' ? (isEn ? 'Income' : 'Pemasukan') : isEn ? 'Expense' : 'Pengeluaran';
    items.push({
      id: `tx-${tx.id}`,
      date: dateISO,
      module: 'finance',
      moduleLabel: isEn ? 'Finance' : 'Keuangan',
      action: typeLabel,
      title: `${translateStoredCategory(tx.category, lang)} (${formatCurrency(tx.amount)})`,
      detail: [wName, tx.note].filter(Boolean).join(' · ') || typeLabel,
      refId: tx.id,
    });
  }

  for (const w of data.finance.wallets) {
    if (w.createdAt?.slice(0, 10) !== dateISO || isSuppressed('wallet', w.id)) continue;
    coveredRefIds.add(w.id);
    items.push({
      id: `wallet-${w.id}`,
      date: dateISO,
      module: 'finance',
      moduleLabel: isEn ? 'Wallet' : 'Dompet',
      action: isEn ? 'Added wallet' : 'Menambah dompet',
      title: w.name,
      detail: isEn
        ? `Initial balance ${formatCurrency(w.initialBalance)}`
        : `Saldo awal ${formatCurrency(w.initialBalance)}`,
      refId: w.id,
    });
  }

  for (const sg of data.finance.savingsGoals) {
    if (sg.createdAt?.slice(0, 10) !== dateISO || isSuppressed('saving', sg.id)) continue;
    coveredRefIds.add(sg.id);
    items.push({
      id: `saving-${sg.id}`,
      date: dateISO,
      module: 'finance',
      moduleLabel: isEn ? 'Savings' : 'Tabungan',
      action: isEn ? 'Savings goal' : 'Target tabungan',
      title: sg.name,
      detail: `${formatCurrency(sg.savedAmount)} / ${formatCurrency(sg.targetAmount)}`,
      refId: sg.id,
    });
  }

  for (const d of data.finance.debts) {
    if (d.createdAt?.slice(0, 10) !== dateISO || isSuppressed('debt', d.id)) continue;
    coveredRefIds.add(d.id);
    items.push({
      id: `debt-${d.id}`,
      date: dateISO,
      module: 'finance',
      moduleLabel: isEn ? 'Debt/Receivable' : 'Utang/Piutang',
      action:
        d.type === 'utang'
          ? isEn
            ? 'Recorded debt'
            : 'Mencatat utang'
          : isEn
          ? 'Recorded receivable'
          : 'Mencatat piutang',
      title: d.person,
      detail: `${formatCurrency(d.amount)}${d.isPaid ? (isEn ? ' · Paid' : ' · Lunas') : ''}`,
      refId: d.id,
    });
  }

  for (const sub of data.finance.subscriptions) {
    if (sub.createdAt?.slice(0, 10) !== dateISO || isSuppressed('subscription', sub.id)) continue;
    coveredRefIds.add(sub.id);
    items.push({
      id: `sub-${sub.id}`,
      date: dateISO,
      module: 'finance',
      moduleLabel: isEn ? 'Bills' : 'Tagihan',
      action: isEn ? 'Recurring bill' : 'Tagihan rutin',
      title: sub.name,
      detail: `${formatCurrency(sub.amount)} / ${translateStoredCategory(sub.cycle, lang)}`,
      refId: sub.id,
    });
  }

  // 7. Review Mingguan
  for (const wr of data.weeklyReviews || []) {
    if (wr.createdAt?.slice(0, 10) !== dateISO || isSuppressed('weeklyReview', wr.id)) continue;
    coveredRefIds.add(wr.id);
    items.push({
      id: `wr-${wr.id}`,
      date: dateISO,
      module: 'dashboard',
      moduleLabel: isEn ? 'Review' : 'Review',
      action: isEn ? 'Weekly review' : 'Review mingguan',
      title: isEn ? `Week of ${formatDate(wr.weekStart, fmt, lang)}` : `Minggu ${formatDate(wr.weekStart, fmt, lang)}`,
      detail: wr.wins || (isEn ? `${wr.completedTasksCount} tasks completed` : `${wr.completedTasksCount} tugas selesai`),
      refId: wr.id,
    });
  }

  // 8. Standalone / settings / extra activities from Riwayat Terbaru
  for (const act of data.activities || []) {
    if (act.timestamp.slice(0, 10) !== dateISO) continue;
    if (isActivityIdSuppressed(suppressed, act.id)) continue;
    if (act.refId && coveredRefIds.has(act.refId)) continue;
    items.push({
      id: `act-${act.id}`,
      date: dateISO,
      module: act.module || 'dashboard',
      moduleLabel: isEn ? 'History' : 'Riwayat',
      action: translateActivityAction(act.action, lang),
      title: act.title,
      refId: act.refId,
    });
  }

  return items;
}
