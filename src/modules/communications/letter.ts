import { appUrl } from "../../lib/app-url.ts";
import { brandName, brandTagline, letterheadMark } from "../../lib/brand.ts";

type Letter = { title: string; paragraphs: string[]; action?: { label: string; url: string }; note?: string };

function escapeHtml(text: string) {
  const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return text.replace(/[&<>"']/g, c => entities[c]);
}

export function studioLetter({ title, paragraphs, action, note }: Letter) {
  const origin = appUrl();
  if (action && new URL(action.url).origin !== origin) throw new Error("Studio letter links must point to the shop");
  const contact = new URL("/contact", origin).href;
  const htmlContent = `<!doctype html><html lang="en"><body style="margin:0;background:#f5f0e8;color:#292522;font:16px/1.6 Arial,sans-serif">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:20px 10px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background:#fff;text-align:left">
<tr><td style="background:#171410;border-bottom:3px solid #cba565;padding:18px 24px"><table role="presentation" cellspacing="0" cellpadding="0"><tr>
<td><img src="${escapeHtml(new URL(letterheadMark, origin).href)}" alt="" width="58" height="58" style="display:block"></td>
<td style="padding-left:14px;color:#fff;font:25px Georgia,serif">${brandName}<br><span style="font:12px Arial,sans-serif;color:#efcd96">${brandTagline}</span></td></tr></table></td></tr>
<tr><td style="padding:24px"><h1 style="margin:0 0 18px;font:30px/1.15 Georgia,serif">${escapeHtml(title)}</h1>
${paragraphs.map(p => `<p style="margin:0 0 14px">${escapeHtml(p).replace(/\r?\n/g, "<br>")}</p>`).join("")}
${action ? `<p style="margin:22px 0"><a style="display:inline-block;background:#292522;padding:10px 18px;color:#fff;text-decoration:underline" href="${escapeHtml(action.url)}">${escapeHtml(action.label)}</a></p>` : ""}
${note ? `<p style="font-size:14px;color:#534c44">${escapeHtml(note)}</p>` : ""}</td></tr>
<tr><td style="border-top:1px solid #d5c6ae;padding:14px 24px;color:#534c44;font-size:13px">${brandName} · Kenya &nbsp;|&nbsp; <a href="${escapeHtml(contact)}" style="color:#59472e">Contact the studio</a></td></tr>
</table></td></tr></table></body></html>`;
  const textContent = [`${brandName}\n${brandTagline}`, title, ...paragraphs, action && `${action.label}: ${action.url}`, note, `Contact the studio: ${contact}`].filter(Boolean).join("\n\n");
  return { htmlContent, textContent };
}
