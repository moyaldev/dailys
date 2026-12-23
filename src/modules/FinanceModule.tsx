import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BellRing,
  Check,
  Edit2,
  PiggyBank,
  Plus,
  Receipt,
  Repeat,
  Trash2,
  Wallet as WalletIcon,
} from 'lucide-react';
import { useLifeSync } from '../context/LifeSyncContext';
import { SimpleBarChart, SimpleDonutChart } from '../components/ui/Charts';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { DropdownSelect } from '../components/ui/DropdownSelect';
import { ReminderFields } from '../components/ui/ReminderFields';
import {
  BudgetItem,
  DebtItem,
  FinanceSubscription,
  ReminderConfig,
  SavingsGoal,
  Transaction,
  Wallet,
} from '../types/lifesync';
import { translateStoredCategory } from '../utils/activitySync';
import {
  createDefaultReminder,
  formatReminderSummary,
  normalizeReminderForSave,
} from '../utils/reminders';
import {
  autoCategorizeExpense,
  createTrashItem,
  formatCurrency,
  formatDate,
  formatThousandDots,
  generateId,
  getCurrentMonthISO,
  getTodayISO,
  parseFormattedNumber,
  partitionActivities,
  syncActivityTitles,
} from '../utils/storage';

const EXPENSE_CATS = ['Makanan & Minuman', 'Transportasi', 'Tagihan & Utilitas', 'Belanja', 'Kesehatan', 'Hiburan', 'Pendidikan', 'Tabungan', 'Lainnya'];
const INCOME_CATS = ['Gaji', 'Freelance', 'Usaha', 'Investasi', 'Hadiah', 'Lainnya'];
const DONUT_COLORS = ['#746DF0', '#4FB4D6', '#0D9D8E', '#E24A72', '#E08724', '#3B9EE8', '#7C82A6', '#4B5174'];

type FinanceTab = 'overview' | 'wallets' | 'budgets' | 'savings' | 'debts' | 'subscriptions';

export const FinanceModule: React.FC = () => {
  const { data, updateData, showToast, requestConfirm, quickCreate, setQuickCreate, resolvedLanguage } = useLifeSync();
  const isEn = resolvedLanguage === 'en';
  const [tab, setTab] = useState<FinanceTab>('overview');
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthISO());
  const [txFilterType, setTxFilterType] = useState<'semua' | 'pemasukan' | 'pengeluaran'>('semua');
  const [txFilterWallet, setTxFilterWallet] = useState('semua');
  const [txSearch, setTxSearch] = useState('');

  // Unified Quick Transaction Bar (Pengeluaran atau Pemasukan dalam 1 form)
  const [quickTxType, setQuickTxType] = useState<Transaction['type']>('pengeluaran');
  const [quickTxNote, setQuickTxNote] = useState('');
  const [quickTxAmount, setQuickTxAmount] = useState('');
  const [quickTxCat, setQuickTxCat] = useState(EXPENSE_CATS[0]);
  const [quickTxWallet, setQuickTxWallet] = useState('');

  // Modals state
  const [txModal, setTxModal] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [txForm, setTxForm] = useState({
    type: 'pengeluaran' as Transaction['type'],
    amount: '',
    category: EXPENSE_CATS[0],
    walletId: '',
    date: getTodayISO(),
    note: '',
  });

  const [walletModal, setWalletModal] = useState(false);
  const [editingWallet, setEditingWallet] = useState<Wallet | null>(null);
  const [walletForm, setWalletForm] = useState({ name: '', type: 'Bank', initialBalance: '0' });

  const [budgetModal, setBudgetModal] = useState(false);
  const [editingBudget, setEditingBudget] = useState<BudgetItem | null>(null);
  const [budgetForm, setBudgetForm] = useState({
    category: '',
    month: getCurrentMonthISO(),
    limitAmount: '',
    targetPercent: '',
    linkedCategories: [] as string[],
  });

  const [savingModal, setSavingModal] = useState(false);
  const [editingSaving, setEditingSaving] = useState<SavingsGoal | null>(null);
  const [savingForm, setSavingForm] = useState({ name: '', targetAmount: '', savedAmount: '0', targetDate: '', note: '' });

  // Deposit / Withdraw linked to Wallet & Transactions
  const [savingMoveTarget, setSavingMoveTarget] = useState<SavingsGoal | null>(null);
  const [savingMoveForm, setSavingMoveForm] = useState({
    action: 'setor' as 'setor' | 'tarik',
    amount: '',
    walletId: '',
    recordTx: true,
  });

  const [debtModal, setDebtModal] = useState(false);
  const [editingDebt, setEditingDebt] = useState<DebtItem | null>(null);
  const [debtFilter, setDebtFilter] = useState<'all' | 'utang' | 'piutang'>('all');
  const [debtForm, setDebtForm] = useState({ person: '', type: 'utang' as DebtItem['type'], amount: '', dueDate: '', note: '' });
  const [debtReminder, setDebtReminder] = useState<ReminderConfig>(() =>
    createDefaultReminder(getTodayISO(), '09:00', 'once', false)
  );

  // Settlement modal linking Debt -> Transaction + Wallet
  const [settleDebtTarget, setSettleDebtTarget] = useState<DebtItem | null>(null);
  const [settleWalletId, setSettleWalletId] = useState('');
  const [settleRecordTx, setSettleRecordTx] = useState(true);

  const [subModal, setSubModal] = useState(false);
  const [editingSub, setEditingSub] = useState<FinanceSubscription | null>(null);
  const [subForm, setSubForm] = useState({
    name: '',
    amount: '',
    cycle: 'bulanan' as FinanceSubscription['cycle'],
    walletId: '',
    nextDate: getTodayISO(),
    status: 'aktif' as FinanceSubscription['status'],
  });
  const [subReminder, setSubReminder] = useState<ReminderConfig>(() =>
    createDefaultReminder(getTodayISO(), '09:00', 'monthly', false)
  );

  const [formError, setFormError] = useState('');
  const [chartDrilldown, setChartDrilldown] = useState<
    | { kind: 'month'; index: number; label: string; monthKey: string }
    | { kind: 'category'; index: number; category: string }
    | null
  >(null);

  useEffect(() => {
    if (!quickTxWallet && data.finance.wallets.length > 0) {
      setQuickTxWallet(data.finance.wallets[0].id);
    }
  }, [data.finance.wallets, quickTxWallet]);

  const openTxCreate = (defaultType: Transaction['type'] = 'pengeluaran') => {
    setEditingTx(null);
    setTxForm({
      type: defaultType,
      amount: '',
      category: defaultType === 'pengeluaran' ? EXPENSE_CATS[0] : INCOME_CATS[0],
      walletId: data.finance.wallets[0]?.id || '',
      date: getTodayISO(),
      note: '',
    });
    setFormError('');
    setTxModal(true);
  };

  useEffect(() => {
    if (quickCreate === 'transaction') {
      setTab('overview');
      openTxCreate();
      setQuickCreate(null);
    }
  }, [quickCreate, setQuickCreate]);

  // Wallet computed balances
  const walletBalances = useMemo(() => {
    const map: Record<string, number> = {};
    data.finance.wallets.forEach((w) => {
      map[w.id] = w.initialBalance || 0;
    });
    data.finance.transactions.forEach((tx) => {
      if (tx.walletId in map) {
        map[tx.walletId] += tx.type === 'pemasukan' ? tx.amount : -tx.amount;
      }
    });
    return map;
  }, [data.finance.wallets, data.finance.transactions]);

  const totalBalance = useMemo(() => {
    const walletSum = Object.values(walletBalances).reduce((a, b) => a + b, 0);
    if (data.finance.wallets.length > 0) return walletSum;
    return data.finance.transactions.reduce(
      (acc, tx) => acc + (tx.type === 'pemasukan' ? tx.amount : -tx.amount),
      0
    );
  }, [walletBalances, data.finance.wallets.length, data.finance.transactions]);

  const getBudgetSpent = (b: BudgetItem, txs: Transaction[]) => {
    const budgetNameLower = b.category.trim().toLowerCase();
    const linked = (b.linkedCategories || []).map((c) => c.trim().toLowerCase()).filter(Boolean);
    return txs
      .filter((t) => {
        if (t.type !== 'pengeluaran' || !t.date.startsWith(b.month)) return false;
        const txCat = t.category.trim().toLowerCase();
        const txNote = (t.note || '').trim().toLowerCase();
        if (linked.length > 0) {
          return linked.includes(txCat) || txCat === budgetNameLower;
        }
        return txCat === budgetNameLower || (budgetNameLower.length >= 2 && txNote.includes(budgetNameLower));
      })
      .reduce((acc, t) => acc + t.amount, 0);
  };

  const monthStats = useMemo(() => {
    const monthTx = data.finance.transactions.filter((tx) => tx.date.startsWith(selectedMonth));
    const income = monthTx.filter((t) => t.type === 'pemasukan').reduce((a, t) => a + t.amount, 0);
    const expense = monthTx.filter((t) => t.type === 'pengeluaran').reduce((a, t) => a + t.amount, 0);
    return { income, expense, net: income - expense };
  }, [data.finance.transactions, selectedMonth]);

  const integratedSummary = useMemo(() => {
    const monthBudgets = data.finance.budgets.filter((b) => b.month === selectedMonth);
    const totalBudgetLimit = monthBudgets.reduce((a, b) => a + b.limitAmount, 0);
    const totalBudgetSpent = monthBudgets.reduce((acc, b) => acc + getBudgetSpent(b, data.finance.transactions), 0);
    const totalSaved = data.finance.savingsGoals.reduce((a, g) => a + g.savedAmount, 0);
    const unpaidDebts = data.finance.debts.filter((d) => !d.isPaid && d.type === 'utang').reduce((a, d) => a + d.amount, 0);
    const unpaidReceivables = data.finance.debts.filter((d) => !d.isPaid && d.type === 'piutang').reduce((a, d) => a + d.amount, 0);
    const activeSubs = data.finance.subscriptions.filter((s) => s.status === 'aktif');
    const monthlySubCost = activeSubs.reduce((a, s) => a + (s.cycle === 'bulanan' ? s.amount : Math.round(s.amount / 12)), 0);
    return {
      budgetCount: monthBudgets.length,
      totalBudgetLimit,
      totalBudgetSpent,
      totalSaved,
      unpaidDebts,
      unpaidReceivables,
      activeSubCount: activeSubs.length,
      monthlySubCost,
    };
  }, [data.finance, selectedMonth]);

  const customBudgetOverview = useMemo(() => {
    const monthBudgets = data.finance.budgets.filter((b) => b.month === selectedMonth);
    const totalLimit = monthBudgets.reduce((a, b) => a + b.limitAmount, 0);
    const totalSpent = monthBudgets.reduce((a, b) => a + getBudgetSpent(b, data.finance.transactions), 0);
    const [yr, mo] = selectedMonth.split('-').map(Number);
    const daysInMonth = new Date(yr, mo, 0).getDate();
    const isCurMonth = selectedMonth === getCurrentMonthISO();
    const daysLeft = isCurMonth ? Math.max(1, daysInMonth - new Date().getDate() + 1) : daysInMonth;
    const referenceCap = totalLimit > 0 ? totalLimit : monthStats.income;
    const referenceSpent = totalLimit > 0 ? totalSpent : monthStats.expense;
    const safeDaily = referenceCap > 0 ? Math.max(0, Math.round((referenceCap - referenceSpent) / daysLeft)) : 0;

    return {
      monthBudgets,
      totalLimit,
      totalSpent,
      safeDaily,
      daysLeft,
    };
  }, [data.finance.budgets, data.finance.transactions, monthStats, selectedMonth]);

  const handleQuickTxTypeChange = (tp: Transaction['type']) => {
    setQuickTxType(tp);
    setQuickTxCat(tp === 'pengeluaran' ? EXPENSE_CATS[0] : INCOME_CATS[0]);
  };

  const handleQuickTxNoteChange = (val: string) => {
    setQuickTxNote(val);
    if (quickTxType === 'pengeluaran' && val.trim()) {
      setQuickTxCat(autoCategorizeExpense(val));
    }
  };

  const handleQuickTxSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFormattedNumber(quickTxAmount);
    if (!amt || amt <= 0) {
      showToast(isEn ? 'Enter a valid amount.' : 'Masukkan nominal yang valid.', 'error');
      return;
    }
    const now = new Date().toISOString();
    const chosenWallet = quickTxWallet || data.finance.wallets[0]?.id || '';
    const newTx: Transaction = {
      id: generateId(),
      type: quickTxType,
      amount: amt,
      category: quickTxCat,
      walletId: chosenWallet,
      date: getTodayISO(),
      note: quickTxNote.trim(),
      createdAt: now,
    };
    updateData(
      (prev) => ({
        ...prev,
        finance: { ...prev.finance, transactions: [newTx, ...prev.finance.transactions] },
      }),
      {
        module: 'finance',
        action: quickTxType === 'pemasukan' ? 'Mencatat pemasukan' : 'Mencatat pengeluaran',
        title: `${quickTxCat} (${formatCurrency(amt)})`,
        refId: newTx.id,
        refType: 'transaction',
      }
    );
    setQuickTxNote('');
    setQuickTxAmount('');
    showToast(
      isEn
        ? `${quickTxType === 'pemasukan' ? 'Income' : 'Expense'} recorded in ${translateStoredCategory(quickTxCat, resolvedLanguage)}.`
        : `${quickTxType === 'pemasukan' ? 'Pemasukan' : 'Pengeluaran'} dicatat di ${quickTxCat}.`
    );
  };

  const cashflow6Months = useMemo(() => {
    const [yr, mo] = selectedMonth.split('-').map(Number);
    const series: {
      monthKey: string;
      label: string;
      fullLabel: string;
      values: { name: string; value: number; color: string }[];
    }[] = [];
    for (let i = 5; i >= 0; i--) {
      const dt = new Date(yr, mo - 1 - i, 1);
      const mKey = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const label = dt.toLocaleDateString(isEn ? 'en-US' : 'id-ID', { month: 'short' });
      const fullLabel = dt.toLocaleDateString(isEn ? 'en-US' : 'id-ID', { month: 'long', year: 'numeric' });
      const inc = data.finance.transactions
        .filter((t) => t.type === 'pemasukan' && t.date.startsWith(mKey))
        .reduce((a, t) => a + t.amount, 0);
      const exp = data.finance.transactions
        .filter((t) => t.type === 'pengeluaran' && t.date.startsWith(mKey))
        .reduce((a, t) => a + t.amount, 0);
      series.push({
        monthKey: mKey,
        label,
        fullLabel,
        values: [
          { name: isEn ? 'Income' : 'Pemasukan', value: inc, color: '#0D9D8E' },
          { name: isEn ? 'Expense' : 'Pengeluaran', value: exp, color: '#E24A72' },
        ],
      });
    }
    return series;
  }, [data.finance.transactions, selectedMonth, isEn]);

  const expenseByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    data.finance.transactions
      .filter((t) => t.type === 'pengeluaran' && t.date.startsWith(selectedMonth))
      .forEach((t) => {
        map[t.category] = (map[t.category] || 0) + t.amount;
      });
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .map(([rawCategory, value], i) => ({
        rawCategory,
        label: translateStoredCategory(rawCategory, resolvedLanguage),
        value,
        color: DONUT_COLORS[i % DONUT_COLORS.length],
      }));
  }, [data.finance.transactions, selectedMonth, resolvedLanguage]);

  const filteredTx = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return data.finance.transactions
      .filter((t) => {
        if (selectedMonth && !t.date.startsWith(selectedMonth)) return false;
        if (txFilterType !== 'semua' && t.type !== txFilterType) return false;
        if (txFilterWallet !== 'semua' && t.walletId !== txFilterWallet) return false;
        if (
          q &&
          !t.category.toLowerCase().includes(q) &&
          !translateStoredCategory(t.category, resolvedLanguage).toLowerCase().includes(q) &&
          !t.note.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [data.finance.transactions, selectedMonth, txFilterType, txFilterWallet, txSearch, resolvedLanguage]);

  // CRUD Handlers
  const saveTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFormattedNumber(txForm.amount);
    if (!amount || amount <= 0) {
      setFormError(isEn ? 'Transaction amount must be greater than 0.' : 'Nominal transaksi harus lebih dari 0.');
      return;
    }
    if (!txForm.date) {
      setFormError(isEn ? 'Transaction date is required.' : 'Tanggal transaksi wajib diisi.');
      return;
    }
    const now = new Date().toISOString();
    if (editingTx) {
      const nextTitle = `${txForm.category.trim() || 'Lainnya'} (${formatCurrency(amount)})`;
      const prevTitle = `${editingTx.category} (${formatCurrency(editingTx.amount)})`;
      updateData(
        (prev) => ({
          ...prev,
          finance: {
            ...prev.finance,
            transactions: prev.finance.transactions.map((t) =>
              t.id === editingTx.id
                ? {
                    ...t,
                    type: txForm.type,
                    amount,
                    category: txForm.category.trim() || 'Lainnya',
                    walletId: txForm.walletId,
                    date: txForm.date,
                    note: txForm.note.trim(),
                  }
                : t
            ),
          },
          activities: syncActivityTitles(prev.activities, editingTx.id, nextTitle, prevTitle, 'finance'),
        }),
        { module: 'finance', action: 'Memperbarui transaksi', title: nextTitle, refId: editingTx.id, refType: 'transaction' }
      );
      showToast(isEn ? 'Transaction updated.' : 'Transaksi diperbarui.');
    } else {
      const newTx: Transaction = {
        id: generateId(),
        type: txForm.type,
        amount,
        category: txForm.category.trim() || 'Lainnya',
        walletId: txForm.walletId,
        date: txForm.date,
        note: txForm.note.trim(),
        createdAt: now,
      };
      updateData(
        (prev) => ({
          ...prev,
          finance: { ...prev.finance, transactions: [newTx, ...prev.finance.transactions] },
        }),
        { module: 'finance', action: txForm.type === 'pemasukan' ? 'Mencatat pemasukan' : 'Mencatat pengeluaran', title: `${newTx.category} (${formatCurrency(amount)})`, refId: newTx.id, refType: 'transaction' }
      );
      showToast(isEn ? 'Transaction recorded.' : 'Transaksi dicatat.');
    }
    setTxModal(false);
  };

  const deleteTransaction = (tx: Transaction) => {
    requestConfirm({
      title: isEn ? 'Delete Transaction' : 'Hapus Transaksi',
      message: isEn
        ? `Delete ${translateStoredCategory(tx.category, resolvedLanguage)} transaction of ${formatCurrency(tx.amount)}?`
        : `Hapus transaksi ${tx.category} sebesar ${formatCurrency(tx.amount)}?`,
      onConfirm: () => {
        updateData((prev) => {
          const title = `${tx.category} (${formatCurrency(tx.amount)})`;
          const { kept, removed } = partitionActivities(prev.activities, {
            refIds: [tx.id],
            module: 'finance',
            title,
          });
          const trashItem = createTrashItem({
            type: 'transaction',
            module: 'finance',
            title: `${translateStoredCategory(tx.category, resolvedLanguage)} (${formatCurrency(tx.amount)})`,
            subtitle: `${tx.type === 'pemasukan' ? (isEn ? 'Income' : 'Pemasukan') : isEn ? 'Expense' : 'Pengeluaran'} · ${formatDate(tx.date, data.settings.dateFormat, resolvedLanguage)}${tx.note ? ` · ${tx.note}` : ''}`,
            payload: tx,
            related: { activities: removed },
          });
          return {
            ...prev,
            finance: {
              ...prev.finance,
              transactions: prev.finance.transactions.filter((t) => t.id !== tx.id),
            },
            activities: kept,
            trash: [trashItem, ...(prev.trash || [])],
          };
        });
      },
    });
  };

  const saveWallet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!walletForm.name.trim()) {
      setFormError(isEn ? 'Wallet/account name is required.' : 'Nama dompet/rekening wajib diisi.');
      return;
    }
    const init = parseFormattedNumber(walletForm.initialBalance);
    if (editingWallet) {
      const nextName = walletForm.name.trim();
      updateData((prev) => ({
        ...prev,
        finance: {
          ...prev.finance,
          wallets: prev.finance.wallets.map((w) =>
            w.id === editingWallet.id
              ? { ...w, name: nextName, type: walletForm.type, initialBalance: init }
              : w
          ),
        },
        activities: syncActivityTitles(prev.activities, editingWallet.id, nextName, editingWallet.name, 'finance'),
      }));
      showToast(isEn ? 'Wallet updated.' : 'Dompet diperbarui.');
    } else {
      const nw: Wallet = {
        id: generateId(),
        name: walletForm.name.trim(),
        type: walletForm.type,
        initialBalance: init,
        createdAt: new Date().toISOString(),
      };
      updateData(
        (prev) => ({
          ...prev,
          finance: { ...prev.finance, wallets: [...prev.finance.wallets, nw] },
        }),
        { module: 'finance', action: 'Menambah dompet', title: nw.name, refId: nw.id, refType: 'wallet' }
      );
      showToast(isEn ? 'Wallet added.' : 'Dompet ditambahkan.');
    }
    setWalletModal(false);
  };

  const openBudgetCreate = () => {
    setEditingBudget(null);
    setBudgetForm({
      category: '',
      month: selectedMonth,
      limitAmount: '',
      targetPercent: '',
      linkedCategories: [],
    });
    setFormError('');
    setBudgetModal(true);
  };

  const saveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = budgetForm.category.trim();
    if (!cleanName) {
      setFormError(isEn ? 'Budget name is required.' : 'Nama anggaran wajib diisi.');
      return;
    }
    const limitAmount = parseFormattedNumber(budgetForm.limitAmount);
    if (!limitAmount || limitAmount <= 0) {
      setFormError(isEn ? 'Budget limit must be greater than 0.' : 'Batas anggaran harus lebih dari 0.');
      return;
    }
    const pctNum = Number(budgetForm.targetPercent);
    const validPct = Number.isFinite(pctNum) && pctNum > 0 ? Math.min(100, Math.round(pctNum)) : undefined;
    const linked = budgetForm.linkedCategories.length > 0 ? budgetForm.linkedCategories : undefined;

    if (editingBudget) {
      updateData((prev) => ({
        ...prev,
        finance: {
          ...prev.finance,
          budgets: prev.finance.budgets.map((b) =>
            b.id === editingBudget.id
              ? {
                  ...b,
                  category: cleanName,
                  month: budgetForm.month,
                  limitAmount,
                  linkedCategories: linked,
                  targetPercent: validPct,
                }
              : b
          ),
        },
      }));
      showToast(isEn ? 'Budget updated.' : 'Anggaran diperbarui.');
    } else {
      const nb: BudgetItem = {
        id: generateId(),
        category: cleanName,
        month: budgetForm.month,
        limitAmount,
        ...(linked ? { linkedCategories: linked } : {}),
        ...(validPct !== undefined ? { targetPercent: validPct } : {}),
      };
      updateData(
        (prev) => ({
          ...prev,
          finance: { ...prev.finance, budgets: [...prev.finance.budgets, nb] },
        }),
        {
          module: 'finance',
          action: 'Menambah anggaran',
          title: `${nb.category} (${formatCurrency(nb.limitAmount)})`,
          refId: nb.id,
          refType: 'budget',
        }
      );
      showToast(isEn ? 'Custom budget saved.' : 'Anggaran disimpan.');
    }
    setBudgetModal(false);
  };

  const saveSaving = (e: React.FormEvent) => {
    e.preventDefault();
    const targetAmount = parseFormattedNumber(savingForm.targetAmount);
    const savedAmount = Math.max(0, parseFormattedNumber(savingForm.savedAmount));
    if (!savingForm.name.trim() || !targetAmount || targetAmount <= 0) {
      setFormError(isEn ? 'Savings goal name and valid target are required.' : 'Nama dan target tabungan harus diisi dengan benar.');
      return;
    }
    if (editingSaving) {
      updateData((prev) => ({
        ...prev,
        finance: {
          ...prev.finance,
          savingsGoals: prev.finance.savingsGoals.map((s) =>
            s.id === editingSaving.id
              ? {
                  ...s,
                  name: savingForm.name.trim(),
                  targetAmount,
                  savedAmount,
                  targetDate: savingForm.targetDate,
                  note: savingForm.note.trim(),
                }
              : s
          ),
        },
      }));
      showToast(isEn ? 'Savings goal updated.' : 'Target tabungan diperbarui.');
    } else {
      const ns: SavingsGoal = {
        id: generateId(),
        name: savingForm.name.trim(),
        targetAmount,
        savedAmount,
        targetDate: savingForm.targetDate,
        note: savingForm.note.trim(),
        createdAt: new Date().toISOString(),
      };
      updateData(
        (prev) => ({
          ...prev,
          finance: { ...prev.finance, savingsGoals: [...prev.finance.savingsGoals, ns] },
        }),
        {
          module: 'finance',
          action: 'Menambah target tabungan',
          title: ns.name,
          refId: ns.id,
          refType: 'saving',
        }
      );
      showToast(isEn ? 'Savings goal added.' : 'Target tabungan ditambahkan.');
    }
    setSavingModal(false);
  };

  const handleSavingMove = (e: React.FormEvent) => {
    e.preventDefault();
    if (!savingMoveTarget) return;
    const amt = parseFormattedNumber(savingMoveForm.amount);
    if (!amt || amt <= 0) {
      setFormError(isEn ? 'Enter a valid amount.' : 'Masukkan nominal yang valid.');
      return;
    }
    const isDeposit = savingMoveForm.action === 'setor';
    const nextSaved = isDeposit
      ? savingMoveTarget.savedAmount + amt
      : Math.max(0, savingMoveTarget.savedAmount - amt);

    const linkedTx: Transaction | null = savingMoveForm.recordTx
      ? {
          id: generateId(),
          type: isDeposit ? 'pengeluaran' : 'pemasukan',
          amount: amt,
          category: isDeposit ? 'Tabungan' : 'Lainnya',
          walletId: savingMoveForm.walletId,
          date: getTodayISO(),
          note: isEn
            ? `${isDeposit ? 'Deposit to' : 'Withdraw from'} savings: ${savingMoveTarget.name}`
            : `${isDeposit ? 'Setor ke' : 'Tarik dari'} tabungan: ${savingMoveTarget.name}`,
          createdAt: new Date().toISOString(),
        }
      : null;

    updateData(
      (prev) => ({
        ...prev,
        finance: {
          ...prev.finance,
          savingsGoals: prev.finance.savingsGoals.map((s) =>
            s.id === savingMoveTarget.id ? { ...s, savedAmount: nextSaved } : s
          ),
          transactions: linkedTx ? [linkedTx, ...prev.finance.transactions] : prev.finance.transactions,
        },
      }),
      {
        module: 'finance',
        action: isDeposit ? 'Setor tabungan' : 'Tarik tabungan',
        title: `${savingMoveTarget.name} (${formatCurrency(amt)})`,
        refId: linkedTx ? linkedTx.id : savingMoveTarget.id,
        refType: linkedTx ? 'transaction' : 'saving',
      }
    );
    setSavingMoveTarget(null);
    showToast(
      linkedTx
        ? isEn
          ? 'Savings updated and recorded in transactions.'
          : 'Tabungan diperbarui dan dicatat ke riwayat transaksi.'
        : isEn
        ? 'Savings amount updated.'
        : 'Nominal tabungan diperbarui.'
    );
  };

  const saveDebt = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFormattedNumber(debtForm.amount);
    if (!debtForm.person.trim() || !amount || amount <= 0) {
      setFormError(isEn ? 'Party name and valid amount are required.' : 'Nama pihak dan nominal wajib diisi.');
      return;
    }
    const normalizedReminder = normalizeReminderForSave(
      debtReminder,
      debtForm.dueDate || getTodayISO(),
      '09:00'
    );
    if (editingDebt) {
      updateData((prev) => ({
        ...prev,
        finance: {
          ...prev.finance,
          debts: prev.finance.debts.map((d) =>
            d.id === editingDebt.id
              ? {
                  ...d,
                  person: debtForm.person.trim(),
                  type: debtForm.type,
                  amount,
                  dueDate: debtForm.dueDate,
                  note: debtForm.note.trim(),
                  reminder: normalizedReminder,
                }
              : d
          ),
        },
      }));
      showToast(isEn ? 'Debt/receivable record updated.' : 'Catatan utang/piutang diperbarui.');
    } else {
      const nd: DebtItem = {
        id: generateId(),
        person: debtForm.person.trim(),
        type: debtForm.type,
        amount,
        dueDate: debtForm.dueDate,
        isPaid: false,
        note: debtForm.note.trim(),
        reminder: normalizedReminder,
        createdAt: new Date().toISOString(),
      };
      updateData(
        (prev) => ({
          ...prev,
          finance: { ...prev.finance, debts: [...prev.finance.debts, nd] },
        }),
        {
          module: 'finance',
          action: nd.type === 'utang' ? 'Mencatat utang' : 'Mencatat piutang',
          title: `${nd.person} (${formatCurrency(nd.amount)})`,
          refId: nd.id,
          refType: 'debt',
        }
      );
      showToast(isEn ? 'Debt/receivable record added.' : 'Catatan utang/piutang ditambahkan.');
    }
    setDebtModal(false);
  };

  const handleSettleDebt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleDebtTarget) return;
    const txType: Transaction['type'] = settleDebtTarget.type === 'utang' ? 'pengeluaran' : 'pemasukan';
    const linkedTx: Transaction | null = settleRecordTx
      ? {
          id: generateId(),
          type: txType,
          amount: settleDebtTarget.amount,
          category: settleDebtTarget.type === 'utang' ? 'Tagihan & Utilitas' : 'Lainnya',
          walletId: settleWalletId,
          date: getTodayISO(),
          note: isEn
            ? `${settleDebtTarget.type === 'utang' ? 'Repaid debt to' : 'Received payment from'} ${settleDebtTarget.person}`
            : `${settleDebtTarget.type === 'utang' ? 'Bayar utang ke' : 'Terima piutang dari'} ${settleDebtTarget.person}`,
          createdAt: new Date().toISOString(),
        }
      : null;

    updateData(
      (prev) => ({
        ...prev,
        finance: {
          ...prev.finance,
          debts: prev.finance.debts.map((d) => (d.id === settleDebtTarget.id ? { ...d, isPaid: true } : d)),
          transactions: linkedTx ? [linkedTx, ...prev.finance.transactions] : prev.finance.transactions,
        },
      }),
      {
        module: 'finance',
        action: 'Melunasi catatan utang/piutang',
        title: `${settleDebtTarget.person} (${formatCurrency(settleDebtTarget.amount)})`,
        refId: linkedTx ? linkedTx.id : settleDebtTarget.id,
        refType: linkedTx ? 'transaction' : 'debt',
      }
    );
    setSettleDebtTarget(null);
    showToast(
      linkedTx
        ? isEn
          ? 'Marked as paid and recorded in transactions.'
          : 'Ditandai lunas dan dicatat ke transaksi.'
        : isEn
        ? 'Marked as paid.'
        : 'Ditandai lunas.'
    );
  };

  const saveSub = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFormattedNumber(subForm.amount);
    if (!subForm.name.trim() || !amount || amount <= 0) {
      setFormError(isEn ? 'Bill name and amount are required.' : 'Nama tagihan dan biaya wajib diisi.');
      return;
    }
    const normalizedReminder = normalizeReminderForSave(
      subReminder,
      subForm.nextDate || getTodayISO(),
      '09:00'
    );
    if (editingSub) {
      updateData((prev) => ({
        ...prev,
        finance: {
          ...prev.finance,
          subscriptions: prev.finance.subscriptions.map((s) =>
            s.id === editingSub.id
              ? { ...s, ...subForm, name: subForm.name.trim(), amount, reminder: normalizedReminder }
              : s
          ),
        },
      }));
      showToast(isEn ? 'Recurring bill updated.' : 'Tagihan rutin diperbarui.');
    } else {
      const nsub: FinanceSubscription = {
        id: generateId(),
        name: subForm.name.trim(),
        amount,
        cycle: subForm.cycle,
        walletId: subForm.walletId,
        nextDate: subForm.nextDate,
        status: subForm.status,
        reminder: normalizedReminder,
        createdAt: new Date().toISOString(),
      };
      updateData(
        (prev) => ({
          ...prev,
          finance: { ...prev.finance, subscriptions: [...prev.finance.subscriptions, nsub] },
        }),
        {
          module: 'finance',
          action: 'Menambah tagihan rutin',
          title: nsub.name,
          refId: nsub.id,
          refType: 'subscription',
        }
      );
      showToast(isEn ? 'Recurring bill added.' : 'Tagihan rutin ditambahkan.');
    }
    setSubModal(false);
  };

  const paySubNow = (sub: FinanceSubscription) => {
    const dt = new Date(sub.nextDate + 'T00:00:00');
    if (sub.cycle === 'bulanan') dt.setMonth(dt.getMonth() + 1);
    else dt.setFullYear(dt.getFullYear() + 1);
    const nextISO = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    const targetWallet = sub.walletId || data.finance.wallets[0]?.id || '';
    const newTx: Transaction = {
      id: generateId(),
      type: 'pengeluaran',
      amount: sub.amount,
      category: 'Tagihan & Utilitas',
      walletId: targetWallet,
      date: getTodayISO(),
      note: isEn ? `Recurring bill payment: ${sub.name}` : `Pembayaran tagihan rutin: ${sub.name}`,
      createdAt: new Date().toISOString(),
    };
    updateData(
      (prev) => ({
        ...prev,
        finance: {
          ...prev.finance,
          transactions: [newTx, ...prev.finance.transactions],
          subscriptions: prev.finance.subscriptions.map((s) =>
            s.id === sub.id ? { ...s, nextDate: nextISO } : s
          ),
        },
      }),
      { module: 'finance', action: 'Mencatat pengeluaran', title: sub.name, refId: newTx.id, refType: 'transaction' }
    );
    showToast(
      isEn
        ? `Payment for "${sub.name}" recorded as an expense.`
        : `Pembayaran "${sub.name}" dicatat sebagai pengeluaran.`
    );
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-lg sm:text-2xl font-bold text-[#14162D] dark:text-[#F0F2FF]">
          {isEn ? 'Finance' : 'Keuangan'}
        </h2>
        <div className="flex items-center gap-2 shrink-0">
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="editorial-input min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3.5 py-1.5 text-xs"
            aria-label={isEn ? 'Select month' : 'Pilih bulan'}
          />
          <button
            type="button"
            onClick={() => openTxCreate('pengeluaran')}
            className="editorial-btn editorial-primary w-9 h-9 sm:w-10 sm:h-10 p-0 cursor-pointer shrink-0"
            title={isEn ? 'New Transaction' : 'Transaksi Baru'}
            aria-label={isEn ? 'New Transaction' : 'Transaksi Baru'}
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Ringkasan Keuangan Terintegrasi */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5 items-stretch">
        <button
          type="button"
          onClick={() => setTab('wallets')}
          className={`pastel-sky interactive-tile text-left p-3.5 sm:p-5 flex flex-col justify-between min-w-0 h-full cursor-pointer ${
            tab === 'wallets' ? 'ring-2 ring-[#3B9EE8] dark:ring-[#87BAFA]' : ''
          }`}
        >
          <p className="text-[11px] sm:text-xs font-semibold text-[#285B8E] dark:text-[#87BAFA]">
            {isEn ? 'Wallets' : 'Dompet'} ({data.finance.wallets.length})
          </p>
          <p className="text-base sm:text-lg font-bold font-mono text-[#14162D] dark:text-[#F0F2FF] mt-1 tabular-nums truncate">
            {formatCurrency(totalBalance)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setTab('overview')}
          className={`pastel-sage interactive-tile text-left p-3.5 sm:p-5 flex flex-col justify-between min-w-0 h-full cursor-pointer ${
            tab === 'overview' ? 'ring-2 ring-[#0D9D8E] dark:ring-[#6DE2D5]' : ''
          }`}
        >
          <p className="text-[11px] sm:text-xs font-semibold text-[#0D9D8E] dark:text-[#6DE2D5]">
            {isEn ? 'Cash Flow' : 'Arus Kas'}
          </p>
          <p className={`text-base sm:text-lg font-bold font-mono mt-1 tabular-nums truncate ${monthStats.net >= 0 ? 'text-[#0D9D8E] dark:text-[#6DE2D5]' : 'text-[#B83259] dark:text-[#F69AB6]'}`}>
            {monthStats.net >= 0 ? '+' : ''}{formatCurrency(monthStats.net)}
          </p>
          <p className="text-[10px] sm:text-[11px] text-[#4B5174] dark:text-[#BFC4E2] mt-0.5 sm:mt-1 tabular-nums truncate">
            +{formatCurrency(monthStats.income)} · -{formatCurrency(monthStats.expense)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setTab(integratedSummary.budgetCount > 0 ? 'budgets' : 'savings')}
          className={`pastel-amber interactive-tile text-left p-3.5 sm:p-5 flex flex-col justify-between min-w-0 h-full cursor-pointer ${
            tab === 'budgets' || tab === 'savings' ? 'ring-2 ring-[#E08724] dark:ring-[#F2C179]' : ''
          }`}
        >
          <p className="text-[11px] sm:text-xs font-semibold text-[#9C5C1A] dark:text-[#F2C179]">
            {isEn ? 'Savings' : 'Tabungan'}
          </p>
          <p className="text-base sm:text-lg font-bold font-mono text-[#14162D] dark:text-[#F0F2FF] mt-1 tabular-nums truncate">
            {formatCurrency(integratedSummary.totalSaved)}
          </p>
          <p className="text-[10px] sm:text-[11px] text-[#4B5174] dark:text-[#BFC4E2] mt-0.5 sm:mt-1 tabular-nums truncate">
            {integratedSummary.budgetCount > 0
              ? `${isEn ? 'Spent' : 'Terpakai'} ${formatCurrency(integratedSummary.totalBudgetSpent)}`
              : `${data.finance.savingsGoals.length} ${isEn ? 'goals' : 'target'}`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setTab(integratedSummary.unpaidDebts > 0 || integratedSummary.unpaidReceivables > 0 ? 'debts' : 'subscriptions')}
          className={`pastel-rose interactive-tile text-left p-3.5 sm:p-5 flex flex-col justify-between min-w-0 h-full cursor-pointer ${
            tab === 'debts' || tab === 'subscriptions' ? 'ring-2 ring-[#E24A72] dark:ring-[#F69AB6]' : ''
          }`}
        >
          <p className="text-[11px] sm:text-xs font-semibold text-[#B83259] dark:text-[#F69AB6]">
            {isEn ? 'Debts & Bills' : 'Utang & Tagihan'}
          </p>
          <p className="text-base sm:text-lg font-bold font-mono text-[#B83259] dark:text-[#F69AB6] mt-1 tabular-nums truncate">
            {formatCurrency(integratedSummary.unpaidDebts)}
          </p>
          <p className="text-[10px] sm:text-[11px] text-[#4B5174] dark:text-[#BFC4E2] mt-0.5 sm:mt-1 tabular-nums truncate">
            {isEn ? 'Receivables' : 'Piutang'} {formatCurrency(integratedSummary.unpaidReceivables)} · {integratedSummary.activeSubCount} {isEn ? 'bills' : 'tagihan'}
          </p>
        </button>
      </div>

      {/* Sub-navigation dropdown */}
      <div className="flex items-center gap-2">
        <label htmlFor="finance-tab-select" className="text-xs font-semibold text-[#7C82A6] dark:text-[#858CB2] shrink-0">
          {isEn ? 'Section' : 'Bagian'}
        </label>
        <DropdownSelect
          id="finance-tab-select"
          value={tab}
          onChange={(val) => setTab(val as FinanceTab)}
          ariaLabel={isEn ? 'Section' : 'Bagian'}
          className="px-3.5 py-2 text-xs sm:text-sm font-semibold"
          options={[
            { value: 'overview', label: isEn ? 'Transactions' : 'Transaksi' },
            { value: 'wallets', label: isEn ? 'Wallets' : 'Dompet' },
            { value: 'budgets', label: isEn ? 'Budgets' : 'Anggaran' },
            { value: 'savings', label: isEn ? 'Savings' : 'Tabungan' },
            { value: 'debts', label: isEn ? 'Debt & Lent' : 'Utang & Piutang' },
            { value: 'subscriptions', label: isEn ? 'Bills' : 'Tagihan' },
          ]}
        />
      </div>

      {/* TAB 1: Unified Quick Capture & Transactions */}
      {tab === 'overview' && (
        <div className="space-y-5 sm:space-y-6">
          <form
            onSubmit={handleQuickTxSubmit}
            className="card-tasks-vibrant p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <label htmlFor="quick-tx-type" className="text-xs font-semibold text-[#7C82A6] dark:text-[#858CB2] shrink-0">
                {isEn ? 'Type' : 'Jenis'}
              </label>
              <DropdownSelect
                id="quick-tx-type"
                value={quickTxType}
                onChange={(val) => handleQuickTxTypeChange(val as 'pengeluaran' | 'pemasukan')}
                ariaLabel={isEn ? 'Type' : 'Jenis'}
                className="px-3.5 py-1.5 text-xs sm:text-sm font-semibold"
                options={[
                  { value: 'pengeluaran', label: isEn ? 'Expense' : 'Pengeluaran' },
                  { value: 'pemasukan', label: isEn ? 'Income' : 'Pemasukan' },
                ]}
              />
            </div>

            <div className="flex flex-col lg:flex-row gap-2 sm:gap-2.5 items-stretch lg:items-center">
              <input
                type="text"
                value={quickTxNote}
                onChange={(e) => handleQuickTxNoteChange(e.target.value)}
                placeholder={
                  quickTxType === 'pengeluaran'
                    ? isEn
                      ? 'Description (e.g., Lunch, Fuel, Electricity)...'
                      : 'Keterangan (contoh: Makan siang, Bensin, Listrik)...'
                    : isEn
                    ? 'Description (e.g., Monthly salary, Project bonus)...'
                    : 'Keterangan (contoh: Gaji bulanan, Bonus proyek)...'
                }
                className="editorial-input flex-1 px-3.5 py-2 sm:py-2.5 text-sm"
              />
              <DropdownSelect
                value={quickTxCat}
                onChange={(val) => setQuickTxCat(val)}
                ariaLabel={isEn ? 'Transaction category' : 'Kategori transaksi'}
                className="px-3.5 py-2 sm:py-2.5 text-xs"
                options={(quickTxType === 'pengeluaran' ? EXPENSE_CATS : INCOME_CATS).map((c) => ({
                  value: c,
                  label: translateStoredCategory(c, resolvedLanguage),
                }))}
              />
              {data.finance.wallets.length > 0 && (
                <DropdownSelect
                  value={quickTxWallet}
                  onChange={(val) => setQuickTxWallet(val)}
                  ariaLabel={isEn ? 'Select wallet' : 'Pilih dompet'}
                  className="px-3.5 py-2 sm:py-2.5 text-xs"
                  options={[
                    { value: '', label: isEn ? 'No Wallet' : 'Tanpa Dompet' },
                    ...data.finance.wallets.map((w) => ({ value: w.id, label: w.name })),
                  ]}
                />
              )}
              <input
                type="text"
                inputMode="numeric"
                value={quickTxAmount}
                onChange={(e) => setQuickTxAmount(formatThousandDots(e.target.value))}
                placeholder={isEn ? 'Amount (Rp)' : 'Nominal (Rp)'}
                className="editorial-input lg:w-40 px-3.5 py-2 sm:py-2.5 text-sm font-mono tabular-nums"
              />
              <button
                type="submit"
                className={`editorial-btn px-4 py-2 sm:py-2.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  quickTxType === 'pemasukan' ? 'btn-income' : 'btn-expense'
                }`}
              >
                + {isEn ? 'Save' : 'Simpan'}
              </button>
            </div>
          </form>

          {/* Anggaran Kustom Bulan Ini */}
          <div className="paper-card p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-[#14162D] dark:text-[#F0F2FF]">
                  {isEn ? 'Monthly Budgets' : 'Anggaran Bulan Ini'}
                </h3>
                <p className="text-xs text-[#7C82A6] dark:text-[#858CB2] mt-0.5 tabular-nums">
                  {customBudgetOverview.monthBudgets.length > 0
                    ? `${isEn ? 'Total budget:' : 'Total anggaran:'} ${formatCurrency(customBudgetOverview.totalLimit)}`
                    : isEn
                    ? 'Create budgets with your own names and limits.'
                    : 'Buat anggaran dengan nama dan batas nominal bebas.'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTab('budgets')}
                  className="editorial-btn editorial-secondary px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  {isEn ? 'Manage' : 'Kelola'}
                </button>
                <button
                  type="button"
                  onClick={openBudgetCreate}
                  className="editorial-btn editorial-primary px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  + {isEn ? 'Add Budget' : 'Atur Anggaran'}
                </button>
              </div>
            </div>

            {customBudgetOverview.monthBudgets.length === 0 ? (
              <div className="paper-well p-3.5 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[#7C82A6] dark:text-[#858CB2]">
                  {isEn
                    ? 'No custom budgets for this month yet. Set your own spending limits anytime.'
                    : 'Belum ada anggaran untuk bulan ini. Kamu bisa tentukan sendiri nama & batasnya.'}
                </p>
                {monthStats.income > 0 && (
                  <div className="text-xs font-mono font-semibold text-[#14162D] dark:text-[#F0F2FF] tabular-nums">
                    {isEn ? 'Safe daily limit:' : 'Batas aman/hari:'} {formatCurrency(customBudgetOverview.safeDaily)}
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 items-center">
                {customBudgetOverview.monthBudgets.slice(0, 3).map((b) => {
                  const spent = getBudgetSpent(b, data.finance.transactions);
                  const pct = b.limitAmount > 0 ? Math.min(100, Math.round((spent / b.limitAmount) * 100)) : 0;
                  const over = spent > b.limitAmount;
                  const displayName = translateStoredCategory(b.category, resolvedLanguage);
                  return (
                    <div key={b.id} className="space-y-1.5">
                      <div className="flex justify-between gap-2 text-xs">
                        <span className="text-[#4B5174] dark:text-[#BFC4E2] font-medium truncate">{displayName}</span>
                        <span className="font-mono font-semibold text-[#14162D] dark:text-[#F0F2FF] tabular-nums shrink-0">
                          {formatCurrency(spent)}
                        </span>
                      </div>
                      <div className="w-full h-2 bg-[#ECEFFE] dark:bg-[#23284A] rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${over ? 'bg-[#E24A72]' : 'bg-gradient-to-r from-[#746DF0] to-[#4FB4D6]'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-[#7C82A6] dark:text-[#858CB2] tabular-nums">
                        {isEn ? 'Limit:' : 'Batas:'} {formatCurrency(b.limitAmount)}
                        {b.targetPercent ? ` (${b.targetPercent}%)` : ''}
                      </p>
                    </div>
                  );
                })}

                <div className="obs-row p-3.5 sm:p-4">
                  <p className="text-[11px] font-medium opacity-85">{isEn ? 'Daily Limit' : 'Batas Harian'}</p>
                  <p className="text-base sm:text-lg font-bold font-mono mt-0.5 tabular-nums">
                    {formatCurrency(customBudgetOverview.safeDaily)}
                  </p>
                  <p className="text-[11px] opacity-85">
                    {customBudgetOverview.monthBudgets.length > 3
                      ? isEn
                        ? `+${customBudgetOverview.monthBudgets.length - 3} more budgets`
                        : `+${customBudgetOverview.monthBudgets.length - 3} anggaran lainnya`
                      : isEn
                      ? `For next ${customBudgetOverview.daysLeft} days`
                      : `Untuk ${customBudgetOverview.daysLeft} hari tersisa`}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-stretch">
            <div className="lg:col-span-7 min-w-0 paper-card p-4 sm:p-6 h-full">
              <h3 className="font-display text-sm sm:text-base font-bold text-[#14162D] dark:text-[#F0F2FF] mb-3 sm:mb-4">
                {isEn ? 'Cash Flow (6 Months)' : 'Arus Kas (6 Bulan)'}
              </h3>
              <SimpleBarChart
                data={cashflow6Months}
                height={180}
                lang={resolvedLanguage}
                valueFormatter={(v) => formatCurrency(v)}
                emptyText={isEn ? 'No transaction data yet.' : 'Belum ada data transaksi.'}
                selectedIndex={chartDrilldown?.kind === 'month' ? chartDrilldown.index : null}
                onBarClick={(_, idx) => {
                  const m = cashflow6Months[idx];
                  if (m) setChartDrilldown({ kind: 'month', index: idx, label: m.fullLabel, monthKey: m.monthKey });
                }}
              />
            </div>
            <div className="lg:col-span-5 min-w-0 paper-card p-4 sm:p-6 h-full">
              <h3 className="font-display text-sm sm:text-base font-bold text-[#14162D] dark:text-[#F0F2FF] mb-3 sm:mb-4">
                {isEn ? 'Expenses by Category' : 'Pengeluaran per Kategori'}
              </h3>
              <SimpleDonutChart
                slices={expenseByCategory}
                lang={resolvedLanguage}
                valueFormatter={(v) => formatCurrency(v)}
                emptyText={isEn ? 'No expenses recorded yet.' : 'Belum ada pengeluaran.'}
                selectedIndex={chartDrilldown?.kind === 'category' ? chartDrilldown.index : null}
                onSliceClick={(_, idx) => {
                  const item = expenseByCategory[idx];
                  if (item) setChartDrilldown({ kind: 'category', index: idx, category: item.rawCategory });
                }}
              />
            </div>
          </div>

          {/* Transaction History */}
          <div className="paper-card p-4 sm:p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <h3 className="font-display text-base font-bold text-[#14162D] dark:text-[#F0F2FF]">
                {isEn ? 'Transaction History' : 'Riwayat Transaksi'}
              </h3>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full md:w-auto">
                <input
                  type="text"
                  value={txSearch}
                  onChange={(e) => setTxSearch(e.target.value)}
                  placeholder={isEn ? 'Search transactions...' : 'Cari transaksi...'}
                  className="editorial-input w-full sm:w-44 md:w-48 px-3.5 py-2 sm:py-1.5 text-xs"
                />
                <div className={`grid ${data.finance.wallets.length > 0 ? 'grid-cols-2' : 'grid-cols-1'} sm:flex items-center gap-2 shrink-0`}>
                  <DropdownSelect
                    value={txFilterType}
                    onChange={(val) => setTxFilterType(val as typeof txFilterType)}
                    ariaLabel={isEn ? 'Filter transaction type' : 'Filter jenis transaksi'}
                    className="w-full sm:w-auto px-3 sm:px-3.5 py-2 sm:py-1.5 text-xs"
                    options={[
                      { value: 'semua', label: isEn ? 'All Types' : 'Semua Jenis' },
                      { value: 'pemasukan', label: isEn ? 'Income' : 'Pemasukan' },
                      { value: 'pengeluaran', label: isEn ? 'Expense' : 'Pengeluaran' },
                    ]}
                  />
                  {data.finance.wallets.length > 0 && (
                    <DropdownSelect
                      value={txFilterWallet}
                      onChange={(val) => setTxFilterWallet(val)}
                      ariaLabel={isEn ? 'Filter wallet' : 'Filter dompet'}
                      className="w-full sm:w-auto px-3 sm:px-3.5 py-2 sm:py-1.5 text-xs"
                      options={[
                        { value: 'semua', label: isEn ? 'All Wallets' : 'Semua Dompet' },
                        ...data.finance.wallets.map((w) => ({ value: w.id, label: w.name })),
                      ]}
                    />
                  )}
                </div>
              </div>
            </div>

            {filteredTx.length === 0 ? (
              <EmptyState
                icon={Receipt}
                title={isEn ? 'No transactions yet' : 'Belum ada transaksi'}
                description={isEn ? 'Record income or expenses to start tracking your finances.' : 'Catat pemasukan atau pengeluaran untuk mulai memantau keuangan.'}
                actionLabel={isEn ? 'New Transaction' : 'Transaksi Baru'}
                onAction={() => openTxCreate('pengeluaran')}
              />
            ) : (
              <div className="divide-y divide-[#DCE1F7] dark:divide-[#293052]">
                {filteredTx.map((tx) => {
                  const walletName = data.finance.wallets.find((w) => w.id === tx.walletId)?.name || (isEn ? 'No Wallet' : 'Tanpa Dompet');
                  const isIncome = tx.type === 'pemasukan';
                  return (
                    <div key={tx.id} className="py-3 sm:py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 interactive-row px-2 -mx-2 rounded-xl">
                      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                        <div
                          className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center shrink-0 ${
                            isIncome
                              ? 'bg-[#DFF8F2] text-[#0D9D8E] dark:bg-[#14302D] dark:text-[#6DE2D5]'
                              : 'bg-[#FFE6EE] text-[#B83259] dark:bg-[#311A28] dark:text-[#F69AB6]'
                          }`}
                        >
                          {isIncome ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#14162D] dark:text-[#F0F2FF] truncate">
                            {translateStoredCategory(tx.category, resolvedLanguage)}
                          </p>
                          <p className="text-xs text-[#7C82A6] dark:text-[#858CB2] truncate tabular-nums">
                            {formatDate(tx.date, data.settings.dateFormat, resolvedLanguage)} · {walletName}
                            {tx.note ? ` · ${tx.note}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`text-sm font-mono font-semibold tabular-nums mr-1.5 ${
                            isIncome ? 'text-[#0D9D8E] dark:text-[#6DE2D5]' : 'text-[#B83259] dark:text-[#F69AB6]'
                          }`}
                        >
                          {isIncome ? '+' : '-'}{formatCurrency(tx.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTx(tx);
                            setTxForm({
                              type: tx.type,
                              amount: formatThousandDots(tx.amount),
                              category: tx.category,
                              walletId: tx.walletId,
                              date: tx.date,
                              note: tx.note,
                            });
                            setFormError('');
                            setTxModal(true);
                          }}
                          className="btn-edit-icon w-8 h-8 cursor-pointer"
                          aria-label={isEn ? 'Edit transaction' : 'Ubah transaksi'}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteTransaction(tx)}
                          className="btn-danger-ghost w-8 h-8 cursor-pointer"
                          aria-label={isEn ? 'Delete transaction' : 'Hapus transaksi'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Wallets */}
      {tab === 'wallets' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setEditingWallet(null);
                setWalletForm({ name: '', type: 'Bank', initialBalance: '0' });
                setFormError('');
                setWalletModal(true);
              }}
              className="editorial-btn editorial-primary px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isEn ? 'New Wallet' : 'Dompet Baru'}</span>
            </button>
          </div>
          {data.finance.wallets.length === 0 ? (
            <EmptyState
              icon={WalletIcon}
              title={isEn ? 'No wallets yet' : 'Belum ada dompet'}
              description={isEn ? 'Add a bank account or cash wallet to track your balances.' : 'Tambahkan rekening atau dompet tunai untuk melacak saldo.'}
              actionLabel={isEn ? 'New Wallet' : 'Dompet Baru'}
              onAction={() => {
                setEditingWallet(null);
                setWalletForm({ name: '', type: 'Bank', initialBalance: '0' });
                setFormError('');
                setWalletModal(true);
              }}
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 items-stretch">
              {data.finance.wallets.map((w) => {
                const txCount = data.finance.transactions.filter((t) => t.walletId === w.id).length;
                return (
                  <div
                    key={w.id}
                    className="paper-card paper-card-hover p-4 sm:p-6 flex flex-col justify-between gap-4 h-full min-w-0"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-xs font-medium text-[#7C82A6] dark:text-[#858CB2]">{translateStoredCategory(w.type, resolvedLanguage)}</p>
                        <h3 className="font-display text-base font-bold text-[#14162D] dark:text-[#F0F2FF] mt-0.5">
                          {w.name}
                        </h3>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingWallet(w);
                            setWalletForm({ name: w.name, type: w.type, initialBalance: formatThousandDots(w.initialBalance) });
                            setFormError('');
                            setWalletModal(true);
                          }}
                          className="btn-edit-icon w-8 h-8 cursor-pointer"
                          aria-label={isEn ? 'Edit wallet' : 'Ubah dompet'}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            requestConfirm({
                              title: isEn ? 'Delete Wallet' : 'Hapus Dompet',
                              message: isEn
                                ? `Delete wallet "${w.name}"? Related transactions will not be deleted, but will be unlinked from this wallet.`
                                : `Hapus dompet "${w.name}"? Transaksi terkait tidak akan dihapus tetapi tidak lagi terhubung ke dompet ini.`,
                              onConfirm: () => {
                                updateData((prev) => {
                                  const { kept, removed } = partitionActivities(prev.activities, {
                                    refIds: [w.id],
                                    module: 'finance',
                                    title: w.name,
                                  });
                                  const trashItem = createTrashItem({
                                    type: 'wallet',
                                    module: 'finance',
                                    title: w.name,
                                    subtitle: isEn
                                      ? `Wallet · ${translateStoredCategory(w.type, resolvedLanguage)} · Initial balance ${formatCurrency(w.initialBalance)}`
                                      : `Dompet · ${w.type} · Saldo awal ${formatCurrency(w.initialBalance)}`,
                                    payload: w,
                                    related: { activities: removed },
                                  });
                                  return {
                                    ...prev,
                                    finance: {
                                      ...prev.finance,
                                      wallets: prev.finance.wallets.filter((x) => x.id !== w.id),
                                      transactions: prev.finance.transactions.map((tx) =>
                                        tx.walletId === w.id ? { ...tx, walletId: '' } : tx
                                      ),
                                      subscriptions: prev.finance.subscriptions.map((sub) =>
                                        sub.walletId === w.id ? { ...sub, walletId: '' } : sub
                                      ),
                                    },
                                    activities: kept,
                                    trash: [trashItem, ...(prev.trash || [])],
                                  };
                                });
                                if (txFilterWallet === w.id) setTxFilterWallet('semua');
                              },
                            })
                          }
                          className="btn-danger-ghost w-8 h-8 cursor-pointer"
                          aria-label={isEn ? 'Delete wallet' : 'Hapus dompet'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div>
                      <p className="text-2xl font-bold font-mono text-[#14162D] dark:text-[#F0F2FF] tabular-nums">
                        {formatCurrency(walletBalances[w.id] ?? w.initialBalance)}
                      </p>
                      <div className="flex items-center justify-between mt-2 text-xs">
                        <span className="text-[#7C82A6] dark:text-[#858CB2] tabular-nums">
                          {isEn ? 'Initial balance:' : 'Saldo awal:'} {formatCurrency(w.initialBalance)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setTxFilterWallet(w.id);
                            setTxFilterType('semua');
                            setTxSearch('');
                            setTab('overview');
                          }}
                          className="font-semibold text-[#746DF0] dark:text-[#9C96FB] hover:underline cursor-pointer tabular-nums"
                        >
                          {txCount} {isEn ? 'transactions' : 'transaksi'} &rarr;
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Custom Budgets */}
      {tab === 'budgets' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[#7C82A6] dark:text-[#858CB2]">
              {isEn
                ? 'Set your own budget names and monthly limits.'
                : 'Atur sendiri nama anggaran dan batas pengeluarannya per bulan.'}
            </p>
            <button
              type="button"
              onClick={openBudgetCreate}
              className="editorial-btn editorial-primary px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isEn ? 'New Budget' : 'Anggaran Baru'}</span>
            </button>
          </div>
          {data.finance.budgets.filter((b) => b.month === selectedMonth).length === 0 ? (
            <EmptyState
              icon={Receipt}
              title={isEn ? 'No budgets yet' : 'Belum ada anggaran'}
              description={
                isEn
                  ? 'Create budgets with any name and limit you need this month.'
                  : 'Buat anggaran dengan nama dan nominal bebas sesuai kebutuhanmu bulan ini.'
              }
              actionLabel={isEn ? 'New Budget' : 'Anggaran Baru'}
              onAction={openBudgetCreate}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 items-stretch">
              {data.finance.budgets
                .filter((b) => b.month === selectedMonth)
                .map((b) => {
                  const spent = getBudgetSpent(b, data.finance.transactions);
                  const pct = b.limitAmount > 0 ? Math.min(100, Math.round((spent / b.limitAmount) * 100)) : 0;
                  const over = spent > b.limitAmount;
                  const displayCat = translateStoredCategory(b.category, resolvedLanguage);
                  return (
                    <div
                      key={b.id}
                      className="paper-card paper-card-hover p-4 sm:p-6 space-y-3.5 h-full min-w-0"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-display text-sm sm:text-base font-bold text-[#14162D] dark:text-[#F0F2FF]">
                              {displayCat}
                            </h3>
                            {b.targetPercent && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-[#ECEBFF] dark:bg-[#23264A] text-[#5B52E5] dark:text-[#A5A1FA]">
                                {b.targetPercent}%
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#7C82A6] dark:text-[#858CB2] tabular-nums mt-0.5">
                            {isEn
                              ? `Spent: ${formatCurrency(spent)} of ${formatCurrency(b.limitAmount)}`
                              : `Terpakai: ${formatCurrency(spent)} dari ${formatCurrency(b.limitAmount)}`}
                          </p>
                          {b.linkedCategories && b.linkedCategories.length > 0 && (
                            <p className="text-[11px] text-[#7C82A6] dark:text-[#858CB2] mt-1">
                              {isEn ? 'Tracks:' : 'Kategori:'}{' '}
                              {b.linkedCategories.map((c) => translateStoredCategory(c, resolvedLanguage)).join(', ')}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingBudget(b);
                              setBudgetForm({
                                category: b.category,
                                month: b.month,
                                limitAmount: formatThousandDots(b.limitAmount),
                                targetPercent: b.targetPercent ? String(b.targetPercent) : '',
                                linkedCategories: b.linkedCategories || [],
                              });
                              setFormError('');
                              setBudgetModal(true);
                            }}
                            className="btn-edit-icon w-8 h-8 cursor-pointer"
                            aria-label={isEn ? 'Edit budget' : 'Ubah anggaran'}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              requestConfirm({
                                title: isEn ? 'Delete Budget' : 'Hapus Anggaran',
                                message: isEn ? `Delete "${displayCat}" budget?` : `Hapus anggaran "${b.category}"?`,
                                onConfirm: () => {
                                  updateData((prev) => {
                                    const trashItem = createTrashItem({
                                      type: 'budget',
                                      module: 'finance',
                                      title: b.category,
                                      subtitle: `${isEn ? 'Budget' : 'Anggaran'} ${b.month} · ${formatCurrency(b.limitAmount)}`,
                                      payload: b,
                                    });
                                    return {
                                      ...prev,
                                      finance: { ...prev.finance, budgets: prev.finance.budgets.filter((x) => x.id !== b.id) },
                                      trash: [trashItem, ...(prev.trash || [])],
                                    };
                                  });
                                },
                              })
                            }
                            className="btn-danger-ghost w-8 h-8 cursor-pointer"
                            aria-label={isEn ? 'Delete budget' : 'Hapus anggaran'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="w-full h-2 bg-[#ECEFFE] dark:bg-[#23284A] rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${over ? 'bg-[#E24A72]' : 'bg-gradient-to-r from-[#746DF0] to-[#4FB4D6]'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <p className={`font-semibold tabular-nums ${over ? 'text-[#B83259] dark:text-[#F69AB6]' : 'text-[#7C82A6] dark:text-[#858CB2]'}`}>
                          {over
                            ? isEn
                              ? `Exceeded limit by ${formatCurrency(spent - b.limitAmount)}`
                              : `Melebihi batas ${formatCurrency(spent - b.limitAmount)}`
                            : isEn
                            ? `Remaining: ${formatCurrency(b.limitAmount - spent)} (${100 - pct}%)`
                            : `Sisa anggaran: ${formatCurrency(b.limitAmount - spent)} (${100 - pct}%)`}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setTxSearch(
                              b.linkedCategories && b.linkedCategories.length === 1
                                ? b.linkedCategories[0]
                                : b.linkedCategories && b.linkedCategories.length > 1
                                ? ''
                                : b.category
                            );
                            setTxFilterType('pengeluaran');
                            setTxFilterWallet('semua');
                            setTab('overview');
                          }}
                          className="text-[#746DF0] dark:text-[#9C96FB] font-semibold hover:underline cursor-pointer shrink-0"
                        >
                          {isEn ? 'View details' : 'Lihat rincian'} &rarr;
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Savings Goals */}
      {tab === 'savings' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setEditingSaving(null);
                setSavingForm({ name: '', targetAmount: '', savedAmount: '0', targetDate: '', note: '' });
                setFormError('');
                setSavingModal(true);
              }}
              className="editorial-btn editorial-primary px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isEn ? 'New Goal' : 'Target Baru'}</span>
            </button>
          </div>
          {data.finance.savingsGoals.length === 0 ? (
            <EmptyState
              icon={PiggyBank}
              title={isEn ? 'No savings goals yet' : 'Belum ada target tabungan'}
              description={isEn ? 'Create a savings goal for your upcoming financial plans.' : 'Buat target tabungan untuk rencana dana penting Anda.'}
              actionLabel={isEn ? 'New Goal' : 'Target Baru'}
              onAction={() => {
                setEditingSaving(null);
                setSavingForm({ name: '', targetAmount: '', savedAmount: '0', targetDate: '', note: '' });
                setFormError('');
                setSavingModal(true);
              }}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 items-stretch">
              {data.finance.savingsGoals.map((sg) => {
                const pct = sg.targetAmount > 0 ? Math.min(100, Math.round((sg.savedAmount / sg.targetAmount) * 100)) : 0;
                return (
                  <div
                    key={sg.id}
                    className="paper-card paper-card-hover p-4 sm:p-6 space-y-3.5 h-full min-w-0"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display text-base font-bold text-[#14162D] dark:text-[#F0F2FF]">
                          {sg.name}
                        </h3>
                        <p className="text-xs text-[#7C82A6] dark:text-[#858CB2] tabular-nums mt-0.5">
                          {formatCurrency(sg.savedAmount)} / {formatCurrency(sg.targetAmount)}
                          {sg.targetDate ? ` · ${isEn ? 'Target' : 'Target'} ${formatDate(sg.targetDate, data.settings.dateFormat, resolvedLanguage)}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setSavingMoveTarget(sg);
                            setSavingMoveForm({
                              action: 'setor',
                              amount: '',
                              walletId: data.finance.wallets[0]?.id || '',
                              recordTx: true,
                            });
                            setFormError('');
                          }}
                          className="editorial-btn btn-income-soft px-3 py-1.5 text-xs font-semibold cursor-pointer"
                        >
                          {isEn ? 'Deposit / Withdraw' : 'Setor / Tarik'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSaving(sg);
                            setSavingForm({
                              name: sg.name,
                              targetAmount: formatThousandDots(sg.targetAmount),
                              savedAmount: formatThousandDots(sg.savedAmount),
                              targetDate: sg.targetDate,
                              note: sg.note,
                            });
                            setFormError('');
                            setSavingModal(true);
                          }}
                          className="btn-edit-icon w-8 h-8 cursor-pointer"
                          aria-label={isEn ? 'Edit savings goal' : 'Ubah tabungan'}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            requestConfirm({
                              title: isEn ? 'Delete Savings Goal' : 'Hapus Target Tabungan',
                              message: isEn ? `Delete savings goal "${sg.name}"?` : `Hapus target tabungan "${sg.name}"?`,
                              onConfirm: () => {
                                updateData((prev) => {
                                  const { kept, removed } = partitionActivities(prev.activities, {
                                    refIds: [sg.id],
                                    module: 'finance',
                                    title: sg.name,
                                  });
                                  const trashItem = createTrashItem({
                                    type: 'saving',
                                    module: 'finance',
                                    title: sg.name,
                                    subtitle: `${isEn ? 'Savings' : 'Tabungan'} · ${formatCurrency(sg.savedAmount)} / ${formatCurrency(sg.targetAmount)}`,
                                    payload: sg,
                                    related: { activities: removed },
                                  });
                                  return {
                                    ...prev,
                                    finance: {
                                      ...prev.finance,
                                      savingsGoals: prev.finance.savingsGoals.filter((x) => x.id !== sg.id),
                                    },
                                    activities: kept,
                                    trash: [trashItem, ...(prev.trash || [])],
                                  };
                                });
                              },
                            })
                          }
                          className="btn-danger-ghost w-8 h-8 cursor-pointer"
                          aria-label={isEn ? 'Delete savings goal' : 'Hapus tabungan'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="w-full h-2 bg-[#ECEFFE] dark:bg-[#23284A] rounded-full overflow-hidden">
                      <div className="h-full bg-[#0D9D8E] rounded-full transition-all duration-300" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-semibold text-[#0D9D8E] dark:text-[#6DE2D5] tabular-nums">
                        {pct}% {isEn ? 'achieved' : 'tercapai'}
                      </span>
                      {sg.note && <span className="text-[#7C82A6] dark:text-[#858CB2] truncate max-w-[60%]">{sg.note}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: Debts & Receivables */}
      {tab === 'debts' && (() => {
        const filteredDebts =
          debtFilter === 'all'
            ? data.finance.debts
            : data.finance.debts.filter((d) => d.type === debtFilter);
        const openDebtCreate = (kind: DebtItem['type']) => {
          setEditingDebt(null);
          setDebtForm({ person: '', type: kind, amount: '', dueDate: '', note: '' });
          setDebtReminder(createDefaultReminder(getTodayISO(), '09:00', 'once', false));
          setFormError('');
          setDebtModal(true);
        };
        return (
        <div className="space-y-4">
          {/* Interactive Summary Cards */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() => setDebtFilter((prev) => (prev === 'utang' ? 'all' : 'utang'))}
              className={`pastel-rose interactive-tile text-left p-3.5 sm:p-4 cursor-pointer ${
                debtFilter === 'utang' ? 'ring-2 ring-[#E24A72] dark:ring-[#F69AB6]' : ''
              }`}
            >
              <p className="text-[11px] sm:text-xs font-semibold text-[#B83259] dark:text-[#F69AB6] flex items-center gap-1.5">
                <ArrowDownLeft className="w-3.5 h-3.5" />
                <span>{isEn ? 'Borrowed' : 'Utang'}</span>
              </p>
              <p className="text-base sm:text-lg font-bold font-mono text-[#B83259] dark:text-[#F69AB6] mt-1 tabular-nums truncate">
                {formatCurrency(integratedSummary.unpaidDebts)}
              </p>
              <p className="text-[10px] sm:text-[11px] text-[#4B5174] dark:text-[#BFC4E2] mt-0.5">
                {isEn ? 'To repay' : 'Pinjam uang'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setDebtFilter((prev) => (prev === 'piutang' ? 'all' : 'piutang'))}
              className={`pastel-sage interactive-tile text-left p-3.5 sm:p-4 cursor-pointer ${
                debtFilter === 'piutang' ? 'ring-2 ring-[#0D9D8E] dark:ring-[#6DE2D5]' : ''
              }`}
            >
              <p className="text-[11px] sm:text-xs font-semibold text-[#0D9D8E] dark:text-[#6DE2D5] flex items-center gap-1.5">
                <ArrowUpRight className="w-3.5 h-3.5" />
                <span>{isEn ? 'Lent' : 'Piutang'}</span>
              </p>
              <p className="text-base sm:text-lg font-bold font-mono text-[#0D9D8E] dark:text-[#6DE2D5] mt-1 tabular-nums truncate">
                {formatCurrency(integratedSummary.unpaidReceivables)}
              </p>
              <p className="text-[10px] sm:text-[11px] text-[#4B5174] dark:text-[#BFC4E2] mt-0.5">
                {isEn ? 'Money lent out' : 'Beri utang'}
              </p>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="inline-flex items-center p-0.5 rounded-full border border-[#DCE1F7] dark:border-[#293052] bg-white/80 dark:bg-[#161A2E]/80">
              {([
                { id: 'all', label: isEn ? 'All' : 'Semua' },
                { id: 'utang', label: isEn ? 'Debt' : 'Utang' },
                { id: 'piutang', label: isEn ? 'Lent' : 'Piutang' },
              ] as const).map((opt) => {
                const active = debtFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDebtFilter(opt.id)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#746DF0] dark:bg-[#9C96FB] text-white dark:text-[#12152A] shadow-xs'
                        : 'text-[#6A7198] dark:text-[#8E95BD] hover:text-[#14162D] dark:hover:text-[#F0F2FF]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openDebtCreate('utang')}
                className="editorial-btn btn-expense-soft px-3.5 py-2 text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isEn ? 'Debt' : 'Utang'}</span>
              </button>
              <button
                type="button"
                onClick={() => openDebtCreate('piutang')}
                className="editorial-btn btn-income-soft px-3.5 py-2 text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isEn ? 'Lend' : 'Beri Utang'}</span>
              </button>
            </div>
          </div>

          {filteredDebts.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title={
                debtFilter === 'utang'
                  ? isEn ? 'No debts yet' : 'Belum ada catatan utang'
                  : debtFilter === 'piutang'
                  ? isEn ? 'No loans given yet' : 'Belum ada catatan beri utang'
                  : isEn ? 'No debt or loan records' : 'Belum ada utang / piutang'
              }
              description={isEn ? 'Track money you borrow or lend.' : 'Catat uang yang Anda pinjam atau pinjamkan.'}
              actionLabel={
                debtFilter === 'piutang'
                  ? isEn ? 'Lend Money' : 'Beri Utang'
                  : isEn ? 'Add Debt' : 'Catat Utang'
              }
              onAction={() => openDebtCreate(debtFilter === 'piutang' ? 'piutang' : 'utang')}
            />
          ) : (
            <div className="paper-card p-4 sm:p-6 divide-y divide-[#DCE1F7] dark:divide-[#293052]">
              {filteredDebts.map((d) => (
                <div key={d.id} className="py-3.5 sm:py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 interactive-row px-2 -mx-2 rounded-xl">
                  <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() =>
                        updateData((prev) => ({
                          ...prev,
                          finance: {
                            ...prev.finance,
                            debts: prev.finance.debts.map((x) =>
                              x.id === d.id ? { ...x, isPaid: !x.isPaid } : x
                            ),
                          },
                        }))
                      }
                      className={`w-6 h-6 rounded-full border-[1.5px] flex items-center justify-center shrink-0 cursor-pointer transition-all active:scale-90 ${
                        d.isPaid
                          ? 'bg-gradient-to-br from-[#746DF0] to-[#4FB4D6] border-transparent text-white'
                          : 'border-[#BFC7EC] dark:border-[#3B4470] bg-white dark:bg-[#161A2E] hover:border-[#746DF0]'
                      }`}
                      aria-label={isEn ? 'Mark as paid' : 'Tandai lunas'}
                    >
                      {d.isPaid && <Check className="w-3.5 h-3.5" />}
                    </button>
                    <div className="min-w-0">
                      <p className={`text-sm font-semibold ${d.isPaid ? 'line-through text-[#7C82A6] dark:text-[#858CB2]' : 'text-[#14162D] dark:text-[#F0F2FF]'}`}>
                        {d.person} · {d.type === 'utang' ? (isEn ? 'Debt' : 'Utang') : (isEn ? 'Receivable' : 'Piutang')}
                      </p>
                      <p className="text-xs text-[#7C82A6] dark:text-[#858CB2] tabular-nums">
                        {d.isPaid ? (isEn ? 'Paid' : 'Lunas') : (isEn ? 'Unpaid' : 'Belum Lunas')}
                        {d.dueDate ? ` · ${isEn ? 'Due' : 'Jatuh tempo'} ${formatDate(d.dueDate, data.settings.dateFormat, resolvedLanguage)}` : ''}
                        {d.note ? ` · ${d.note}` : ''}
                      </p>
                      {!d.isPaid && d.reminder?.enabled && (
                        <p className="inline-flex items-center gap-1 text-[11px] font-medium text-[#746DF0] dark:text-[#9C96FB] mt-1">
                          <BellRing className="w-3 h-3 shrink-0" />
                          <span>{formatReminderSummary(d.reminder, resolvedLanguage)}</span>
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-sm font-mono font-semibold tabular-nums mr-1 ${
                        d.type === 'piutang' ? 'text-[#0D9D8E] dark:text-[#6DE2D5]' : 'text-[#B83259] dark:text-[#F69AB6]'
                      }`}
                    >
                      {formatCurrency(d.amount)}
                    </span>
                    {!d.isPaid && (
                      <button
                        type="button"
                        onClick={() => {
                          setSettleDebtTarget(d);
                          setSettleWalletId(data.finance.wallets[0]?.id || '');
                          setSettleRecordTx(true);
                        }}
                        className="editorial-btn btn-income-soft px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        {isEn ? 'Settle' : 'Lunasi'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setEditingDebt(d);
                        setDebtForm({
                          person: d.person,
                          type: d.type,
                          amount: formatThousandDots(d.amount),
                          dueDate: d.dueDate,
                          note: d.note,
                        });
                        setDebtReminder(
                          d.reminder
                            ? { ...d.reminder }
                            : createDefaultReminder(d.dueDate || getTodayISO(), '09:00', 'once', false)
                        );
                        setFormError('');
                        setDebtModal(true);
                      }}
                      className="btn-edit-icon w-8 h-8 cursor-pointer"
                      aria-label={isEn ? 'Edit debt or receivable' : 'Ubah utang atau piutang'}
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        requestConfirm({
                          title: isEn ? 'Delete Record' : 'Hapus Catatan',
                          message: isEn
                            ? `Delete ${d.type === 'utang' ? 'debt' : 'receivable'} record with "${d.person}"?`
                            : `Hapus catatan ${d.type} dengan "${d.person}"?`,
                          onConfirm: () => {
                            updateData((prev) => {
                              const { kept, removed } = partitionActivities(prev.activities, {
                                refIds: [d.id],
                                module: 'finance',
                                title: `${d.person} (${formatCurrency(d.amount)})`,
                              });
                              const trashItem = createTrashItem({
                                type: 'debt',
                                module: 'finance',
                                title: d.person,
                                subtitle: `${d.type === 'utang' ? (isEn ? 'Debt' : 'Utang') : (isEn ? 'Receivable' : 'Piutang')} · ${formatCurrency(d.amount)}`,
                                payload: d,
                                related: { activities: removed },
                              });
                              return {
                                ...prev,
                                finance: { ...prev.finance, debts: prev.finance.debts.filter((x) => x.id !== d.id) },
                                activities: kept,
                                trash: [trashItem, ...(prev.trash || [])],
                              };
                            });
                          },
                        })
                      }
                      className="btn-danger-ghost w-8 h-8 cursor-pointer"
                      aria-label={isEn ? 'Delete' : 'Hapus'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        );
      })()}

      {/* TAB 6: Finance Subscriptions */}
      {tab === 'subscriptions' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setEditingSub(null);
                const today = getTodayISO();
                setSubForm({
                  name: '',
                  amount: '',
                  cycle: 'bulanan',
                  walletId: data.finance.wallets[0]?.id || '',
                  nextDate: today,
                  status: 'aktif',
                });
                setSubReminder(createDefaultReminder(today, '09:00', 'monthly', false));
                setFormError('');
                setSubModal(true);
              }}
              className="editorial-btn editorial-primary px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isEn ? 'New Bill' : 'Tagihan Baru'}</span>
            </button>
          </div>
          {data.finance.subscriptions.length === 0 ? (
            <EmptyState
              icon={Repeat}
              title={isEn ? 'No recurring bills yet' : 'Belum ada tagihan rutin'}
              description={isEn ? 'Track your monthly or annual recurring bills.' : 'Catat tagihan berulang bulanan atau tahunan Anda.'}
              actionLabel={isEn ? 'New Bill' : 'Tagihan Baru'}
              onAction={() => {
                setEditingSub(null);
                const today = getTodayISO();
                setSubForm({
                  name: '',
                  amount: '',
                  cycle: 'bulanan',
                  walletId: data.finance.wallets[0]?.id || '',
                  nextDate: today,
                  status: 'aktif',
                });
                setSubReminder(createDefaultReminder(today, '09:00', 'monthly', false));
                setFormError('');
                setSubModal(true);
              }}
            />
          ) : (
            <div className="paper-card p-4 sm:p-6 divide-y divide-[#DCE1F7] dark:divide-[#293052]">
              {data.finance.subscriptions.map((sub) => {
                const wName = data.finance.wallets.find((w) => w.id === sub.walletId)?.name;
                return (
                  <div key={sub.id} className="py-3.5 sm:py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 interactive-row px-2 -mx-2 rounded-xl">
                    <div>
                      <p className="text-sm font-semibold text-[#14162D] dark:text-[#F0F2FF]">
                        {sub.name}
                      </p>
                      <p className="text-xs text-[#7C82A6] dark:text-[#858CB2] tabular-nums mt-0.5">
                        {formatCurrency(sub.amount)} / {translateStoredCategory(sub.cycle, resolvedLanguage)} · {isEn ? 'Next' : 'Berikutnya'} {formatDate(sub.nextDate, data.settings.dateFormat, resolvedLanguage)}
                        {wName ? ` · ${wName}` : ''} · {sub.status === 'aktif' ? (isEn ? 'Active' : 'Aktif') : (isEn ? 'Inactive' : 'Nonaktif')}
                      </p>
                      {sub.status === 'aktif' && sub.reminder?.enabled && (
                        <p className="inline-flex items-center gap-1 text-[11px] font-medium text-[#746DF0] dark:text-[#9C96FB] mt-1">
                          <BellRing className="w-3 h-3 shrink-0" />
                          <span>{formatReminderSummary(sub.reminder, resolvedLanguage)}</span>
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => paySubNow(sub)}
                        className="editorial-btn btn-expense-soft px-3 py-1.5 text-xs font-semibold cursor-pointer"
                      >
                        {isEn ? 'Record Payment' : 'Catat Pembayaran'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSub(sub);
                          setSubForm({
                            name: sub.name,
                            amount: formatThousandDots(sub.amount),
                            cycle: sub.cycle,
                            walletId: sub.walletId,
                            nextDate: sub.nextDate,
                            status: sub.status,
                          });
                          setSubReminder(
                            sub.reminder
                              ? { ...sub.reminder }
                              : createDefaultReminder(
                                  sub.nextDate || getTodayISO(),
                                  '09:00',
                                  sub.cycle === 'tahunan' ? 'yearly' : 'monthly',
                                  false
                                )
                          );
                          setFormError('');
                          setSubModal(true);
                        }}
                        className="btn-edit-icon w-8 h-8 cursor-pointer"
                        aria-label={isEn ? 'Edit recurring bill' : 'Ubah tagihan rutin'}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          requestConfirm({
                            title: isEn ? 'Delete Recurring Bill' : 'Hapus Tagihan Rutin',
                            message: isEn ? `Delete bill "${sub.name}"?` : `Hapus tagihan "${sub.name}"?`,
                            onConfirm: () => {
                              updateData((prev) => {
                                const { kept, removed } = partitionActivities(prev.activities, {
                                  refIds: [sub.id],
                                  module: 'finance',
                                  title: sub.name,
                                });
                                const trashItem = createTrashItem({
                                  type: 'subscription',
                                  module: 'finance',
                                  title: sub.name,
                                  subtitle: `${isEn ? 'Bill' : 'Tagihan'} · ${formatCurrency(sub.amount)} / ${translateStoredCategory(sub.cycle, resolvedLanguage)}`,
                                  payload: sub,
                                  related: { activities: removed },
                                });
                                return {
                                  ...prev,
                                  finance: {
                                    ...prev.finance,
                                    subscriptions: prev.finance.subscriptions.filter((x) => x.id !== sub.id),
                                  },
                                  activities: kept,
                                  trash: [trashItem, ...(prev.trash || [])],
                                };
                              });
                            },
                          })
                        }
                        className="btn-danger-ghost w-8 h-8 cursor-pointer"
                        aria-label={isEn ? 'Delete' : 'Hapus'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      <Modal
        open={txModal}
        onClose={() => setTxModal(false)}
        title={
          editingTx
            ? isEn
              ? 'Edit Transaction'
              : 'Ubah Transaksi'
            : isEn
            ? 'Record Transaction'
            : 'Catat Transaksi'
        }
      >
        <form onSubmit={saveTransaction} className="space-y-4">
          {formError && (
            <p className="text-xs text-[#B83259] dark:text-[#F69AB6] bg-[#FFE6EE] dark:bg-[#311A28] border border-[#FBCAD9] dark:border-[#532B43] px-3 py-2 rounded-xl">
              {formError}
            </p>
          )}
          <div>
            <label htmlFor="finance-modal-tx-type" className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">
              {isEn ? 'Transaction Type' : 'Jenis Transaksi'}
            </label>
            <DropdownSelect
              id="finance-modal-tx-type"
              value={txForm.type}
              onChange={(val) => {
                const tp = val as 'pengeluaran' | 'pemasukan';
                setTxForm({
                  ...txForm,
                  type: tp,
                  category: tp === 'pengeluaran' ? EXPENSE_CATS[0] : INCOME_CATS[0],
                });
              }}
              ariaLabel={isEn ? 'Transaction Type' : 'Jenis Transaksi'}
              className="w-full px-3.5 py-2.5 text-sm font-semibold"
              options={[
                { value: 'pengeluaran', label: isEn ? 'Expense' : 'Pengeluaran' },
                { value: 'pemasukan', label: isEn ? 'Income' : 'Pemasukan' },
              ]}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">
              {isEn ? 'Amount (Rp) *' : 'Nominal (Rp) *'}
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={txForm.amount}
              onChange={(e) => setTxForm({ ...txForm, amount: formatThousandDots(e.target.value) })}
              placeholder="0"
              className="editorial-input w-full px-3.5 py-2.5 text-sm font-mono tabular-nums"
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">{isEn ? 'Category' : 'Kategori'}</label>
              <DropdownSelect
                value={txForm.category}
                onChange={(val) => setTxForm({ ...txForm, category: val })}
                ariaLabel={isEn ? 'Category' : 'Kategori'}
                className="w-full px-3.5 py-2.5 text-sm"
                options={(txForm.type === 'pengeluaran' ? EXPENSE_CATS : INCOME_CATS).map((c) => ({
                  value: c,
                  label: translateStoredCategory(c, resolvedLanguage),
                }))}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">{isEn ? 'Wallet / Account' : 'Dompet / Rekening'}</label>
              <DropdownSelect
                value={txForm.walletId}
                onChange={(val) => setTxForm({ ...txForm, walletId: val })}
                ariaLabel={isEn ? 'Wallet / Account' : 'Dompet / Rekening'}
                className="w-full px-3.5 py-2.5 text-sm"
                options={[
                  { value: '', label: isEn ? 'No Wallet' : 'Tanpa Dompet' },
                  ...data.finance.wallets.map((w) => ({ value: w.id, label: w.name })),
                ]}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">{isEn ? 'Date *' : 'Tanggal *'}</label>
              <input
                type="date"
                value={txForm.date}
                onChange={(e) => setTxForm({ ...txForm, date: e.target.value })}
                className="editorial-input w-full px-3.5 py-2.5 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">{isEn ? 'Note' : 'Catatan'}</label>
              <input
                type="text"
                value={txForm.note}
                onChange={(e) => setTxForm({ ...txForm, note: e.target.value })}
                placeholder={isEn ? 'Brief note...' : 'Keterangan singkat...'}
                className="editorial-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setTxModal(false)} className="editorial-btn editorial-secondary px-4 py-2.5 text-sm font-medium cursor-pointer">{isEn ? 'Cancel' : 'Batal'}</button>
            <button
              type="submit"
              className={`editorial-btn px-5 py-2.5 text-sm font-semibold cursor-pointer ${
                txForm.type === 'pemasukan' ? 'btn-income' : 'btn-expense'
              }`}
            >
              {editingTx ? (isEn ? 'Save Changes' : 'Simpan Perubahan') : (isEn ? 'Save' : 'Simpan')}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={walletModal}
        onClose={() => setWalletModal(false)}
        title={editingWallet ? (isEn ? 'Edit Wallet' : 'Ubah Dompet') : (isEn ? 'Add Wallet' : 'Tambah Dompet')}
      >
        <form onSubmit={saveWallet} className="space-y-4">
          {formError && (
            <p className="text-xs text-[#B83259] dark:text-[#F69AB6] bg-[#FFE6EE] dark:bg-[#311A28] border border-[#FBCAD9] dark:border-[#532B43] px-3 py-2 rounded-xl">
              {formError}
            </p>
          )}
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">{isEn ? 'Wallet / Account Name *' : 'Nama Dompet / Rekening *'}</label>
            <input type="text" value={walletForm.name} onChange={(e) => setWalletForm({ ...walletForm, name: e.target.value })} placeholder={isEn ? 'e.g., Main Bank / Cash Wallet' : 'Contoh: BCA Utama / Dompet Tunai'} className="editorial-input w-full px-3.5 py-2.5 text-sm" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">{isEn ? 'Type' : 'Jenis'}</label>
              <DropdownSelect
                value={walletForm.type}
                onChange={(val) => setWalletForm({ ...walletForm, type: val })}
                ariaLabel={isEn ? 'Type' : 'Jenis'}
                className="w-full px-3.5 py-2.5 text-sm"
                options={[
                  { value: 'Tunai', label: isEn ? 'Cash' : 'Tunai' },
                  { value: 'Bank', label: 'Bank' },
                  { value: 'E-Wallet', label: isEn ? 'E-Wallet' : 'Dompet Digital' },
                  { value: 'Tabungan', label: isEn ? 'Savings' : 'Tabungan' },
                ]}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">
                {isEn ? 'Initial Balance (Rp)' : 'Saldo Awal (Rp)'}
              </label>
              <input type="text" inputMode="numeric" value={walletForm.initialBalance} onChange={(e) => setWalletForm({ ...walletForm, initialBalance: formatThousandDots(e.target.value) })} className="editorial-input w-full px-3.5 py-2.5 text-sm font-mono tabular-nums" />
            </div>
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setWalletModal(false)} className="editorial-btn editorial-secondary px-4 py-2.5 text-sm font-medium cursor-pointer">{isEn ? 'Cancel' : 'Batal'}</button>
            <button type="submit" className="editorial-btn editorial-primary px-5 py-2.5 text-sm font-semibold cursor-pointer">
              {editingWallet ? (isEn ? 'Save Changes' : 'Simpan Perubahan') : (isEn ? 'Save' : 'Simpan')}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={budgetModal}
        onClose={() => setBudgetModal(false)}
        title={editingBudget ? (isEn ? 'Edit Budget' : 'Ubah Anggaran') : (isEn ? 'New Custom Budget' : 'Buat Anggaran Baru')}
      >
        <form onSubmit={saveBudget} className="space-y-4">
          {formError && (
            <p className="text-xs text-[#B83259] dark:text-[#F69AB6] bg-[#FFE6EE] dark:bg-[#311A28] border border-[#FBCAD9] dark:border-[#532B43] px-3 py-2 rounded-xl">
              {formError}
            </p>
          )}
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">
              {isEn ? 'Budget Name *' : 'Nama Anggaran *'}
            </label>
            <input
              type="text"
              value={budgetForm.category}
              onChange={(e) => setBudgetForm({ ...budgetForm, category: e.target.value })}
              placeholder={isEn ? 'e.g., Daily Food, Coffee, Bills, Fun...' : 'Contoh: Makan Harian, Kopi, Tagihan, Tabungan...'}
              className="editorial-input w-full px-3.5 py-2.5 text-sm"
              required
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {EXPENSE_CATS.slice(0, 6).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() =>
                    setBudgetForm((prev) => ({
                      ...prev,
                      category: preset,
                      linkedCategories: prev.linkedCategories.includes(preset)
                        ? prev.linkedCategories
                        : [preset],
                    }))
                  }
                  className="px-2.5 py-1 rounded-full text-[11px] font-medium border border-[#DCE1F7] dark:border-[#2C3358] bg-[#F5F7FF] dark:bg-[#191E36] text-[#4B5174] dark:text-[#BFC4E2] hover:border-[#746DF0] cursor-pointer"
                >
                  {translateStoredCategory(preset, resolvedLanguage)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">{isEn ? 'Month' : 'Bulan'}</label>
              <input
                type="month"
                value={budgetForm.month}
                onChange={(e) => setBudgetForm({ ...budgetForm, month: e.target.value })}
                className="editorial-input w-full px-3.5 py-2.5 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">
                {isEn ? 'Budget Limit (Rp) *' : 'Batas Nominal (Rp) *'}
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={budgetForm.limitAmount}
                onChange={(e) => setBudgetForm({ ...budgetForm, limitAmount: formatThousandDots(e.target.value), targetPercent: '' })}
                placeholder="0"
                className="editorial-input w-full px-3.5 py-2.5 text-sm font-mono tabular-nums"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">
                {isEn ? '% of Income (opt.)' : '% Pemasukan (opsional)'}
              </label>
              <input
                type="number"
                min="1"
                max="100"
                value={budgetForm.targetPercent}
                onChange={(e) => {
                  const pctStr = e.target.value;
                  const pct = Number(pctStr);
                  const computed =
                    monthStats.income > 0 && Number.isFinite(pct) && pct > 0
                      ? formatThousandDots(Math.round((monthStats.income * Math.min(100, pct)) / 100))
                      : budgetForm.limitAmount;
                  setBudgetForm({ ...budgetForm, targetPercent: pctStr, limitAmount: computed });
                }}
                placeholder={monthStats.income > 0 ? '20' : '-'}
                className="editorial-input w-full px-3.5 py-2.5 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">
              {isEn ? 'Count expenses from categories (optional)' : 'Hitung otomatis dari kategori pengeluaran (opsional)'}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {EXPENSE_CATS.map((cat) => {
                const selected = budgetForm.linkedCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() =>
                      setBudgetForm((prev) => ({
                        ...prev,
                        linkedCategories: selected
                          ? prev.linkedCategories.filter((c) => c !== cat)
                          : [...prev.linkedCategories, cat],
                      }))
                    }
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#665DF0] text-white border-[#665DF0]'
                        : 'border-[#DCE1F7] dark:border-[#2C3358] bg-white dark:bg-[#191E36] text-[#4B5174] dark:text-[#BFC4E2] hover:border-[#746DF0]'
                    }`}
                  >
                    {selected ? '✓ ' : ''}
                    {translateStoredCategory(cat, resolvedLanguage)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setBudgetModal(false)} className="editorial-btn editorial-secondary px-4 py-2.5 text-sm font-medium cursor-pointer">{isEn ? 'Cancel' : 'Batal'}</button>
            <button type="submit" className="editorial-btn editorial-primary px-5 py-2.5 text-sm font-semibold cursor-pointer">
              {editingBudget ? (isEn ? 'Save Changes' : 'Simpan Perubahan') : (isEn ? 'Save' : 'Simpan')}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={savingModal}
        onClose={() => setSavingModal(false)}
        title={editingSaving ? (isEn ? 'Edit Savings Goal' : 'Ubah Target Tabungan') : (isEn ? 'Add Savings Goal' : 'Tambah Target Tabungan')}
      >
        <form onSubmit={saveSaving} className="space-y-4">
          {formError && (
            <p className="text-xs text-[#B83259] dark:text-[#F69AB6] bg-[#FFE6EE] dark:bg-[#311A28] border border-[#FBCAD9] dark:border-[#532B43] px-3 py-2 rounded-xl">
              {formError}
            </p>
          )}
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">{isEn ? 'Goal Name *' : 'Nama Target *'}</label>
            <input type="text" value={savingForm.name} onChange={(e) => setSavingForm({ ...savingForm, name: e.target.value })} placeholder={isEn ? 'e.g., Emergency Fund' : 'Contoh: Dana Darurat'} className="editorial-input w-full px-3.5 py-2.5 text-sm" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">
                {isEn ? 'Target Amount (Rp) *' : 'Target Nominal (Rp) *'}
              </label>
              <input type="text" inputMode="numeric" value={savingForm.targetAmount} onChange={(e) => setSavingForm({ ...savingForm, targetAmount: formatThousandDots(e.target.value) })} placeholder="0" className="editorial-input w-full px-3.5 py-2.5 text-sm font-mono tabular-nums" required />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">
                {isEn ? 'Saved (Rp)' : 'Terkumpul (Rp)'}
              </label>
              <input type="text" inputMode="numeric" value={savingForm.savedAmount} onChange={(e) => setSavingForm({ ...savingForm, savedAmount: formatThousandDots(e.target.value) })} className="editorial-input w-full px-3.5 py-2.5 text-sm font-mono tabular-nums" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">{isEn ? 'Target Date' : 'Target Tanggal'}</label>
              <input type="date" value={savingForm.targetDate} onChange={(e) => setSavingForm({ ...savingForm, targetDate: e.target.value })} className="editorial-input w-full px-3.5 py-2.5 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">{isEn ? 'Note' : 'Catatan'}</label>
              <input type="text" value={savingForm.note} onChange={(e) => setSavingForm({ ...savingForm, note: e.target.value })} className="editorial-input w-full px-3.5 py-2.5 text-sm" />
            </div>
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setSavingModal(false)} className="editorial-btn editorial-secondary px-4 py-2.5 text-sm font-medium cursor-pointer">{isEn ? 'Cancel' : 'Batal'}</button>
            <button type="submit" className="editorial-btn editorial-primary px-5 py-2.5 text-sm font-semibold cursor-pointer">
              {editingSaving ? (isEn ? 'Save Changes' : 'Simpan Perubahan') : (isEn ? 'Save' : 'Simpan')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Setor / Tarik Tabungan */}
      <Modal
        open={!!savingMoveTarget}
        onClose={() => setSavingMoveTarget(null)}
        title={savingMoveTarget ? `${isEn ? 'Deposit / Withdraw' : 'Setor / Tarik'}: ${savingMoveTarget.name}` : ''}
      >
        <form onSubmit={handleSavingMove} className="space-y-4">
          {formError && (
            <p className="text-xs text-[#B83259] dark:text-[#F69AB6] bg-[#FFE6EE] dark:bg-[#311A28] border border-[#FBCAD9] dark:border-[#532B43] px-3 py-2 rounded-xl">
              {formError}
            </p>
          )}
          <div>
            <label htmlFor="saving-move-action" className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">
              {isEn ? 'Action' : 'Jenis Transaksi'}
            </label>
            <DropdownSelect
              id="saving-move-action"
              value={savingMoveForm.action}
              onChange={(val) => setSavingMoveForm({ ...savingMoveForm, action: val as 'setor' | 'tarik' })}
              ariaLabel={isEn ? 'Action' : 'Jenis Transaksi'}
              className="w-full px-3.5 py-2.5 text-sm font-semibold"
              options={[
                { value: 'setor', label: isEn ? 'Deposit' : 'Setor Tabungan' },
                { value: 'tarik', label: isEn ? 'Withdraw' : 'Tarik Tabungan' },
              ]}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">
              {isEn ? 'Amount (Rp) *' : 'Nominal (Rp) *'}
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={savingMoveForm.amount}
              onChange={(e) => setSavingMoveForm({ ...savingMoveForm, amount: formatThousandDots(e.target.value) })}
              placeholder="0"
              className="editorial-input w-full px-3.5 py-2.5 text-sm font-mono tabular-nums"
              required
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-[#4B5174] dark:text-[#BFC4E2] cursor-pointer">
            <input
              type="checkbox"
              checked={savingMoveForm.recordTx}
              onChange={(e) => setSavingMoveForm({ ...savingMoveForm, recordTx: e.target.checked })}
              className="accent-[#746DF0] dark:accent-[#9C96FB]"
            />
            <span>{isEn ? 'Automatically record to transaction history & wallet balance' : 'Catat otomatis ke riwayat transaksi & saldo dompet'}</span>
          </label>
          {savingMoveForm.recordTx && data.finance.wallets.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">{isEn ? 'Related Wallet' : 'Dompet Terkait'}</label>
              <DropdownSelect
                value={savingMoveForm.walletId}
                onChange={(val) => setSavingMoveForm({ ...savingMoveForm, walletId: val })}
                ariaLabel={isEn ? 'Related Wallet' : 'Dompet Terkait'}
                className="w-full px-3.5 py-2.5 text-sm"
                options={[
                  { value: '', label: isEn ? 'No Wallet' : 'Tanpa Dompet' },
                  ...data.finance.wallets.map((w) => ({ value: w.id, label: w.name })),
                ]}
              />
            </div>
          )}
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setSavingMoveTarget(null)} className="editorial-btn editorial-secondary px-4 py-2.5 text-sm font-medium cursor-pointer">{isEn ? 'Cancel' : 'Batal'}</button>
            <button type="submit" className="editorial-btn btn-income px-5 py-2.5 text-sm font-semibold cursor-pointer">{isEn ? 'Save' : 'Simpan'}</button>
          </div>
        </form>
      </Modal>

      <Modal
        open={debtModal}
        onClose={() => setDebtModal(false)}
        title={editingDebt ? (isEn ? 'Edit Debt / Receivable' : 'Ubah Utang / Piutang') : (isEn ? 'Record Debt / Receivable' : 'Catat Utang / Piutang')}
      >
        <form onSubmit={saveDebt} className="space-y-4">
          {formError && (
            <p className="text-xs text-[#B83259] dark:text-[#F69AB6] bg-[#FFE6EE] dark:bg-[#311A28] border border-[#FBCAD9] dark:border-[#532B43] px-3 py-2 rounded-xl">
              {formError}
            </p>
          )}
          {/* Clear 2-card switcher: Utang vs Piutang */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setDebtForm({ ...debtForm, type: 'utang' })}
              className={`rounded-2xl border p-3 text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                debtForm.type === 'utang'
                  ? 'border-[#E24A72] bg-[#FFE6EE]/70 dark:bg-[#311A28] ring-1 ring-[#E24A72]/40'
                  : 'border-[#DCE1F7] dark:border-[#293052] bg-[#F8F9FF] dark:bg-[#161A2E]'
              }`}
            >
              <span
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  debtForm.type === 'utang'
                    ? 'bg-[#E24A72] text-white'
                    : 'bg-white dark:bg-[#1D223B] text-[#6A7198] dark:text-[#8E95BD]'
                }`}
              >
                <ArrowDownLeft className="w-4 h-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-bold text-[#14162D] dark:text-[#F0F2FF]">
                  {isEn ? 'Debt' : 'Utang'}
                </span>
                <span className="block text-[10px] text-[#7C82A6] dark:text-[#858CB2]">
                  {isEn ? 'I borrowed' : 'Pinjam uang'}
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setDebtForm({ ...debtForm, type: 'piutang' })}
              className={`rounded-2xl border p-3 text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                debtForm.type === 'piutang'
                  ? 'border-[#0D9D8E] bg-[#DFF8F2]/70 dark:bg-[#14302D] ring-1 ring-[#0D9D8E]/40'
                  : 'border-[#DCE1F7] dark:border-[#293052] bg-[#F8F9FF] dark:bg-[#161A2E]'
              }`}
            >
              <span
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  debtForm.type === 'piutang'
                    ? 'bg-[#0D9D8E] text-white'
                    : 'bg-white dark:bg-[#1D223B] text-[#6A7198] dark:text-[#8E95BD]'
                }`}
              >
                <ArrowUpRight className="w-4 h-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-bold text-[#14162D] dark:text-[#F0F2FF]">
                  {isEn ? 'Lent' : 'Piutang'}
                </span>
                <span className="block text-[10px] text-[#7C82A6] dark:text-[#858CB2]">
                  {isEn ? 'Money lent' : 'Beri utang'}
                </span>
              </span>
            </button>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">{isEn ? 'Related Party *' : 'Nama Pihak *'}</label>
            <input type="text" value={debtForm.person} onChange={(e) => setDebtForm({ ...debtForm, person: e.target.value })} placeholder={isEn ? 'Person or institution name' : 'Nama orang/lembaga'} className="editorial-input w-full px-3.5 py-2.5 text-sm" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">
                {isEn ? 'Amount (Rp) *' : 'Nominal (Rp) *'}
              </label>
              <input type="text" inputMode="numeric" value={debtForm.amount} onChange={(e) => setDebtForm({ ...debtForm, amount: formatThousandDots(e.target.value) })} placeholder="0" className="editorial-input w-full px-3.5 py-2.5 text-sm font-mono tabular-nums" required />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">{isEn ? 'Due Date' : 'Jatuh Tempo'}</label>
              <input
                type="date"
                value={debtForm.dueDate}
                onChange={(e) => {
                  const nextDue = e.target.value;
                  setDebtForm({ ...debtForm, dueDate: nextDue });
                  if (nextDue && (!debtReminder.date || debtReminder.date === debtForm.dueDate)) {
                    setDebtReminder((prev) => ({ ...prev, date: nextDue }));
                  }
                }}
                className="editorial-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">{isEn ? 'Note' : 'Catatan'}</label>
            <input type="text" value={debtForm.note} onChange={(e) => setDebtForm({ ...debtForm, note: e.target.value })} className="editorial-input w-full px-3.5 py-2.5 text-sm" />
          </div>
          <ReminderFields
            value={debtReminder}
            onChange={setDebtReminder}
            lang={resolvedLanguage}
            fallbackDate={debtForm.dueDate || getTodayISO()}
            fallbackTime="09:00"
          />
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setDebtModal(false)} className="editorial-btn editorial-secondary px-4 py-2.5 text-sm font-medium cursor-pointer">{isEn ? 'Cancel' : 'Batal'}</button>
            <button type="submit" className="editorial-btn editorial-primary px-5 py-2.5 text-sm font-semibold cursor-pointer">
              {editingDebt ? (isEn ? 'Save Changes' : 'Simpan Perubahan') : (isEn ? 'Save' : 'Simpan')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Pelunasan Utang / Piutang */}
      <Modal
        open={!!settleDebtTarget}
        onClose={() => setSettleDebtTarget(null)}
        title={
          settleDebtTarget
            ? `${isEn ? 'Settle' : 'Lunasi'} ${settleDebtTarget.type === 'utang' ? (isEn ? 'Debt' : 'Utang') : (isEn ? 'Receivable' : 'Piutang')}: ${settleDebtTarget.person}`
            : ''
        }
      >
        {settleDebtTarget && (
          <form onSubmit={handleSettleDebt} className="space-y-4">
            <p className="text-sm text-[#7C82A6] dark:text-[#858CB2] tabular-nums">
              {isEn ? 'Amount:' : 'Nominal:'}{' '}
              <span className="font-mono font-semibold text-[#14162D] dark:text-[#F0F2FF]">
                {formatCurrency(settleDebtTarget.amount)}
              </span>
            </p>
            <label className="flex items-center gap-2 text-xs text-[#4B5174] dark:text-[#BFC4E2] cursor-pointer">
              <input
                type="checkbox"
                checked={settleRecordTx}
                onChange={(e) => setSettleRecordTx(e.target.checked)}
                className="accent-[#746DF0] dark:accent-[#9C96FB]"
              />
              <span>
                {isEn
                  ? `Automatically record as ${settleDebtTarget.type === 'utang' ? 'expense' : 'income'} in transaction history`
                  : `Catat otomatis sebagai ${settleDebtTarget.type === 'utang' ? 'pengeluaran' : 'pemasukan'} di riwayat transaksi`}
              </span>
            </label>
            {settleRecordTx && data.finance.wallets.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">{isEn ? 'Related Wallet' : 'Dompet Terkait'}</label>
                <DropdownSelect
                  value={settleWalletId}
                  onChange={(val) => setSettleWalletId(val)}
                  ariaLabel={isEn ? 'Related Wallet' : 'Dompet Terkait'}
                  className="w-full px-3.5 py-2.5 text-sm"
                  options={[
                    { value: '', label: isEn ? 'No Wallet' : 'Tanpa Dompet' },
                    ...data.finance.wallets.map((w) => ({ value: w.id, label: w.name })),
                  ]}
                />
              </div>
            )}
            <div className="flex justify-end gap-2.5 pt-2">
              <button type="button" onClick={() => setSettleDebtTarget(null)} className="editorial-btn editorial-secondary px-4 py-2.5 text-sm font-medium cursor-pointer">{isEn ? 'Cancel' : 'Batal'}</button>
              <button type="submit" className="editorial-btn btn-income px-5 py-2.5 text-sm font-semibold cursor-pointer">{isEn ? 'Mark as Paid' : 'Tandai Lunas'}</button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={subModal}
        onClose={() => setSubModal(false)}
        title={editingSub ? (isEn ? 'Edit Recurring Bill' : 'Ubah Tagihan Rutin') : (isEn ? 'Add Recurring Bill' : 'Tambah Tagihan Rutin')}
      >
        <form onSubmit={saveSub} className="space-y-4">
          {formError && (
            <p className="text-xs text-[#B83259] dark:text-[#F69AB6] bg-[#FFE6EE] dark:bg-[#311A28] border border-[#FBCAD9] dark:border-[#532B43] px-3 py-2 rounded-xl">
              {formError}
            </p>
          )}
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">{isEn ? 'Bill Name *' : 'Nama Tagihan *'}</label>
            <input type="text" value={subForm.name} onChange={(e) => setSubForm({ ...subForm, name: e.target.value })} placeholder={isEn ? 'e.g., Home Internet / Electricity' : 'Contoh: Internet Rumah / Listrik'} className="editorial-input w-full px-3.5 py-2.5 text-sm" required />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">
                {isEn ? 'Cost (Rp) *' : 'Biaya (Rp) *'}
              </label>
              <input type="text" inputMode="numeric" value={subForm.amount} onChange={(e) => setSubForm({ ...subForm, amount: formatThousandDots(e.target.value) })} placeholder="0" className="editorial-input w-full px-3.5 py-2.5 text-sm font-mono tabular-nums" required />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">{isEn ? 'Cycle' : 'Siklus'}</label>
              <DropdownSelect
                value={subForm.cycle}
                onChange={(val) => setSubForm({ ...subForm, cycle: val as FinanceSubscription['cycle'] })}
                ariaLabel={isEn ? 'Cycle' : 'Siklus'}
                className="w-full px-3.5 py-2.5 text-sm"
                options={[
                  { value: 'bulanan', label: isEn ? 'Monthly' : 'Bulanan' },
                  { value: 'tahunan', label: isEn ? 'Annual' : 'Tahunan' },
                ]}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">Status</label>
              <DropdownSelect
                value={subForm.status}
                onChange={(val) => setSubForm({ ...subForm, status: val as FinanceSubscription['status'] })}
                ariaLabel="Status"
                className="w-full px-3.5 py-2.5 text-sm"
                options={[
                  { value: 'aktif', label: isEn ? 'Active' : 'Aktif' },
                  { value: 'nonaktif', label: isEn ? 'Inactive' : 'Nonaktif' },
                ]}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">{isEn ? 'Payment Wallet' : 'Dompet Pembayaran'}</label>
              <DropdownSelect
                value={subForm.walletId}
                onChange={(val) => setSubForm({ ...subForm, walletId: val })}
                ariaLabel={isEn ? 'Payment Wallet' : 'Dompet Pembayaran'}
                className="w-full px-3.5 py-2.5 text-sm"
                options={[
                  { value: '', label: isEn ? 'No Wallet' : 'Tanpa Dompet' },
                  ...data.finance.wallets.map((w) => ({ value: w.id, label: w.name })),
                ]}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">{isEn ? 'Next Billing Date' : 'Tanggal Tagihan Berikutnya'}</label>
              <input
                type="date"
                value={subForm.nextDate}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setSubForm({ ...subForm, nextDate: nextVal });
                  if (nextVal && (!subReminder.date || subReminder.date === subForm.nextDate)) {
                    setSubReminder((prev) => ({ ...prev, date: nextVal }));
                  }
                }}
                className="editorial-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>
          <ReminderFields
            value={subReminder}
            onChange={setSubReminder}
            lang={resolvedLanguage}
            fallbackDate={subForm.nextDate || getTodayISO()}
            fallbackTime="09:00"
          />
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setSubModal(false)} className="editorial-btn editorial-secondary px-4 py-2.5 text-sm font-medium cursor-pointer">{isEn ? 'Cancel' : 'Batal'}</button>
            <button type="submit" className="editorial-btn editorial-primary px-5 py-2.5 text-sm font-semibold cursor-pointer">
              {editingSub ? (isEn ? 'Save Changes' : 'Simpan Perubahan') : (isEn ? 'Save' : 'Simpan')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Finance Chart Drill-down Modal */}
      <Modal
        open={Boolean(chartDrilldown)}
        onClose={() => setChartDrilldown(null)}
        title={
          !chartDrilldown
            ? ''
            : chartDrilldown.kind === 'month'
            ? `${isEn ? 'Cash Flow' : 'Arus Kas'} · ${chartDrilldown.label}`
            : `${isEn ? 'Expense' : 'Pengeluaran'} · ${translateStoredCategory(chartDrilldown.category, resolvedLanguage)}`
        }
      >
        {chartDrilldown && (() => {
          const txs = data.finance.transactions
            .filter((t) =>
              chartDrilldown.kind === 'month'
                ? t.date.startsWith(chartDrilldown.monthKey)
                : t.type === 'pengeluaran' &&
                  t.date.startsWith(selectedMonth) &&
                  t.category === chartDrilldown.category
            )
            .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
          return txs.length === 0 ? (
            <div className="paper-well p-6 text-center text-xs text-[#7C82A6] dark:text-[#858CB2]">
              {isEn ? 'No matching transactions yet.' : 'Belum ada transaksi yang sesuai.'}
            </div>
          ) : (
            <div className="divide-y divide-[#DCE1F7] dark:divide-[#293052] max-h-[55vh] overflow-y-auto pr-1">
              {txs.map((tx) => {
                const isInc = tx.type === 'pemasukan';
                const wName = data.finance.wallets.find((w) => w.id === tx.walletId)?.name;
                return (
                  <div key={tx.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#14162D] dark:text-[#F0F2FF] truncate">{translateStoredCategory(tx.category, resolvedLanguage)}</p>
                      <p className="text-[11px] text-[#7C82A6] dark:text-[#858CB2] truncate tabular-nums">
                        {[formatDate(tx.date, data.settings.dateFormat, resolvedLanguage), wName, tx.note].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <span
                      className={`font-mono font-bold tabular-nums shrink-0 ${
                        isInc ? 'text-[#0D9D8E] dark:text-[#6DE2D5]' : 'text-[#B83259] dark:text-[#F69AB6]'
                      }`}
                    >
                      {isInc ? '+' : '-'}
                      {formatCurrency(tx.amount)}
                    </span>
                  </div>
                );
              })}
            </div>
          );
        })()}
      </Modal>
    </div>
  );
};
