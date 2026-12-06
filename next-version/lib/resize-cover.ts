/**
 * An uploaded cover image, made ready to send: at most MAX_HEIGHT pixels tall,
 * re-encoded as a JPEG. Browser-only.
 *
 * Doing it here keeps Flask free of an imaging library, and re-encoding through
 * a canvas has two side benefits: PNG and WebP arrive at Flask as the JPEG it
 * checks for, and the photo's EXIF (a phone's GPS position among it) is left
 * behind.
 */

export const ACCEPTED_COVER_TYPES = "image/jpeg,image/png,image/webp";

/** A large cover on the detail panel is ~15rem wide; 900 px tall is ample. */
const MAX_HEIGHT = 900;
const QUALITY = 0.85;

/** A message fit to show the user. */
export class CoverImageError extends Error {}

export async function resizeCover(file: File): Promise<Blob> {
  if (!ACCEPTED_COVER_TYPES.split(",").includes(file.type)) {
    throw new CoverImageError("Choose a JPEG, PNG or WebP image.");
  }

  let bitmap: ImageBitmap;
  try {
    // from-image: a phone photo taken sideways comes out upright.
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new CoverImageError("That image could not be read.");
  }

  try {
    const scale = Math.min(1, MAX_HEIGHT / bitmap.height);
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new CoverImageError("That image could not be read.");
    // JPEG has no transparency; a transparent PNG would otherwise turn black.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", QUALITY),
    );
    if (!blob) throw new CoverImageError("That image could not be read.");
    return blob;
  } finally {
    bitmap.close();
  }
}
