// Row types for the public schema (see supabase/migrations). Numeric
// columns arrive from PostgREST as numbers; timestamps as ISO strings.
// Regenerate a full Database type with `npm run db:types` when needed.

export type AppRole = "super_admin" | "admin" | "staff" | "customer";
export type VehicleType = "scooter" | "motorcycle";
export type Transmission = "automatic" | "manual";
export type UnitStatus = "available" | "held" | "reserved" | "rented" | "maintenance" | "inactive";
export type BookingStatus =
  | "new_request"
  | "pending_confirmation"
  | "quotation_sent"
  | "awaiting_payment"
  | "confirmed"
  | "handed_over"
  | "active"
  | "returned"
  | "completed"
  | "cancelled"
  | "rejected"
  | "no_show"
  | "expired";
export type PaymentStatus =
  | "unpaid"
  | "advance_partial"
  | "advance_paid"
  | "fully_paid"
  | "refund_pending"
  | "partially_refunded"
  | "refunded";
export type PaymentMethod = "cash" | "upi" | "bank_transfer" | "card" | "other";
export type PaymentKind = "advance" | "balance" | "full" | "extra_charge";
export type VerificationStatus = "pending" | "verified" | "rejected";
export type PickupMode = "shop" | "delivery";
export type DeliveryStatus =
  | "not_assigned"
  | "assigned"
  | "out_for_delivery"
  | "delivered"
  | "collection_scheduled"
  | "collected"
  | "completed";
export type DepositStatus = "pending" | "collected" | "refund_pending" | "partially_refunded" | "refunded" | "forfeited";
export type AccessType = "road" | "trek" | "boat" | "road_and_trek" | "road_and_boat" | "trek_or_boat";
export type RouteDuration = "half_day" | "one_day" | "two_day";
export type EnquiryStatus = "new" | "in_progress" | "resolved" | "closed";
export type EnquiryType = "general" | "availability" | "cancellation" | "extension" | "delivery" | "feedback";

export interface Profile {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  role: AppRole;
  is_active: boolean;
  must_change_password: boolean;
  is_dev_seed: boolean;
  created_at: string;
  updated_at: string;
}

export interface BusinessSettings {
  id: 1;
  business_name: string;
  tagline: string;
  phone: string;
  whatsapp_number: string;
  email: string;
  shop_address: string;
  shop_map_url: string;
  shop_lat: number | null;
  shop_lng: number | null;
  opening_hours: string;
  upi_id: string;
  upi_payee_name: string;
  timezone: string;
  currency: string;
  billing_mode: "rolling_24h" | "calendar_day";
  grace_minutes: number;
  partial_day_mode: "full_day" | "hourly" | "half_day";
  half_day_max_hours: number;
  calendar_day_cutoff: string;
  min_rental_hours: number;
  max_rental_days: number;
  min_lead_minutes: number;
  turnaround_minutes: number;
  late_fee_per_hour: number;
  late_fee_cap_per_day: number | null;
  quotation_validity_hours: number;
  hold_expiry_hours: number;
  hold_expiry_action: "expire" | "revert_to_pending";
  auto_confirm_on_payment: boolean;
  advance_percent: number;
  advance_min_amount: number;
  balance_policy: string;
  delivery_enabled: boolean;
  delivery_max_radius_km: number | null;
  delivery_min_hours: number;
  delivery_slots: string[];
  collection_slots: string[];
  pickup_instructions: string;
  return_instructions: string;
  cancellation_policy: string;
  rental_terms: string;
  required_documents: string;
  about_story: string;
  hero_video_url: string;
  hero_image_url: string;
  social_instagram: string;
  updated_at: string;
  updated_by: string | null;
}

export interface VehicleCategory {
  id: string;
  name: string;
  slug: string;
  vehicle_type: VehicleType;
  description: string;
  sort_order: number;
}

export interface Vehicle {
  id: string;
  category_id: string | null;
  name: string;
  slug: string;
  brand: string;
  model: string;
  vehicle_type: VehicleType;
  transmission: Transmission;
  engine_cc: number | null;
  seats: number;
  helmets_included: number;
  fuel_type: string;
  mileage_kmpl: number | null;
  fuel_capacity_l: number | null;
  top_speed_kmph: number | null;
  weight_kg: number | null;
  description: string;
  features: string[];
  specs: Record<string, string>;
  base_daily_rate: number;
  hourly_rate: number | null;
  weekly_rate: number | null;
  monthly_rate: number | null;
  security_deposit: number;
  min_rental_hours: number | null;
  is_featured: boolean;
  is_published: boolean;
  display_order: number;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface VehicleImage {
  id: string;
  vehicle_id: string;
  url: string;
  storage_path: string | null;
  alt: string;
  sort_order: number;
  is_primary: boolean;
}

export interface FleetUnit {
  id: string;
  vehicle_id: string;
  registration_number: string;
  nickname: string;
  color: string;
  year: number | null;
  status: UnitStatus;
  odometer_km: number;
  fuel_level: string;
  insurance_valid_until: string | null;
  puc_valid_until: string | null;
  last_service_at: string | null;
  notes: string;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface MaintenanceBlock {
  id: string;
  unit_id: string;
  starts_at: string;
  ends_at: string;
  reason: string;
  service_type: string;
  cost: number | null;
  odometer_km: number | null;
  notes: string;
  completed_at: string | null;
  created_at: string;
}

export interface Customer {
  id: string;
  profile_id: string | null;
  full_name: string;
  phone: string;
  email: string | null;
  city: string | null;
  verification_status: VerificationStatus;
  verified_at: string | null;
  admin_notes: string;
  is_blocked: boolean;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DeliveryZone {
  id: string;
  name: string;
  description: string;
  areas: string[];
  approx_distance_km: number | null;
  delivery_fee: number;
  collection_fee: number;
  min_rental_hours: number | null;
  is_active: boolean;
  sort_order: number;
}

export interface RentalExtra {
  id: string;
  name: string;
  description: string;
  price: number;
  per_day: boolean;
  max_quantity: number;
  is_active: boolean;
  sort_order: number;
}

export interface DeliveryDetails {
  hotel_name?: string;
  address?: string;
  maps_link?: string;
  contact_phone?: string;
  instructions?: string;
  slot?: string;
}

export interface Booking {
  id: string;
  reference: string;
  customer_id: string;
  vehicle_id: string;
  unit_id: string | null;
  status: BookingStatus;
  payment_status: PaymentStatus;
  delivery_status: DeliveryStatus;
  source: "web" | "admin" | "phone" | "whatsapp" | "walk_in";
  pickup_at: string;
  return_at: string;
  pickup_mode: PickupMode;
  return_mode: PickupMode;
  pickup_zone_id: string | null;
  return_zone_id: string | null;
  delivery_details: DeliveryDetails | null;
  collection_details: DeliveryDetails | null;
  riders: number;
  special_instructions: string;
  extras: { extra_id: string; quantity: number }[];
  coupon_code: string | null;
  customer_snapshot: { full_name?: string; phone?: string; email?: string | null };
  chargeable_days: number;
  rental_amount: number;
  delivery_amount: number;
  extras_amount: number;
  discount_amount: number;
  adjustment_amount: number;
  extra_charges_amount: number;
  total_amount: number;
  deposit_amount: number;
  advance_required: number;
  amount_paid: number;
  amount_refunded: number;
  quote_version: number;
  quote_valid_until: string | null;
  hold_expires_at: string | null;
  alternative_proposal: Record<string, unknown> | null;
  rejection_reason: string | null;
  cancellation_reason: string | null;
  assigned_staff_id: string | null;
  approved_at: string | null;
  approved_by: string | null;
  confirmed_at: string | null;
  handed_over_at: string | null;
  returned_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface BookingItem {
  id: string;
  booking_id: string;
  kind: string;
  label: string;
  service_date: string | null;
  category: string | null;
  quantity: number;
  unit_amount: number;
  amount: number;
  sort_order: number;
}

export interface BookingStatusHistory {
  id: string;
  booking_id: string;
  from_status: BookingStatus | null;
  to_status: BookingStatus;
  note: string;
  changed_by: string | null;
  created_at: string;
}

export interface BookingPriceSnapshot {
  id: string;
  booking_id: string;
  version: number;
  total_amount: number;
  snapshot: Record<string, unknown>;
  reason: string;
  created_by: string | null;
  created_at: string;
}

export interface BookingNote {
  id: string;
  booking_id: string;
  body: string;
  author_id: string | null;
  created_at: string;
}

export interface Payment {
  id: string;
  booking_id: string;
  kind: PaymentKind;
  amount: number;
  method: PaymentMethod;
  transaction_ref: string | null;
  receipt_path: string | null;
  paid_at: string;
  verification_status: VerificationStatus;
  verified_by: string | null;
  verified_at: string | null;
  rejection_reason: string | null;
  notes: string;
  recorded_by: string | null;
  /** True for the automatic row that records charges settled from the security deposit. */
  from_deposit: boolean;
  created_at: string;
}

export interface SecurityDeposit {
  id: string;
  booking_id: string;
  amount_required: number;
  amount_collected: number;
  method: PaymentMethod | null;
  transaction_ref: string | null;
  collected_at: string | null;
  deduction_amount: number;
  deduction_reason: string;
  refund_amount: number;
  refunded_at: string | null;
  refund_method: PaymentMethod | null;
  refund_ref: string | null;
  status: DepositStatus;
  notes: string;
  created_at: string;
}

export interface Refund {
  id: string;
  booking_id: string;
  payment_id: string | null;
  amount: number;
  method: PaymentMethod;
  reference: string | null;
  reason: string;
  status: "pending" | "processed" | "cancelled";
  processed_by: string | null;
  processed_at: string | null;
  created_at: string;
}

export interface DeliveryTask {
  id: string;
  booking_id: string;
  kind: "delivery" | "collection";
  zone_id: string | null;
  scheduled_at: string;
  slot: string | null;
  address: string;
  hotel_name: string;
  maps_link: string;
  contact_phone: string;
  instructions: string;
  assigned_to: string | null;
  status: DeliveryStatus;
  completed_at: string | null;
  notes: string;
  created_at: string;
}

export interface RentalHandover {
  id: string;
  booking_id: string;
  unit_id: string;
  registration_number: string;
  id_verified: boolean;
  licence_verified: boolean;
  agreement_accepted: boolean;
  id_document_type: string;
  licence_number: string;
  photos: string[];
  existing_damage: string;
  fuel_level: string;
  odometer_km: number;
  helmets_count: number;
  handed_over_at: string;
  location: string;
  staff_id: string | null;
  notes: string;
}

export interface RentalReturn {
  id: string;
  booking_id: string;
  unit_id: string;
  returned_at: string;
  photos: string[];
  fuel_level: string;
  odometer_km: number;
  new_damage: string;
  damage_charge: number;
  is_late: boolean;
  late_minutes: number;
  late_fee: number;
  extra_charges: number;
  extra_charges_note: string;
  helmets_returned: number;
  checklist: Record<string, boolean>;
  deposit_deduction: number;
  deposit_refund_amount: number;
  staff_id: string | null;
  notes: string;
}

export interface RentalDocument {
  id: string;
  customer_id: string | null;
  booking_id: string | null;
  doc_type: string;
  storage_path: string;
  file_name: string;
  verified: boolean;
  created_at: string;
}

export interface PricingRuleRow {
  id: string;
  vehicle_id: string | null;
  name: string;
  rule_type: string;
  status: "draft" | "published" | "archived";
  adjustment: "fixed_price" | "percent" | "flat_add";
  value: number;
  days_of_week: number[] | null;
  start_date: string | null;
  end_date: string | null;
  min_days: number | null;
  priority: number;
  effective_from: string;
  is_active: boolean;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface PricingCalendarRow {
  id: string;
  vehicle_id: string;
  date: string;
  price: number;
  category: string;
  label: string;
  promotion: string;
  created_at: string;
}

export interface CouponRow {
  id: string;
  code: string;
  description: string;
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
  created_at: string;
}

export interface Enquiry {
  id: string;
  type: EnquiryType;
  name: string;
  phone: string;
  email: string | null;
  subject: string;
  message: string;
  booking_id: string | null;
  status: EnquiryStatus;
  handled_by: string | null;
  admin_notes: string;
  created_at: string;
  updated_at: string;
}

export interface WhatsappTemplate {
  id: string;
  key: string;
  name: string;
  body: string;
  description: string;
  is_active: boolean;
  updated_at: string;
}

export interface CommunicationLog {
  id: string;
  booking_id: string | null;
  customer_id: string | null;
  channel: "whatsapp" | "phone" | "email" | "sms" | "in_person";
  action: "link_opened" | "api_sent" | "api_failed" | "call_logged" | "email_sent" | "note";
  template_key: string | null;
  message: string;
  created_by: string | null;
  created_at: string;
}

export interface Notification {
  id: string;
  type: string;
  title: string;
  body: string;
  booking_id: string | null;
  min_role: AppRole;
  read_at: string | null;
  created_at: string;
}

export interface Destination {
  id: string;
  slug: string;
  name: string;
  category: string;
  tagline: string;
  summary: string;
  description: string;
  hero_image_url: string;
  hero_image_credit: string;
  distance_km: number | null;
  travel_time: string;
  best_time: string;
  access_type: AccessType;
  scooter_accessible: boolean;
  access_notes: string;
  safety_notes: string;
  parking_info: string;
  entry_fee: string;
  map_url: string;
  lat: number | null;
  lng: number | null;
  nearby: string[];
  highlights: string[];
  display_order: number;
  is_published: boolean;
}

export interface DestinationImage {
  id: string;
  destination_id: string;
  url: string;
  alt: string;
  credit: string;
  sort_order: number;
}

export interface RouteStop {
  destination_slug: string;
  time: string;
  title: string;
  note: string;
  access: AccessType;
}

export interface SightseeingRoute {
  id: string;
  slug: string;
  title: string;
  duration: RouteDuration;
  summary: string;
  hero_image_url: string;
  stops: RouteStop[];
  total_distance_km: number | null;
  tips: string[];
  display_order: number;
  is_published: boolean;
}

export interface Review {
  id: string;
  customer_name: string;
  location: string;
  rating: number;
  title: string;
  body: string;
  image_url: string | null;
  vehicle_id: string | null;
  booking_id: string | null;
  source: "website" | "google" | "whatsapp" | "in_person" | "other";
  is_verified: boolean;
  is_published: boolean;
  submitted_at: string;
}

export interface Faq {
  id: string;
  question: string;
  answer: string;
  category: string;
  sort_order: number;
  is_published: boolean;
}

export interface GalleryImage {
  id: string;
  url: string;
  caption: string;
  category: string;
  credit: string;
  width: number | null;
  height: number | null;
  sort_order: number;
  is_published: boolean;
}

export interface TrustPoint {
  id: string;
  title: string;
  description: string;
  icon: string;
  sort_order: number;
  is_published: boolean;
  /** Admin who confirmed the claim is true; null for unverified (e.g. demo seed) points. */
  verified_by: string | null;
}

export interface AuditLog {
  id: number;
  actor_id: string | null;
  actor_role: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  created_at: string;
}
