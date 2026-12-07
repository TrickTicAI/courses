import { imageWidths } from '../../../platform/ui/src/lib/images';
/** Storage key of an uploaded picture resized to one of the image widths. */
export const variantKey = (id: string, width: number) => `images/${id}-w${width}.webp`;
/** Storage keys of every resized copy of an asset, for removal with the asset. */
export const variantKeys = (id: string) => imageWidths.map((w) => variantKey(id, w));
