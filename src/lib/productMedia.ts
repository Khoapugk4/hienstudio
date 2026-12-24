import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { db, storage } from './firebase';
import { detectMediaKind, formatFileSize } from './chatMedia';
import type { ProductMediaItem, ProductMediaStorageType } from '../types/store';

export { detectMediaKind, formatFileSize };

const CHUNK_RAW_BYTES = 420 * 1024; // ~560 KB base64 (< 700 KB rule limit, < 1 MiB Firestore doc limit)
let storageUploadBlocked = false;

const resolvedProductMediaCache = new Map<string, Promise<string>>();

export interface ParsedHienMediaRef {
  productId: string;
  mediaId: string;
  kind: 'image' | 'video';
  mimeType: string;
}

export interface EmbedVideoInfo {
  provider: 'youtube' | 'vimeo';
  embedUrl: string;
  thumbnailUrl?: string;
}

export function buildHienMediaUri(
  productId: string,
  mediaId: string,
  kind: 'image' | 'video',
  mimeType: string,
): string {
  const safeMime = encodeURIComponent(mimeType || (kind === 'video' ? 'video/mp4' : 'image/jpeg'));
  return `hien-media://${productId}/${mediaId}?kind=${kind}&mime=${safeMime}`;
}

export function parseHienMediaUri(src?: string): ParsedHienMediaRef | null {
  if (!src || !src.startsWith('hien-media://')) return null;
  try {
    const withoutScheme = src.slice('hien-media://'.length);
    const [pathPart, queryPart = ''] = withoutScheme.split('?');
    const [productId, mediaId] = pathPart.split('/');
    if (!productId || !mediaId) return null;
    const params = new URLSearchParams(queryPart);
    const kind = params.get('kind') === 'video' ? 'video' : 'image';
    const mimeType =
      params.get('mime') || (kind === 'video' ? 'video/mp4' : 'image/jpeg');
    return { productId, mediaId, kind, mimeType };
  } catch {
    return null;
  }
}

export function productMediaToUri(item: ProductMediaItem): string {
  if (item.storageType === 'firestore_chunked') {
    const mid = item.mediaId || item.id;
    return buildHienMediaUri(item.productId, mid, item.kind, item.mimeType);
  }
  return item.url || '';
}

export function getEmbedVideoInfo(rawUrl?: string): EmbedVideoInfo | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;

  try {
    const u = new URL(trimmed);
    const host = u.hostname.replace(/^www\./i, '').toLowerCase();

    // YouTube
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (u.pathname === '/watch') {
        const vid = u.searchParams.get('v');
        if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
          return {
            provider: 'youtube',
            embedUrl: `https://www.youtube.com/embed/${vid}?rel=0`,
            thumbnailUrl: `https://img.youtube.com/vi/${vid}/hqdefault.jpg`,
          };
        }
      }
      const shortMatch = u.pathname.match(/^\/(?:shorts|embed|live)\/([a-zA-Z0-9_-]{6,20})/);
      if (shortMatch) {
        const vid = shortMatch[1];
        return {
          provider: 'youtube',
          embedUrl: `https://www.youtube.com/embed/${vid}?rel=0`,
          thumbnailUrl: `https://img.youtube.com/vi/${vid}/hqdefault.jpg`,
        };
      }
    }
    if (host === 'youtu.be') {
      const vid = u.pathname.replace(/^\//, '').split('/')[0];
      if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
        return {
          provider: 'youtube',
          embedUrl: `https://www.youtube.com/embed/${vid}?rel=0`,
          thumbnailUrl: `https://img.youtube.com/vi/${vid}/hqdefault.jpg`,
        };
      }
    }

    // Vimeo
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      const vMatch = u.pathname.match(/(?:\/video)?\/(\d{6,14})/);
      if (vMatch) {
        return {
          provider: 'vimeo',
          embedUrl: `https://player.vimeo.com/video/${vMatch[1]}`,
        };
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function isDirectVideoUrl(src?: string): boolean {
  if (!src) return false;
  const hienRef = parseHienMediaUri(src);
  if (hienRef) return hienRef.kind === 'video';
  if (/^data:video\//i.test(src)) return true;
  const clean = src.split('#')[0].split('?')[0].toLowerCase();
  return /\.(mp4|mov|webm|mkv|avi|m4v|3gp|ogv|wmv|flv|mpeg|mpg)$/.test(clean);
}

export function isVideoMediaSource(src?: string): boolean {
  if (!src) return false;
  return isDirectVideoUrl(src) || Boolean(getEmbedVideoInfo(src));
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const blockSize = 8192;
  let binary = '';
  for (let i = 0; i < bytes.length; i += blockSize) {
    const slice = bytes.subarray(i, Math.min(i + blockSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function sanitizeFileName(name: string): string {
  const base = name.replace(/[^\w.\-]+/g, '_').slice(0, 120);
  return base || `media_${Date.now()}`;
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 120);
}

async function tryUploadToStorage(
  productId: string,
  mediaId: string,
  file: File,
  mimeType: string,
  onProgress?: (pct: number) => void,
): Promise<string> {
  const safeName = sanitizeFileName(file.name);
  const storagePath = `product_media/${productId}/${mediaId}_${safeName}`;
  const storageRef = ref(storage, storagePath);

  return new Promise<string>((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, file, { contentType: mimeType });
    let settled = false;
    const stallTimer = setTimeout(() => {
      if (!settled && task.snapshot.bytesTransferred === 0) {
        settled = true;
        task.cancel();
        reject(new Error('STORAGE_TIMEOUT'));
      }
    }, 5500);

    task.on(
      'state_changed',
      (snap) => {
        if (snap.totalBytes > 0) {
          if (snap.bytesTransferred > 0) {
            clearTimeout(stallTimer);
          }
          const pct = Math.min(98, Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
          onProgress?.(pct);
        }
      },
      (err) => {
        clearTimeout(stallTimer);
        if (!settled) {
          settled = true;
          reject(err);
        }
      },
      async () => {
        clearTimeout(stallTimer);
        if (settled) return;
        settled = true;
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          resolve(url);
        } catch (err) {
          reject(err);
        }
      },
    );
  });
}

async function uploadChunksToFirestore(
  productId: string,
  mediaId: string,
  userId: string,
  file: File,
  kind: 'image' | 'video',
  mimeType: string,
  sortOrder: number,
  onProgress?: (pct: number) => void,
): Promise<ProductMediaItem> {
  const totalBytes = file.size;
  const chunkCount = Math.max(1, Math.ceil(totalBytes / CHUNK_RAW_BYTES));
  const safeName = (file.name || `media_${Date.now()}`).slice(0, 220);
  const safeMime = mimeType.slice(0, 120);

  await setDoc(doc(db, 'products', productId, 'media', mediaId), {
    mediaId,
    productId,
    kind,
    name: safeName,
    mimeType: safeMime,
    size: totalBytes,
    storageType: 'firestore_chunked',
    chunkCount,
    sortOrder,
    userId,
    createdAt: serverTimestamp(),
  });

  const CONCURRENCY = 4;
  let completed = 0;

  for (let startIdx = 0; startIdx < chunkCount; startIdx += CONCURRENCY) {
    const batch: Promise<void>[] = [];
    const endIdx = Math.min(chunkCount, startIdx + CONCURRENCY);

    for (let idx = startIdx; idx < endIdx; idx++) {
      const startByte = idx * CHUNK_RAW_BYTES;
      const endByte = Math.min(totalBytes, startByte + CHUNK_RAW_BYTES);
      const slice = file.slice(startByte, endByte);

      const job = (async () => {
        const buf = await slice.arrayBuffer();
        const base64 = arrayBufferToBase64(buf);
        const chunkDocId = `chunk_${String(idx).padStart(5, '0')}`;
        await setDoc(doc(db, 'products', productId, 'media', mediaId, 'chunks', chunkDocId), {
          index: idx,
          data: base64,
          userId,
        });
        completed += 1;
        onProgress?.(Math.min(99, Math.round((completed / chunkCount) * 100)));
      })();
      batch.push(job);
    }

    await Promise.all(batch);
  }

  onProgress?.(100);
  return {
    id: mediaId,
    mediaId,
    productId,
    kind,
    name: safeName,
    mimeType: safeMime,
    size: totalBytes,
    storageType: 'firestore_chunked',
    chunkCount,
    sortOrder,
    createdAtIso: new Date().toISOString(),
  };
}

/**
 * Upload an image or video of ANY size and ANY duration into a product's media library.
 * Attempts Firebase Storage first, then automatically falls back to chunked Firestore subcollection.
 */
export async function uploadProductMediaFile(
  productId: string,
  userId: string,
  file: File,
  sortOrder: number,
  onProgress?: (pct: number) => void,
): Promise<ProductMediaItem> {
  const safePid = sanitizeId(productId);
  const kind = detectMediaKind(file);
  const mimeType =
    (file.type || (kind === 'video' ? 'video/mp4' : 'image/jpeg')).slice(0, 120);
  const mediaId = `pm_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const safeName = (file.name || `media_${Date.now()}`).slice(0, 220);

  if (!storageUploadBlocked) {
    try {
      const url = await tryUploadToStorage(safePid, mediaId, file, mimeType, onProgress);
      await setDoc(doc(db, 'products', safePid, 'media', mediaId), {
        mediaId,
        productId: safePid,
        kind,
        name: safeName,
        mimeType,
        size: file.size,
        storageType: 'url',
        url: url.slice(0, 2000),
        sortOrder,
        userId,
        createdAt: serverTimestamp(),
      });
      onProgress?.(100);
      return {
        id: mediaId,
        mediaId,
        productId: safePid,
        kind,
        name: safeName,
        mimeType,
        size: file.size,
        storageType: 'url',
        url,
        sortOrder,
        createdAtIso: new Date().toISOString(),
      };
    } catch {
      storageUploadBlocked = true;
    }
  }

  return uploadChunksToFirestore(
    safePid,
    mediaId,
    userId,
    file,
    kind,
    mimeType,
    sortOrder,
    onProgress,
  );
}

/**
 * Add an external image URL, direct video URL, or YouTube/Vimeo link to a product's media gallery.
 */
export async function addProductMediaUrl(
  productId: string,
  userId: string,
  rawUrl: string,
  sortOrder: number,
  options?: { kind?: 'image' | 'video'; name?: string; caption?: string },
): Promise<ProductMediaItem> {
  const safePid = sanitizeId(productId);
  const url = rawUrl.trim().slice(0, 2000);
  const embed = getEmbedVideoInfo(url);
  const detectedKind: 'image' | 'video' =
    options?.kind || (embed || isDirectVideoUrl(url) ? 'video' : 'image');
  const storageType: ProductMediaStorageType = embed ? 'embed' : 'url';
  const mediaId = `pm_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const inferredName =
    options?.name?.trim() ||
    (embed
      ? `Video ${embed.provider === 'youtube' ? 'YouTube' : 'Vimeo'}`
      : url.split('/').pop()?.split('?')[0]?.slice(0, 120) ||
        (detectedKind === 'video' ? 'Video sản phẩm' : 'Ảnh sản phẩm'));
  const safeName = inferredName.slice(0, 220);
  const mimeType = embed
    ? `video/${embed.provider}`
    : detectedKind === 'video'
      ? 'video/mp4'
      : 'image/jpeg';

  await setDoc(doc(db, 'products', safePid, 'media', mediaId), {
    mediaId,
    productId: safePid,
    kind: detectedKind,
    name: safeName,
    mimeType,
    size: 0,
    storageType,
    url,
    ...(options?.caption?.trim() ? { caption: options.caption.trim().slice(0, 300) } : {}),
    sortOrder,
    userId,
    createdAt: serverTimestamp(),
  });

  return {
    id: mediaId,
    mediaId,
    productId: safePid,
    kind: detectedKind,
    name: safeName,
    mimeType,
    size: 0,
    storageType,
    url,
    caption: options?.caption?.trim() || undefined,
    sortOrder,
    createdAtIso: new Date().toISOString(),
  };
}

export async function listProductMedia(productId: string): Promise<ProductMediaItem[]> {
  if (!productId) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'products', productId, 'media'), orderBy('sortOrder', 'asc')),
    );
    const items: ProductMediaItem[] = snap.docs.map((d) => {
      const data = d.data();
      const createdAtVal = data.createdAt;
      const createdAtIso =
        createdAtVal && typeof createdAtVal.toDate === 'function'
          ? createdAtVal.toDate().toISOString()
          : undefined;
      return {
        id: d.id,
        mediaId: String(data.mediaId || d.id),
        productId: String(data.productId || productId),
        kind: data.kind === 'video' ? 'video' : 'image',
        name: String(data.name || d.id),
        mimeType: String(data.mimeType || 'image/jpeg'),
        size: Number(data.size || 0),
        storageType:
          data.storageType === 'embed'
            ? 'embed'
            : data.storageType === 'firestore_chunked'
              ? 'firestore_chunked'
              : 'url',
        url: data.url ? String(data.url) : undefined,
        chunkCount: data.chunkCount ? Number(data.chunkCount) : undefined,
        caption: data.caption ? String(data.caption) : undefined,
        sortOrder: Number(data.sortOrder ?? 0),
        createdAtIso,
      };
    });
    return items.sort((a, b) => a.sortOrder - b.sortOrder);
  } catch {
    return [];
  }
}

export async function updateProductMediaItem(
  productId: string,
  mediaId: string,
  patch: { caption?: string; sortOrder?: number; name?: string },
): Promise<void> {
  const safePatch: Record<string, unknown> = {};
  if (patch.caption !== undefined) safePatch.caption = patch.caption.slice(0, 300);
  if (patch.sortOrder !== undefined) safePatch.sortOrder = patch.sortOrder;
  if (patch.name !== undefined) safePatch.name = patch.name.slice(0, 220);
  if (Object.keys(safePatch).length === 0) return;
  await updateDoc(doc(db, 'products', productId, 'media', mediaId), safePatch);
}

export async function deleteProductMediaItem(
  productId: string,
  mediaId: string,
): Promise<void> {
  try {
    const chunksSnap = await getDocs(
      collection(db, 'products', productId, 'media', mediaId, 'chunks'),
    );
    const delChunks = chunksSnap.docs.map((c) =>
      deleteDoc(doc(db, 'products', productId, 'media', mediaId, 'chunks', c.id)),
    );
    await Promise.all(delChunks);
  } catch {
    // Ignore if no chunks subcollection exists
  }
  await deleteDoc(doc(db, 'products', productId, 'media', mediaId));
  resolvedProductMediaCache.delete(`${productId}__${mediaId}`);
}

export function resolveProductMediaUrl(
  productId: string,
  mediaId: string,
  mimeType: string,
): Promise<string> {
  const key = `${productId}__${mediaId}`;
  const cached = resolvedProductMediaCache.get(key);
  if (cached) return cached;

  const promise = (async () => {
    const snap = await getDocs(
      query(
        collection(db, 'products', productId, 'media', mediaId, 'chunks'),
        orderBy('index', 'asc'),
      ),
    );
    if (snap.empty) {
      throw new Error('MEDIA_NOT_FOUND');
    }
    const parts = snap.docs.map((d) => base64ToUint8Array(String(d.data().data || '')));
    const blob = new Blob(parts, { type: mimeType || 'application/octet-stream' });
    return URL.createObjectURL(blob);
  })();

  resolvedProductMediaCache.set(key, promise);
  return promise;
}
