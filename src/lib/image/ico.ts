/** Standard favicon sizes bundled into a .ico file. */
export const ICO_SIZES = [16, 32, 48, 64, 128, 256] as const;

/**
 * Builds a .ico file from PNG images (PNG-in-ICO, supported by every browser and
 * Windows Vista+). Each entry must be a square PNG of at most 256 px.
 */
export function encodeIco(images: { size: number; png: Uint8Array }[]): Uint8Array {
  const headerSize = 6;
  const entrySize = 16;
  let offset = headerSize + entrySize * images.length;
  const total = offset + images.reduce((sum, image) => sum + image.png.length, 0);
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);

  view.setUint16(0, 0, true); // reserved
  view.setUint16(2, 1, true); // type: icon
  view.setUint16(4, images.length, true);

  images.forEach((image, index) => {
    const entry = headerSize + index * entrySize;
    const dimension = image.size >= 256 ? 0 : image.size; // 0 means 256
    view.setUint8(entry, dimension);
    view.setUint8(entry + 1, dimension);
    view.setUint8(entry + 2, 0); // palette colors
    view.setUint8(entry + 3, 0); // reserved
    view.setUint16(entry + 4, 1, true); // color planes
    view.setUint16(entry + 6, 32, true); // bits per pixel
    view.setUint32(entry + 8, image.png.length, true);
    view.setUint32(entry + 12, offset, true);
    out.set(image.png, offset);
    offset += image.png.length;
  });

  return out;
}
