import "server-only";
import { serverEnv } from "@/lib/env.server";

/** True when the optional WhatsApp Business Cloud API is configured. */
export function cloudApiEnabled(): boolean {
  const env = serverEnv();
  return Boolean(env.WHATSAPP_CLOUD_API_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID);
}

/**
 * Sends a plain-text message through the WhatsApp Business Cloud API.
 * Note: Meta only allows free-form text inside the 24-hour customer service
 * window; outside it, approved template messages are required.
 * Returns sent=true ONLY when the API accepted the message.
 */
export async function sendWhatsAppText(toDigits: string, body: string): Promise<{ sent: boolean; id?: string; error?: string }> {
  const env = serverEnv();
  if (!env.WHATSAPP_CLOUD_API_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID) return { sent: false, error: "Cloud API not configured" };
  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.WHATSAPP_CLOUD_API_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", to: toDigits, type: "text", text: { body, preview_url: true } }),
      signal: AbortSignal.timeout(10_000),
    });
    const json = (await res.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message: string } };
    if (!res.ok) return { sent: false, error: json.error?.message ?? `HTTP ${res.status}` };
    return { sent: true, id: json.messages?.[0]?.id };
  } catch (e) {
    return { sent: false, error: e instanceof Error ? e.message : "Network error" };
  }
}
