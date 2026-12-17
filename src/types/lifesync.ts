export type ModuleId =
  | 'dashboard'
  | 'tasks'
  | 'calendar'
  | 'habits'
  | 'goals'
  | 'notes'
  | 'finance'
  | 'friends'
  | 'analytics'
  | 'trash'
  | 'help'
  | 'settings'
  | 'admin';

export type AttachmentKind = 'image' | 'file' | 'link';

export interface AttachmentItem {
  id: string;
  kind: AttachmentKind;
  name: string;
  url: string;
  mimeType?: string;
  sizeBytes?: number;
  createdAt: string;
}

export type TaskPriority = 'rendah' | 'sedang' | 'tinggi';
export type TaskStatus = 'belum_dimulai' | 'sedang_dikerjakan' | 'selesai';
export type EisenhowerQuadrant = 'q1' | 'q2' | 'q3' | 'q4';
export type TaskRecurrence = 'sekali' | 'harian' | 'mingguan' | 'bulanan';
export type ParaType = 'projects' | 'areas' | 'resources' | 'archives';
export type ReminderRepeat = 'once' | 'daily' | 'weekly' | 'monthly' | 'yearly';
export type ReminderLeadTime =
  | 'at_time'
  | '15m'
  | '30m'
  | '1h'
  | '2h'
  | '1d'
  | '2d'
  | '1w'
  | 'custom';

export interface ReminderConfig {
  enabled: boolean;
  date: string; // YYYY-MM-DD or ''
  time: string; // HH:MM
  repeat: ReminderRepeat;
  daysOfWeek?: number[]; // 0 (Sun) - 6 (Sat)
  leadTime?: ReminderLeadTime;
}

export interface SubTask {
  id: string;
  title: string;
  done: boolean;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  deadlineDate: string; // YYYY-MM-DD or ''
  deadlineTime: string; // HH:MM or ''
  priority: TaskPriority;
  eisenhower?: EisenhowerQuadrant;
  recurrence?: TaskRecurrence;
  category: string;
  project: string;
  status: TaskStatus;
  estimatedMinutes: number;
  subtasks: SubTask[];
  attachments?: AttachmentItem[];
  reminder?: ReminderConfig;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FocusSession {
  id: string;
  taskId: string;
  label: string;
  durationMinutes: number;
  date: string; // YYYY-MM-DD
  createdAt: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  description: string;
  category: string;
  sourceTaskId?: string;
  reminder?: ReminderConfig;
  createdAt: string;
  updatedAt: string;
}

export interface Habit {
  id: string;
  name: string;
  description: string;
  cue?: string; // Gollwitzer Implementation Intention: "Jika / Setelah..."
  category: string;
  frequency: 'harian' | 'mingguan';
  targetCount: number;
  activeDays: number[]; // 0 (Sun) - 6 (Sat)
  completedDates: string[]; // YYYY-MM-DD[]
  attachments?: AttachmentItem[];
  reminder?: ReminderConfig;
  createdAt: string;
  updatedAt: string;
}

export interface GoalMilestone {
  id: string;
  title: string;
  done: boolean;
}

export interface GoalHistoryEntry {
  id: string;
  date: string;
  note: string;
  progress: number;
}

export interface Goal {
  id: string;
  title: string;
  description: string;
  term: 'jangka_pendek' | 'jangka_panjang';
  category: string;
  targetDate: string;
  reason: string;
  progress: number;
  milestones: GoalMilestone[];
  nextStep: string;
  status: 'aktif' | 'tercapai' | 'ditunda';
  history: GoalHistoryEntry[];
  attachments?: AttachmentItem[];
  reminder?: ReminderConfig;
  createdAt: string;
  updatedAt: string;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  type: 'catatan' | 'jurnal';
  paraType?: ParaType;
  category: string;
  tags: string[];
  favorite: boolean;
  date: string; // YYYY-MM-DD
  attachments?: AttachmentItem[];
  reminder?: ReminderConfig;
  createdAt: string;
  updatedAt: string;
}

export interface WellnessEntry {
  id: string;
  date: string; // YYYY-MM-DD
  mood: 1 | 2 | 3 | 4 | 5;
  gratitude: string[];
  reflection: string;
  createdAt: string;
  updatedAt: string;
}

export interface Wallet {
  id: string;
  name: string;
  type: string;
  initialBalance: number;
  createdAt: string;
}

export interface Transaction {
  id: string;
  type: 'pemasukan' | 'pengeluaran';
  amount: number;
  category: string;
  walletId: string;
  date: string; // YYYY-MM-DD
  note: string;
  createdAt: string;
}

export interface BudgetItem {
  id: string;
  category: string;
  month: string; // YYYY-MM
  limitAmount: number;
  linkedCategories?: string[];
  targetPercent?: number;
}

export interface SavingsGoal {
  id: string;
  name: string;
  targetAmount: number;
  savedAmount: number;
  targetDate: string;
  note: string;
  createdAt: string;
}

export interface DebtItem {
  id: string;
  person: string;
  type: 'utang' | 'piutang';
  amount: number;
  dueDate: string;
  isPaid: boolean;
  note: string;
  reminder?: ReminderConfig;
  createdAt: string;
}

export interface FinanceSubscription {
  id: string;
  name: string;
  amount: number;
  cycle: 'bulanan' | 'tahunan';
  walletId: string;
  nextDate: string;
  status: 'aktif' | 'jeda' | 'berhenti';
  reminder?: ReminderConfig;
  createdAt: string;
}

export interface HealthTargets {
  waterMl: number;
  sleepHours: number;
  exerciseMinutes: number;
}

export interface WaterLog {
  id: string;
  date: string;
  amountMl: number;
  createdAt: string;
}

export interface SleepLog {
  id: string;
  date: string;
  hours: number;
  bedtime: string;
  wakeTime: string;
  createdAt: string;
}

export interface ExerciseLog {
  id: string;
  date: string;
  activity: string;
  durationMinutes: number;
  intensity: 'ringan' | 'sedang' | 'berat';
  createdAt: string;
}

export interface ShoppingItem {
  id: string;
  name: string;
  quantity: string;
  estimatedPrice: number;
  category: string;
  purchased: boolean;
  createdAt: string;
}

export interface ChoreItem {
  id: string;
  title: string;
  room: string;
  frequency: 'sekali' | 'harian' | 'mingguan' | 'bulanan';
  done: boolean;
  lastDoneDate: string;
  createdAt: string;
}

export interface ImportantDate {
  id: string;
  title: string;
  date: string;
  recurringYearly: boolean;
  note: string;
  reminder?: ReminderConfig;
  createdAt: string;
}

export interface BookmarkItem {
  id: string;
  title: string;
  url: string;
  category: string;
  description: string;
  createdAt: string;
}

export interface ActivityEntry {
  id: string;
  module: ModuleId;
  action: string;
  title: string;
  refId?: string;
  refType?: string;
  timestamp: string;
}

export interface WeeklyReviewEntry {
  id: string;
  weekStart: string;
  completedTasksCount: number;
  wins: string;
  blockers: string;
  nextWeekFocus: string;
  createdAt: string;
}

export interface FocusPreset {
  id: string;
  label: string;
  minutes: number;
  mode: 'focus' | 'break';
}

export interface UserSettings {
  userName: string;
  birthday?: string; // YYYY-MM-DD or ''
  avatarType?: 'preset' | 'upload';
  avatarPreset?: string;
  avatarPhoto?: string; // DataURL
  theme: 'light' | 'dark';
  language?: 'id' | 'en';
  deviceNotifications?: boolean;
  timerSound?: boolean;
  universalReminderEnabled?: boolean;
  universalReminderIntervalDays?: number;
  universalReminderTime?: string; // HH:MM
  universalReminderAnchorDate?: string; // YYYY-MM-DD
  dateFormat: 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD' | 'D MMM YYYY';
  monthlyNetIncome?: number;
  focusPresets?: FocusPreset[];
}

export type NotificationCategory =
  | 'calendar'
  | 'birthday'
  | 'task'
  | 'timer'
  | 'habit'
  | 'finance'
  | 'goal'
  | 'note'
  | 'health'
  | 'system';

export interface NotificationHistoryItem {
  id: string;
  dedupeKey?: string;
  module: ModuleId;
  category: NotificationCategory;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
  sentToDevice: boolean;
}

export interface LifeSyncData {
  version: number;
  settings: UserSettings;
  tasks: Task[];
  focusSessions: FocusSession[];
  events: CalendarEvent[];
  habits: Habit[];
  goals: Goal[];
  notes: NoteItem[];
  wellness: WellnessEntry[];
  weeklyReviews?: WeeklyReviewEntry[];
  finance: {
    wallets: Wallet[];
    transactions: Transaction[];
    budgets: BudgetItem[];
    savingsGoals: SavingsGoal[];
    debts: DebtItem[];
    subscriptions: FinanceSubscription[];
  };
  health: {
    targets: HealthTargets;
    waterLogs: WaterLog[];
    sleepLogs: SleepLog[];
    exerciseLogs: ExerciseLog[];
  };
  personal: {
    shopping: ShoppingItem[];
    chores: ChoreItem[];
    importantDates: ImportantDate[];
  };
  bookmarks: BookmarkItem[];
  activities: ActivityEntry[];
  suppressedActivities?: string[];
  notifications?: NotificationHistoryItem[];
  trash?: TrashItem[];
}

export type TrashEntityType =
  | 'task'
  | 'focus'
  | 'event'
  | 'importantDate'
  | 'habit'
  | 'water'
  | 'sleep'
  | 'exercise'
  | 'goal'
  | 'note'
  | 'wellness'
  | 'bookmark'
  | 'transaction'
  | 'wallet'
  | 'budget'
  | 'saving'
  | 'debt'
  | 'subscription'
  | 'shopping'
  | 'chore'
  | 'activity';

export interface TrashItem {
  id: string;
  type: TrashEntityType;
  module: ModuleId;
  title: string;
  subtitle?: string;
  deletedAt: string;
  payload: unknown;
  related?: {
    focusSessions?: FocusSession[];
    events?: CalendarEvent[];
    activities?: ActivityEntry[];
  };
}

export interface PublicUserProfile {
  uid: string;
  registrationId: string;
  displayName: string;
  searchName: string;
  searchRegId: string;
  avatarType: 'preset' | 'upload';
  avatarPreset: string;
  avatarPhoto: string;
}

export interface FriendshipRecord {
  id: string;
  participants: string[];
  requesterUid: string;
  recipientUid: string;
  status: 'pending' | 'accepted';
  participantNames: Record<string, string>;
  participantRegIds: Record<string, string>;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ChatRoomRecord {
  id: string;
  participants: string[];
  lastMessage: string;
  lastSenderUid: string;
  lastSenderName: string;
  lastMessageAtMs: number;
}

export interface ChatMessageRecord {
  id: string;
  pairId: string;
  senderUid: string;
  senderName: string;
  text: string;
  attachment?: AttachmentItem;
  createdAtMs: number;
}
