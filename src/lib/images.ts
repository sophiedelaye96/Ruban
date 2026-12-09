import { useQuery } from '@tanstack/react-query';
import { supabase, IMAGE_BUCKET } from './supabase';

const MAX_SIDE = 1400;

/** Redimensionne et compresse la photo dans le navigateur avant l'envoi (rapide sur mobile). */
export async function compressImage(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('Ce fichier n\'est pas une image.');
  if (file.type === 'image/gif') {
    if (file.size > 5 * 1024 * 1024) throw new Error('Photo trop lourde (5 Mo maximum).');
    return file;
  }
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const w = Math.round(bitmap.width * scale);
    const h = Math.round(bitmap.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close?.();
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.84));
    if (!blob) throw new Error('encode');
    return blob;
  } catch {
    if (['image/jpeg', 'image/png', 'image/webp'].includes(file.type) && file.size <= 5 * 1024 * 1024) return file;
    throw new Error('Impossible de lire cette photo. Essayez une image JPEG ou PNG.');
  }
}

export async function uploadGiftImage(roomId: string, userId: string, file: File): Promise<string> {
  const blob = await compressImage(file);
  const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : blob.type === 'image/gif' ? 'gif' : 'jpg';
  const path = `${roomId}/${userId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(IMAGE_BUCKET).upload(path, blob, { contentType: blob.type || 'image/jpeg', cacheControl: '31536000' });
  if (error) throw error;
  return path;
}

export async function removeGiftImage(path: string | null | undefined) {
  if (path) await supabase.storage.from(IMAGE_BUCKET).remove([path]);
}

/** Liens temporaires (1 h) vers les photos : le stockage est privé, réservé aux membres du salon. */
export function useImageUrls(paths: (string | null | undefined)[]) {
  const list = [...new Set(paths.filter((p): p is string => !!p))].sort();
  return useQuery({
    queryKey: ['images', list],
    enabled: list.length > 0,
    staleTime: 50 * 60_000,
    gcTime: 55 * 60_000,
    placeholderData: (prev) => prev,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(IMAGE_BUCKET).createSignedUrls(list, 3600);
      if (error) throw error;
      const map: Record<string, string> = {};
      for (const d of data ?? []) if (d.path && d.signedUrl) map[d.path] = d.signedUrl;
      return map;
    },
  });
}
