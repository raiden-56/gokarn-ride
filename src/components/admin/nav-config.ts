import type { AppRole } from "@/types/db";

export interface AdminNavItem {
  href: string;
  label: string;
  icon: string; // lucide icon name, resolved in the sidebar
  minRole: AppRole;
  group: "Operations" | "Business" | "Content" | "System";
}

export const ADMIN_NAV: AdminNavItem[] = [
  { href: "/admin", label: "Overview", icon: "LayoutDashboard", minRole: "staff", group: "Operations" },
  { href: "/admin/scan", label: "Scan pass", icon: "ScanLine", minRole: "staff", group: "Operations" },
  { href: "/admin/requests", label: "Booking requests", icon: "Inbox", minRole: "admin", group: "Operations" },
  { href: "/admin/bookings", label: "Bookings", icon: "CalendarCheck", minRole: "staff", group: "Operations" },
  { href: "/admin/calendar", label: "Calendar", icon: "CalendarRange", minRole: "staff", group: "Operations" },
  { href: "/admin/deliveries", label: "Deliveries", icon: "Truck", minRole: "staff", group: "Operations" },
  { href: "/admin/payments", label: "Payments", icon: "IndianRupee", minRole: "staff", group: "Operations" },
  { href: "/admin/deposits", label: "Deposits", icon: "ShieldCheck", minRole: "staff", group: "Operations" },
  { href: "/admin/enquiries", label: "Enquiries", icon: "MessageSquare", minRole: "staff", group: "Operations" },
  { href: "/admin/fleet", label: "My Fleet", icon: "Bike", minRole: "staff", group: "Business" },
  { href: "/admin/pricing", label: "Dynamic Pricing", icon: "Tags", minRole: "admin", group: "Business" },
  { href: "/admin/customers", label: "Customers", icon: "Users", minRole: "admin", group: "Business" },
  { href: "/admin/coupons", label: "Coupons", icon: "TicketPercent", minRole: "admin", group: "Business" },
  { href: "/admin/reports", label: "Reports", icon: "ChartColumn", minRole: "admin", group: "Business" },
  { href: "/admin/sightseeing", label: "Sightseeing", icon: "MapPinned", minRole: "admin", group: "Content" },
  { href: "/admin/reviews", label: "Reviews", icon: "Star", minRole: "admin", group: "Content" },
  { href: "/admin/content", label: "Site content", icon: "FileText", minRole: "admin", group: "Content" },
  { href: "/admin/staff", label: "Staff", icon: "UserCog", minRole: "super_admin", group: "System" },
  { href: "/admin/settings", label: "Business settings", icon: "Settings", minRole: "super_admin", group: "System" },
  { href: "/admin/audit", label: "Audit logs", icon: "History", minRole: "super_admin", group: "System" },
];
