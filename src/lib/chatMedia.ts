import {
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { db, storage } from './firebase';
import type { ChatAttachment } from '../types/store';

const CHUNK_RAW_BYTES = 420 * 1024; // ~560 KB base64 (< 700 KB rule limit, < 1 MiB doc limit)
let storageUploadBlocked = false;

const resolvedChunkUrlCache = new Map<string, Promise<string>>();

export function detectMediaKind(file: Pick<File, 'type' | 'name'>): 'image' | 'video' {
  const mime = (file.type || '').toLowerCase();
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('image/')) return 'image';
  if (/\.(mp4|mov|webm|mkv|avi|m4v|3gp|ogv|wmv|flv|mpeg|mpg)$/i.test(file.name)) {
    return 'video';
  }
  return 'image';
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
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

async function tryUploadToFirebaseStorage(
  chatId: string,
  mediaId: string,
  file: File,
  kind: 'image' | 'video',
  mimeType: string,
  onProgress?: (pct: number) => void,
): Promise<ChatAttachment> {
  const safeName = sanitizeFileName(file.name);
  const storagePath = `chat_media/${chatId}/${mediaId}_${safeName}`;
  const storageRef = ref(storage, storagePath);

  return new Promise<ChatAttachment>((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, file, {
      contentType: mimeType,
    });

    // If Storage is unreachable/blocked by CORS, don't hang forever
    let settled = false;
    const stallTimer = setTimeout(() => {
      if (!settled && task.snapshot.bytesTransferred === 0) {
        settled = true;
        task.cancel();
        reject(new Error('STORAGE_TIMEOUT'));
      }
    }, 6000);

    task.on(
      'state_changed',
      (snap) => {
        if (snap.totalBytes > 0) {
          if (snap.bytesTransferred > 0) {
            clearTimeout(stallTimer);
          }
          const pct = Math.min(99, Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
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
          onProgress?.(100);
          resolve({
            id: mediaId,
            kind,
            name: (file.name || safeName).slice(0, 180),
            mimeType,
            size: file.size,
            storageType: 'url',
            url,
          });
        } catch (err) {
          reject(err);
        }
      },
    );
  });
}

async function uploadToFirestoreChunks(
  chatId: string,
  userId: string,
  mediaId: string,
  file: File,
  kind: 'image' | 'video',
  mimeType: string,
  onProgress?: (pct: number) => void,
): Promise<ChatAttachment> {
  const totalBytes = file.size;
  const chunkCount = Math.max(1, Math.ceil(totalBytes / CHUNK_RAW_BYTES));
  const safeName = (file.name || `media_${Date.now()}`).slice(0, 180);

  await setDoc(doc(db, 'chats', chatId, 'media', mediaId), {
    mediaId,
    chatId,
    userId,
    mimeType: mimeType.slice(0, 120),
    fileName: safeName,
    totalBytes,
    chunkCount,
    createdAt: serverTimestamp(),
  });

  const CONCURRENCY = 4;
  let completed = 0;

  for (let startIdx = 0; startIdx < chunkCount; startIdx += CONCURRENCY) {
    const batchPromises: Promise<void>[] = [];
    const endIdx = Math.min(chunkCount, startIdx + CONCURRENCY);

    for (let idx = startIdx; idx < endIdx; idx++) {
      const startByte = idx * CHUNK_RAW_BYTES;
      const endByte = Math.min(totalBytes, startByte + CHUNK_RAW_BYTES);
      const blobSlice = file.slice(startByte, endByte);

      const job = (async () => {
        const buf = await blobSlice.arrayBuffer();
        const base64 = arrayBufferToBase64(buf);
        const chunkDocId = `chunk_${String(idx).padStart(5, '0')}`;
        await setDoc(
          doc(db, 'chats', chatId, 'media', mediaId, 'chunks', chunkDocId),
          {
            index: idx,
            data: base64,
            userId,
          },
        );
        completed += 1;
        onProgress?.(Math.min(99, Math.round((completed / chunkCount) * 100)));
      })();
      batchPromises.push(job);
    }

    await Promise.all(batchPromises);
  }

  onProgress?.(100);
  return {
    id: mediaId,
    kind,
    name: safeName,
    mimeType,
    size: totalBytes,
    storageType: 'firestore_chunked',
    mediaId,
    chunkCount,
  };
}

export async function uploadChatMediaFile(
  chatId: string,
  userId: string,
  file: File,
  onProgress?: (pct: number) => void,
): Promise<ChatAttachment> {
  const kind = detectMediaKind(file);
  const mimeType =
    file.type || (kind === 'video' ? 'video/mp4' : 'image/jpeg');
  const mediaId = `med_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  if (!storageUploadBlocked) {
    try {
      return await tryUploadToFirebaseStorage(
        chatId,
        mediaId,
        file,
        kind,
        mimeType,
        onProgress,
      );
    } catch {
      storageUploadBlocked = true;
    }
  }

  return uploadToFirestoreChunks(
    chatId,
    userId,
    mediaId,
    file,
    kind,
    mimeType,
    onProgress,
  );
}

export function resolveChunkedMediaUrl(
  chatId: string,
  mediaId: string,
  mimeType: string,
): Promise<string> {
  const cacheKey = `${chatId}__${mediaId}`;
  const existing = resolvedChunkUrlCache.get(cacheKey);
  if (existing) return existing;

  const promise = (async () => {
    const chunksSnap = await getDocs(
      query(
        collection(db, 'chats', chatId, 'media', mediaId, 'chunks'),
        orderBy('index', 'asc'),
      ),
    );
    const parts = chunksSnap.docs.map((d) =>
      base64ToUint8Array(String(d.data().data || '')),
    );
    const blob = new Blob(parts, { type: mimeType || 'application/octet-stream' });
    return URL.createObjectURL(blob);
  })();

  resolvedChunkUrlCache.set(cacheKey, promise);
  return promise;
}
