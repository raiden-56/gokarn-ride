"use client";

import Link from "next/link";
import { useState } from "react";
import { Archive, ArchiveRestore, ChevronRight, MoreHorizontal, Pencil } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { SmartImage } from "@/components/shared/smart-image";
import { UnitStatusBadge } from "@/components/shared/booking-status-badge";
import { Money } from "@/components/shared/money";
import { CATEGORY_CHIP, CATEGORY_LABEL } from "@/features/admin/pricing/mappers";
import { cn } from "@/lib/utils";
import type { UnitStatus, Vehicle } from "@/types/db";
import type { ResolvedRate } from "@/features/pricing/engine";
import { archiveVehicle, setVehicleFlags } from "./actions";
import { ConfirmDialog, useRunner } from "./kit";

export interface VehicleListItem {
  vehicle: Vehicle;
  image: string | null;
  units: number;
  statusCounts: Partial<Record<UnitStatus, number>>;
  today: ResolvedRate;
}

const STATUS_ORDER: UnitStatus[] = ["available", "held", "reserved", "rented", "maintenance", "inactive"];

export function VehicleList({ items, canEdit }: { items: VehicleListItem[]; canEdit: boolean }) {
  const { pending, run } = useRunner();
  const [confirm, setConfirm] = useState<Vehicle | null>(null);

  return (
    <>
      <ul className="grid gap-3">
        {items.map(({ vehicle: v, image, units, statusCounts, today }) => (
          <li key={v.id} className="group rounded-xl border bg-card p-3 transition-colors hover:border-primary/30 sm:p-4">
            <div className="flex gap-3 sm:gap-4">
              <Link href={`/admin/fleet/${v.id}`} className="relative block aspect-[4/3] w-24 shrink-0 overflow-hidden rounded-lg bg-muted sm:w-36">
                <SmartImage src={image} alt={v.name} label={v.name} fill sizes="144px" />
              </Link>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link href={`/admin/fleet/${v.id}`} className="block truncate font-display text-lg font-semibold hover:text-primary">
                      {v.name}
                    </Link>
                    <p className="truncate text-xs text-muted-foreground">
                      {v.brand} · {v.vehicle_type === "scooter" ? "Scooter" : "Motorcycle"} · {v.transmission}
                      {v.engine_cc ? ` · ${v.engine_cc} cc` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-display text-lg font-semibold leading-none">
                      <Money value={today.rate} />
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      today ·{" "}
                      <span className={cn("rounded px-1 py-px", CATEGORY_CHIP[today.category] ?? CATEGORY_CHIP.custom)}>
                        {CATEGORY_LABEL[today.category] ?? today.category}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-xs font-medium text-foreground/80">{units} {units === 1 ? "unit" : "units"}</span>
                  {units === 0 && <span className="text-xs text-coral">Add a unit so this vehicle can be booked</span>}
                  {STATUS_ORDER.filter((s) => statusCounts[s]).map((s) => (
                    <span key={s} className="inline-flex items-center gap-1">
                      <UnitStatusBadge status={s} />
                      <span className="text-xs tabular text-muted-foreground">×{statusCounts[s]}</span>
                    </span>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t pt-2">
                  {v.archived_at ? (
                    <span className="text-xs text-muted-foreground">Archived — hidden from the website</span>
                  ) : (
                    <>
                      <label className="flex items-center gap-2 text-xs">
                        <Switch
                          size="sm"
                          checked={v.is_published}
                          disabled={!canEdit || pending}
                          onCheckedChange={(c) =>
                            run(() => setVehicleFlags(v.id, { is_published: c }), { success: c ? "Published on the website." : "Hidden from the website." })
                          }
                        />
                        Published
                      </label>
                      <label className="flex items-center gap-2 text-xs">
                        <Switch
                          size="sm"
                          checked={v.is_featured}
                          disabled={!canEdit || pending}
                          onCheckedChange={(c) => run(() => setVehicleFlags(v.id, { is_featured: c }), { success: c ? "Featured on the home page." : "Removed from featured." })}
                        />
                        Featured
                      </label>
                    </>
                  )}
                  <span className="text-xs text-muted-foreground">
                    Base <Money value={v.base_daily_rate} />/day · Deposit <Money value={v.security_deposit} />
                  </span>
                  <div className="ml-auto flex items-center gap-1">
                    <Link href={`/admin/fleet/${v.id}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
                      {canEdit ? "Manage" : "View"} <ChevronRight />
                    </Link>
                    {canEdit && (
                      <DropdownMenu>
                        <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="More actions" />}>
                          <MoreHorizontal />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem render={<Link href={`/admin/fleet/${v.id}`} />}>
                            <Pencil /> Edit details
                          </DropdownMenuItem>
                          {v.archived_at ? (
                            <DropdownMenuItem onClick={() => run(() => archiveVehicle(v.id, false))}>
                              <ArchiveRestore /> Restore
                            </DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem variant="destructive" onClick={() => setConfirm(v)}>
                              <Archive /> Archive
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`Archive ${confirm?.name ?? "vehicle"}?`}
        description="It will be hidden from the website and can no longer be booked. Booking history is kept, and you can restore it later."
        confirmLabel="Archive vehicle"
        pending={pending}
        onConfirm={() => confirm && run(() => archiveVehicle(confirm.id, true), { onSuccess: () => setConfirm(null) })}
      />
    </>
  );
}
