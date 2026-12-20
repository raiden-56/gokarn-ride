"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertPermission, assertRole } from "@/lib/auth";
import { check, runAction, type ActionResult } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";
import { normalizePhone } from "@/lib/format";

const uuid = z.uuid();

function refresh(id: string) {
  revalidatePath("/admin/customers");
  revalidatePath(`/admin/customers/${id}`);
}

const profileSchema = z.object({
  full_name: z.string().trim().min(2, "Enter the customer's name").max(100),
  phone: z
    .string()
    .trim()
    .transform((v, ctx) => {
      const n = normalizePhone(v);
      if (!n) {
        ctx.addIssue({ code: "custom", message: "Enter a valid mobile number" });
        return z.NEVER;
      }
      return n;
    }),
  email: z.union([z.email("Enter a valid email"), z.literal("")]).transform((v) => v || null),
  city: z.string().trim().max(80).transform((v) => v || null),
});

export async function updateCustomer(id: string, raw: unknown): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const cid = uuid.parse(id);
    const data = profileSchema.parse(raw);
    const supabase = await createClient();
    const dupe = await supabase.from("customers").select("id").eq("phone", data.phone).neq("id", cid).maybeSingle();
    if (dupe.data) throw new Error("Another customer already uses this phone number.");
    check(await supabase.from("customers").update(data).eq("id", cid));
    refresh(cid);
    return null;
  }, "Customer details saved.");
}

export async function setVerification(id: string, status: "pending" | "verified" | "rejected"): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await assertRole("admin");
    const s = z.enum(["pending", "verified", "rejected"]).parse(status);
    const supabase = await createClient();
    const patch =
      s === "pending"
        ? { verification_status: s, verified_at: null, verified_by: null }
        : { verification_status: s, verified_at: new Date().toISOString(), verified_by: user.id };
    check(await supabase.from("customers").update(patch).eq("id", uuid.parse(id)));
    refresh(id);
    return null;
  }, status === "verified" ? "Customer marked as verified." : status === "rejected" ? "Verification rejected." : "Verification reset to pending.");
}

export async function setBlocked(id: string, blocked: boolean): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    check(await supabase.from("customers").update({ is_blocked: z.boolean().parse(blocked) }).eq("id", uuid.parse(id)));
    refresh(id);
    return null;
  }, blocked ? "Customer blocked from new bookings." : "Customer unblocked.");
}

export async function saveAdminNotes(id: string, notes: string): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    const supabase = await createClient();
    check(await supabase.from("customers").update({ admin_notes: z.string().trim().max(4000).parse(notes) }).eq("id", uuid.parse(id)));
    refresh(id);
    return null;
  }, "Notes saved.");
}

const docTypes = ["id_proof", "driving_licence", "rental_agreement", "other"] as const;

/** Records a file already uploaded with uploadPrivateFile into documents/<customerId>. */
export async function addCustomerDocument(
  customerId: string,
  path: string,
  fileName: string,
  docType: (typeof docTypes)[number],
): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await assertRole("admin");
    const cid = uuid.parse(customerId);
    const p = z.string().min(3).max(300).parse(path);
    if (!p.startsWith(`documents/${cid}/`)) throw new Error("Invalid document path.");
    const supabase = await createClient();
    check(
      await supabase.from("rental_documents").insert({
        customer_id: cid,
        doc_type: z.enum(docTypes).parse(docType),
        storage_path: p,
        file_name: z.string().max(200).parse(fileName),
        uploaded_by: user.id,
      }),
    );
    refresh(cid);
    return null;
  }, "Document saved.");
}

export async function setDocumentVerified(docId: string, verified: boolean): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await assertRole("admin");
    const supabase = await createClient();
    const row = check(
      await supabase
        .from("rental_documents")
        .update({ verified: z.boolean().parse(verified), verified_by: verified ? user.id : null })
        .eq("id", uuid.parse(docId))
        .select("customer_id")
        .single(),
    ) as { customer_id: string | null };
    if (row.customer_id) refresh(row.customer_id);
    return null;
  }, verified ? "Document marked as checked." : "Document check removed.");
}

export async function deleteCustomerDocument(docId: string): Promise<ActionResult<null>> {
  return runAction(async () => {
    await assertRole("admin");
    await assertPermission("customers.view_documents");
    const supabase = await createClient();
    const doc = check(await supabase.from("rental_documents").select("customer_id,storage_path").eq("id", uuid.parse(docId)).single()) as {
      customer_id: string | null;
      storage_path: string;
    };
    check(await supabase.from("rental_documents").delete().eq("id", docId));
    await supabase.storage.from("rental-private").remove([doc.storage_path]);
    if (doc.customer_id) refresh(doc.customer_id);
    return null;
  }, "Document deleted.");
}
