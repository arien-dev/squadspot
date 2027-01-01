import { UserFacingError } from './errors';
import { supabase } from './supabase';

export const AVATAR_BUCKET = 'avatars';
export const AVATAR_EDGE_PX = 256;
export const AVATAR_MAX_INPUT_BYTES = 25 * 1024 * 1024;

function isSupportedImage(file: File): boolean {
  if (file.type === 'image/jpeg' || file.type === 'image/png' || file.type === 'image/webp') {
    return true;
  }
  if (file.type === 'image/heic' || file.type === 'image/heif') return true;
  if (file.type.startsWith('image/')) return true;
  return /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name);
}

/** Public Storage URL for an avatar path stored in profiles.avatar_path. */
export function avatarPublicUrl(path: string | null | undefined): string | null {
  const trimmed = path?.trim();
  if (!trimmed) return null;
  const { data } = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(trimmed);
  return data.publicUrl || null;
}

/**
 * Decodes the picked photo, crops it to a centered square and encodes it as a
 * small JPEG (256 px) so uploads stay tiny even when a camera photo is 10 MB.
 * Works with the iPadOS photo picker (Photo Library, Take Photo, Choose File).
 */
export async function prepareAvatarImage(file: File): Promise<Blob> {
  if (!isSupportedImage(file)) {
    throw new UserFacingError('Bitte wähle eine Bilddatei aus.');
  }
  if (file.size > AVATAR_MAX_INPUT_BYTES) {
    throw new UserFacingError('Das Bild ist zu groß. Bitte wähle ein Foto unter 25 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = 'async';
    image.src = objectUrl;
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('decode failed'));
    });
    if (typeof image.decode === 'function') {
      try {
        await image.decode();
      } catch {
        // onload already provided a usable image.
      }
    }
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    if (width < 1 || height < 1) throw new Error('empty image');

    const side = Math.min(width, height);
    const canvas = document.createElement('canvas');
    canvas.width = AVATAR_EDGE_PX;
    canvas.height = AVATAR_EDGE_PX;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('canvas unavailable');
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    // JPEG has no alpha channel: transparent PNGs get the app background.
    context.fillStyle = '#f7f7f5';
    context.fillRect(0, 0, AVATAR_EDGE_PX, AVATAR_EDGE_PX);
    const sourceX = Math.max(0, Math.round((width - side) / 2));
    const sourceY = Math.max(0, Math.round((height - side) / 2));
    context.drawImage(
      image,
      sourceX,
      sourceY,
      side,
      side,
      0,
      0,
      AVATAR_EDGE_PX,
      AVATAR_EDGE_PX,
    );

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.86),
    );
    if (!blob) throw new Error('encode failed');
    return blob;
  } catch (cause) {
    if (cause instanceof UserFacingError) throw cause;
    throw new UserFacingError(
      'Das Bild konnte nicht gelesen werden. Bitte wähle ein Foto (JPG, PNG oder WebP).',
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function newAvatarPath(uid: string): string {
  const randomId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  return `${uid}/${randomId}.jpg`;
}

function mapStorageError(error: unknown): unknown {
  const raw = error as { message?: string; error?: string } | null;
  const text = `${raw?.message ?? ''} ${raw?.error ?? ''}`.toLowerCase();
  if (text.includes('bucket') && text.includes('not found')) {
    return new UserFacingError(
      'Der Bilderspeicher ist noch nicht eingerichtet. Bitte führe die SQL-Einrichtung in Supabase erneut aus.',
    );
  }
  if (text.includes('payload too large') || text.includes('maximum allowed size')) {
    return new UserFacingError('Das Bild ist zu groß.');
  }
  if (text.includes('mime type') || text.includes('invalid mime')) {
    return new UserFacingError('Dieses Bildformat wird nicht unterstützt.');
  }
  if (text.includes('row-level security') || text.includes('unauthorized')) {
    return new UserFacingError(
      'Keine Berechtigung für das Hochladen des Profilbilds. Bitte melde dich erneut an.',
    );
  }
  return error;
}

/**
 * Uploads a prepared JPEG into the own Storage folder and stores its path in
 * the own profile row. The previous object is removed (best effort) afterwards.
 */
export async function uploadPreparedAvatar(
  uid: string,
  previousPath: string | null,
  blob: Blob,
): Promise<string> {
  const path = newAvatarPath(uid);
  const { error: uploadError } = await supabase.storage.from(AVATAR_BUCKET).upload(path, blob, {
    contentType: 'image/jpeg',
    cacheControl: '3600',
    upsert: false,
  });
  if (uploadError) throw mapStorageError(uploadError);

  const { error: updateError } = await supabase
    .from('profiles')
    .update({ avatar_path: path })
    .eq('id', uid);
  if (updateError) {
    try {
      await supabase.storage.from(AVATAR_BUCKET).remove([path]);
    } catch {
      // Best effort cleanup of the orphaned upload.
    }
    throw updateError;
  }

  if (previousPath && previousPath !== path) {
    await deleteAvatarObject(previousPath);
  }
  return path;
}

/** Clears profiles.avatar_path and removes the old Storage object (best effort). */
export async function removeOwnAvatar(uid: string, previousPath: string | null): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({ avatar_path: null })
    .eq('id', uid);
  if (error) throw error;
  await deleteAvatarObject(previousPath);
}

export async function deleteAvatarObject(path: string | null | undefined): Promise<void> {
  if (!path) return;
  try {
    await supabase.storage.from(AVATAR_BUCKET).remove([path]);
  } catch {
    // Removing the object is best effort; the profile row is the source of truth.
  }
}
