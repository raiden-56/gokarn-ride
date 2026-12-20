import type { Metadata } from "next";
import { KeyRound, ShieldAlert } from "lucide-react";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { ALL_PERMISSIONS, hasMinRole, requireRole } from "@/lib/auth";
import { firstParam } from "@/features/admin/ops/queries";
import { ChangePasswordForm } from "@/features/admin/ops/components/password-form";
import { KeyValue } from "@/features/admin/ops/components/display";

export const metadata: Metadata = { title: "My account" };

const ROLE_LABEL = { super_admin: "Super admin", admin: "Admin", staff: "Staff", customer: "Customer" } as const;

export default async function AccountPage({ searchParams }: PageProps<"/admin/account">) {
  const user = await requireRole("staff", "/admin/account");
  const sp = await searchParams;
  const first = firstParam(sp.first) === "1" || user.profile.must_change_password;
  const isAdmin = hasMinRole(user, "admin");
  const perms = isAdmin ? ["All permissions (admin)"] : ALL_PERMISSIONS.filter((p) => user.permissions.includes(p.key)).map((p) => p.label);

  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title="My account" description="Your sign-in details and password." />
      {first && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-300/60 bg-amber-50/60 p-4 text-sm dark:bg-amber-950/20">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-amber-700 dark:text-amber-300" />
          <div>
            <p className="font-medium">Please change your password before you continue.</p>
            <p className="text-muted-foreground">This account was created with a temporary password. Choose a new one that only you know.</p>
          </div>
        </div>
      )}
      <Panel title="Profile">
        <KeyValue
          items={[
            { label: "Name", value: user.profile.full_name || "—" },
            { label: "Email", value: user.email ?? "—" },
            { label: "Role", value: ROLE_LABEL[user.profile.role] },
            { label: "Permissions", value: perms.length ? perms.join(" · ") : "Assigned bookings only" },
          ]}
        />
      </Panel>
      <Panel title="Change password">
        <div className="mb-4 flex items-center gap-2 text-sm text-muted-foreground">
          <KeyRound className="size-4" /> You stay signed in on this device after changing it.
        </div>
        <ChangePasswordForm first={first} />
      </Panel>
    </div>
  );
}
