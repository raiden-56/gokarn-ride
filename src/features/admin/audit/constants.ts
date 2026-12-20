// Tables with an audit trigger (see audit_row() in the functions migration).
export const AUDITED_ENTITIES: { key: string; label: string }[] = [
  { key: "business_settings", label: "Business settings" },
  { key: "vehicles", label: "Vehicles" },
  { key: "fleet_units", label: "Fleet units" },
  { key: "maintenance_blocks", label: "Maintenance" },
  { key: "pricing_rules", label: "Pricing rules" },
  { key: "pricing_calendar", label: "Pricing calendar" },
  { key: "pricing_overrides", label: "Quote overrides" },
  { key: "coupons", label: "Coupons" },
  { key: "delivery_zones", label: "Delivery zones" },
  { key: "rental_extras", label: "Rental extras" },
  { key: "payments", label: "Payments" },
  { key: "security_deposits", label: "Deposits" },
  { key: "refunds", label: "Refunds" },
  { key: "profiles", label: "Accounts" },
  { key: "user_permissions", label: "Permissions" },
  { key: "customers", label: "Customers" },
  { key: "whatsapp_templates", label: "WhatsApp templates" },
  { key: "destinations", label: "Destinations" },
  { key: "sightseeing_routes", label: "Routes" },
  { key: "reviews", label: "Reviews" },
  { key: "trust_points", label: "Why-choose-us points" },
];

export const ENTITY_LABEL: Record<string, string> = Object.fromEntries(AUDITED_ENTITIES.map((e) => [e.key, e.label]));

/** Quick filter presets (a preset sets a group of entities). */
export const AUDIT_PRESETS: Record<string, { label: string; entities: string[] }> = {
  pricing: { label: "Pricing", entities: ["pricing_rules", "pricing_calendar", "pricing_overrides", "vehicles"] },
  money: { label: "Payments & deposits", entities: ["payments", "security_deposits", "refunds"] },
  access: { label: "Staff & access", entities: ["profiles", "user_permissions"] },
  content: { label: "Website content", entities: ["destinations", "sightseeing_routes", "reviews", "trust_points", "whatsapp_templates"] },
};

export const ACTIONS = ["insert", "update", "delete"] as const;
export const ACTION_LABEL: Record<string, string> = { insert: "Created", update: "Changed", delete: "Deleted" };
