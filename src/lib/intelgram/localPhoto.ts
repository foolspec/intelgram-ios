/**
 * IntelGram Phase 1 — local avatar photos.
 *
 * A local photo is stored in the profile store as a `data:` URL (JPEG, at
 * most 640 px on the long side) so it survives in IndexedDB and never points
 * at a revocable `blob:` URL. Both entry points — a file the user picks, and
 * the blob URL of a peer's already-cached avatar (profile cloning) — go
 * through the same downscale, so a stored photo stays small.
 */

const MAX_AVATAR_SIZE = 640;

function loadImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Not an image'));
    };
    image.src = url;
  });
}

function canvasToDataUrl(canvas: HTMLCanvasElement): Promise<string> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if(!blob) {
        reject(new Error('Could not encode the photo'));
        return;
      }

      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(new Error('Could not read the photo'));
      reader.readAsDataURL(blob);
    }, 'image/jpeg', 0.85);
  });
}

/** Downscale an image blob to a JPEG `data:` URL for the local profile store. */
export async function blobToAvatarDataUrl(blob: Blob, maxSize = MAX_AVATAR_SIZE): Promise<string> {
  const image = await loadImage(blob);
  const scale = Math.min(1, maxSize / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d');
  if(!context) {
    throw new Error('Could not draw the photo');
  }

  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvasToDataUrl(canvas);
}

/** A file the user picked (photo editor) → a `data:` URL for the store. */
export function fileToAvatarDataUrl(file: File | Blob, maxSize = MAX_AVATAR_SIZE): Promise<string> {
  return blobToAvatarDataUrl(file, maxSize);
}

/** A peer's already-cached avatar `blob:` URL → a `data:` URL for the store. */
export async function blobUrlToAvatarDataUrl(url: string, maxSize = MAX_AVATAR_SIZE): Promise<string> {
  const response = await fetch(url);
  if(!response.ok) {
    throw new Error('Could not read the photo');
  }

  return blobToAvatarDataUrl(await response.blob(), maxSize);
}
