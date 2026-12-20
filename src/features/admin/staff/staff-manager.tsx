"use client";

import { useState } from "react";
import { Check, Copy, KeyRound, Loader2, Plus, ShieldAlert, SlidersHorizontal, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatPhone, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AppRole } from "@/types/db";
import { ConfirmActionButton, ConfirmDialog, Field, SimpleSelect, useActionRunner } from "@/features/admin/content/form-kit";
import { changeRole, createStaffAccount, disableDevSeedAccounts, resetStaffPassword, setAccountActive, setPermissions } from "./actions";

export interface StaffMember {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  role: AppRole;
  is_active: boolean;
  must_change_password: boolean;
  is_dev_seed: boolean;
  created_at: string;
  last_sign_in_at: string | null;
  permissions: string[];
}

export interface PermissionDef {
  key: string;
  label: string;
}

export const ROLE_LABEL: Record<AppRole, string> = { super_admin: "Super admin", admin: "Admin", staff: "Staff", customer: "Customer" };
const ROLE_HELP: Record<Exclude<AppRole, "customer">, string> = {
  super_admin: "Everything, including staff accounts, business settings and audit logs.",
  admin: "Fleet, pricing, bookings, customers, payments, content and reports.",
  staff: "Assigned bookings, deliveries, handovers and returns — plus any extra permissions below.",
};
const ROLE_OPTIONS = (["staff", "admin", "super_admin"] as const).map((r) => ({ value: r, label: ROLE_LABEL[r] }));
const MEMBER_ROLE_OPTIONS: { value: AppRole; label: string }[] = [...ROLE_OPTIONS, { value: "customer", label: "No admin access" }];

// ------------------------------------------------------------------ one-time password display

function PasswordReveal({ email, password, onClose }: { email: string; password: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Temporary password</DialogTitle>
          <DialogDescription>
            Share it privately with <strong>{email}</strong> (in person or by phone). It is shown <strong>only once</strong> — they must choose a new password when they first sign in.
          </DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-2 rounded-lg border bg-muted/60 p-3">
          <code className="flex-1 font-mono text-lg tracking-wider break-all select-all">{password}</code>
          <Button
            variant="outline"
            size="icon"
            aria-label="Copy password"
            onClick={async () => {
              await navigator.clipboard.writeText(password);
              setCopied(true);
              toast.success("Copied.");
            }}
          >
            {copied ? <Check /> : <Copy />}
          </Button>
        </div>
        <DialogFooter>
          <Button onClick={onClose}>I have saved it</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------------ manager

export function StaffManager({ members, meId, permissionDefs, seedCount }: { members: StaffMember[]; meId: string; permissionDefs: PermissionDef[]; seedCount: number }) {
  const [creating, setCreating] = useState(false);
  const [reveal, setReveal] = useState<{ email: string; password: string } | null>(null);
  const activeSuper = members.filter((m) => m.role === "super_admin" && m.is_active).length;
  const me = members.find((m) => m.id === meId);

  return (
    <div className="space-y-4">
      {seedCount > 0 && (
        <div className="flex flex-col gap-3 rounded-xl border border-coral/40 bg-coral/[0.07] p-4 sm:flex-row sm:items-center">
          <ShieldAlert className="size-5 shrink-0 text-coral" />
          <div className="flex-1 text-sm">
            <p className="font-medium">{seedCount} development seed account{seedCount > 1 ? "s are" : " is"} still active</p>
            <p className="text-muted-foreground">
              These use publicly known demo passwords. Before going live: create your own super admin, sign in with it, then disable every seed account.
              {me?.is_dev_seed && " You are signed in with a seed account — it is skipped and must be disabled from another super admin."}
            </p>
          </div>
          <ConfirmActionButton
            action={disableDevSeedAccounts}
            title="Disable all development seed accounts?"
            description="Every active seed account except your own is disabled and blocked from signing in. You can re-enable an account later if needed."
            confirmLabel="Disable seed accounts"
            variant="destructive"
            size="default"
            onDone={(d) => toast.success(`${d.disabled} seed account${d.disabled === 1 ? "" : "s"} disabled.${d.selfIsSeed ? " Your own seed account is still active." : ""}`)}
          >
            Disable all development seed accounts
          </ConfirmActionButton>
        </div>
      )}

      <div className="flex justify-end">
        <Button onClick={() => setCreating(true)}>
          <UserPlus /> Create staff account
        </Button>
      </div>

      <ul className="divide-y rounded-xl border bg-card">
        {members.map((m) => (
          <MemberRow
            key={m.id}
            m={m}
            isMe={m.id === meId}
            lastSuper={m.role === "super_admin" && m.is_active && activeSuper <= 1}
            permissionDefs={permissionDefs}
            onPassword={(password) => setReveal({ email: m.email ?? m.full_name, password })}
          />
        ))}
      </ul>

      {creating && (
        <CreateDialog
          permissionDefs={permissionDefs}
          onClose={() => setCreating(false)}
          onCreated={(r) => {
            setCreating(false);
            setReveal(r);
          }}
        />
      )}
      {reveal && <PasswordReveal email={reveal.email} password={reveal.password} onClose={() => setReveal(null)} />}
    </div>
  );
}

function MemberRow({ m, isMe, lastSuper, permissionDefs, onPassword }: { m: StaffMember; isMe: boolean; lastSuper: boolean; permissionDefs: PermissionDef[]; onPassword: (p: string) => void }) {
  const { pending, run } = useActionRunner();
  const [roleChange, setRoleChange] = useState<AppRole | null>(null);
  const [perms, setPerms] = useState(false);
  const locked = isMe || lastSuper;
  const lockReason = isMe ? "You cannot change your own role or disable yourself." : lastSuper ? "The last active super admin cannot be demoted or disabled." : "";

  return (
    <li className={cn("grid gap-3 p-4 lg:grid-cols-[1fr_auto] lg:items-center", !m.is_active && "bg-muted/40")}>
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-medium">{m.full_name || m.email}</p>
          {isMe && <StatusBadge tone="brand" dot={false}>You</StatusBadge>}
          {!m.is_active && <StatusBadge tone="danger">Disabled</StatusBadge>}
          {m.is_dev_seed && <StatusBadge tone="warning">Dev seed account</StatusBadge>}
          {m.must_change_password && m.is_active && <StatusBadge tone="neutral" dot={false}>Must change password</StatusBadge>}
        </div>
        <p className="text-sm break-all text-muted-foreground">
          {m.email}
          {m.phone && ` · ${formatPhone(m.phone)}`}
        </p>
        <p className="text-xs text-muted-foreground">
          {m.last_sign_in_at ? `Last sign-in ${formatRelative(m.last_sign_in_at)}` : "Never signed in"}
          {m.role === "staff" && ` · ${m.permissions.length ? m.permissions.map((p) => permissionDefs.find((d) => d.key === p)?.label ?? p).join(", ") : "No extra permissions"}`}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-40" title={lockReason || undefined}>
          <SimpleSelect<AppRole> value={m.role} onChange={(r) => r !== m.role && setRoleChange(r)} options={MEMBER_ROLE_OPTIONS} disabled={locked || pending} />
        </div>
        {m.role === "staff" && (
          <Button variant="outline" size="sm" onClick={() => setPerms(true)}>
            <SlidersHorizontal /> Permissions
          </Button>
        )}
        <ConfirmActionButton
          action={() => resetStaffPassword(m.id)}
          title={`Reset password for ${m.full_name || m.email}?`}
          description="A new temporary password is created and shown once. Their current password stops working immediately."
          confirmLabel="Reset password"
          destructive={false}
          variant="outline"
          disabled={isMe}
          onDone={(d) => onPassword(d.password)}
        >
          <KeyRound /> Reset password
        </ConfirmActionButton>
        <ConfirmActionButton
          action={() => setAccountActive(m.id, !m.is_active)}
          title={m.is_active ? `Disable ${m.full_name || m.email}?` : `Enable ${m.full_name || m.email}?`}
          description={m.is_active ? "They are signed out and can no longer sign in. Bookings and history they recorded are kept." : "They will be able to sign in again with their password."}
          confirmLabel={m.is_active ? "Disable account" : "Enable account"}
          destructive={m.is_active}
          variant={m.is_active ? "ghost" : "outline"}
          disabled={locked}
        >
          {m.is_active ? "Disable" : "Enable"}
        </ConfirmActionButton>
      </div>
      <ConfirmDialog
        open={roleChange !== null}
        onOpenChange={(o) => !o && setRoleChange(null)}
        title={roleChange === "customer" ? "Remove admin access?" : `Change role to ${roleChange ? ROLE_LABEL[roleChange] : ""}?`}
        description={roleChange === "customer" ? "They lose all access to the admin panel. Their sign-in still works for the customer account area." : roleChange ? ROLE_HELP[roleChange] : undefined}
        confirmLabel="Change role"
        destructive={roleChange === "super_admin"}
        pending={pending}
        onConfirm={() => roleChange && run(() => changeRole(m.id, roleChange), { onSuccess: () => setRoleChange(null) })}
      />
      {perms && <PermissionsDialog member={m} defs={permissionDefs} onClose={() => setPerms(false)} />}
    </li>
  );
}

function PermissionsDialog({ member, defs, onClose }: { member: StaffMember; defs: PermissionDef[]; onClose: () => void }) {
  const [sel, setSel] = useState<string[]>(member.permissions);
  const { pending, run } = useActionRunner();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Permissions — {member.full_name || member.email}</DialogTitle>
          <DialogDescription>Staff always see their assigned bookings and deliveries. Grant extra abilities only when needed.</DialogDescription>
        </DialogHeader>
        <PermissionChecklist defs={defs} value={sel} onChange={setSel} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button disabled={pending} onClick={() => run(() => setPermissions(member.id, sel), { onSuccess: onClose })}>
            {pending && <Loader2 className="animate-spin" />} Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PermissionChecklist({ defs, value, onChange }: { defs: PermissionDef[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <ul className="space-y-2">
      {defs.map((d) => (
        <li key={d.key}>
          <label className="flex items-start gap-3 rounded-lg border p-2.5 text-sm hover:bg-muted/50">
            <Checkbox checked={value.includes(d.key)} onCheckedChange={(c) => onChange(c ? [...value, d.key] : value.filter((x) => x !== d.key))} className="mt-0.5" />
            <span>
              {d.label}
              <span className="block font-mono text-[11px] text-muted-foreground">{d.key}</span>
            </span>
          </label>
        </li>
      ))}
    </ul>
  );
}

function CreateDialog({ permissionDefs, onClose, onCreated }: { permissionDefs: PermissionDef[]; onClose: () => void; onCreated: (r: { email: string; password: string }) => void }) {
  const [f, setF] = useState({ email: "", full_name: "", phone: "", role: "staff" as "staff" | "admin" | "super_admin", permissions: [] as string[] });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { pending, run } = useActionRunner();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Create staff account</DialogTitle>
          <DialogDescription>A temporary password is generated and shown once. They must change it at first sign-in.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" required error={errors.full_name}>
            <Input value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} autoComplete="off" />
          </Field>
          <Field label="Mobile" error={errors.phone}>
            <Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} inputMode="tel" placeholder="98765 43210" />
          </Field>
          <Field label="Email (sign-in)" required className="sm:col-span-2" error={errors.email}>
            <Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="off" />
          </Field>
          <Field label="Role" required className="sm:col-span-2" hint={ROLE_HELP[f.role]}>
            <SimpleSelect value={f.role} onChange={(r) => setF({ ...f, role: r })} options={ROLE_OPTIONS} />
          </Field>
          {f.role === "staff" && (
            <div className="sm:col-span-2">
              <p className="mb-2 text-[13px] font-medium">Extra permissions</p>
              <PermissionChecklist defs={permissionDefs} value={f.permissions} onChange={(p) => setF({ ...f, permissions: p })} />
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button
            disabled={pending}
            onClick={() =>
              run(() => createStaffAccount(f), {
                onSuccess: (d) => onCreated(d),
                onError: (r) => setErrors(r.fieldErrors ?? {}),
              })
            }
          >
            {pending ? <Loader2 className="animate-spin" /> : <Plus />} Create account
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------------ promote customers

export function PromoteCustomer({ profile }: { profile: { id: string; full_name: string; email: string | null; phone: string | null } }) {
  const [role, setRole] = useState<"staff" | "admin" | "super_admin">("staff");
  const [open, setOpen] = useState(false);
  const { pending, run } = useActionRunner();
  return (
    <li className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-medium">{profile.full_name || "Unnamed customer"}</p>
        <p className="break-all text-muted-foreground">
          {profile.email}
          {profile.phone && ` · ${formatPhone(profile.phone)}`}
        </p>
      </div>
      <div className="flex gap-2">
        <div className="w-36">
          <SimpleSelect value={role} onChange={setRole} options={ROLE_OPTIONS} />
        </div>
        <Button variant="outline" onClick={() => setOpen(true)}>
          Promote
        </Button>
      </div>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Make ${profile.full_name || profile.email} ${ROLE_LABEL[role].toLowerCase()}?`}
        description={`${ROLE_HELP[role]} They keep their existing password.`}
        confirmLabel="Promote"
        destructive={role === "super_admin"}
        pending={pending}
        onConfirm={() => run(() => changeRole(profile.id, role), { onSuccess: () => setOpen(false) })}
      />
    </li>
  );
}
