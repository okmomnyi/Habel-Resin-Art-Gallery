export const MAX_PHOTOS = 3;
export const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];
export const PHOTO_HINT = "Optional: up to 3 JPG, PNG, WebP or AVIF images, 4 MB combined. Only you and the studio can view them.";
export type PhotoKind = "commission" | "return";
