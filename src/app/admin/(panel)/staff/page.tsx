import { Search } from "lucide-react";
import { ALL_PERMISSIONS, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { PageHeader, Panel, StatCard } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PromoteCustomer, StaffManager, type StaffMember } from "@/features/admin/staff/staff-manager";
import type { Profile } from "@/types/db";

export const metadata = { title: "Staff" };

export default async function StaffPage({ searchParams }: PageProps<"/admin/staff">) {
  const me = await requireRole("super_admin", "/admin/staff");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const supabase = await createClient();

  const [{ data: profiles }, { data: perms }] = await Promise.all([
    supabase.from("profiles").select("*").in("role", ["super_admin", "admin", "staff"]).order("role").order("full_name"),
    supabase.from("user_permissions").select("user_id, permission"),
  ]);
  const staff = (profiles ?? []) as Profile[];

  // Last sign-in comes from Supabase Auth (service role, after the super admin check above).
  const admin = createAdminClient();
  const signIns = new Map<string, string | null>();
  await Promise.all(
    staff.map(async (p) => {
      const { data } = await admin.auth.admin.getUserById(p.id);
      signIns.set(p.id, data.user?.last_sign_in_at ?? null);
    }),
  );

  const rank = { super_admin: 0, admin: 1, staff: 2, customer: 3 } as const;
  const members: StaffMember[] = staff
    .map((p) => ({
      id: p.id,
      full_name: p.full_name,
      email: p.email,
      phone: p.phone,
      role: p.role,
      is_active: p.is_active,
      must_change_password: p.must_change_password,
      is_dev_seed: p.is_dev_seed,
      created_at: p.created_at,
      last_sign_in_at: signIns.get(p.id) ?? null,
      permissions: (perms ?? []).filter((x: { user_id: string }) => x.user_id === p.id).map((x: { permission: string }) => x.permission),
    }))
    .sort((a, b) => Number(b.is_active) - Number(a.is_active) || rank[a.role] - rank[b.role] || a.full_name.localeCompare(b.full_name));

  // Also flag seed accounts that are no longer staff (e.g. demoted) but still active.
  const { count: seedCount } = await supabase.from("profiles").select("id", { count: "exact", head: true }).eq("is_dev_seed", true).eq("is_active", true);

  let results: Pick<Profile, "id" | "full_name" | "email" | "phone">[] = [];
  if (q.length >= 2) {
    const term = q.replace(/[%,()*\\]/g, " ").trim();
    const { data } = await supabase
      .from("profiles")
      .select("id, full_name, email, phone")
      .eq("role", "customer")
      .or(`full_name.ilike.%${term}%,email.ilike.%${term}%,phone.ilike.%${term.replace(/\D/g, "") || term}%`)
      .limit(10);
    results = (data ?? []) as typeof results;
  }

  const active = members.filter((m) => m.is_active);
  return (
    <>
      <PageHeader title="Staff & access" description="Who can sign in to the admin panel, their role and extra permissions. Changes are recorded in the audit log." />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Super admins" value={active.filter((m) => m.role === "super_admin").length} />
        <StatCard label="Admins" value={active.filter((m) => m.role === "admin").length} />
        <StatCard label="Staff" value={active.filter((m) => m.role === "staff").length} />
        <StatCard label="Disabled accounts" value={members.length - active.length} />
      </div>
      <StaffManager members={members} meId={me.id} permissionDefs={ALL_PERMISSIONS.map((p) => ({ key: p.key, label: p.label }))} seedCount={seedCount ?? 0} />

      <Panel title="Give an existing customer account admin access" description="Search registered customers by name, email or phone." className="mt-6">
        <form className="flex gap-2" action="/admin/staff">
          <Input name="q" defaultValue={q} placeholder="Search customers…" minLength={2} className="max-w-sm" />
          <Button type="submit" variant="outline">
            <Search /> Search
          </Button>
        </form>
        {q.length >= 2 && (
          <ul className="mt-3 divide-y rounded-lg border">
            {results.length === 0 ? <li className="p-3 text-sm text-muted-foreground">No customer accounts match “{q}”.</li> : results.map((p) => <PromoteCustomer key={p.id} profile={p} />)}
          </ul>
        )}
      </Panel>
    </>
  );
}
