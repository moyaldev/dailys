import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ImagePlus,
  Link2,
  MessageCircle,
  Paperclip,
  Search,
  Send,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLifeSync } from '../context/LifeSyncContext';
import {
  acceptFriendRequest,
  fetchProfilesByUids,
  getCanonicalPairId,
  removeOrDeclineFriendship,
  searchPublicUsers,
  sendChatMessage,
  sendFriendRequest,
  subscribeChatMessages,
  subscribeChatRooms,
  subscribeFriendships,
} from '../lib/friendsService';
import {
  AttachmentItem,
  ChatMessageRecord,
  ChatRoomRecord,
  FriendshipRecord,
  PublicUserProfile,
} from '../types/lifesync';
import { UserAvatar } from '../components/ui/UserAvatar';
import { AttachmentListPreview } from '../components/ui/AttachmentManager';
import {
  compressImageFileToAttachment,
  createLinkAttachment,
  readGenericFileToAttachment,
} from '../utils/attachments';

function formatChatTime(ms: number, lang: 'id' | 'en'): string {
  if (!ms) return '';
  const d = new Date(ms);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (sameDay) return hhmm;
  return `${d.getDate()}/${d.getMonth() + 1} · ${hhmm}`;
}

export const FriendsModule: React.FC = () => {
  const { user, accessGrant } = useAuth();
  const { data, resolvedLanguage, showToast, requestConfirm } = useLifeSync();
  const isEn = resolvedLanguage === 'en';

  const myUid = user?.uid || '';
  const myRegId = accessGrant?.registrationId || 'USER';
  const myDisplayName = (data.settings.userName || '').trim() || myRegId;

  const [friendships, setFriendships] = useState<FriendshipRecord[]>([]);
  const [chatRooms, setChatRooms] = useState<Record<string, ChatRoomRecord>>({});
  const [peerProfiles, setPeerProfiles] = useState<Record<string, PublicUserProfile>>({});
  const [selectedPairId, setSelectedPairId] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<PublicUserProfile[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);

  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [chatText, setChatText] = useState('');
  const [pendingAttachment, setPendingAttachment] = useState<AttachmentItem | null>(null);
  const [showLinkComposer, setShowLinkComposer] = useState(false);
  const [linkInput, setLinkInput] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);

  const [copiedId, setCopiedId] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Subscribe to my friendships & chat rooms
  useEffect(() => {
    if (!myUid) return;
    const unsubFriends = subscribeFriendships(myUid, (list) => {
      setFriendships(list);
    });
    const unsubRooms = subscribeChatRooms(myUid, (rooms) => {
      setChatRooms(rooms);
    });
    return () => {
      unsubFriends();
      unsubRooms();
    };
  }, [myUid]);

  // Fetch public profiles for all friends / requesters
  useEffect(() => {
    if (!myUid || friendships.length === 0) return;
    const otherUids = friendships
      .map((f) => f.participants.find((id) => id !== myUid) || '')
      .filter(Boolean);
    fetchProfilesByUids(otherUids).then((map) => {
      setPeerProfiles((prev) => ({ ...prev, ...map }));
    });
  }, [myUid, friendships]);

  const acceptedFriends = useMemo(
    () =>
      friendships
        .filter((f) => f.status === 'accepted')
        .sort((a, b) => {
          const roomA = chatRooms[a.id]?.lastMessageAtMs || a.updatedAtMs;
          const roomB = chatRooms[b.id]?.lastMessageAtMs || b.updatedAtMs;
          return roomB - roomA;
        }),
    [friendships, chatRooms]
  );

  const incomingRequests = useMemo(
    () => friendships.filter((f) => f.status === 'pending' && f.recipientUid === myUid),
    [friendships, myUid]
  );

  const sentRequests = useMemo(
    () => friendships.filter((f) => f.status === 'pending' && f.requesterUid === myUid),
    [friendships, myUid]
  );

  // Auto-select first accepted friend on desktop if none selected
  useEffect(() => {
    if (selectedPairId && acceptedFriends.some((f) => f.id === selectedPairId)) return;
    if (acceptedFriends.length > 0 && window.innerWidth >= 1024) {
      setSelectedPairId(acceptedFriends[0].id);
    } else if (selectedPairId && !acceptedFriends.some((f) => f.id === selectedPairId)) {
      setSelectedPairId(null);
    }
  }, [acceptedFriends, selectedPairId]);

  const activeFriendship = useMemo(
    () => acceptedFriends.find((f) => f.id === selectedPairId) || null,
    [acceptedFriends, selectedPairId]
  );

  // Subscribe to real-time 1-on-1 messages for active friendship
  useEffect(() => {
    if (!activeFriendship) {
      setMessages([]);
      return;
    }
    const unsub = subscribeChatMessages(activeFriendship.id, (msgs) => {
      setMessages(msgs);
      setTimeout(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 40);
    });
    return () => unsub();
  }, [activeFriendship]);

  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!myUid) return;
    setSearching(true);
    setSearchOpen(true);
    try {
      const found = await searchPublicUsers(searchTerm, myUid);
      setSearchResults(found);
    } catch {
      showToast(isEn ? 'Failed to search users.' : 'Gagal mencari pengguna.', 'error');
    } finally {
      setSearching(false);
    }
  };

  const getPeerDisplay = (f: FriendshipRecord) => {
    const otherUid = f.participants.find((id) => id !== myUid) || '';
    const profile = peerProfiles[otherUid];
    const name = profile?.displayName || f.participantNames?.[otherUid] || f.participantRegIds?.[otherUid] || 'Teman';
    const regId = profile?.registrationId || f.participantRegIds?.[otherUid] || '';
    return { otherUid, profile, name, regId };
  };

  const handleCopyMyId = async () => {
    try {
      await navigator.clipboard.writeText(myRegId);
      setCopiedId(true);
      showToast(isEn ? 'Your ID copied!' : 'ID Anda disalin ke clipboard.', 'success');
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      showToast(myRegId, 'info');
    }
  };

  const handleSendRequest = async (target: PublicUserProfile) => {
    if (!myUid) return;
    try {
      const res = await sendFriendRequest(
        { uid: myUid, displayName: myDisplayName, registrationId: myRegId },
        target
      );
      if (res === 'already_friends') {
        showToast(isEn ? 'You are already friends.' : 'Sudah berteman.', 'info');
      } else if (res === 'already_pending') {
        showToast(isEn ? 'Friend request already pending.' : 'Permintaan teman sudah terkirim.', 'info');
      } else {
        showToast(
          isEn ? `Friend request sent to ${target.displayName}.` : `Permintaan teman dikirim ke ${target.displayName}.`,
          'success'
        );
      }
    } catch {
      showToast(isEn ? 'Could not send request.' : 'Gagal mengirim permintaan teman.', 'error');
    }
  };

  const handleAccept = async (f: FriendshipRecord) => {
    try {
      await acceptFriendRequest(f, { uid: myUid, displayName: myDisplayName, registrationId: myRegId });
      showToast(isEn ? 'Friend request accepted!' : 'Permintaan teman diterima!', 'success');
      setSelectedPairId(f.id);
    } catch {
      showToast(isEn ? 'Failed to accept request.' : 'Gagal menerima permintaan.', 'error');
    }
  };

  const handleRemoveFriend = (f: FriendshipRecord, isCancelOrDecline = false) => {
    const peer = getPeerDisplay(f);
    requestConfirm({
      title: isCancelOrDecline
        ? isEn
          ? 'Cancel Request?'
          : 'Batalkan Permintaan?'
        : isEn
        ? 'Remove Friend?'
        : 'Hapus Teman?',
      message: isCancelOrDecline
        ? isEn
          ? `Remove friend request with ${peer.name}?`
          : `Hapus permintaan pertemanan dengan ${peer.name}?`
        : isEn
        ? `Remove ${peer.name} from your friends list? You will no longer be able to chat unless re-added.`
        : `Hapus ${peer.name} dari daftar teman? Chat tidak dapat dilanjutkan kecuali berteman kembali.`,
      confirmLabel: isEn ? 'Confirm' : 'Ya, Hapus',
      danger: true,
      onConfirm: async () => {
        try {
          await removeOrDeclineFriendship(f.id);
          if (selectedPairId === f.id) setSelectedPairId(null);
          showToast(isEn ? 'Removed.' : 'Berhasil dihapus.', 'info');
        } catch {
          showToast(isEn ? 'Failed to remove.' : 'Gagal menghapus.', 'error');
        }
      },
    });
  };

  const handlePickImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const att = await compressImageFileToAttachment(file, resolvedLanguage);
      setPendingAttachment(att);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat gambar', 'error');
    }
  };

  const handlePickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const att = await readGenericFileToAttachment(file, resolvedLanguage);
      setPendingAttachment(att);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat file', 'error');
    }
  };

  const handleAttachLink = () => {
    const res = createLinkAttachment(linkInput, undefined, resolvedLanguage);
    if (res.error || !res.item) {
      showToast(res.error || 'Link tidak valid', 'error');
      return;
    }
    setPendingAttachment(res.item);
    setLinkInput('');
    setShowLinkComposer(false);
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFriendship || !myUid) return;
    if (!chatText.trim() && !pendingAttachment) return;
    setSendingMsg(true);
    try {
      await sendChatMessage({
        pairId: activeFriendship.id,
        participants: activeFriendship.participants,
        senderUid: myUid,
        senderName: myDisplayName,
        text: chatText,
        attachment: pendingAttachment || undefined,
      });
      setChatText('');
      setPendingAttachment(null);
    } catch {
      showToast(isEn ? 'Failed to send message.' : 'Gagal mengirim pesan.', 'error');
    } finally {
      setSendingMsg(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#14162D] dark:text-[#F0F2FF] tracking-tight">
            {isEn ? 'Friends & Private Chat' : 'Teman & Chat'}
          </h1>
          <p className="text-sm text-[#6A7198] dark:text-[#9AA1C7] mt-1">
            {isEn
              ? 'Find friends by name or ID and message them privately.'
              : 'Cari teman pakai nama atau ID, lalu mengobrol secara pribadi.'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopyMyId}
          className="inline-flex items-center gap-2 self-start sm:self-auto px-4 py-2.5 rounded-2xl bg-white/80 dark:bg-[#171B32]/85 backdrop-blur-md border border-[#DCE1F7] dark:border-[#2C3357] text-xs font-semibold text-[#14162D] dark:text-[#F0F2FF] hover:border-[#665DF0] transition-colors cursor-pointer shadow-xs"
        >
          <span className="text-[#7C82A6] dark:text-[#8E95BD]">{isEn ? 'My ID:' : 'ID Saya:'}</span>
          <span className="font-mono font-bold text-[#665DF0] dark:text-[#9D96FC]">{myRegId}</span>
          {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5 text-[#7C82A6]" />}
        </button>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Search, Requests, Friends List */}
        <div
          className={`lg:col-span-5 xl:col-span-4 space-y-4 ${
            selectedPairId ? 'hidden lg:block' : 'block'
          }`}
        >
          {/* Search Box */}
          <div className="glass-card rounded-[26px] p-4 sm:p-5 space-y-3">
            <form onSubmit={handleSearch} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#7C82A6] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={isEn ? 'Search name or ID...' : 'Cari nama atau ID teman...'}
                  className="w-full pl-10 pr-3 py-2.5 rounded-2xl text-sm bg-white/85 dark:bg-[#12162A] border border-[#DCE1F7] dark:border-[#2C3357] text-[#14162D] dark:text-[#F0F2FF] placeholder-[#8E95BD] outline-none focus:border-[#665DF0]"
                />
              </div>
              <button
                type="submit"
                disabled={searching}
                className="px-4 py-2.5 rounded-2xl text-xs font-semibold bg-gradient-to-r from-[#665DF0] to-[#3EAAD0] text-white hover:opacity-95 disabled:opacity-60 cursor-pointer shrink-0 shadow-xs"
              >
                {searching ? '...' : isEn ? 'Find' : 'Cari'}
              </button>
            </form>

            {searchOpen && (
              <div className="pt-2 border-t border-[#E6E9FA] dark:border-white/10 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#6A7198] dark:text-[#9AA1C7]">
                    {isEn ? 'Search Results' : 'Hasil Pencarian'} ({searchResults.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setSearchOpen(false)}
                    className="text-xs text-[#7C82A6] hover:text-[#14162D] dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {searchResults.length === 0 ? (
                  <p className="text-xs text-[#7C82A6] py-3 text-center">
                    {isEn
                      ? 'No users found. Ask your friend to open LifeSync once first.'
                      : 'Tidak ditemukan. Pastikan teman Anda sudah pernah masuk ke LifeSync.'}
                  </p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {searchResults.map((u) => {
                      const pairId = getCanonicalPairId(myUid, u.uid);
                      const rel = friendships.find((f) => f.id === pairId);
                      return (
                        <div
                          key={u.uid}
                          className="flex items-center justify-between gap-2.5 p-2.5 rounded-2xl bg-white/80 dark:bg-[#191E36] border border-[#E5E9FA] dark:border-[#2C3357]"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <UserAvatar
                              settings={{
                                userName: u.displayName,
                                avatarType: u.avatarType,
                                avatarPreset: u.avatarPreset,
                                avatarPhoto: u.avatarPhoto,
                              }}
                              sizeClass="w-9 h-9"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#14162D] dark:text-[#F0F2FF] truncate">
                                {u.displayName}
                              </p>
                              <p className="text-[11px] font-mono text-[#7C82A6] truncate">
                                {u.registrationId}
                              </p>
                            </div>
                          </div>

                          {rel?.status === 'accepted' ? (
                            <button
                              type="button"
                              onClick={() => setSelectedPairId(rel.id)}
                              className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-[#EAF8F2] dark:bg-[#133329] text-[#0D8A65] dark:text-[#6EE7B7] shrink-0 cursor-pointer"
                            >
                              Chat
                            </button>
                          ) : rel?.status === 'pending' ? (
                            <span className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-[#F3F5FF] dark:bg-[#23294B] text-[#6A7198] dark:text-[#A4AAD0] shrink-0">
                              {rel.recipientUid === myUid
                                ? isEn
                                  ? 'Respond'
                                  : 'Menunggu'
                                : isEn
                                ? 'Sent'
                                : 'Terkirim'}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleSendRequest(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-[#665DF0] text-white hover:bg-[#574DE0] shrink-0 cursor-pointer"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              {isEn ? 'Add' : 'Tambah'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Incoming Friend Requests */}
          {incomingRequests.length > 0 && (
            <div className="glass-card rounded-[26px] p-4 sm:p-5 space-y-3 border-[#665DF0]/30">
              <div className="flex items-center gap-2 text-xs font-bold text-[#665DF0] dark:text-[#9D96FC]">
                <UserPlus className="w-4 h-4" />
                {isEn ? 'Incoming Requests' : 'Permintaan Pertemanan'} ({incomingRequests.length})
              </div>
              <div className="space-y-2">
                {incomingRequests.map((f) => {
                  const peer = getPeerDisplay(f);
                  return (
                    <div
                      key={f.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-white/85 dark:bg-[#191E36] border border-[#E5E9FA] dark:border-[#2C3357]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar
                          settings={{
                            userName: peer.name,
                            avatarType: peer.profile?.avatarType || 'preset',
                            avatarPreset: peer.profile?.avatarPreset || 'initials',
                            avatarPhoto: peer.profile?.avatarPhoto || '',
                          }}
                          sizeClass="w-9 h-9"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#14162D] dark:text-[#F0F2FF] truncate">
                            {peer.name}
                          </p>
                          <p className="text-[11px] font-mono text-[#7C82A6] truncate">{peer.regId}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleAccept(f)}
                          className="p-2 rounded-xl bg-emerald-500 text-white hover:bg-emerald-600 cursor-pointer"
                          title={isEn ? 'Accept' : 'Terima'}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveFriend(f, true)}
                          className="p-2 rounded-xl bg-[#FFECEF] dark:bg-[#34181F] text-[#E53E51] hover:opacity-85 cursor-pointer"
                          title={isEn ? 'Decline' : 'Tolak'}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Accepted Friends List */}
          <div className="glass-card rounded-[26px] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#6A7198] dark:text-[#9AA1C7] flex items-center gap-1.5">
                <Users className="w-4 h-4 text-[#665DF0] dark:text-[#9D96FC]" />
                {isEn ? 'Friends' : 'Daftar Teman'} ({acceptedFriends.length})
              </span>
              {sentRequests.length > 0 && (
                <span className="text-[11px] text-[#7C82A6]">
                  {sentRequests.length} {isEn ? 'pending' : 'menunggu'}
                </span>
              )}
            </div>

            {acceptedFriends.length === 0 ? (
              <div className="py-8 text-center space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-[#EEF1FF] dark:bg-[#23294B] text-[#665DF0] dark:text-[#9D96FC] flex items-center justify-center mx-auto">
                  <UserCheck className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-[#14162D] dark:text-[#F0F2FF]">
                  {isEn ? 'No friends added yet' : 'Belum ada teman'}
                </p>
                <p className="text-xs text-[#7C82A6] max-w-xs mx-auto">
                  {isEn
                    ? 'Use the search bar above to find friends by name or Registration ID.'
                    : 'Gunakan kolom cari di atas untuk menemukan teman lewat nama atau ID.'}
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {acceptedFriends.map((f) => {
                  const peer = getPeerDisplay(f);
                  const room = chatRooms[f.id];
                  const isActive = selectedPairId === f.id;
                  return (
                    <div
                      key={f.id}
                      onClick={() => setSelectedPairId(f.id)}
                      className={`group flex items-center gap-3 p-3 rounded-2xl border transition-all cursor-pointer ${
                        isActive
                          ? 'bg-gradient-to-r from-[#665DF0]/14 to-[#3EAAD0]/14 border-[#665DF0]/45 shadow-xs'
                          : 'bg-white/75 dark:bg-[#191E36]/85 border-[#E6E9FA] dark:border-[#2B3152] hover:bg-white dark:hover:bg-[#1F2542]'
                      }`}
                    >
                      <UserAvatar
                        settings={{
                          userName: peer.name,
                          avatarType: peer.profile?.avatarType || 'preset',
                          avatarPreset: peer.profile?.avatarPreset || 'initials',
                          avatarPhoto: peer.profile?.avatarPhoto || '',
                        }}
                        sizeClass="w-10 h-10"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-bold text-[#14162D] dark:text-[#F0F2FF] truncate">
                            {peer.name}
                          </p>
                          {room?.lastMessageAtMs && (
                            <span className="text-[10px] text-[#8E95BD] shrink-0">
                              {formatChatTime(room.lastMessageAtMs, resolvedLanguage)}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#6A7198] dark:text-[#9AA1C7] truncate mt-0.5">
                          {room?.lastMessage
                            ? `${room.lastSenderUid === myUid ? (isEn ? 'You: ' : 'Anda: ') : ''}${room.lastMessage}`
                            : peer.regId}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {sentRequests.length > 0 && (
              <div className="pt-3 border-t border-[#E6E9FA] dark:border-white/10 space-y-2">
                <p className="text-[11px] font-semibold text-[#7C82A6]">
                  {isEn ? 'Sent Requests' : 'Permintaan Terkirim'}
                </p>
                {sentRequests.map((f) => {
                  const peer = getPeerDisplay(f);
                  return (
                    <div
                      key={f.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/60 dark:bg-[#161B31]"
                    >
                      <span className="text-xs font-medium text-[#4B5174] dark:text-[#BFC4E2] truncate">
                        {peer.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveFriend(f, true)}
                        className="text-[11px] font-semibold text-[#E53E51] hover:underline cursor-pointer shrink-0"
                      >
                        {isEn ? 'Cancel' : 'Batalkan'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Private 1-on-1 Chat Panel */}
        <div
          className={`lg:col-span-7 xl:col-span-8 ${
            selectedPairId ? 'block' : 'hidden lg:block'
          }`}
        >
          {!activeFriendship ? (
            <div className="glass-card rounded-[28px] p-10 min-h-[460px] flex flex-col items-center justify-center text-center gap-3">
              <div className="w-14 h-14 rounded-3xl bg-gradient-to-br from-[#665DF0]/18 to-[#3EAAD0]/18 flex items-center justify-center text-[#665DF0] dark:text-[#9D96FC]">
                <MessageCircle className="w-7 h-7" />
              </div>
              <h2 className="font-display text-lg font-bold text-[#14162D] dark:text-[#F0F2FF]">
                {isEn ? 'Select a friend to start chatting' : 'Pilih teman untuk mulai mengobrol'}
              </h2>
              <p className="text-sm text-[#6A7198] dark:text-[#9AA1C7] max-w-md">
                {isEn
                  ? 'Private messages are shared only between you and your accepted friend.'
                  : 'Pesan pribadi hanya bisa dilihat dan dikirim antara Anda dan teman yang sudah terhubung.'}
              </p>
            </div>
          ) : (
            (() => {
              const peer = getPeerDisplay(activeFriendship);
              return (
                <div className="glass-card rounded-[28px] overflow-hidden flex flex-col h-[540px] sm:h-[600px]">
                  {/* Chat Header */}
                  <div className="px-4 sm:px-6 py-4 border-b border-[#E6E9FA] dark:border-white/10 bg-white/75 dark:bg-[#171C34]/80 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => setSelectedPairId(null)}
                        className="lg:hidden px-2.5 py-1.5 rounded-xl bg-[#EEF1FF] dark:bg-[#23294B] text-xs font-semibold text-[#665DF0] dark:text-[#9D96FC] cursor-pointer"
                      >
                        {isEn ? 'Back' : 'Kembali'}
                      </button>
                      <UserAvatar
                        settings={{
                          userName: peer.name,
                          avatarType: peer.profile?.avatarType || 'preset',
                          avatarPreset: peer.profile?.avatarPreset || 'initials',
                          avatarPhoto: peer.profile?.avatarPhoto || '',
                        }}
                        sizeClass="w-10 h-10"
                      />
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-[#14162D] dark:text-[#F0F2FF] truncate">
                          {peer.name}
                        </h3>
                        <p className="text-[11px] font-mono text-[#7C82A6] truncate">{peer.regId}</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveFriend(activeFriendship, false)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-[#E53E51] hover:bg-[#FFECEF] dark:hover:bg-[#34181F] transition-colors cursor-pointer shrink-0"
                    >
                      <UserMinus className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{isEn ? 'Unfriend' : 'Hapus Teman'}</span>
                    </button>
                  </div>

                  {/* Messages Feed */}
                  <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-3 bg-[#F6F8FF]/60 dark:bg-[#111528]/50">
                    {messages.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-center text-xs text-[#7C82A6]">
                        <p>
                          {isEn
                            ? `Say hello to ${peer.name}!`
                            : `Sapa ${peer.name} untuk memulai percakapan!`}
                        </p>
                      </div>
                    ) : (
                      messages.map((m) => {
                        const isMine = m.senderUid === myUid;
                        return (
                          <div
                            key={m.id}
                            className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                          >
                            <div
                              className={`max-w-[82%] sm:max-w-[72%] rounded-2xl px-4 py-2.5 text-sm shadow-xs ${
                                isMine
                                  ? 'bg-gradient-to-br from-[#665DF0] to-[#3EAAD0] text-white rounded-br-sm'
                                  : 'bg-white dark:bg-[#1B203B] text-[#14162D] dark:text-[#F0F2FF] border border-[#E5E9FA] dark:border-[#2C3357] rounded-bl-sm'
                              }`}
                            >
                              {m.text && <p className="whitespace-pre-wrap break-words leading-relaxed">{m.text}</p>}
                              {m.attachment && (
                                <div className="mt-1">
                                  <AttachmentListPreview attachments={[m.attachment]} compact />
                                </div>
                              )}
                            </div>
                            <span className="text-[10px] text-[#8E95BD] mt-1 px-1">
                              {formatChatTime(m.createdAtMs, resolvedLanguage)}
                            </span>
                          </div>
                        );
                      })
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  {/* Pending attachment / Link composer */}
                  {(pendingAttachment || showLinkComposer) && (
                    <div className="px-4 sm:px-6 py-2.5 border-t border-[#E6E9FA] dark:border-white/10 bg-white/85 dark:bg-[#171C34] space-y-2">
                      {showLinkComposer && (
                        <div className="flex gap-2">
                          <input
                            type="url"
                            value={linkInput}
                            onChange={(e) => setLinkInput(e.target.value)}
                            placeholder="https://..."
                            className="flex-1 px-3 py-1.5 rounded-xl text-xs bg-[#F4F6FF] dark:bg-[#12162A] border border-[#DCE1F7] dark:border-[#2C3357] outline-none"
                          />
                          <button
                            type="button"
                            onClick={handleAttachLink}
                            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#665DF0] text-white cursor-pointer"
                          >
                            {isEn ? 'Attach' : 'Pasang'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowLinkComposer(false)}
                            className="p-1.5 text-[#7C82A6] cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                      {pendingAttachment && (
                        <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#EEF1FF] dark:bg-[#23294B] text-xs">
                          <span className="font-medium text-[#14162D] dark:text-[#F0F2FF] truncate">
                            {pendingAttachment.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => setPendingAttachment(null)}
                            className="text-[#E53E51] cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Chat Composer */}
                  <form
                    onSubmit={handleSendChat}
                    className="px-3 sm:px-5 py-3 border-t border-[#E6E9FA] dark:border-white/10 bg-white/85 dark:bg-[#171C34] flex items-center gap-2"
                  >
                    <input
                      ref={imgInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handlePickImage}
                      className="hidden"
                    />
                    <input
                      ref={fileInputRef}
                      type="file"
                      onChange={handlePickFile}
                      className="hidden"
                    />

                    <button
                      type="button"
                      onClick={() => imgInputRef.current?.click()}
                      className="p-2 rounded-xl text-[#6A7198] hover:text-[#665DF0] hover:bg-[#EEF1FF] dark:hover:bg-[#23294B] cursor-pointer"
                      title={isEn ? 'Send image' : 'Kirim gambar'}
                    >
                      <ImagePlus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="p-2 rounded-xl text-[#6A7198] hover:text-[#0D9D8E] hover:bg-[#E4FBF7] dark:hover:bg-[#173532] cursor-pointer"
                      title={isEn ? 'Send file' : 'Kirim file'}
                    >
                      <Paperclip className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowLinkComposer((v) => !v)}
                      className="p-2 rounded-xl text-[#6A7198] hover:text-[#2563EB] hover:bg-[#EAF1FF] dark:hover:bg-[#182444] cursor-pointer"
                      title={isEn ? 'Send link' : 'Kirim link'}
                    >
                      <Link2 className="w-4 h-4" />
                    </button>

                    <input
                      type="text"
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                      placeholder={isEn ? 'Write a message...' : 'Tulis pesan...'}
                      className="flex-1 px-4 py-2.5 rounded-2xl text-sm bg-[#F4F6FF] dark:bg-[#12162A] border border-[#DCE1F7] dark:border-[#2C3357] text-[#14162D] dark:text-[#F0F2FF] placeholder-[#8E95BD] outline-none focus:border-[#665DF0]"
                    />

                    <button
                      type="submit"
                      disabled={sendingMsg || (!chatText.trim() && !pendingAttachment)}
                      className="p-2.5 sm:px-4 sm:py-2.5 rounded-2xl bg-gradient-to-r from-[#665DF0] to-[#3EAAD0] text-white font-semibold text-xs inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer shadow-xs"
                    >
                      <Send className="w-4 h-4" />
                      <span className="hidden sm:inline">{isEn ? 'Send' : 'Kirim'}</span>
                    </button>
                  </form>
                </div>
              );
            })()
          )}
        </div>
      </div>
    </div>
  );
};
