/** Keep the activation token in the URL fragment so mail scanners cannot consume it with a GET. */
export function emailVerificationUrl(baseUrl: string, token: string): string {
  const url = new URL("/auth/verify-email", baseUrl);
  url.hash = new URLSearchParams({ token }).toString();
  return url.toString();
}
