// Types for the server-side pricing engine. Field names in Quote use
// snake_case because the quote is stored as-is in booking snapshots.

export type BillingMode = "rolling_24h" | "calendar_day";
export type PartialDayMode = "full_day" | "hourly" | "half_day";
export type PickupMode = "shop" | "delivery";
export type PricingRuleType =
  | "weekday"
  | "weekend"
  | "day_of_week"
  | "holiday"
  | "festival"
  | "long_weekend"
  | "season"
  | "custom_range"
  | "demand"
  | "duration_discount";
export type PriceAdjustment = "fixed_price" | "percent" | "flat_add";
export type RuleStatus = "draft" | "published" | "archived";

export interface PricingVehicle {
  id: string;
  name: string;
  base_daily_rate: number;
  hourly_rate: number | null;
  weekly_rate: number | null;
  monthly_rate: number | null;
  security_deposit: number;
  min_rental_hours: number | null;
}

export interface PricingSettings {
  timezone: string;
  billing_mode: BillingMode;
  grace_minutes: number;
  partial_day_mode: PartialDayMode;
  half_day_max_hours: number;
  calendar_day_cutoff: string; // "HH:MM" or "HH:MM:SS"
  min_rental_hours: number;
  max_rental_days: number;
  min_lead_minutes: number;
  quotation_validity_hours: number;
  advance_percent: number;
  advance_min_amount: number;
  delivery_enabled: boolean;
  delivery_min_hours: number;
}

export interface PricingRule {
  id: string;
  vehicle_id: string | null;
  name: string;
  rule_type: PricingRuleType;
  status: RuleStatus;
  adjustment: PriceAdjustment;
  value: number;
  days_of_week: number[] | null;
  start_date: string | null;
  end_date: string | null;
  min_days: number | null;
  priority: number;
  effective_from: string;
  is_active: boolean;
  created_at: string;
}

export interface CalendarEntry {
  vehicle_id: string;
  date: string; // YYYY-MM-DD
  price: number;
  category: string;
  label: string;
  promotion: string;
}

export interface DeliveryZone {
  id: string;
  name: string;
  delivery_fee: number;
  collection_fee: number;
  min_rental_hours: number | null;
  is_active: boolean;
}

export interface RentalExtra {
  id: string;
  name: string;
  price: number;
  per_day: boolean;
  max_quantity: number;
  is_active: boolean;
}

export interface Coupon {
  code: string;
  discount_type: "percent" | "flat";
  value: number;
  max_discount: number | null;
  min_amount: number | null;
  min_days: number | null;
  valid_from: string | null;
  valid_to: string | null;
  usage_limit: number | null;
  used_count: number;
  vehicle_ids: string[] | null;
  is_active: boolean;
}

export interface QuoteContext {
  vehicle: PricingVehicle;
  settings: PricingSettings;
  rules: PricingRule[];
  calendar: CalendarEntry[];
  zones: DeliveryZone[];
  extras: RentalExtra[];
  coupon: Coupon | null;
}

export interface QuoteRequest {
  pickupAt: Date;
  returnAt: Date;
  pickupMode: PickupMode;
  returnMode: PickupMode;
  pickupZoneId?: string | null;
  returnZoneId?: string | null;
  extras?: { extraId: string; quantity: number }[];
  couponCode?: string | null;
  /** Clock used for lead-time / validity checks (defaults to now). */
  now?: Date;
  /** Admin preview: include draft rules and rules scheduled for the future. */
  preview?: boolean;
  /** Admin-created bookings may skip the customer lead-time rule. */
  skipLeadTime?: boolean;
}

export type QuoteItemKind =
  | "rental_day"
  | "partial_day"
  | "hourly"
  | "package_discount"
  | "duration_discount"
  | "coupon"
  | "delivery"
  | "collection"
  | "extra"
  | "adjustment"
  | "extension"
  | "late_fee"
  | "extra_charge"
  | "damage";

export interface QuoteItem {
  kind: QuoteItemKind;
  label: string;
  date?: string | null;
  category?: string | null;
  quantity: number;
  unit_amount: number;
  amount: number;
}

export interface DayCharge {
  date: string;
  weekday: string;
  rate: number;
  fraction: number;
  amount: number;
  category: string;
  source: "calendar" | "rule" | "base";
  rule_name: string | null;
  promotion: string | null;
}

export interface Quote {
  ok: true;
  vehicle_id: string;
  vehicle_name: string;
  pickup_at: string;
  return_at: string;
  duration_hours: number;
  billing_mode: BillingMode;
  chargeable_days: number;
  days: DayCharge[];
  items: QuoteItem[];
  rental_amount: number;
  discount_amount: number;
  delivery_amount: number;
  extras_amount: number;
  adjustment_amount: number;
  total_amount: number;
  deposit_amount: number;
  advance_required: number;
  balance_due: number;
  grand_total_with_deposit: number;
  coupon_applied: string | null;
  coupon_error: string | null;
  notes: string[];
  currency: "INR";
  valid_until: string;
  computed_at: string;
}

export type QuoteErrorCode =
  | "INVALID_DATES"
  | "LEAD_TIME"
  | "MIN_DURATION"
  | "MAX_DURATION"
  | "DELIVERY_UNAVAILABLE"
  | "ZONE_REQUIRED"
  | "ZONE_MIN_DURATION"
  | "INVALID_EXTRA";

export interface QuoteError {
  ok: false;
  code: QuoteErrorCode;
  message: string;
}

export type QuoteResult = Quote | QuoteError;
