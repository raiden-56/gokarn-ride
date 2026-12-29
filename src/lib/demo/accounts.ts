// DEMO MODE ONLY: the public demo's sign-in details. They are shown on the
// login pages of the demo deployment and exist only in its in-memory
// database. A real deployment (Supabase configured) never creates them.

export const isDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE === "true" || !process.env.NEXT_PUBLIC_SUPABASE_URL;

export const DEMO_ACCOUNTS = {
  owner: { id: "00000000-0000-4000-8000-00000000d0a1", email: "admin@gokarnaride.local", password: "Gokarna@123", name: "Demo Owner", role: "super_admin", label: "Owner (super admin)" },
  staff: { id: "00000000-0000-4000-8000-00000000d0a2", email: "staff@gokarnaride.local", password: "Staff@12345", name: "Demo Staff", role: "staff", label: "Staff" },
  customer: { id: "00000000-0000-4000-8000-00000000d0c1", email: "rider@gokarnaride.local", password: "Rider@12345", name: "Aarav Sharma", role: "customer", label: "Customer" },
  guest: { id: "00000000-0000-4000-8000-00000000d0e0", email: "guest@gokarnaride.local", password: "", name: "Guest Viewer", role: "super_admin", label: "Guest" },
} as const;

export const GUEST_USER_ID = DEMO_ACCOUNTS.guest.id;

/** A demo booking with a confirmed rental pass, for trying the QR check-in. */
export const DEMO_PASS_BOOKING = { reference: "GK2612-DEMO1", phone: "9876500001" };
