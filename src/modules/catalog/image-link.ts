/** Linked images are displayed by the browser; the shop never fetches a supplied URL. */
export function hostedProductImage(value: string) {
  const invalid = () => new Error("PRODUCT_IMAGE_LINK_INVALID");
  let url: URL;
  try { url = new URL(value); } catch { throw invalid(); }
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
    !/\.(jpe?g|png|webp|avif)$/i.test(url.pathname) || /%2f|%5c|%2e/i.test(url.pathname)) throw invalid();
  const base = process.env.R2_PUBLIC_BASE_URL;
  if (base) {
    const media = new URL(base);
    if (url.origin === media.origin) {
      const root = media.pathname.replace(/\/$/, "");
      if (![`${root}/site/`, `${root}/catalog/`].some(prefix => url.pathname.startsWith(prefix))) throw invalid();
      return url.href;
    }
  }
  const allowed = (process.env.PRODUCT_IMAGE_LINK_ORIGINS ?? "").split(",").map(host => host.trim()).filter(Boolean);
  if (!allowed.includes(url.origin)) throw invalid();
  return url.href;
}
