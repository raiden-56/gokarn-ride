import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { z } from "zod";
import { hasPermission, requireRole } from "@/lib/auth";
import { PageHeader, Panel, StatCard } from "@/components/admin/page-header";
import { BookingStatusBadge, PaymentStatusBadge } from "@/components/shared/booking-status-badge";
import { StatusBadge } from "@/components/shared/status-badge";
import { Money } from "@/components/shared/money";
import { buttonVariants } from "@/components/ui/button";
import { formatDate, formatPhone } from "@/lib/format";
import { whatsappLink } from "@/features/whatsapp/templates";
import { getCustomer } from "@/features/admin/customers/queries";
import { CustomerDocuments, CustomerEditButton, CustomerNotes, CustomerStatusPanel } from "@/features/admin/customers/customer-panels";

export default async function CustomerDetailPage({ params }: PageProps<"/admin/customers/[id]">) {
  const { id } = await params;
  const user = await requireRole("admin", `/admin/customers/${id}`);
  if (!z.uuid().safeParse(id).success) notFound();
  const canSeeDocs = hasPermission(user, "customers.view_documents");
  const data = await getCustomer(id, canSeeDocs);
  if (!data) notFound();
  const { customer: c, bookings, documents, rentals, spending, verifiedByName } = data;
  const firstName = c.full_name.split(" ")[0];

  return (
    <>
      <Link href="/admin/customers" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Customers
      </Link>
      <PageHeader
        title={c.full_name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            Customer since {formatDate(c.created_at)}
            {c.is_blocked && <StatusBadge tone="danger">Blocked</StatusBadge>}
            {c.profile_id && <StatusBadge tone="info">Has an account</StatusBadge>}
          </span>
        }
        actions={<CustomerEditButton customer={c} />}
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Rentals" value={rentals} hint="Confirmed or completed" />
        <StatCard label="Total paid" value={<Money value={spending} />} hint="Verified payments" tone="brand" />
        <StatCard label="All requests" value={bookings.length} />
        <StatCard label="Last booking" value={bookings[0] ? formatDate(bookings[0].created_at) : "—"} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          <Panel title="Booking history">
            {bookings.length === 0 ? (
              <p className="text-sm text-muted-foreground">No bookings yet.</p>
            ) : (
              <ul className="divide-y rounded-lg border">
                {bookings.map((b) => (
                  <li key={b.id}>
                    <Link href={`/admin/bookings/${b.id}`} className="flex flex-col gap-2 p-3 hover:bg-muted/50 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="font-mono text-sm font-medium">{b.reference}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {b.vehicles?.name ?? "Vehicle"} · {formatDate(b.pickup_at)} – {formatDate(b.return_at)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                        <BookingStatusBadge status={b.status} />
                        <PaymentStatusBadge status={b.payment_status} />
                        <span className="text-sm tabular">
                          <Money value={b.amount_paid} /> / <Money value={b.total_amount} />
                        </span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          {canSeeDocs && <CustomerDocuments customerId={c.id} documents={documents} />}
        </div>

        <div className="space-y-6">
          <Panel title="Contact">
            <ul className="space-y-2.5 text-sm">
              <li className="flex items-center gap-2">
                <Phone className="size-4 text-muted-foreground" />
                <a href={`tel:+${c.phone}`} className="hover:text-primary">
                  {formatPhone(c.phone)}
                </a>
              </li>
              <li className="flex items-center gap-2">
                <Mail className="size-4 text-muted-foreground" />
                {c.email ? (
                  <a href={`mailto:${c.email}`} className="truncate hover:text-primary">
                    {c.email}
                  </a>
                ) : (
                  <span className="text-muted-foreground">No email</span>
                )}
              </li>
              <li className="flex items-center gap-2">
                <MapPin className="size-4 text-muted-foreground" />
                {c.city || <span className="text-muted-foreground">City not recorded</span>}
              </li>
            </ul>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <a href={`tel:+${c.phone}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                <Phone /> Call
              </a>
              <a
                href={whatsappLink(c.phone, `Hi ${firstName}, this is Gokarna Ride.`)}
                target="_blank"
                rel="noreferrer"
                className={buttonVariants({ size: "sm" })}
              >
                <MessageCircle /> WhatsApp
              </a>
            </div>
          </Panel>
          <CustomerStatusPanel customer={c} verifiedByName={verifiedByName} />
          <CustomerNotes customerId={c.id} notes={c.admin_notes} />
        </div>
      </div>
    </>
  );
}
