-- =====================================================================
-- DEVELOPMENT / DEMO SEED DATA — runs only on `supabase db reset` locally.
-- Never run against production. All prices, phone numbers and fleet
-- details below are illustrative and must be replaced from the admin panel.
-- No reviews or ratings are seeded: only genuine customer reviews may be
-- published.
-- Development login accounts are created by `npm run seed:users`.
-- =====================================================================

update public.business_settings set
  business_name = 'Gokarna Ride',
  tagline = 'Scooter rentals for the Konkan coast',
  phone = '+91 90000 00000',
  whatsapp_number = '919000000000',
  email = 'hello@gokarnaride.local',
  shop_address = 'Main Road, near Gokarna Bus Stand, Gokarna, Karnataka 581326 (demo address)',
  shop_map_url = 'https://www.google.com/maps/search/?api=1&query=Gokarna+Bus+Stand',
  shop_lat = 14.5459, shop_lng = 74.3189,
  opening_hours = 'Every day, 7:30 AM – 8:30 PM',
  upi_id = 'gokarnaride@upi',
  upi_payee_name = 'Gokarna Ride (demo)',
  billing_mode = 'rolling_24h', grace_minutes = 60, partial_day_mode = 'half_day', half_day_max_hours = 6,
  min_rental_hours = 12, max_rental_days = 45, min_lead_minutes = 60, turnaround_minutes = 30,
  late_fee_per_hour = 75, late_fee_cap_per_day = 600,
  quotation_validity_hours = 24, hold_expiry_hours = 6, hold_expiry_action = 'expire', auto_confirm_on_payment = true,
  advance_percent = 30, advance_min_amount = 200,
  balance_policy = 'Pay 30% in advance by UPI to confirm. The balance is collected at pickup or delivery, by cash or UPI.',
  delivery_enabled = true, delivery_max_radius_km = 12, delivery_min_hours = 24,
  delivery_slots = '["07:30-09:30","09:30-11:30","11:30-13:30","15:00-17:00","17:00-19:00"]',
  collection_slots = '["07:30-09:30","09:30-11:30","11:30-13:30","15:00-17:00","17:00-19:00"]',
  pickup_instructions = 'Bring your original driving licence and a government photo ID (Aadhaar, passport or voter ID). We inspect the scooter with you, note the fuel level and odometer, and hand over helmets.',
  return_instructions = 'Return the scooter to the shop (or be at the agreed collection point) on time with the same fuel level. Late returns beyond the grace period are charged per hour as per the rental terms.',
  cancellation_policy = 'Free cancellation up to 24 hours before pickup. Cancellations within 24 hours may forfeit the advance. Refunds are processed to the original UPI account within 3–5 working days. (Demo policy — replace with your own.)',
  rental_terms = 'Riders must be 18+ with a valid driving licence for the vehicle class. Helmets are compulsory. Fuel is not included. The renter is responsible for traffic fines and for damage caused during the rental. (Demo terms — replace with your own.)',
  required_documents = 'Original driving licence (two-wheeler) and one government photo ID for each rider.',
  about_story = 'We are a local, family-run rental shop in Gokarna. Every scooter in our fleet is owned and serviced by us, so you always deal directly with the people who look after your ride. (Demo copy — replace with your story.)',
  hero_image_url = '/images/hero/gokarna-hero.jpg'
where id = 1;

-- Every row has a fixed id. The hosted demo builds this database separately on each server, and a page
-- from one server must still work when the next request reaches another.
insert into public.vehicle_categories (id, name, slug, vehicle_type, description, sort_order) values
  ('11111111-0000-4000-8000-000000000001', 'Scooters', 'scooters', 'scooter', 'Easy automatic scooters for beach hopping.', 1),
  ('11111111-0000-4000-8000-000000000002', 'Motorcycles', 'motorcycles', 'motorcycle', 'Geared bikes for longer rides into the Ghats.', 2);

insert into public.vehicles (id, category_id, name, slug, brand, model, vehicle_type, transmission, engine_cc, seats, helmets_included,
  mileage_kmpl, fuel_capacity_l, top_speed_kmph, weight_kg, description, features, base_daily_rate, hourly_rate, weekly_rate, monthly_rate,
  security_deposit, is_featured, display_order) values
('22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000001', 'Honda Activa 6G', 'honda-activa-6g', 'Honda', 'Activa 6G',
 'scooter', 'automatic', 110, 2, 2, 50, 5.3, 85, 106,
 'India''s favourite everyday scooter — light, frugal and easy for first-time riders on Gokarna''s beach roads.',
 '{Under-seat storage,Two helmets,Phone holder mount,Easy handling}', 450, 60, 2700, 9000, 1000, true, 1),
('22222222-0000-4000-8000-000000000002', '11111111-0000-4000-8000-000000000001', 'TVS Jupiter', 'tvs-jupiter', 'TVS', 'Jupiter 110',
 'scooter', 'automatic', 110, 2, 2, 50, 5.1, 82, 107,
 'Comfortable seat, big floorboard and a smooth ride — a relaxed choice for two riders.',
 '{Wide seat,Front glovebox,USB charging,Two helmets}', 450, 60, 2700, 9000, 1000, true, 2),
('22222222-0000-4000-8000-000000000003', '11111111-0000-4000-8000-000000000001', 'Honda Dio', 'honda-dio', 'Honda', 'Dio 110',
 'scooter', 'automatic', 110, 2, 2, 48, 5.3, 83, 105,
 'Sporty styling with the same easy Honda engine — great for a couple exploring the coves.',
 '{Sporty styling,LED headlamp,Two helmets}', 450, 60, 2700, null, 1000, false, 3),
('22222222-0000-4000-8000-000000000004', '11111111-0000-4000-8000-000000000001', 'TVS Ntorq 125', 'tvs-ntorq-125', 'TVS', 'Ntorq 125',
 'scooter', 'automatic', 125, 2, 2, 45, 5.8, 95, 116,
 'A peppier 125cc scooter with extra punch for the climb to Om Beach and the highway to Mirjan Fort.',
 '{125cc performance,Digital console,Two helmets}', 550, 70, 3300, null, 1500, true, 4),
('22222222-0000-4000-8000-000000000005', '11111111-0000-4000-8000-000000000001', 'Suzuki Access 125', 'suzuki-access-125', 'Suzuki', 'Access 125',
 'scooter', 'automatic', 125, 2, 2, 50, 5.0, 90, 104,
 'Refined and comfortable 125cc scooter — a reliable all-rounder for day trips.',
 '{125cc engine,Large storage,Two helmets}', 500, 65, 3000, null, 1200, false, 5),
('22222222-0000-4000-8000-000000000006', '11111111-0000-4000-8000-000000000002', 'Royal Enfield Classic 350', 'royal-enfield-classic-350', 'Royal Enfield', 'Classic 350',
 'motorcycle', 'manual', 349, 2, 2, 35, 13, 115, 195,
 'For experienced riders heading into the Western Ghats — Yana and Vibhuti Falls make a perfect day ride.',
 '{350cc thump,Highway comfort,Two helmets,Experienced riders only}', 1200, null, 7500, null, 3000, false, 6);

-- Fleet units (registration numbers are illustrative)
insert into public.fleet_units (id, vehicle_id, registration_number, color, year, odometer_km, nickname) values
('33333333-0000-4000-8000-000000000001', '22222222-0000-4000-8000-000000000001', 'KA-30-AB-1101', 'Pearl White', 2023, 8120, 'Activa 1'),
('33333333-0000-4000-8000-000000000002', '22222222-0000-4000-8000-000000000001', 'KA-30-AB-1102', 'Matte Grey', 2023, 10450, 'Activa 2'),
('33333333-0000-4000-8000-000000000003', '22222222-0000-4000-8000-000000000001', 'KA-30-AB-1103', 'Rebel Red', 2024, 4210, 'Activa 3'),
('33333333-0000-4000-8000-000000000004', '22222222-0000-4000-8000-000000000002', 'KA-30-AC-2201', 'Titanium Grey', 2023, 9300, 'Jupiter 1'),
('33333333-0000-4000-8000-000000000005', '22222222-0000-4000-8000-000000000002', 'KA-30-AC-2202', 'Mint Blue', 2024, 3900, 'Jupiter 2'),
('33333333-0000-4000-8000-000000000006', '22222222-0000-4000-8000-000000000003', 'KA-30-AD-3301', 'Sports Red', 2023, 11800, 'Dio 1'),
('33333333-0000-4000-8000-000000000007', '22222222-0000-4000-8000-000000000004', 'KA-30-AE-4401', 'Race Yellow', 2024, 5100, 'Ntorq 1'),
('33333333-0000-4000-8000-000000000008', '22222222-0000-4000-8000-000000000004', 'KA-30-AE-4402', 'Stealth Black', 2024, 2800, 'Ntorq 2'),
('33333333-0000-4000-8000-000000000009', '22222222-0000-4000-8000-000000000005', 'KA-30-AF-5501', 'Pearl Blue', 2023, 7600, 'Access 1'),
('33333333-0000-4000-8000-000000000010', '22222222-0000-4000-8000-000000000006', 'KA-30-AG-6601', 'Signals Desert Sand', 2023, 15200, 'Classic 1');

insert into public.vehicle_images (id, vehicle_id, url, alt, sort_order, is_primary) values
('44444444-0000-4000-8000-000000000001', '22222222-0000-4000-8000-000000000001', '/images/fleet/honda-activa.jpg', 'Honda Activa scooter parked outdoors', 0, true),
('44444444-0000-4000-8000-000000000002', '22222222-0000-4000-8000-000000000002', '/images/fleet/tvs-jupiter.jpg', 'TVS Jupiter scooter', 0, true),
('44444444-0000-4000-8000-000000000003', '22222222-0000-4000-8000-000000000003', '/images/fleet/honda-dio.jpg', 'Honda Dio scooter', 0, true),
('44444444-0000-4000-8000-000000000004', '22222222-0000-4000-8000-000000000004', '/images/fleet/tvs-ntorq.jpg', 'TVS Ntorq 125 scooter', 0, true),
('44444444-0000-4000-8000-000000000005', '22222222-0000-4000-8000-000000000005', '/images/fleet/suzuki-access.jpg', 'Suzuki Access 125 scooter', 0, true),
('44444444-0000-4000-8000-000000000006', '22222222-0000-4000-8000-000000000006', '/images/fleet/royal-enfield-classic.jpg', 'Royal Enfield Classic 350 motorcycle', 0, true);

-- Delivery zones (admin-defined; delivery fees never depend on client coordinates)
insert into public.delivery_zones (id, name, description, areas, approx_distance_km, delivery_fee, collection_fee, sort_order) values
('55555555-0000-4000-8000-000000000001', 'Gokarna town', 'Hotels and homestays within the town and near Main Beach.', '{Main Beach,Car Street,Bus stand area}', 2, 100, 100, 1),
('55555555-0000-4000-8000-000000000002', 'Kudle & Om Beach', 'Resorts and guesthouses along the Kudle and Om Beach roads.', '{Kudle Beach road,Om Beach road}', 6, 150, 150, 2),
('55555555-0000-4000-8000-000000000003', 'Outer Gokarna', 'Stays towards Bankikodla, Hiregutti and the highway junction.', '{Bankikodla,Hiregutti,NH66 junction}', 12, 250, 250, 3);

insert into public.rental_extras (id, name, description, price, per_day, max_quantity, sort_order) values
('66666666-0000-4000-8000-000000000001', 'Extra helmet', 'Additional ISI-certified helmet for a pillion rider.', 50, true, 1, 1),
('66666666-0000-4000-8000-000000000002', 'Phone holder', 'Handlebar phone mount for navigation.', 30, true, 1, 2),
('66666666-0000-4000-8000-000000000003', 'Rain poncho', 'Lightweight poncho — keep it.', 120, false, 2, 3);

-- Pricing rules (demo)
insert into public.pricing_rules (id, name, rule_type, adjustment, value, days_of_week, start_date, end_date, priority, notes) values
('77777777-0000-4000-8000-000000000001', 'Weekend rate', 'weekend', 'percent', 15, '{0,5,6}', null, null, 10, 'Fri–Sun demand'),
('77777777-0000-4000-8000-000000000002', 'Monsoon offer', 'season', 'percent', -20, null, '2027-06-01', '2027-09-15', 20, 'Low season'),
('77777777-0000-4000-8000-000000000003', 'Christmas & New Year peak', 'festival', 'percent', 40, null, '2026-12-22', '2027-01-02', 50, 'Peak holiday demand'),
('77777777-0000-4000-8000-000000000004', 'Shivaratri weekend', 'festival', 'percent', 30, null, '2027-03-05', '2027-03-08', 50, 'Temple festival crowds');
insert into public.pricing_rules (id, name, rule_type, adjustment, value, min_days, priority, notes) values
('77777777-0000-4000-8000-000000000005', 'Long rental discount', 'duration_discount', 'percent', 10, 5, 0, '10% off rentals of 5 days or more');

insert into public.coupons (id, code, description, discount_type, value, max_discount, min_days, is_active) values
('88888888-0000-4000-8000-000000000001', 'WELCOME10', '10% off your first ride (max ₹200)', 'percent', 10, 200, 1, true);

insert into public.faqs (id, question, answer, category, sort_order) values
('99999999-0000-4000-8000-000000000001', 'What documents are required?', 'An original two-wheeler driving licence and one government photo ID (Aadhaar, passport or voter ID) for every rider. We verify the originals at pickup.', 'documents', 1),
('99999999-0000-4000-8000-000000000002', 'Is a driving licence mandatory?', 'Yes. Indian law requires a valid licence for the vehicle class you ride. International visitors need an International Driving Permit along with their home licence.', 'documents', 2),
('99999999-0000-4000-8000-000000000003', 'Is fuel included?', 'Fuel is not included. Scooters are handed over with the fuel level recorded, and should be returned with the same level.', 'rental', 3),
('99999999-0000-4000-8000-000000000004', 'Is a helmet provided?', 'Yes — helmets are provided with every scooter as listed on each vehicle. An extra helmet can be added at booking.', 'rental', 4),
('99999999-0000-4000-8000-000000000005', 'What is the security deposit?', 'Each vehicle has a refundable security deposit shown in your quotation. It is collected at pickup and refunded after the return inspection, minus any agreed deductions.', 'payments', 5),
('99999999-0000-4000-8000-000000000006', 'What happens if I return late?', 'There is a short grace period. After that, late returns are charged per hour as shown in the rental terms. Please message us early if you are running late.', 'rental', 6),
('99999999-0000-4000-8000-000000000007', 'Can I extend my rental?', 'Usually, yes — message us on WhatsApp before your return time. Extensions depend on availability and are priced at the rates for the extra days.', 'rental', 7),
('99999999-0000-4000-8000-000000000008', 'What happens if the vehicle breaks down?', 'Call or WhatsApp us straight away with your location. We will guide you, arrange help or a replacement where possible. Do not attempt major repairs yourself.', 'support', 8),
('99999999-0000-4000-8000-000000000009', 'Can I cancel my booking?', 'Yes. Use "My Booking" to send a cancellation request, or WhatsApp us with your booking reference. Refunds follow our cancellation policy.', 'payments', 9),
('99999999-0000-4000-8000-000000000010', 'Is pickup and drop available?', 'Yes, within our delivery zones. Choose hotel delivery when booking; the delivery and collection charges for your zone appear in the quotation.', 'delivery', 10);

insert into public.trust_points (id, title, description, icon, sort_order, is_published) values
('aaaaaaaa-0000-4000-8000-000000000001', 'Our own, well-maintained fleet', 'Every scooter is owned and serviced by us — no middlemen, no surprises.', 'wrench', 1, true),
('aaaaaaaa-0000-4000-8000-000000000002', 'Transparent pricing', 'See the full itemised quotation, day by day, before you request a booking.', 'receipt', 2, true),
('aaaaaaaa-0000-4000-8000-000000000003', 'Easy online booking', 'Choose your dates, get an instant quote and request your scooter in minutes.', 'mouse-pointer-click', 3, true),
('aaaaaaaa-0000-4000-8000-000000000004', 'Helmets included', 'Helmets come with every scooter as listed on the vehicle.', 'hard-hat', 4, true),
('aaaaaaaa-0000-4000-8000-000000000005', 'Flexible pickup', 'Collect from our shop or get the scooter delivered to your stay.', 'map-pin', 5, true),
('aaaaaaaa-0000-4000-8000-000000000006', 'Local assistance', 'We live here — ask us about routes, tides and the best sunset spots.', 'compass', 6, true),
('aaaaaaaa-0000-4000-8000-000000000007', 'Reliable support', 'Reach us on WhatsApp or phone throughout your rental.', 'life-buoy', 7, true);

insert into public.gallery_images (id, url, caption, category, credit, sort_order) values
('bbbbbbbb-0000-4000-8000-000000000001', '/images/gallery/om-beach-coves.jpg', 'Om Beach from the headland', 'gokarna', 'Sourabh.biswas003, CC BY-SA 4.0, via Wikimedia Commons', 1),
('bbbbbbbb-0000-4000-8000-000000000002', '/images/gallery/paradise-trail.jpg', 'On the trail to Paradise Beach', 'gokarna', 'Sourabh.biswas003, CC BY-SA 4.0, via Wikimedia Commons', 2),
('bbbbbbbb-0000-4000-8000-000000000003', '/images/gallery/gokarna-town.jpg', 'Gokarna town', 'gokarna', 'Uleli, CC BY-SA 3.0, via Wikimedia Commons', 3),
('bbbbbbbb-0000-4000-8000-000000000004', '/images/gallery/near-om-beach.jpg', 'Coastline near Om Beach', 'gokarna', 'Palmsandbeaches, CC BY-SA 4.0, via Wikimedia Commons', 4),
('bbbbbbbb-0000-4000-8000-000000000005', '/images/gallery/mirjan-fort.jpg', 'Mirjan Fort', 'gokarna', 'Nagamani L E, CC BY-SA 4.0, via Wikimedia Commons', 5),
('bbbbbbbb-0000-4000-8000-000000000006', '/images/gallery/salt-pans.jpg', 'Salt pans near Gokarna', 'gokarna', 'Microrao, CC BY-SA 4.0, via Wikimedia Commons', 6),
('bbbbbbbb-0000-4000-8000-000000000007', '/images/gallery/yana-rocks.jpg', 'The rocks at Yana', 'gokarna', 'Mike Prince, CC BY 2.0, via Wikimedia Commons', 7),
('bbbbbbbb-0000-4000-8000-000000000008', '/images/gallery/om-beach-shore.jpg', 'Evening on Om Beach', 'gokarna', 'Sourabh.biswas003, CC BY-SA 4.0, via Wikimedia Commons', 8),
('bbbbbbbb-0000-4000-8000-000000000009', '/images/fleet/honda-activa.jpg', 'Ready to ride', 'fleet', 'Bssasidhar, CC0, via Wikimedia Commons', 9);
