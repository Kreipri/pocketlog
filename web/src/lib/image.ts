export type PhotoFrame = 'phone' | 'square';

/** Phone is a 3:4 portrait, the usual camera shape. Square is 1:1. */
export async function frameImage(file: Blob, frame: PhotoFrame, max = 1100, quality = 0.82): Promise<Blob> {
  const ratio = frame === 'square' ? 1 : 3 / 4;
  try {
    const bmp = await createImageBitmap(file);
    const src = bmp.width / Math.max(1, bmp.height);
    const sw = src > ratio ? bmp.height * ratio : bmp.width;
    const sh = src > ratio ? bmp.height : bmp.width / ratio;
    const sx = (bmp.width - sw) / 2;
    const sy = (bmp.height - sh) / 2;
    const k = Math.min(1, max / Math.max(sw, sh));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(sw * k));
    c.height = Math.max(1, Math.round(sh * k));
    const ctx = c.getContext('2d');
    if (!ctx) { bmp.close(); return file; }
    ctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, c.width, c.height);
    bmp.close();
    return await new Promise<Blob>((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('blob')), 'image/jpeg', quality));
  } catch {
    return shrinkImage(file, max, quality);
  }
}

/** Downscale a photo so it stays small on this phone and in an account row. */
export async function shrinkImage(file: Blob, max = 1100, quality = 0.82): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * k));
    c.height = Math.max(1, Math.round(bmp.height * k));
    const ctx = c.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    return await new Promise<Blob>((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('blob')), 'image/jpeg', quality));
  } catch {
    return file;
  }
}

export function nameFromFile(filename: string): string {
  const base = filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (base || 'sticker').slice(0, 24);
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error ?? new Error('read'));
    r.readAsDataURL(blob);
  });
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}
