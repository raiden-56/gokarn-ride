"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertRole } from "@/lib/auth";
import { check, runAction, type ActionResult } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";

const uuid = z.uuid();

const updateSchema = z.object({
  status: z.enum(["new", "in_progress", "resolved", "closed"]),
  admin_notes: z.string().trim().max(4000),
});

export async function updateEnquiry(id: string, raw: unknown): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await assertRole("admin");
    const data = updateSchema.parse(raw);
    const supabase = await createClient();
    check(await supabase.from("enquiries").update({ ...data, handled_by: user.id }).eq("id", uuid.parse(id)));
    revalidatePath("/admin/enquiries");
    revalidatePath("/admin", "layout"); // sidebar badge count
    return null;
  }, "Enquiry updated.");
}

/**
 * Records that a WhatsApp chat was opened for an enquiry. This is NOT proof
 * that a message was sent. New enquiries move to "in progress".
 */
export async function logEnquiryWhatsApp(id: string, message: string): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await assertRole("staff");
    const supabase = await createClient();
    const enquiry = check(await supabase.from("enquiries").select("id,status,booking_id,name").eq("id", uuid.parse(id)).single()) as {
      status: string;
      booking_id: string | null;
      name: string;
    };
    // Best effort: RLS only lets staff log against bookings they can access.
    await supabase.from("communication_logs").insert({
      booking_id: enquiry.booking_id,
      channel: "whatsapp",
      action: "link_opened",
      template_key: "enquiry_reply",
      message: `[Enquiry from ${enquiry.name}] ${z.string().max(2000).parse(message)}`,
      created_by: user.id,
    });
    if (enquiry.status === "new" && user.profile.role !== "staff") {
      await supabase.from("enquiries").update({ status: "in_progress", handled_by: user.id }).eq("id", id);
      revalidatePath("/admin", "layout");
    }
    revalidatePath("/admin/enquiries");
    return null;
  });
}
