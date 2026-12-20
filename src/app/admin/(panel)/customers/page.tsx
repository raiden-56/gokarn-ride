import Link from "next/link";
import { Ban, Search, Users } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/admin/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { VerificationBadge } from "@/components/shared/booking-status-badge";
import { StatusBadge } from "@/components/shared/status-badge";
import { Money } from "@/components/shared/money";
import { Input } from "@/components/ui/input";
import { Button, buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatPhone } from "@/lib/format";
import { cn } from "@/lib/utils";
import { listCustomers, PAGE_SIZE } from "@/features/admin/customers/queries";
import type { VerificationStatus } from "@/types/db";

export const metadata = { title: "Customers" };

const FILTERS: { value: string; label: string }[] = [
  { value: "", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "verified", label: "Verified" },
  { value: "rejected", label: "Rejected" },
  { value: "blocked", label: "Blocked" },
];

export default async function CustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  await requireRole("admin", "/admin/customers");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const status = typeof sp.status === "string" && FILTERS.some((f) => f.value === sp.status) ? sp.status : "";
  const page = Math.max(1, Number(sp.page) || 1);
  const { rows, total } = await listCustomers({ q, status: (status || null) as VerificationStatus | "blocked" | null, page });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const href = (p: Record<string, string | number>) => {
    const params = new URLSearchParams();
    const merged = { q, status, page: 1, ...p };
    for (const [k, v] of Object.entries(merged)) if (v && !(k === "page" && v === 1)) params.set(k, String(v));
    const s = params.toString();
    return `/admin/customers${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <PageHeader title="Customers" description={`${total} customer${total === 1 ? "" : "s"} — rental history, verification and documents.`} />

      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <form action="/admin/customers" className="flex w-full gap-2 md:max-w-md">
          {status && <input type="hidden" name="status" value={status} />}
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input name="q" defaultValue={q} placeholder="Search name, phone or email" className="h-9 pl-8" aria-label="Search customers" />
          </div>
          <Button type="submit" variant="outline" className="h-9">
            Search
          </Button>
        </form>
        <div className="flex flex-wrap gap-1">
          {FILTERS.map((f) => (
            <Link
              key={f.value}
              href={href({ status: f.value })}
              className={cn(
                "rounded-full border px-3 py-1 text-xs transition-colors",
                status === f.value ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted",
              )}
            >
              {f.label}
            </Link>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={Users} title={q || status ? "No customers match" : "No customers yet"} description="Customers are added automatically when they request a booking." />
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-xl border bg-card md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Customer</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead className="text-right">Rentals</TableHead>
                  <TableHead className="text-right">Total paid</TableHead>
                  <TableHead>Last booking</TableHead>
                  <TableHead>Verification</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((c) => (
                  <TableRow key={c.id} className="relative">
                    <TableCell>
                      <Link href={`/admin/customers/${c.id}`} className="font-medium after:absolute after:inset-0 hover:text-primary">
                        {c.full_name}
                      </Link>
                      <p className="text-xs text-muted-foreground">{[c.email, c.city].filter(Boolean).join(" · ") || "—"}</p>
                    </TableCell>
                    <TableCell className="tabular">{formatPhone(c.phone)}</TableCell>
                    <TableCell className="text-right tabular">{c.rentals}</TableCell>
                    <TableCell className="text-right">
                      <Money value={c.spending} />
                    </TableCell>
                    <TableCell>{c.lastBookingAt ? formatDate(c.lastBookingAt) : "—"}</TableCell>
                    <TableCell>
                      <span className="flex flex-wrap gap-1">
                        <VerificationBadge status={c.verification_status} />
                        {c.is_blocked && <StatusBadge tone="danger">Blocked</StatusBadge>}
                      </span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <ul className="space-y-2 md:hidden">
            {rows.map((c) => (
              <li key={c.id}>
                <Link href={`/admin/customers/${c.id}`} className="block rounded-xl border bg-card p-3 active:bg-muted">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-medium">
                        {c.is_blocked && <Ban className="mr-1 inline size-3.5 text-destructive" />}
                        {c.full_name}
                      </p>
                      <p className="text-xs text-muted-foreground">{formatPhone(c.phone)}</p>
                    </div>
                    <VerificationBadge status={c.verification_status} />
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {c.rentals} rental{c.rentals === 1 ? "" : "s"} · <Money value={c.spending} /> paid
                    {c.lastBookingAt && ` · last ${formatDate(c.lastBookingAt)}`}
                  </p>
                </Link>
              </li>
            ))}
          </ul>

          {pages > 1 && (
            <div className="mt-4 flex items-center justify-between text-sm">
              <span className="text-muted-foreground">
                Page {page} of {pages}
              </span>
              <div className="flex gap-2">
                {page > 1 && (
                  <Link href={href({ page: page - 1 })} className={buttonVariants({ variant: "outline", size: "sm" })}>
                    Previous
                  </Link>
                )}
                {page < pages && (
                  <Link href={href({ page: page + 1 })} className={buttonVariants({ variant: "outline", size: "sm" })}>
                    Next
                  </Link>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}
