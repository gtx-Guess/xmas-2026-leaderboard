import { stickerDef, stickerSrc, type PlacedSticker } from './stickers';

export const PHOTO_SIZE = 480;

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load image`));
    img.src = src;
  });
}

function makeCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = PHOTO_SIZE;
  canvas.height = PHOTO_SIZE;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  return { canvas, ctx };
}

/** Center-crop any image/video frame to a PHOTO_SIZE square. `mirror` flips it like a selfie preview. */
export function cropSquare(source: CanvasImageSource, width: number, height: number, mirror: boolean): string {
  const { canvas, ctx } = makeCanvas();
  const side = Math.min(width, height);
  const sx = (width - side) / 2;
  const sy = (height - side) / 2;
  if (mirror) {
    ctx.translate(PHOTO_SIZE, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, sx, sy, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
  return canvas.toDataURL('image/jpeg', 0.92);
}

/** Load a picked file and center-crop it. Browsers apply EXIF orientation when drawing. */
export async function cropFile(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    return cropSquare(img, img.naturalWidth, img.naturalHeight, false);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Flatten photo + stickers to a JPEG data URL. Uses the same math as the on-screen stage
 * (center x/y, width = size * photo width, height from the sticker's aspect, rotate around center).
 */
export async function composePhoto(photo: string, stickers: PlacedSticker[]): Promise<string> {
  const [base, ...imgs] = await Promise.all([photo, ...stickers.map((s) => stickerSrc(s.id))].map(loadImage));
  const { canvas, ctx } = makeCanvas();
  ctx.drawImage(base, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
  stickers.forEach((s, i) => {
    const w = s.size * PHOTO_SIZE;
    const h = w * stickerDef(s.id).aspect;
    ctx.save();
    ctx.translate(s.x * PHOTO_SIZE, s.y * PHOTO_SIZE);
    ctx.rotate((s.rotation * Math.PI) / 180);
    ctx.drawImage(imgs[i], -w / 2, -h / 2, w, h);
    ctx.restore();
  });
  return canvas.toDataURL('image/jpeg', 0.8);
}
