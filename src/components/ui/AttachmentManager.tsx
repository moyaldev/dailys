import React, { useRef, useState } from 'react';
import {
  Download,
  ExternalLink,
  FileText,
  ImagePlus,
  Link2,
  Paperclip,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { AttachmentItem } from '../../types/lifesync';
import {
  compressImageFileToAttachment,
  createLinkAttachment,
  estimateAttachmentsPayloadBytes,
  formatBytes,
  MAX_ATTACHMENTS_PER_ITEM,
  MAX_TOTAL_PAYLOAD_BYTES,
  readGenericFileToAttachment,
} from '../../utils/attachments';
import { isValidSafeUrl } from '../../utils/storage';
import { useLifeSync } from '../../context/LifeSyncContext';

interface AttachmentManagerProps {
  attachments: AttachmentItem[];
  onChange: (next: AttachmentItem[]) => void;
}

export const AttachmentManager: React.FC<AttachmentManagerProps> = ({ attachments, onChange }) => {
  const { resolvedLanguage, showToast } = useLifeSync();
  const isEn = resolvedLanguage === 'en';
  const imgInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkLabel, setLinkLabel] = useState('');
  const [busy, setBusy] = useState(false);

  const appendAttachment = (item: AttachmentItem): boolean => {
    if (attachments.length >= MAX_ATTACHMENTS_PER_ITEM) {
      showToast(
        isEn
          ? `Maximum ${MAX_ATTACHMENTS_PER_ITEM} attachments per item.`
          : `Maksimal ${MAX_ATTACHMENTS_PER_ITEM} lampiran per item.`,
        'error'
      );
      return false;
    }
    const next = [...attachments, item];
    if (estimateAttachmentsPayloadBytes(next) > MAX_TOTAL_PAYLOAD_BYTES) {
      showToast(
        isEn
          ? 'Total attachment size is too large for sync. Remove an attachment or use a link.'
          : 'Total ukuran lampiran terlalu besar. Hapus sebagian atau pakai Link.',
        'error'
      );
      return false;
    }
    onChange(next);
    return true;
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const item = await compressImageFileToAttachment(file, resolvedLanguage);
      appendAttachment(item);
    } catch (err) {
      showToast(err instanceof Error ? err.message : isEn ? 'Failed to add image' : 'Gagal menambah gambar', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const item = await readGenericFileToAttachment(file, resolvedLanguage);
      appendAttachment(item);
    } catch (err) {
      showToast(err instanceof Error ? err.message : isEn ? 'Failed to add file' : 'Gagal menambah file', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddLink = () => {
    const res = createLinkAttachment(linkUrl, linkLabel, resolvedLanguage);
    if (res.error || !res.item) {
      showToast(res.error || (isEn ? 'Invalid link' : 'Link tidak valid'), 'error');
      return;
    }
    if (appendAttachment(res.item)) {
      setLinkUrl('');
      setLinkLabel('');
      setShowLinkInput(false);
    }
  };

  const handleRemove = (id: string) => {
    onChange(attachments.filter((a) => a.id !== id));
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#5E6488] dark:text-[#A4AAD0] flex items-center gap-1.5">
          <Paperclip className="w-3.5 h-3.5" />
          {isEn ? 'Attachments (Image, File, Link)' : 'Lampiran (Gambar, File, Link)'}
        </span>
        <span className="text-[11px] text-[#8E95BD]">
          {attachments.length}/{MAX_ATTACHMENTS_PER_ITEM}
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          ref={imgInputRef}
          type="file"
          accept="image/*"
          onChange={handleImagePick}
          className="hidden"
        />
        <input
          ref={fileInputRef}
          type="file"
          onChange={handleFilePick}
          className="hidden"
        />

        <button
          type="button"
          disabled={busy || attachments.length >= MAX_ATTACHMENTS_PER_ITEM}
          onClick={() => imgInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-[#DCE1F7] dark:border-[#2E355A] bg-white/80 dark:bg-[#191E36] text-[#14162D] dark:text-[#F0F2FF] hover:bg-[#EEF1FF] dark:hover:bg-[#23294B] disabled:opacity-45 cursor-pointer transition-colors"
        >
          <ImagePlus className="w-3.5 h-3.5 text-[#665DF0] dark:text-[#9D96FC]" />
          {isEn ? 'Image' : 'Gambar'}
        </button>

        <button
          type="button"
          disabled={busy || attachments.length >= MAX_ATTACHMENTS_PER_ITEM}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-[#DCE1F7] dark:border-[#2E355A] bg-white/80 dark:bg-[#191E36] text-[#14162D] dark:text-[#F0F2FF] hover:bg-[#EEF1FF] dark:hover:bg-[#23294B] disabled:opacity-45 cursor-pointer transition-colors"
        >
          <FileText className="w-3.5 h-3.5 text-[#0D9D8E] dark:text-[#6DE2D5]" />
          {isEn ? 'File (max 220KB)' : 'File (maks 220KB)'}
        </button>

        <button
          type="button"
          disabled={busy || attachments.length >= MAX_ATTACHMENTS_PER_ITEM}
          onClick={() => setShowLinkInput((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-[#DCE1F7] dark:border-[#2E355A] bg-white/80 dark:bg-[#191E36] text-[#14162D] dark:text-[#F0F2FF] hover:bg-[#EEF1FF] dark:hover:bg-[#23294B] disabled:opacity-45 cursor-pointer transition-colors"
        >
          <Link2 className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
          Link
        </button>
      </div>

      {showLinkInput && (
        <div className="p-3 rounded-xl bg-[#F4F6FF] dark:bg-[#1A203A] border border-[#DCE1F7] dark:border-[#2D3459] space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="url"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="https://contoh.com/dokumen"
              className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-[#12162A] border border-[#DCE1F7] dark:border-[#2E355A] text-[#14162D] dark:text-[#F0F2FF] outline-none focus:border-[#665DF0]"
            />
            <input
              type="text"
              value={linkLabel}
              onChange={(e) => setLinkLabel(e.target.value)}
              placeholder={isEn ? 'Label (optional)' : 'Nama link (opsional)'}
              className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-[#12162A] border border-[#DCE1F7] dark:border-[#2E355A] text-[#14162D] dark:text-[#F0F2FF] outline-none focus:border-[#665DF0]"
            />
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowLinkInput(false)}
              className="px-2.5 py-1 rounded-lg text-xs font-medium text-[#6A7198] hover:text-[#14162D] dark:hover:text-white cursor-pointer"
            >
              {isEn ? 'Cancel' : 'Batal'}
            </button>
            <button
              type="button"
              onClick={handleAddLink}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#665DF0] text-white hover:bg-[#574DE0] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {isEn ? 'Add Link' : 'Simpan Link'}
            </button>
          </div>
        </div>
      )}

      {attachments.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {attachments.map((att) => (
            <div
              key={att.id}
              className="flex items-center gap-2.5 p-2 rounded-xl bg-white/90 dark:bg-[#161B33] border border-[#DCE1F7] dark:border-[#2B3152]"
            >
              {att.kind === 'image' ? (
                <img
                  src={att.url}
                  alt={att.name}
                  className="w-10 h-10 rounded-lg object-cover shrink-0 border border-[#DCE1F7] dark:border-[#2E355A]"
                />
              ) : att.kind === 'file' ? (
                <div className="w-10 h-10 rounded-lg bg-[#E4FBF7] dark:bg-[#133834] text-[#0D9D8E] dark:text-[#6DE2D5] flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
              ) : (
                <div className="w-10 h-10 rounded-lg bg-[#EAF1FF] dark:bg-[#19284C] text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                  <Link2 className="w-4 h-4" />
                </div>
              )}

              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[#14162D] dark:text-[#F0F2FF] truncate">{att.name}</p>
                <p className="text-[10px] text-[#7C82A6] dark:text-[#8E95BD] truncate">
                  {att.kind === 'link'
                    ? att.url
                    : `${att.kind === 'image' ? (isEn ? 'Image' : 'Gambar') : 'File'}${
                        att.sizeBytes ? ` · ${formatBytes(att.sizeBytes)}` : ''
                      }`}
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleRemove(att.id)}
                className="p-1.5 rounded-lg text-[#7C82A6] hover:text-[#E53E51] hover:bg-[#FFECEF] dark:hover:bg-[#34181F] cursor-pointer transition-colors"
                aria-label={isEn ? 'Remove attachment' : 'Hapus lampiran'}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

interface AttachmentListPreviewProps {
  attachments?: AttachmentItem[];
  compact?: boolean;
}

export const AttachmentListPreview: React.FC<AttachmentListPreviewProps> = ({ attachments, compact = false }) => {
  const [lightboxImg, setLightboxImg] = useState<AttachmentItem | null>(null);

  if (!attachments || attachments.length === 0) return null;

  return (
    <>
      <div className={`flex flex-wrap gap-1.5 ${compact ? 'mt-2' : 'mt-3'}`}>
        {attachments.map((att) => {
          if (att.kind === 'image') {
            return (
              <button
                key={att.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxImg(att);
                }}
                className="group relative rounded-xl overflow-hidden border border-[#DCE1F7] dark:border-[#2E355A] bg-white/80 dark:bg-[#191E36] hover:ring-2 hover:ring-[#665DF0]/50 cursor-pointer transition-all"
                title={att.name}
              >
                <img
                  src={att.url}
                  alt={att.name}
                  className={compact ? 'w-12 h-12 object-cover' : 'w-16 h-16 object-cover'}
                />
              </button>
            );
          }

          if (att.kind === 'file') {
            return (
              <a
                key={att.id}
                href={att.url}
                download={att.name}
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-medium bg-[#EDFBF8] dark:bg-[#14302E] text-[#0D7D70] dark:text-[#6DE2D5] border border-[#BDEFE7] dark:border-[#214B47] hover:opacity-90 transition-opacity max-w-[190px]"
              >
                <Download className="w-3 h-3 shrink-0" />
                <span className="truncate">{att.name}</span>
              </a>
            );
          }

          if (!isValidSafeUrl(att.url)) return null;

          return (
            <a
              key={att.id}
              href={att.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-medium bg-[#EEF3FF] dark:bg-[#182444] text-[#2563EB] dark:text-[#7EB2FF] border border-[#D4E0FF] dark:border-[#2B3D70] hover:underline max-w-[200px]"
            >
              <ExternalLink className="w-3 h-3 shrink-0" />
              <span className="truncate">{att.name}</span>
            </a>
          );
        })}
      </div>

      {lightboxImg && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          onClick={() => setLightboxImg(null)}
        >
          <div
            className="relative max-w-3xl w-full bg-white dark:bg-[#161B31] rounded-2xl p-3 shadow-2xl border border-white/20"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-2 px-1">
              <p className="text-xs font-semibold text-[#14162D] dark:text-[#F0F2FF] truncate">
                {lightboxImg.name}
              </p>
              <div className="flex items-center gap-2">
                <a
                  href={lightboxImg.url}
                  download={lightboxImg.name}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#EEF1FF] dark:bg-[#23294B] text-[#665DF0] dark:text-[#9D96FC]"
                >
                  <Download className="w-3.5 h-3.5" />
                  Simpan
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxImg(null)}
                  className="p-1.5 rounded-lg bg-[#F3F5FF] dark:bg-[#23294B] text-[#6A7198] hover:text-[#14162D] dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <img
              src={lightboxImg.url}
              alt={lightboxImg.name}
              className="w-full max-h-[75vh] object-contain rounded-xl bg-black/5 dark:bg-black/30"
            />
          </div>
        </div>
      )}
    </>
  );
};
