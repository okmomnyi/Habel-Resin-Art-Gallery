const publicBase = (process.env.R2_PUBLIC_BASE_URL || "https://resin.kelvinmomanyi.tech").replace(/\/+$/, "");

export const siteMedia = {
  hero: `${publicBase}/site/pexels-floral-tray.jpg`,
  studio: `${publicBase}/site/pexels-resin-process.jpg`,
  custom: `${publicBase}/site/pexels-pressed-flower-art.jpg`,
};
