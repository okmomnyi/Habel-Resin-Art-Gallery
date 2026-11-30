export function appUrl(): string {
  const url = new URL(process.env.APP_URL || "http://localhost:3000");
  if (!["http:", "https:"].includes(url.protocol) || (process.env.NODE_ENV === "production" && url.protocol !== "https:")) {
    throw new Error("APP_URL must be an HTTP origin (HTTPS in production)");
  }
  return url.origin;
}
