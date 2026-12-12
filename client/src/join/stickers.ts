/** Sticker manifest. Files live in client/public/stickers (served from /stickers/). */
export interface StickerDef {
  id: string;
  label: string;
  /** Height / width of the SVG (from its viewBox). Used on screen and on export so both match. */
  aspect: number;
  /** Default width as a fraction of the photo width. */
  size: number;
}

export const STICKERS: StickerDef[] = [
  { id: 'santa-hat', label: 'Santa hat', aspect: 200 / 240, size: 0.62 },
  { id: 'santa-beard', label: 'Santa beard', aspect: 222 / 240, size: 0.56 },
  { id: 'elf-hat', label: 'Elf hat', aspect: 200 / 230, size: 0.58 },
  { id: 'elf-ears', label: 'Elf ears', aspect: 126 / 380, size: 0.9 },
  { id: 'antlers', label: 'Reindeer antlers', aspect: 214 / 340, size: 0.8 },
  { id: 'red-nose', label: 'Red nose', aspect: 1, size: 0.15 },
  { id: 'mustache-handlebar', label: 'Handlebar mustache', aspect: 90 / 240, size: 0.38 },
  { id: 'mustache-walrus', label: 'Walrus mustache', aspect: 104 / 224, size: 0.34 },
  { id: 'mustache-pencil', label: 'Pencil mustache', aspect: 70 / 240, size: 0.34 },
  { id: 'sunglasses', label: 'Sunglasses', aspect: 100 / 270, size: 0.56 },
  { id: 'scarf', label: 'Scarf', aspect: 200 / 300, size: 0.8 },
  { id: 'holly', label: 'Holly', aspect: 150 / 200, size: 0.3 },
  { id: 'snowflake', label: 'Snowflake', aspect: 1, size: 0.22 },
  { id: 'star', label: 'Star', aspect: 1, size: 0.26 },
  { id: 'candy-cane', label: 'Candy cane', aspect: 216 / 92, size: 0.16 },
  { id: 'gift-bow', label: 'Gift bow', aspect: 160 / 210, size: 0.32 },
];

export const stickerSrc = (id: string) => `/stickers/${id}.svg`;
export const stickerDef = (id: string) => STICKERS.find((s) => s.id === id)!;

/** A sticker placed on the photo. Coordinates are fractions of the photo width, so they are independent of screen size. */
export interface PlacedSticker {
  key: number;
  id: string;
  /** Center, 0..1 */
  x: number;
  y: number;
  /** Width as a fraction of photo width */
  size: number;
  /** Degrees, clockwise */
  rotation: number;
}

export const MIN_SIZE = 0.08;
export const MAX_SIZE = 1.3;
