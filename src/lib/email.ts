import "server-only";
import { serverEnv } from "@/lib/env.server";

/** Sends an email via Resend when configured; otherwise a logged no-op. */
export async function sendEmail(to: string | string[], subject: string, html: string): Promise<boolean> {
  const env = serverEnv();
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env.EMAIL_FROM, to, subject, html }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) console.error("[email] failed", res.status, await res.text().catch(() => ""));
    return res.ok;
  } catch (e) {
    console.error("[email] error", e);
    return false;
  }
}

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
