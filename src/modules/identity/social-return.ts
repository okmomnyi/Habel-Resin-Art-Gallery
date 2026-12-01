export function socialReturnPath(value: string | string[] | undefined) {
  if (typeof value !== "string" || !/^\/(?:account(?:[/?#]|$)|checkout(?:[?#]|$)|cart(?:[?#]|$))/.test(value) || value.includes("\\")) return "/account";
  const url = new URL(value, "https://shop.invalid");
  return /^\/(?:account(?:\/|$)|checkout$|cart$)/.test(url.pathname) ? url.pathname + url.search + url.hash : "/account";
}
