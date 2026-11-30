import "server-only";

type Message = {
  to: string;
  replyTo?: string;
  subject: string;
  attachment?: { name: string; content: string }[];
  headers?: Record<string, string>;
} & ({ htmlContent: string } | { textContent: string });

export function postBrevoEmail(sender: { apiKey: string; email: string; name: string }, message: Message) {
  const { to, replyTo, ...content } = message;
  return fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": sender.apiKey, "content-type": "application/json" },
    body: JSON.stringify({ sender: { email: sender.email, name: sender.name }, to: [{ email: to }], replyTo: replyTo ? { email: replyTo } : undefined, ...content }),
    signal: AbortSignal.timeout(8_000),
  });
}
