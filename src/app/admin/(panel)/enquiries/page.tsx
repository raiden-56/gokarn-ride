import Link from "next/link";
import { MessageSquare } from "lucide-react";
import { hasMinRole, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/admin/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { cn } from "@/lib/utils";
import { EnquiriesView, type EnquiryRow } from "@/features/admin/enquiries/enquiries-view";
import { ENQUIRY_STATUS, ENQUIRY_TYPE } from "@/features/admin/enquiries/meta";
import type { Enquiry, EnquiryStatus, EnquiryType } from "@/types/db";

export const metadata = { title: "Enquiries" };

export default async function EnquiriesPage({ searchParams }: PageProps<"/admin/enquiries">) {
  const user = await requireRole("staff", "/admin/enquiries");
  const sp = await searchParams;
  const status = typeof sp.status === "string" && sp.status in ENQUIRY_STATUS ? (sp.status as EnquiryStatus) : null;
  const type = typeof sp.type === "string" && sp.type in ENQUIRY_TYPE ? (sp.type as EnquiryType) : null;
  const open = !status && sp.status !== "all"; // default view: everything not closed

  const supabase = await createClient();
  let q = supabase.from("enquiries").select("*").order("created_at", { ascending: false }).limit(200);
  if (status) q = q.eq("status", status);
  else if (open) q = q.in("status", ["new", "in_progress"]);
  if (type) q = q.eq("type", type);
  const [{ data }, settings, counts] = await Promise.all([
    q,
    supabase.from("business_settings").select("business_name").eq("id", 1).single(),
    supabase.from("enquiries").select("status"),
  ]);
  const rows = (data ?? []) as Enquiry[];

  const bookingIds = [...new Set(rows.map((r) => r.booking_id).filter(Boolean))] as string[];
  const handlerIds = [...new Set(rows.map((r) => r.handled_by).filter(Boolean))] as string[];
  const [bookings, handlers] = await Promise.all([
    bookingIds.length ? supabase.from("bookings").select("id,reference").in("id", bookingIds) : Promise.resolve({ data: [] }),
    handlerIds.length ? supabase.from("profiles").select("id,full_name,email").in("id", handlerIds) : Promise.resolve({ data: [] }),
  ]);
  const refMap = new Map(((bookings.data ?? []) as { id: string; reference: string }[]).map((b) => [b.id, b.reference]));
  const nameMap = new Map(((handlers.data ?? []) as { id: string; full_name: string; email: string | null }[]).map((p) => [p.id, p.full_name || p.email || "Staff"]));
  const enquiries: EnquiryRow[] = rows.map((r) => ({
    ...r,
    booking_reference: r.booking_id ? (refMap.get(r.booking_id) ?? null) : null,
    handled_by_name: r.handled_by ? (nameMap.get(r.handled_by) ?? null) : null,
  }));

  const countBy: Record<string, number> = {};
  for (const r of (counts.data ?? []) as { status: string }[]) countBy[r.status] = (countBy[r.status] ?? 0) + 1;

  const statusKey = status ?? (open ? "" : "all");
  const href = (p: { status?: string; type?: string }) => {
    const params = new URLSearchParams();
    const s = p.status ?? statusKey;
    const t = p.type ?? type ?? "";
    if (s) params.set("status", s);
    if (t) params.set("type", t);
    const str = params.toString();
    return `/admin/enquiries${str ? `?${str}` : ""}`;
  };
  const chip = (active: boolean) =>
    cn("rounded-full border px-3 py-1 text-xs whitespace-nowrap transition-colors", active ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted");

  return (
    <>
      <PageHeader title="Enquiries" description="Questions from the website contact form. Reply on WhatsApp and keep notes here." />
      <div className="mb-4 space-y-2">
        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 lg:mx-0 lg:px-0">
          <Link href={href({ status: "" })} className={chip(statusKey === "")}>
            Open ({(countBy.new ?? 0) + (countBy.in_progress ?? 0)})
          </Link>
          {(Object.keys(ENQUIRY_STATUS) as EnquiryStatus[]).map((s) => (
            <Link key={s} href={href({ status: s })} className={chip(statusKey === s)}>
              {ENQUIRY_STATUS[s].label} ({countBy[s] ?? 0})
            </Link>
          ))}
          <Link href={href({ status: "all" })} className={chip(statusKey === "all")}>
            All
          </Link>
        </div>
        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 lg:mx-0 lg:px-0">
          <Link href={href({ type: "" })} className={chip(!type)}>
            All types
          </Link>
          {(Object.keys(ENQUIRY_TYPE) as EnquiryType[]).map((t) => (
            <Link key={t} href={href({ type: t })} className={chip(type === t)}>
              {ENQUIRY_TYPE[t]}
            </Link>
          ))}
        </div>
      </div>
      {enquiries.length === 0 ? (
        <EmptyState icon={MessageSquare} title="No enquiries here" description="New questions from the website will appear in this list." />
      ) : (
        <EnquiriesView enquiries={enquiries} canEdit={hasMinRole(user, "admin")} businessName={settings.data?.business_name ?? "Gokarna Ride"} />
      )}
    </>
  );
}
