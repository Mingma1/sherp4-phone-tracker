/**
 * Cloudinary delivery helpers.
 *
 * Uploads store the original `secure_url`. The grid only needs a small
 * thumbnail, so requests are rewritten to ask Cloudinary for an auto format,
 * auto quality, width-limited derivative. Non-Cloudinary URLs pass through.
 */

export function cloudinaryImage(url: string | undefined, width: number): string | undefined {
  if (!url) return undefined;
  if (!url.includes('res.cloudinary.com') || !url.includes('/upload/')) return url;

  const match = url.match(/\/upload\/(.*)$/);
  if (!match) return url;

  const rest = match[1];
  const segments = rest.split('/');
  const first = segments[0] ?? '';
  const hasTransform = first.length > 0 && !/^v\d+$/.test(first);

  const transform = `f_auto,q_auto,c_fill,w_${width}`;
  if (hasTransform) {
    return url.replace(
      /\/upload\/.*$/,
      `/upload/${first},${transform}/${segments.slice(1).join('/')}`,
    );
  }
  return url.replace(/\/upload\/.*$/, `/upload/${transform}/${rest}`);
}
