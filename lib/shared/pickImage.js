/**
 * Choose the Spotify artist image whose size is closest to the target size.
 *
 * Spotify images come as arrays of {url, width, height}. The display sizes
 * are ~300px for the 100px circles at 2x and ~640px for the 400px main
 * image at 2x. We compare by the larger dimension (width or height).
 *
 * Missing images fall back to null (BUG-12: never render a broken img).
 *
 * @param {Array<{url: string, width?: number, height?: number}> | null | undefined} images
 * @param {number} targetSize
 * @returns {string | null}
 */
export function pickImage(images, targetSize) {
  if (!Array.isArray(images) || images.length === 0) return null;

  let best = null;
  let bestDiff = Infinity;

  for (const image of images) {
    const width = image.width || 0;
    const height = image.height || 0;
    const size = Math.max(width, height) || 0;
    if (size === 0) continue;

    const diff = Math.abs(size - targetSize);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = image;
    }
  }

  return best ? { url: best.url, width: best.width, height: best.height } : null;
}
