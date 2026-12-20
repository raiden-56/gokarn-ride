"use client";

import Link from "next/link";
import { MapPinned, Pencil, Route as RouteIcon, Trash2 } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { ACCESS_TYPE } from "@/lib/status";
import type { Destination, SightseeingRoute } from "@/types/db";
import { ConfirmActionButton, ImagePreview } from "./form-kit";
import { OrderedList } from "./ordered-list";
import { ActionSwitch } from "./publish-switch";
import { ROUTE_DURATION_LABEL } from "./schemas";
import {
  deleteDestination, deleteRoute, reorderDestinations, reorderRoutes, setDestinationPublished, setRoutePublished,
} from "./sightseeing-actions";

type DestinationRow = Pick<Destination, "id" | "slug" | "name" | "category" | "hero_image_url" | "access_type" | "scooter_accessible" | "distance_km" | "is_published">;

export function DestinationsList({ items }: { items: DestinationRow[] }) {
  return (
    <OrderedList
      items={items}
      onReorder={reorderDestinations}
      empty={<EmptyState icon={MapPinned} title="No destinations yet" description="Add the beaches, temples and viewpoints you recommend to riders." />}
      renderItem={(d, controls, i) => (
        <div className="flex items-center gap-3 p-3 sm:gap-4">
          {controls}
          <span className="hidden w-5 text-center text-xs text-muted-foreground tabular sm:block">{i + 1}</span>
          <ImagePreview src={d.hero_image_url} alt={d.name} className="size-14 shrink-0 text-[10px] sm:h-14 sm:w-20" />
          <div className="min-w-0 flex-1">
            <Link href={`/admin/sightseeing/destinations/${d.id}`} className="font-medium hover:underline">
              {d.name}
            </Link>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <span className="capitalize">{d.category}</span>
              {d.distance_km != null && <span>· {d.distance_km} km</span>}
              <StatusBadge tone={ACCESS_TYPE[d.access_type].scooter ? "success" : "warning"} dot={false}>
                {ACCESS_TYPE[d.access_type].short}
              </StatusBadge>
              {!d.scooter_accessible && <StatusBadge tone="neutral" dot={false}>No scooter access</StatusBadge>}
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-2 sm:flex-row sm:items-center sm:gap-3">
            <ActionSwitch checked={d.is_published} action={(v) => setDestinationPublished(d.id, v)} />
            <div className="flex items-center">
              <Link href={`/admin/sightseeing/destinations/${d.id}`} className={buttonVariants({ variant: "ghost", size: "icon-sm" })} aria-label={`Edit ${d.name}`}>
                <Pencil />
              </Link>
              <ConfirmActionButton
                action={() => deleteDestination(d.id)}
                title={`Delete ${d.name}?`}
                description="The destination and its extra images are removed permanently. Routes that mention it keep their stop text. To hide it temporarily, switch it off instead."
                size="icon-sm"
                aria-label={`Delete ${d.name}`}
              >
                <Trash2 />
              </ConfirmActionButton>
            </div>
          </div>
        </div>
      )}
    />
  );
}

type RouteRow = Pick<SightseeingRoute, "id" | "slug" | "title" | "duration" | "hero_image_url" | "stops" | "total_distance_km" | "is_published">;

export function RoutesList({ items }: { items: RouteRow[] }) {
  return (
    <OrderedList
      items={items}
      onReorder={reorderRoutes}
      empty={<EmptyState icon={RouteIcon} title="No routes yet" description="Suggest half-day and full-day scooter itineraries." />}
      renderItem={(r, controls) => (
        <div className="flex items-center gap-3 p-3 sm:gap-4">
          {controls}
          <ImagePreview src={r.hero_image_url} alt={r.title} className="size-14 shrink-0 text-[10px] sm:h-14 sm:w-20" />
          <div className="min-w-0 flex-1">
            <Link href={`/admin/sightseeing/routes/${r.id}`} className="font-medium hover:underline">
              {r.title}
            </Link>
            <p className="mt-1 text-xs text-muted-foreground">
              {ROUTE_DURATION_LABEL[r.duration]} · {r.stops.length} stops
              {r.total_distance_km != null && ` · ${r.total_distance_km} km`}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-2 sm:flex-row sm:items-center sm:gap-3">
            <ActionSwitch checked={r.is_published} action={(v) => setRoutePublished(r.id, v)} />
            <div className="flex items-center">
              <Link href={`/admin/sightseeing/routes/${r.id}`} className={buttonVariants({ variant: "ghost", size: "icon-sm" })} aria-label={`Edit ${r.title}`}>
                <Pencil />
              </Link>
              <ConfirmActionButton action={() => deleteRoute(r.id)} title={`Delete "${r.title}"?`} description="This route is removed permanently." size="icon-sm" aria-label={`Delete ${r.title}`}>
                <Trash2 />
              </ConfirmActionButton>
            </div>
          </div>
        </div>
      )}
    />
  );
}
