import { requireRole } from "@/lib/auth";
import { FutureOnlyNote } from "@/features/admin/fleet/kit";
import { loadBillingSettings, loadZonesAndExtras } from "@/features/admin/pricing/queries";
import { DeliveryExtrasManager } from "@/features/admin/pricing/delivery-extras-manager";

export const metadata = { title: "Delivery & extras" };

export default async function DeliveryExtrasPage() {
  await requireRole("admin", "/admin/pricing/delivery");
  const [{ zones, extras }, settings] = await Promise.all([loadZonesAndExtras(), loadBillingSettings()]);
  return (
    <div className="space-y-4">
      <FutureOnlyNote />
      <DeliveryExtrasManager zones={zones} extras={extras} deliveryEnabled={settings?.delivery_enabled ?? true} />
    </div>
  );
}
