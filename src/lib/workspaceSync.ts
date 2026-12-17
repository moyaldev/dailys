import {
  collection,
  doc,
  DocumentReference,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { LifeSyncData } from '../types/lifesync';
import { createEmptyData, loadData, mergeWithDefaults } from '../utils/storage';

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_BATCH_OPS = 400;

export type WorkspaceRecordKind =
  | 'task'
  | 'focus'
  | 'event'
  | 'habit'
  | 'goal'
  | 'note'
  | 'wellness'
  | 'weeklyReview'
  | 'wallet'
  | 'transaction'
  | 'budget'
  | 'saving'
  | 'debt'
  | 'subscription'
  | 'water'
  | 'sleep'
  | 'exercise'
  | 'shopping'
  | 'chore'
  | 'importantDate'
  | 'bookmark'
  | 'activity'
  | 'trash';

export type LifeSyncDomainCollection =
  | 'tasks'
  | 'focus_sessions'
  | 'calendar_events'
  | 'habits'
  | 'goals'
  | 'notes_wellness'
  | 'finance_items'
  | 'health_personal'
  | 'system_logs';

export const ALL_DOMAIN_COLLECTIONS: LifeSyncDomainCollection[] = [
  'tasks',
  'focus_sessions',
  'calendar_events',
  'habits',
  'goals',
  'notes_wellness',
  'finance_items',
  'health_personal',
  'system_logs',
];

const KIND_TO_COLLECTION: Record<WorkspaceRecordKind, LifeSyncDomainCollection> = {
  task: 'tasks',
  focus: 'focus_sessions',
  event: 'calendar_events',
  habit: 'habits',
  goal: 'goals',
  note: 'notes_wellness',
  wellness: 'notes_wellness',
  weeklyReview: 'notes_wellness',
  wallet: 'finance_items',
  transaction: 'finance_items',
  budget: 'finance_items',
  saving: 'finance_items',
  debt: 'finance_items',
  subscription: 'finance_items',
  water: 'health_personal',
  sleep: 'health_personal',
  exercise: 'health_personal',
  shopping: 'health_personal',
  chore: 'health_personal',
  importantDate: 'health_personal',
  bookmark: 'health_personal',
  activity: 'system_logs',
  trash: 'system_logs',
};

export interface FlattenedRecord {
  docId: string;
  collectionName: LifeSyncDomainCollection;
  kind: WorkspaceRecordKind;
  title: string;
  data: Record<string, unknown>;
}

export function sanitizeForFirestore<T>(value: T): T {
  if (value === null || value === undefined) {
    return null as T;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (typeof value === 'object') {
    const input = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(input)) {
      if (DANGEROUS_KEYS.has(key)) continue;
      const val = input[key];
      if (val === undefined) continue;
      out[key] = sanitizeForFirestore(val);
    }
    return out as T;
  }
  return value;
}

function makeSafeDocId(kind: WorkspaceRecordKind, rawId: string, fallbackIdx: number): string {
  const cleaned = String(rawId || `item_${fallbackIdx}`)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 90);
  return `${kind}__${cleaned || fallbackIdx}`;
}

function extractRecordTitle(kind: WorkspaceRecordKind, obj: Record<string, unknown>): string {
  let raw = '';
  switch (kind) {
    case 'focus':
      raw = String(obj.label || 'Sesi Fokus');
      break;
    case 'habit':
    case 'wallet':
    case 'saving':
    case 'subscription':
    case 'shopping':
      raw = String(obj.name || kind);
      break;
    case 'wellness':
      raw = obj.date ? `Refleksi ${String(obj.date)}` : 'Refleksi Harian';
      break;
    case 'weeklyReview':
      raw = obj.weekStart ? `Review ${String(obj.weekStart)}` : 'Review Mingguan';
      break;
    case 'transaction':
      raw = String(obj.category || obj.note || obj.type || 'Transaksi');
      break;
    case 'budget':
      raw = String(obj.category || 'Anggaran');
      break;
    case 'debt':
      raw = String(obj.person || 'Utang/Piutang');
      break;
    case 'water':
      raw = obj.date ? `Minum Air ${String(obj.date)}` : 'Log Air';
      break;
    case 'sleep':
      raw = obj.date ? `Tidur ${String(obj.date)}` : 'Log Tidur';
      break;
    case 'exercise':
      raw = String(obj.activity || 'Olahraga');
      break;
    default:
      raw = String(obj.title || obj.action || kind);
      break;
  }
  return raw.trim().slice(0, 160);
}

function limitMapKeys(obj: Record<string, unknown>, maxKeys = 38): Record<string, unknown> {
  const keys = Object.keys(obj);
  if (keys.length <= maxKeys) return obj;
  const trimmed: Record<string, unknown> = {};
  for (const k of keys.slice(0, maxKeys)) {
    trimmed[k] = obj[k];
  }
  return trimmed;
}

export function extractRecordsFromData(data: LifeSyncData): Map<string, FlattenedRecord> {
  const map = new Map<string, FlattenedRecord>();

  const addList = (kind: WorkspaceRecordKind, list: unknown[] | undefined) => {
    if (!Array.isArray(list)) return;
    const collectionName = KIND_TO_COLLECTION[kind];
    list.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const obj = limitMapKeys(sanitizeForFirestore(item as Record<string, unknown>));
      const rawId = typeof obj.id === 'string' && obj.id ? obj.id : `${kind}_${idx}`;
      const docId = makeSafeDocId(kind, rawId, idx);
      const title = extractRecordTitle(kind, obj);
      map.set(`${collectionName}:${docId}`, {
        docId,
        collectionName,
        kind,
        title,
        data: obj,
      });
    });
  };

  addList('task', data.tasks);
  addList('focus', data.focusSessions);
  addList('event', data.events);
  addList('habit', data.habits);
  addList('goal', data.goals);
  addList('note', data.notes);
  addList('wellness', data.wellness);
  addList('weeklyReview', data.weeklyReviews);
  addList('wallet', data.finance?.wallets);
  addList('transaction', data.finance?.transactions);
  addList('budget', data.finance?.budgets);
  addList('saving', data.finance?.savingsGoals);
  addList('debt', data.finance?.debts);
  addList('subscription', data.finance?.subscriptions);
  addList('water', data.health?.waterLogs);
  addList('sleep', data.health?.sleepLogs);
  addList('exercise', data.health?.exerciseLogs);
  addList('shopping', data.personal?.shopping);
  addList('chore', data.personal?.chores);
  addList('importantDate', data.personal?.importantDates);
  addList('bookmark', data.bookmarks);
  addList('activity', data.activities);
  if (Array.isArray(data.notifications)) {
    data.notifications.slice(0, 60).forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const obj = limitMapKeys(sanitizeForFirestore(item as unknown as Record<string, unknown>), 36);
      obj.__recordType = 'notification';
      const rawId = typeof obj.id === 'string' && obj.id ? obj.id : `notif_${idx}`;
      const docId = makeSafeDocId('activity', `notif_${rawId}`, idx);
      const title = String(obj.title || 'Notifikasi').trim().slice(0, 160);
      map.set(`system_logs:${docId}`, {
        docId,
        collectionName: 'system_logs',
        kind: 'activity',
        title,
        data: obj,
      });
    });
  }
  if (Array.isArray(data.suppressedActivities) && data.suppressedActivities.length > 0) {
    map.set('system_logs:activity____suppressed_meta__', {
      docId: 'activity____suppressed_meta__',
      collectionName: 'system_logs',
      kind: 'activity',
      title: 'Suppressed Activities',
      data: {
        id: '__suppressed_meta__',
        keys: data.suppressedActivities.slice(0, 400),
      },
    });
  }
  addList('trash', data.trash);

  return map;
}

function buildProfileDocument(workspaceId: string, data: LifeSyncData, includeCreatedAt: boolean) {
  const settings = sanitizeForFirestore({
    userName: (data.settings.userName || '').slice(0, 80),
    birthday: (data.settings.birthday || '').slice(0, 20),
    avatarType: data.settings.avatarType === 'upload' ? 'upload' : 'preset',
    avatarPreset: (data.settings.avatarPreset || 'initials').slice(0, 32),
    avatarPhoto: (data.settings.avatarPhoto || '').slice(0, 240000),
    theme: data.settings.theme === 'dark' ? 'dark' : 'light',
    language: data.settings.language === 'en' ? 'en' : 'id',
    deviceNotifications: data.settings.deviceNotifications !== false,
    timerSound: data.settings.timerSound !== false,
    universalReminderEnabled: data.settings.universalReminderEnabled !== false,
    universalReminderIntervalDays: Math.max(
      1,
      Math.min(30, Math.round(Number(data.settings.universalReminderIntervalDays || 1)))
    ),
    universalReminderTime:
      typeof data.settings.universalReminderTime === 'string' &&
      /^\d{2}:\d{2}$/.test(data.settings.universalReminderTime)
        ? data.settings.universalReminderTime
        : '09:00',
    universalReminderAnchorDate: (data.settings.universalReminderAnchorDate || '').slice(0, 20),
    dateFormat: data.settings.dateFormat || 'D MMM YYYY',
    monthlyNetIncome: Number(data.settings.monthlyNetIncome || 0),
    focusPresets: Array.isArray(data.settings.focusPresets)
      ? data.settings.focusPresets.slice(0, 10)
      : [],
  });

  const healthTargets = sanitizeForFirestore({
    waterMl: Number(data.health?.targets?.waterMl || 2000),
    sleepHours: Number(data.health?.targets?.sleepHours || 8),
    exerciseMinutes: Number(data.health?.targets?.exerciseMinutes || 30),
  });

  if (includeCreatedAt) {
    return {
      ownerId: workspaceId,
      version: Math.max(1, Math.min(100, Math.floor(data.version || 3))),
      settings,
      healthTargets,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
  }

  return {
    version: Math.max(1, Math.min(100, Math.floor(data.version || 3))),
    settings,
    healthTargets,
    updatedAt: serverTimestamp(),
  };
}

function hasMeaningfulLocalData(d: LifeSyncData): boolean {
  return (
    d.tasks.length > 0 ||
    d.events.length > 0 ||
    d.habits.length > 0 ||
    d.goals.length > 0 ||
    d.notes.length > 0 ||
    d.finance.transactions.length > 0 ||
    d.finance.wallets.length > 0 ||
    Boolean(d.settings.userName.trim())
  );
}

function isNotFoundFirestoreError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = 'code' in err ? String((err as { code?: unknown }).code || '') : '';
  const msg = err instanceof Error ? err.message : String(err);
  return (
    code === 'not-found' ||
    msg.includes('No document to update') ||
    msg.includes('NOT_FOUND')
  );
}

async function commitOperationsInBatches(
  ops: Array<(batch: ReturnType<typeof writeBatch>) => void>,
  errorPath: string,
  options?: { rethrowNotFound?: boolean }
): Promise<void> {
  if (ops.length === 0) return;
  for (let i = 0; i < ops.length; i += MAX_BATCH_OPS) {
    const chunk = ops.slice(i, i + MAX_BATCH_OPS);
    const batch = writeBatch(db);
    chunk.forEach((apply) => apply(batch));
    try {
      await batch.commit();
    } catch (err) {
      if (options?.rethrowNotFound && isNotFoundFirestoreError(err)) {
        throw err;
      }
      handleFirestoreError(err, OperationType.WRITE, errorPath);
    }
  }
}

export async function loadOrBootstrapWorkspace(
  workspaceId: string,
  options?: { allowLocalMigration?: boolean }
): Promise<LifeSyncData> {
  const profilePath = `lifesync_workspaces/${workspaceId}/profile/settings`;
  const profileRef = doc(db, 'lifesync_workspaces', workspaceId, 'profile', 'settings');

  let profileSnap;
  try {
    profileSnap = await getDoc(profileRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, profilePath);
  }

  if (!profileSnap.exists()) {
    const localCandidate = options?.allowLocalMigration ? loadData() : createEmptyData();
    const seed = hasMeaningfulLocalData(localCandidate) ? localCandidate : createEmptyData();

    try {
      await setDoc(profileRef, buildProfileDocument(workspaceId, seed, true));
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, profilePath);
    }

    const recordMap = extractRecordsFromData(seed);
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    recordMap.forEach((rec) => {
      ops.push((batch) => {
        batch.set(
          doc(db, 'lifesync_workspaces', workspaceId, rec.collectionName, rec.docId),
          {
            id: rec.docId,
            ownerId: workspaceId,
            kind: rec.kind,
            title: rec.title,
            data: rec.data,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }
        );
      });
    });
    await commitOperationsInBatches(ops, `lifesync_workspaces/${workspaceId}`);
    return seed;
  }

  const buckets: Record<WorkspaceRecordKind, unknown[]> = {
    task: [],
    focus: [],
    event: [],
    habit: [],
    goal: [],
    note: [],
    wellness: [],
    weeklyReview: [],
    wallet: [],
    transaction: [],
    budget: [],
    saving: [],
    debt: [],
    subscription: [],
    water: [],
    sleep: [],
    exercise: [],
    shopping: [],
    chore: [],
    importantDate: [],
    bookmark: [],
    activity: [],
    trash: [],
  };

  let suppressedActivities: string[] = [];
  const notificationsBucket: Array<Record<string, unknown>> = [];

  try {
    const snapshots = await Promise.all(
      ALL_DOMAIN_COLLECTIONS.map((colName) =>
        getDocs(
          query(
            collection(db, 'lifesync_workspaces', workspaceId, colName),
            where('ownerId', '==', workspaceId),
            limit(500)
          )
        )
      )
    );

    snapshots.forEach((snap) => {
      snap.docs.forEach((docSnap) => {
        const docBody = docSnap.data() as {
          kind?: WorkspaceRecordKind;
          data?: unknown;
        };
        if (docBody.kind && docBody.kind in buckets && docBody.data) {
          if (
            docBody.kind === 'activity' &&
            typeof docBody.data === 'object' &&
            (docBody.data as { id?: string }).id === '__suppressed_meta__'
          ) {
            const keys = (docBody.data as { keys?: unknown }).keys;
            if (Array.isArray(keys)) {
              suppressedActivities = keys.filter((k): k is string => typeof k === 'string');
            }
            return;
          }
          if (
            docBody.kind === 'activity' &&
            typeof docBody.data === 'object' &&
            (docBody.data as { __recordType?: string }).__recordType === 'notification'
          ) {
            const cleaned = { ...(docBody.data as Record<string, unknown>) };
            delete cleaned.__recordType;
            notificationsBucket.push(cleaned);
            return;
          }
          buckets[docBody.kind].push(docBody.data);
        }
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `lifesync_workspaces/${workspaceId}`);
  }

  const profileData = profileSnap.data() as Record<string, unknown>;
  const reconstructed = {
    version: typeof profileData.version === 'number' ? profileData.version : 3,
    settings: profileData.settings || {},
    tasks: buckets.task,
    focusSessions: buckets.focus,
    events: buckets.event,
    habits: buckets.habit,
    goals: buckets.goal,
    notes: buckets.note,
    wellness: buckets.wellness,
    weeklyReviews: buckets.weeklyReview,
    finance: {
      wallets: buckets.wallet,
      transactions: buckets.transaction,
      budgets: buckets.budget,
      savingsGoals: buckets.saving,
      debts: buckets.debt,
      subscriptions: buckets.subscription,
    },
    health: {
      targets: profileData.healthTargets || {},
      waterLogs: buckets.water,
      sleepLogs: buckets.sleep,
      exerciseLogs: buckets.exercise,
    },
    personal: {
      shopping: buckets.shopping,
      chores: buckets.chore,
      importantDates: buckets.importantDate,
    },
    bookmarks: buckets.bookmark,
    activities: buckets.activity,
    suppressedActivities,
    notifications: notificationsBucket,
    trash: buckets.trash,
  };

  return mergeWithDefaults(reconstructed);
}

export async function reconcileWorkspaceWithFirestore(
  workspaceId: string,
  targetData: LifeSyncData
): Promise<void> {
  const basePath = `lifesync_workspaces/${workspaceId}`;
  const profileRef = doc(db, 'lifesync_workspaces', workspaceId, 'profile', 'settings');
  try {
    const existingProfile = await getDoc(profileRef);
    if (existingProfile.exists()) {
      await updateDoc(profileRef, buildProfileDocument(workspaceId, targetData, false));
    } else {
      await setDoc(profileRef, buildProfileDocument(workspaceId, targetData, true));
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${basePath}/profile/settings`);
  }

  const remoteMap = new Map<
    string,
    { ref: DocumentReference; title: string; data: unknown }
  >();

  try {
    const snaps = await Promise.all(
      ALL_DOMAIN_COLLECTIONS.map((colName) =>
        getDocs(
          query(
            collection(db, 'lifesync_workspaces', workspaceId, colName),
            where('ownerId', '==', workspaceId),
            limit(500)
          )
        ).then((snap) => ({ colName, snap }))
      )
    );

    snaps.forEach(({ colName, snap }) => {
      snap.docs.forEach((d) => {
        const body = d.data() as { title?: unknown; data?: unknown };
        remoteMap.set(`${colName}:${d.id}`, {
          ref: d.ref,
          title: typeof body.title === 'string' ? body.title : '',
          data: body.data ?? null,
        });
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, basePath);
  }

  const targetRecords = extractRecordsFromData(targetData);
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

  remoteMap.forEach((remote, mapKey) => {
    if (!targetRecords.has(mapKey)) {
      ops.push((batch) => batch.delete(remote.ref));
    }
  });

  targetRecords.forEach((rec, mapKey) => {
    const remote = remoteMap.get(mapKey);
    const ref = doc(db, 'lifesync_workspaces', workspaceId, rec.collectionName, rec.docId);
    if (!remote) {
      ops.push((batch) =>
        batch.set(ref, {
          id: rec.docId,
          ownerId: workspaceId,
          kind: rec.kind,
          title: rec.title,
          data: rec.data,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    } else if (
      remote.title !== rec.title ||
      JSON.stringify(remote.data) !== JSON.stringify(rec.data)
    ) {
      ops.push((batch) =>
        batch.update(ref, {
          title: rec.title,
          data: rec.data,
          updatedAt: serverTimestamp(),
        })
      );
    }
  });

  await commitOperationsInBatches(ops, basePath);
}

export function hasRecordDeletionsBetween(prevData: LifeSyncData, nextData: LifeSyncData): boolean {
  const prevRecords = extractRecordsFromData(prevData);
  const nextRecords = extractRecordsFromData(nextData);
  for (const key of prevRecords.keys()) {
    if (!nextRecords.has(key)) return true;
  }
  return false;
}

export async function syncWorkspaceDiff(
  workspaceId: string,
  prevData: LifeSyncData,
  nextData: LifeSyncData
): Promise<void> {
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

  const prevProfileStr = JSON.stringify({
    settings: prevData.settings,
    targets: prevData.health?.targets,
  });
  const nextProfileStr = JSON.stringify({
    settings: nextData.settings,
    targets: nextData.health?.targets,
  });

  if (prevProfileStr !== nextProfileStr) {
    const profileRef = doc(db, 'lifesync_workspaces', workspaceId, 'profile', 'settings');
    ops.push((batch) => {
      batch.update(profileRef, buildProfileDocument(workspaceId, nextData, false));
    });
  }

  const prevRecords = extractRecordsFromData(prevData);
  const nextRecords = extractRecordsFromData(nextData);

  nextRecords.forEach((nextRec, mapKey) => {
    const prevRec = prevRecords.get(mapKey);
    const ref = doc(db, 'lifesync_workspaces', workspaceId, nextRec.collectionName, nextRec.docId);
    if (!prevRec) {
      ops.push((batch) => {
        batch.set(ref, {
          id: nextRec.docId,
          ownerId: workspaceId,
          kind: nextRec.kind,
          title: nextRec.title,
          data: nextRec.data,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    } else if (
      prevRec.title !== nextRec.title ||
      JSON.stringify(prevRec.data) !== JSON.stringify(nextRec.data)
    ) {
      ops.push((batch) => {
        batch.update(ref, {
          title: nextRec.title,
          data: nextRec.data,
          updatedAt: serverTimestamp(),
        });
      });
    }
  });

  prevRecords.forEach((prevRec, mapKey) => {
    if (!nextRecords.has(mapKey)) {
      ops.push((batch) => {
        batch.delete(
          doc(db, 'lifesync_workspaces', workspaceId, prevRec.collectionName, prevRec.docId)
        );
      });
    }
  });

  try {
    await commitOperationsInBatches(ops, `lifesync_workspaces/${workspaceId}`, {
      rethrowNotFound: true,
    });
  } catch (err) {
    if (isNotFoundFirestoreError(err)) {
      await reconcileWorkspaceWithFirestore(workspaceId, nextData);
      return;
    }
    throw err;
  }
}

export async function replaceWorkspaceData(
  workspaceId: string,
  prevData: LifeSyncData,
  nextData: LifeSyncData
): Promise<void> {
  const profileRef = doc(db, 'lifesync_workspaces', workspaceId, 'profile', 'settings');
  try {
    const existingProfile = await getDoc(profileRef);
    if (existingProfile.exists()) {
      await updateDoc(profileRef, buildProfileDocument(workspaceId, nextData, false));
    } else {
      await setDoc(profileRef, buildProfileDocument(workspaceId, nextData, true));
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `lifesync_workspaces/${workspaceId}/profile/settings`);
  }

  const prevRecords = extractRecordsFromData(prevData);
  const nextRecords = extractRecordsFromData(nextData);
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

  prevRecords.forEach((rec, mapKey) => {
    if (!nextRecords.has(mapKey)) {
      ops.push((batch) =>
        batch.delete(doc(db, 'lifesync_workspaces', workspaceId, rec.collectionName, rec.docId))
      );
    }
  });

  nextRecords.forEach((rec, mapKey) => {
    const ref = doc(db, 'lifesync_workspaces', workspaceId, rec.collectionName, rec.docId);
    if (prevRecords.has(mapKey)) {
      ops.push((batch) =>
        batch.update(ref, {
          title: rec.title,
          data: rec.data,
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      ops.push((batch) =>
        batch.set(ref, {
          id: rec.docId,
          ownerId: workspaceId,
          kind: rec.kind,
          title: rec.title,
          data: rec.data,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
  });

  await commitOperationsInBatches(ops, `lifesync_workspaces/${workspaceId}`);
}

export async function clearWorkspaceData(workspaceId: string): Promise<void> {
  const empty = createEmptyData();
  const basePath = `lifesync_workspaces/${workspaceId}`;

  try {
    const profileRef = doc(db, 'lifesync_workspaces', workspaceId, 'profile', 'settings');
    const existingProfile = await getDoc(profileRef);

    const snaps = await Promise.all(
      ALL_DOMAIN_COLLECTIONS.map((colName) =>
        getDocs(
          query(
            collection(db, 'lifesync_workspaces', workspaceId, colName),
            where('ownerId', '==', workspaceId),
            limit(500)
          )
        )
      )
    );

    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    snaps.forEach((snap) => {
      snap.docs.forEach((d) => {
        ops.push((batch) => batch.delete(d.ref));
      });
    });

    ops.push((batch) => {
      if (existingProfile.exists()) {
        batch.update(profileRef, buildProfileDocument(workspaceId, empty, false));
      } else {
        batch.set(profileRef, buildProfileDocument(workspaceId, empty, true));
      }
    });

    await commitOperationsInBatches(ops, basePath);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, basePath);
  }
}
