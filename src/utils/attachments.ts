import { AttachmentItem } from '../types/lifesync';
import { generateId, isValidSafeUrl } from './storage';

export const MAX_ATTACHMENTS_PER_ITEM = 4;
export const MAX_RAW_FILE_BYTES = 220 * 1024; // ~220 KB raw -> ~300 KB base64
export const MAX_TOTAL_PAYLOAD_BYTES = 520 * 1024; // Keep well below Firestore 1 MB document limit

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function estimateAttachmentsPayloadBytes(list: AttachmentItem[]): number {
  return list.reduce((sum, item) => sum + (item.url?.length || 0) + (item.name?.length || 0), 0);
}

export function compressImageFileToAttachment(
  file: File,
  lang: 'id' | 'en' = 'id'
): Promise<AttachmentItem> {
  const isEn = lang === 'en';
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error(isEn ? 'Please choose a valid image file.' : 'Pilih file gambar yang valid.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      reject(new Error(isEn ? 'Failed to read image.' : 'Gagal membaca file gambar.'));
    };
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        reject(new Error(isEn ? 'Empty image file.' : 'File gambar kosong.'));
        return;
      }

      const img = new Image();
      img.onerror = () => {
        reject(new Error(isEn ? 'Image format is not supported.' : 'Format gambar tidak didukung.'));
      };
      img.onload = () => {
        const maxDim = 960;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.max(1, Math.round((height * maxDim) / width));
            width = maxDim;
          } else {
            width = Math.max(1, Math.round((width * maxDim) / height));
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error(isEn ? 'Canvas unavailable.' : 'Gagal memproses gambar.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        let compressed = canvas.toDataURL('image/jpeg', 0.78);
        if (compressed.length > 260000) {
          compressed = canvas.toDataURL('image/jpeg', 0.62);
        }
        if (compressed.length > 340000) {
          reject(
            new Error(
              isEn
                ? 'Compressed image is still too large. Pick a smaller photo.'
                : 'Ukuran gambar masih terlalu besar. Pilih foto yang lebih ringan.'
            )
          );
          return;
        }

        resolve({
          id: generateId(),
          kind: 'image',
          name: file.name.slice(0, 120) || 'image.jpg',
          url: compressed,
          mimeType: 'image/jpeg',
          sizeBytes: Math.round((compressed.length * 3) / 4),
          createdAt: new Date().toISOString(),
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function readGenericFileToAttachment(
  file: File,
  lang: 'id' | 'en' = 'id'
): Promise<AttachmentItem> {
  const isEn = lang === 'en';
  if (file.type.startsWith('image/')) {
    return compressImageFileToAttachment(file, lang);
  }
  return new Promise((resolve, reject) => {
    if (file.size > MAX_RAW_FILE_BYTES) {
      reject(
        new Error(
          isEn
            ? `File is too large (max ${Math.round(MAX_RAW_FILE_BYTES / 1024)} KB). Use a web link for big files.`
            : `Ukuran file terlalu besar (maks. ${Math.round(MAX_RAW_FILE_BYTES / 1024)} KB). Gunakan fitur Link untuk file besar.`
        )
      );
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      reject(new Error(isEn ? 'Failed to read file.' : 'Gagal membaca file.'));
    };
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl || !dataUrl.startsWith('data:')) {
        reject(new Error(isEn ? 'Unsupported file.' : 'File tidak dapat diproses.'));
        return;
      }
      resolve({
        id: generateId(),
        kind: 'file',
        name: (file.name || 'document').slice(0, 120),
        url: dataUrl,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        createdAt: new Date().toISOString(),
      });
    };
    reader.readAsDataURL(file);
  });
}

export function createLinkAttachment(
  rawUrl: string,
  customLabel?: string,
  lang: 'id' | 'en' = 'id'
): { item?: AttachmentItem; error?: string } {
  const isEn = lang === 'en';
  let candidate = rawUrl.trim();
  if (!candidate) {
    return { error: isEn ? 'Enter a link URL first.' : 'Masukkan alamat link terlebih dahulu.' };
  }
  if (!/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(candidate)) {
    candidate = `https://${candidate}`;
  }
  if (!isValidSafeUrl(candidate)) {
    return {
      error: isEn
        ? 'Only valid http:// or https:// links are allowed.'
        : 'Hanya link http:// atau https:// yang diizinkan.',
    };
  }
  let fallbackName = candidate;
  try {
    const parsed = new URL(candidate);
    fallbackName = parsed.hostname + (parsed.pathname !== '/' ? parsed.pathname : '');
  } catch {
    fallbackName = candidate;
  }

  return {
    item: {
      id: generateId(),
      kind: 'link',
      name: (customLabel?.trim() || fallbackName).slice(0, 120),
      url: candidate.slice(0, 1000),
      createdAt: new Date().toISOString(),
    },
  };
}
