export type CookieChoice = "allow" | "reject";
type Theme = "light" | "dark";

const choiceName = "gallery-cookie-choice";
const themeName = "gallery-theme";
const choicePattern = new RegExp(`(?:^|;\\s*)${choiceName}=(allow|reject)(?:;|$)`);
const themePattern = new RegExp(`(?:^|;\\s*)${themeName}=(light|dark)(?:;|$)`);
const year = 365 * 24 * 60 * 60;

export function readCookieChoice(cookies: string): CookieChoice | null {
  const value = choicePattern.exec(cookies)?.[1];
  return value === "allow" || value === "reject" ? value : null;
}

// Runs before the first visible content. A legacy theme cookie alone is not consent.
export const themeBootstrap = `(()=>{const c=document.cookie;if(${choicePattern}.exec(c)?.[1]!=="allow")return;const t=${themePattern}.exec(c);if(t)document.documentElement.dataset.theme=t[1]})()`;

function writeCookie(name: string, value: string, age: number) {
  document.cookie = `${name}=${value}; Path=/; Max-Age=${age}; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
}

export function rememberTheme(theme: Theme) {
  if (readCookieChoice(document.cookie) === "allow") writeCookie(themeName, theme, year);
}

export function saveCookieChoice(choice: CookieChoice) {
  if (choice === "reject") writeCookie(themeName, "", 0);
  writeCookie(choiceName, choice, year);
  if (readCookieChoice(document.cookie) !== choice) throw new Error("Your browser couldn’t save your cookie choice. Check its cookie settings and try again.");
  const theme = document.documentElement.dataset.theme;
  if (choice === "allow" && (theme === "light" || theme === "dark")) rememberTheme(theme);
  window.dispatchEvent(new Event("gallery-cookie-choice"));
}
