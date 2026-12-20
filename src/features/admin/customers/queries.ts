import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Booking, Customer, RentalDocument, VerificationStatus } from "@/types/db";

export const PAGE_SIZE = 30;

export interface CustomerListRow extends Customer {
  rentals: number;
  spending: number;
  lastBookingAt: string | null;
}

/** PostgREST `or` filters break on commas/parentheses: keep the search term simple. */
function cleanTerm(q: string) {
  return q.replace(/[,()*%\\:"']/g, " ").trim().slice(0, 60);
}

const COUNTED: Booking["status"][] = ["confirmed", "handed_over", "active", "returned", "completed"];

export async function listCustomers(opts: { q?: string; status?: VerificationStatus | "blocked" | null; page?: number }) {
  const supabase = await createClient();
  const page = Math.max(1, opts.page ?? 1);
  let query = supabase
    .from("customers")
    .select("*", { count: "exact" })
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  const term = cleanTerm(opts.q ?? "");
  if (term) {
    const digits = term.replace(/\D/g, "");
    const parts = [`full_name.ilike.*${term}*`, `email.ilike.*${term}*`];
    if (digits.length >= 3) parts.push(`phone.ilike.*${digits}*`);
    query = query.or(parts.join(","));
  }
  if (opts.status === "blocked") query = query.eq("is_blocked", true);
  else if (opts.status) query = query.eq("verification_status", opts.status);

  const { data, count, error } = await query;
  if (error) throw new Error(error.message);
  const customers = (data ?? []) as Customer[];
  const ids = customers.map((c) => c.id);
  const bookings = ids.length
    ? ((await supabase.from("bookings").select("customer_id,status,amount_paid,pickup_at,created_at").in("customer_id", ids)).data ?? [])
    : [];
  const rows: CustomerListRow[] = customers.map((c) => {
    const mine = (bookings as Pick<Booking, "customer_id" | "status" | "amount_paid" | "pickup_at" | "created_at">[]).filter((b) => b.customer_id === c.id);
    return {
      ...c,
      rentals: mine.filter((b) => COUNTED.includes(b.status)).length,
      spending: mine.reduce((n, b) => n + Number(b.amount_paid ?? 0), 0),
      lastBookingAt: mine.reduce<string | null>((m, b) => (!m || b.created_at > m ? b.created_at : m), null),
    };
  });
  return { rows, total: count ?? 0, page };
}

export async function getCustomer(id: string, withDocuments: boolean) {
  const supabase = await createClient();
  const [customer, bookings, docs] = await Promise.all([
    supabase.from("customers").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("bookings")
      .select("id,reference,status,payment_status,pickup_at,return_at,total_amount,amount_paid,created_at,vehicles(name)")
      .eq("customer_id", id)
      .order("pickup_at", { ascending: false }),
    withDocuments
      ? supabase.from("rental_documents").select("*").eq("customer_id", id).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);
  if (!customer.data) return null;
  const c = customer.data as Customer & { verified_by: string | null };
  let verifiedByName: string | null = null;
  if (c.verified_by) {
    const p = await supabase.from("profiles").select("full_name,email").eq("id", c.verified_by).maybeSingle();
    verifiedByName = p.data?.full_name || p.data?.email || null;
  }
  type Row = Pick<Booking, "id" | "reference" | "status" | "payment_status" | "pickup_at" | "return_at" | "total_amount" | "amount_paid" | "created_at"> & {
    vehicles: { name: string } | null;
  };
  const rows = (bookings.data ?? []) as unknown as Row[];
  return {
    customer: c,
    verifiedByName,
    bookings: rows,
    documents: (docs.data ?? []) as RentalDocument[],
    rentals: rows.filter((b) => COUNTED.includes(b.status)).length,
    spending: rows.reduce((n, b) => n + Number(b.amount_paid ?? 0), 0),
  };
}
