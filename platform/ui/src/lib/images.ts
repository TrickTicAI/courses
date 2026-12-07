// Uploaded pictures (/api/<module>/media/<id>) are served in a few widths: `?w=` picks the
// smallest one at least that wide, as WebP. Pages list them in srcset and let the browser
// choose the one that fits the shown size (sizes) and the screen's density.

/** The widths an uploaded picture is resized to, in CSS pixels times density. */
export const imageWidths = [320, 640, 960, 1280, 1920] as const;

/** The stored width that serves a request for `wanted` pixels. */
export function imageWidthFor(wanted: number) {
  return imageWidths.find((w) => w >= wanted) ?? imageWidths[imageWidths.length - 1]!;
}

const uploaded = /^\/api\/[a-z-]+\/media\/[0-9a-f-]{36}$/;

/** True for an address of an uploaded picture that accepts `?w=`. */
export const isUploadedImage = (src: string) => uploaded.test(src);

/** srcset for an uploaded picture, or undefined for any other address. */
export function uploadedSrcSet(src: string) {
  if (!isUploadedImage(src)) return undefined;
  return imageWidths.map((w) => `${src}?w=${w} ${w}w`).join(', ');
}

/** The default address of an uploaded picture shown with srcset: a middle width. */
export function uploadedSrc(src: string) {
  return isUploadedImage(src) ? `${src}?w=960` : src;
}
