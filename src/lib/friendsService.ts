import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  limitToLast,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  AttachmentItem,
  ChatMessageRecord,
  ChatRoomRecord,
  FriendshipRecord,
  PublicUserProfile,
} from '../types/lifesync';
import { generateId } from '../utils/storage';
import { sanitizeForFirestore } from './workspaceSync';

const PROFILES_COL = 'lifesync_profiles';
const FRIENDSHIPS_COL = 'lifesync_friendships';
const CHATS_COL = 'lifesync_chats';

export function getCanonicalPairId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_');
}

function tsToMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export async function syncMyPublicProfile(input: {
  uid: string;
  registrationId: string;
  displayName: string;
  avatarType?: 'preset' | 'upload';
  avatarPreset?: string;
  avatarPhoto?: string;
}): Promise<void> {
  if (!input.uid) return;
  const regId = (input.registrationId || 'USER').trim().slice(0, 64);
  const displayName = ((input.displayName || '').trim() || regId).slice(0, 80);
  const payload = {
    uid: input.uid,
    registrationId: regId,
    displayName,
    searchName: displayName.toLowerCase().slice(0, 80),
    searchRegId: regId.toLowerCase().slice(0, 64),
    avatarType: (input.avatarType === 'upload' ? 'upload' : 'preset') as 'preset' | 'upload',
    avatarPreset: (input.avatarPreset || 'initials').slice(0, 32),
    avatarPhoto: (input.avatarPhoto || '').slice(0, 240000),
  };

  const ref = doc(db, PROFILES_COL, input.uid);
  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    const cur = existingSnap.data() as Partial<PublicUserProfile>;
    const changed =
      cur.registrationId !== payload.registrationId ||
      cur.displayName !== payload.displayName ||
      cur.searchName !== payload.searchName ||
      cur.searchRegId !== payload.searchRegId ||
      cur.avatarType !== payload.avatarType ||
      cur.avatarPreset !== payload.avatarPreset ||
      cur.avatarPhoto !== payload.avatarPhoto;

    if (!changed) return;

    await updateDoc(ref, {
      registrationId: payload.registrationId,
      displayName: payload.displayName,
      searchName: payload.searchName,
      searchRegId: payload.searchRegId,
      avatarType: payload.avatarType,
      avatarPreset: payload.avatarPreset,
      avatarPhoto: payload.avatarPhoto,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${PROFILES_COL}/${input.uid}`);
  }
}

export async function searchPublicUsers(
  rawTerm: string,
  myUid: string
): Promise<PublicUserProfile[]> {
  const q = rawTerm.trim().toLowerCase();
  const byUid = new Map<string, PublicUserProfile>();

  const collectSnap = (snap: Awaited<ReturnType<typeof getDocs>>) => {
    snap.docs.forEach((d) => {
      const data = d.data() as Partial<PublicUserProfile>;
      if (!data.uid || data.uid === myUid) return;
      byUid.set(data.uid, {
        uid: data.uid,
        registrationId: data.registrationId || '',
        displayName: data.displayName || data.registrationId || 'Pengguna',
        searchName: data.searchName || '',
        searchRegId: data.searchRegId || '',
        avatarType: data.avatarType === 'upload' ? 'upload' : 'preset',
        avatarPreset: data.avatarPreset || 'initials',
        avatarPhoto: data.avatarPhoto || '',
      });
    });
  };

  try {
    const tasks: Promise<void>[] = [];
    // Always fetch bounded directory snapshot so substring search & browsing both work
    tasks.push(
      getDocs(query(collection(db, PROFILES_COL), limit(30))).then(collectSnap)
    );

    if (q.length >= 2) {
      tasks.push(
        getDocs(
          query(
            collection(db, PROFILES_COL),
            where('searchRegId', '==', q),
            limit(10)
          )
        ).then(collectSnap)
      );
      tasks.push(
        getDocs(
          query(
            collection(db, PROFILES_COL),
            where('searchName', '>=', q),
            where('searchName', '<=', `${q}\uf8ff`),
            limit(20)
          )
        ).then(collectSnap)
      );
    }

    await Promise.all(tasks);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, PROFILES_COL);
  }

  const all = Array.from(byUid.values());
  if (!q) {
    return all.sort((a, b) => a.displayName.localeCompare(b.displayName)).slice(0, 20);
  }

  return all
    .filter(
      (u) =>
        u.searchName.includes(q) ||
        u.searchRegId.includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.registrationId.toLowerCase().includes(q)
    )
    .sort((a, b) => a.displayName.localeCompare(b.displayName))
    .slice(0, 20);
}

export async function fetchProfilesByUids(uids: string[]): Promise<Record<string, PublicUserProfile>> {
  const unique = Array.from(new Set(uids.filter(Boolean)));
  const out: Record<string, PublicUserProfile> = {};
  if (unique.length === 0) return out;

  await Promise.all(
    unique.map(async (uid) => {
      try {
        const snap = await getDoc(doc(db, PROFILES_COL, uid));
        if (!snap.exists()) return;
        const data = snap.data() as Partial<PublicUserProfile>;
        if (!data.uid) return;
        out[uid] = {
          uid: data.uid,
          registrationId: data.registrationId || '',
          displayName: data.displayName || data.registrationId || 'Pengguna',
          searchName: data.searchName || '',
          searchRegId: data.searchRegId || '',
          avatarType: data.avatarType === 'upload' ? 'upload' : 'preset',
          avatarPreset: data.avatarPreset || 'initials',
          avatarPhoto: data.avatarPhoto || '',
        };
      } catch {
        // ignore missing or deleted peer profiles
      }
    })
  );
  return out;
}

export function subscribeFriendships(
  myUid: string,
  onChange: (records: FriendshipRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, FRIENDSHIPS_COL),
    where('participants', 'array-contains', myUid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: FriendshipRecord[] = snap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: String(data.id || d.id),
            participants: Array.isArray(data.participants) ? data.participants.map(String) : [],
            requesterUid: String(data.requesterUid || ''),
            recipientUid: String(data.recipientUid || ''),
            status: (data.status === 'accepted' ? 'accepted' : 'pending') as 'pending' | 'accepted',
            participantNames:
              data.participantNames && typeof data.participantNames === 'object'
                ? (data.participantNames as Record<string, string>)
                : {},
            participantRegIds:
              data.participantRegIds && typeof data.participantRegIds === 'object'
                ? (data.participantRegIds as Record<string, string>)
                : {},
            createdAtMs: tsToMillis(data.createdAt),
            updatedAtMs: tsToMillis(data.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onChange(list);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function sendFriendRequest(
  me: { uid: string; displayName: string; registrationId: string },
  target: PublicUserProfile
): Promise<'sent' | 'already_friends' | 'already_pending'> {
  const pairId = getCanonicalPairId(me.uid, target.uid);
  const ref = doc(db, FRIENDSHIPS_COL, pairId);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existing = snap.data() as { status?: string };
      return existing.status === 'accepted' ? 'already_friends' : 'already_pending';
    }

    const participants = [me.uid, target.uid].sort();
    await setDoc(ref, {
      id: pairId,
      participants,
      requesterUid: me.uid,
      recipientUid: target.uid,
      status: 'pending',
      participantNames: {
        [me.uid]: me.displayName.slice(0, 80),
        [target.uid]: target.displayName.slice(0, 80),
      },
      participantRegIds: {
        [me.uid]: me.registrationId.slice(0, 64),
        [target.uid]: target.registrationId.slice(0, 64),
      },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return 'sent';
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${FRIENDSHIPS_COL}/${pairId}`);
  }
}

export async function acceptFriendRequest(
  friendship: FriendshipRecord,
  myInfo: { uid: string; displayName: string; registrationId: string }
): Promise<void> {
  const ref = doc(db, FRIENDSHIPS_COL, friendship.id);
  try {
    await updateDoc(ref, {
      status: 'accepted',
      participantNames: {
        ...friendship.participantNames,
        [myInfo.uid]: myInfo.displayName.slice(0, 80),
      },
      participantRegIds: {
        ...friendship.participantRegIds,
        [myInfo.uid]: myInfo.registrationId.slice(0, 64),
      },
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${FRIENDSHIPS_COL}/${friendship.id}`);
  }
}

export async function removeOrDeclineFriendship(pairId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, FRIENDSHIPS_COL, pairId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${FRIENDSHIPS_COL}/${pairId}`);
  }
}

export function subscribeChatRooms(
  myUid: string,
  onChange: (rooms: Record<string, ChatRoomRecord>) => void
): () => void {
  const q = query(
    collection(db, CHATS_COL),
    where('participants', 'array-contains', myUid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const map: Record<string, ChatRoomRecord> = {};
      snap.docs.forEach((d) => {
        const data = d.data() as Record<string, unknown>;
        const id = String(data.id || d.id);
        map[id] = {
          id,
          participants: Array.isArray(data.participants) ? data.participants.map(String) : [],
          lastMessage: String(data.lastMessage || ''),
          lastSenderUid: String(data.lastSenderUid || ''),
          lastSenderName: String(data.lastSenderName || ''),
          lastMessageAtMs: tsToMillis(data.lastMessageAt),
        };
      });
      onChange(map);
    },
    () => {
      // swallow transient room list errors gracefully
    }
  );
}

export function subscribeChatMessages(
  pairId: string,
  onChange: (messages: ChatMessageRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, CHATS_COL, pairId, 'messages'),
    orderBy('createdAt', 'asc'),
    limitToLast(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const msgs: ChatMessageRecord[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: String(data.id || d.id),
          pairId: String(data.pairId || pairId),
          senderUid: String(data.senderUid || ''),
          senderName: String(data.senderName || ''),
          text: String(data.text || ''),
          ...(data.attachment && typeof data.attachment === 'object'
            ? { attachment: data.attachment as AttachmentItem }
            : {}),
          createdAtMs: tsToMillis(data.createdAt),
        };
      });
      onChange(msgs);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function sendChatMessage(input: {
  pairId: string;
  participants: string[];
  senderUid: string;
  senderName: string;
  text: string;
  attachment?: AttachmentItem;
}): Promise<void> {
  const cleanText = input.text.trim().slice(0, 2000);
  if (!cleanText && !input.attachment) return;

  const msgId = `msg_${generateId().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80)}`;
  const msgRef = doc(db, CHATS_COL, input.pairId, 'messages', msgId);
  const roomRef = doc(db, CHATS_COL, input.pairId);

  const previewText = cleanText
    ? cleanText.slice(0, 380)
    : input.attachment
    ? `[${input.attachment.kind === 'image' ? 'Gambar' : input.attachment.kind === 'link' ? 'Link' : 'File'}] ${input.attachment.name}`.slice(0, 380)
    : '';

  const roomSnap = await getDoc(roomRef).catch(() => null);
  const batch = writeBatch(db);

  const msgDoc: Record<string, unknown> = {
    id: msgId,
    pairId: input.pairId,
    senderUid: input.senderUid,
    senderName: input.senderName.slice(0, 80),
    text: cleanText,
    createdAt: serverTimestamp(),
  };

  if (input.attachment) {
    msgDoc.attachment = sanitizeForFirestore({
      id: input.attachment.id,
      kind: input.attachment.kind,
      name: input.attachment.name.slice(0, 160),
      url: input.attachment.url.slice(0, 380000),
      mimeType: input.attachment.mimeType || '',
      sizeBytes: Number(input.attachment.sizeBytes || 0),
      createdAt: input.attachment.createdAt,
    });
  }

  batch.set(msgRef, msgDoc);

  if (!roomSnap || !roomSnap.exists()) {
    batch.set(roomRef, {
      id: input.pairId,
      participants: input.participants,
      lastMessage: previewText,
      lastSenderUid: input.senderUid,
      lastSenderName: input.senderName.slice(0, 80),
      lastMessageAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(roomRef, {
      lastMessage: previewText,
      lastSenderUid: input.senderUid,
      lastSenderName: input.senderName.slice(0, 80),
      lastMessageAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${CHATS_COL}/${input.pairId}`);
  }
}
