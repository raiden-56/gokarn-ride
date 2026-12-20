-- =====================================================================
-- Gokarna Ride — default editable content shipped with the product
-- (WhatsApp templates, Gokarna destinations, sightseeing routes).
-- Everything here is editable from the admin panel. Distances and times
-- are approximate and should be reviewed by the business before launch.
-- =====================================================================

-- ---------- WhatsApp templates ----------
-- Placeholders: {{customer_name}} {{reference}} {{vehicle}} {{pickup}} {{return}}
-- {{pickup_method}} {{total}} {{advance}} {{deposit}} {{balance}} {{hold_expires}}
-- {{business_name}} {{shop_address}} {{shop_map}} {{upi_id}} {{tracking_url}}
-- {{delivery_address}} {{refund_amount}} {{new_return}} {{extension_amount}} {{business_phone}}
insert into public.whatsapp_templates (key, name, description, body) values
('request_received', 'Booking request received', 'Customer → business after submitting online, or business acknowledging a request.',
'Hi {{business_name}}, I have submitted a booking request.

Booking ref: *{{reference}}*
Name: {{customer_name}}
Vehicle: {{vehicle}}
Pickup: {{pickup}}
Return: {{return}}
Pickup method: {{pickup_method}}
Quoted amount: {{total}} (+ refundable deposit {{deposit}})

Please confirm availability. Thank you!'),
('quotation_sent', 'Quotation sent', 'Share the itemised quotation with the customer.',
'Hi {{customer_name}}, thank you for choosing {{business_name}}!

Here is your quotation for booking *{{reference}}*:
Vehicle: {{vehicle}}
Pickup: {{pickup}}
Return: {{return}}
Rental total: *{{total}}*
Refundable security deposit: {{deposit}}

This quotation is subject to availability until approved. Track your booking: {{tracking_url}}'),
('booking_approved', 'Booking approved – advance requested', 'Sent after admin approval; the vehicle is temporarily held.',
'Hi {{customer_name}}, good news! Your booking *{{reference}}* for the {{vehicle}} is approved and the vehicle is held for you until *{{hold_expires}}*.

To confirm, please pay the advance of *{{advance}}* via UPI to {{upi_id}} and share the transaction reference (UTR) here.

Your booking is confirmed only after we verify the payment.'),
('advance_reminder', 'Advance payment reminder', 'Reminder before the hold expires.',
'Hi {{customer_name}}, a quick reminder: the advance of *{{advance}}* for booking *{{reference}}* is still pending. The vehicle hold expires at {{hold_expires}}.

UPI: {{upi_id}}
Please share the UTR after paying so we can verify it.'),
('booking_confirmed', 'Booking confirmed', 'After the advance is verified.',
'Hi {{customer_name}}, your booking *{{reference}}* is *confirmed* ✅

Vehicle: {{vehicle}}
Pickup: {{pickup}} ({{pickup_method}})
Return: {{return}}
Balance due at pickup: {{balance}}
Refundable deposit: {{deposit}}

Your rental pass (show its QR code at pickup): {{tracking_url}}

Please carry your original driving licence and a government photo ID. See you in Gokarna!'),
('delivery_confirmation', 'Delivery scheduled', 'Confirm hotel / location delivery.',
'Hi {{customer_name}}, your {{vehicle}} (booking *{{reference}}*) will be delivered on {{pickup}} to:
{{delivery_address}}

Our staff will call you on arrival. Please keep your driving licence and ID ready for verification.'),
('pickup_instructions', 'Pickup instructions', 'Shop pickup directions and checklist.',
'Hi {{customer_name}}, here are your pickup details for booking *{{reference}}*:

Pickup: {{pickup}}
Shop: {{shop_address}}
Map: {{shop_map}}

Please bring your original driving licence, a government photo ID and the balance of {{balance}}. Call {{business_phone}} if you need help finding us.'),
('rental_extension', 'Rental extension', 'Confirm an extension and the additional amount.',
'Hi {{customer_name}}, your rental *{{reference}}* has been extended to *{{new_return}}*.
Additional amount: {{extension_amount}}
Updated total: {{total}}

Ride safe and enjoy Gokarna!'),
('return_reminder', 'Return reminder', 'Reminder before the scheduled return.',
'Hi {{customer_name}}, a friendly reminder that the {{vehicle}} (booking *{{reference}}*) is due back on *{{return}}*.

If you would like to extend, message us before the return time — extensions depend on availability. Late returns may attract charges as per our rental terms.'),
('deposit_refund', 'Deposit refund update', 'Inform the customer about the deposit refund.',
'Hi {{customer_name}}, thank you for riding with {{business_name}}!

Your security deposit refund of *{{refund_amount}}* for booking *{{reference}}* has been processed. Please allow time for it to reflect if paid via UPI/bank.'),
('booking_cancelled', 'Booking cancelled', 'Cancellation / rejection notice.',
'Hi {{customer_name}}, your booking *{{reference}}* has been cancelled. If you made a payment, we will contact you about the refund as per our cancellation policy.

We hope to see you in Gokarna another time.');

-- ---------- Destinations ----------
insert into public.destinations
  (slug, name, category, tagline, summary, description, hero_image_url, hero_image_credit, distance_km, travel_time,
   best_time, access_type, scooter_accessible, access_notes, safety_notes, parking_info, map_url, lat, lng, nearby, highlights, display_order)
values
('gokarna-main-beach', 'Gokarna Main Beach', 'beach', 'Where the temple town meets the sea',
 'The long town beach steps from the temple streets — sunsets, local life and fishing boats.',
 'Gokarna Main Beach stretches north from the temple town. It is busy with pilgrims taking a holy dip, local families in the evening and fishing boats at the northern end. It is the easiest beach to reach and a good starting point for the coastal trek south to Kudle Beach.',
 '/images/destinations/gokarna-beach.jpg', 'Photo: Adityamadhav83, CC BY 4.0, via Wikimedia Commons', 0.8, '5 min', 'October – March, evenings for sunset', 'road', true,
 'Reachable by road from the town centre. Park near the beach road and walk; temple-area lanes are narrow and often crowded.',
 'Strong currents during the monsoon (June–September). Swim only where lifeguards indicate it is safe, and never after dark.',
 'Limited two-wheeler parking near the beach entrance.',
 'https://www.google.com/maps/search/?api=1&query=Gokarna+Main+Beach', 14.5476, 74.3156,
 '{Mahabaleshwar Temple,Kudle Beach (trek)}', '{Sunset views,Temple town walk,Start of the beach trek}', 1),

('mahabaleshwar-temple', 'Mahabaleshwar Temple', 'temple', 'The heart of the temple town',
 'A revered Shiva temple, believed to house the Atmalinga, at the centre of Gokarna''s pilgrim streets.',
 'The Mahabaleshwar Temple is one of Karnataka''s most important Shiva shrines and the reason Gokarna is a pilgrimage town. The surrounding car street, ghats and smaller temples are best explored on foot. Visitors are expected to dress modestly; dress codes and photography rules apply inside the temple.',
 '', '', 0.5, '5 min', 'Early morning or evening; avoid peak festival crowds unless attending', 'road', true,
 'Ride to the edge of the old town and walk the last stretch — the temple lanes are narrow and pedestrian-heavy.',
 'Follow the temple''s dress code and rules. Keep footwear and belongings secure during festival crowds.',
 'Park outside the temple lanes; do not block narrow streets.',
 'https://www.google.com/maps/search/?api=1&query=Mahabaleshwar+Temple+Gokarna', 14.5436, 74.3176,
 '{Gokarna Main Beach,Koti Teertha}', '{Atmalinga shrine,Car street,Koti Teertha tank}', 2),

('kudle-beach', 'Kudle Beach', 'beach', 'A laid-back crescent below the cliffs',
 'A relaxed crescent beach with cafés, sunset views and a cliff-top approach.',
 'Kudle Beach sits just south of town, below a headland with views back over the coast. Cafés and guesthouses line the sand, making it a popular base for travellers. The road reaches the cliff top; from there a stepped path leads down to the beach.',
 '/images/destinations/kudle-beach.jpg', 'Photo: Happyshopper, CC BY 2.5, via Wikimedia Commons', 3, '10 min', 'October – March; sunsets year-round', 'road_and_trek', true,
 'Road access to the cliff-top parking, followed by a short but steep stepped walk down. Can also be reached on foot from Gokarna Main Beach over the headland (about 30–45 minutes).',
 'Steps can be slippery in the rain. Swim only in calm conditions and heed lifeguard flags.',
 'Two-wheeler parking at the top of the cliff path.',
 'https://www.google.com/maps/search/?api=1&query=Kudle+Beach+Gokarna', 14.5296, 74.3128,
 '{Om Beach,Gokarna Main Beach}', '{Sunset point,Beach cafés,Cliff-top views}', 3),

('om-beach', 'Om Beach', 'beach', 'Two coves shaped like the sacred symbol',
 'Gokarna''s most famous beach, whose twin coves trace the shape of the Om symbol.',
 'Om Beach is named for its two curving coves that together resemble the Om symbol from the headland above. It has shacks, water activities in season and calm corners for swimming when the sea allows. It is the gateway for the trek or boat ride to Half Moon and Paradise beaches.',
 '/images/destinations/om-beach.jpg',
 'Photo: Sourabh.biswas003, CC BY-SA 4.0, via Wikimedia Commons', 6.5, '15–20 min', 'October – March', 'road', true,
 'Paved road to the parking area above the beach, then a short walk down. Also connected to Kudle Beach by a coastal footpath (about 30 minutes).',
 'Rocky edges and rip currents — swim only in marked safe zones and avoid the water in rough seas or monsoon.',
 'Paid parking area near the beach access road.',
 'https://www.google.com/maps/search/?api=1&query=Om+Beach+Gokarna', 14.5195, 74.3235,
 '{Kudle Beach,Half Moon Beach (trek or boat)}', '{Om-shaped coves,Viewpoint,Boat rides in season}', 4),

('half-moon-beach', 'Half Moon Beach', 'beach', 'A secluded cove reached on foot or by boat',
 'A quiet, curved cove beyond Om Beach with no road access — walk the coastal trail or take a boat.',
 'Half Moon Beach is a small, secluded cove south of Om Beach. There is no road: you ride to Om Beach, park, and continue on a rocky coastal trail or by boat when the sea permits. Facilities are minimal, so carry water and plan to be back before dark.',
 '', '', 7.5, '20 min ride + 30–40 min trek', 'November – February; mornings are cooler for the trek', 'trek_or_boat', false,
 'Not reachable by scooter. Ride to Om Beach parking (about 6.5 km), then trek roughly 30–40 minutes over rocky headland paths, or take a boat from Om Beach when operating.',
 'Wear proper footwear; the trail is rocky and uneven. Avoid the trek in heavy rain and return before sunset. Boats depend on sea conditions.',
 'Park at Om Beach; there is no parking at Half Moon Beach.',
 'https://www.google.com/maps/search/?api=1&query=Half+Moon+Beach+Gokarna', 14.5137, 74.3243,
 '{Om Beach,Paradise Beach (trek)}', '{Secluded cove,Coastal trail,Quiet swimming in season}', 5),

('paradise-beach', 'Paradise Beach', 'beach', 'The far end of the coastal trail',
 'The remote last cove on the Gokarna coastal trail, reached only on foot or by boat.',
 'Paradise Beach (also called Full Moon Beach) is the most remote of Gokarna''s southern beaches, beyond Half Moon Beach. Reaching it is part of the adventure: a longer coastal trek or a boat ride from Om Beach. Local rules on overnight stays have changed over time — check current guidance before planning to stay.',
 '/images/destinations/paradise-beach.jpg',
 'Photo: Sourabh.biswas003, CC BY-SA 4.0, via Wikimedia Commons', 8.5, '20 min ride + 60–90 min trek', 'November – February', 'trek_or_boat', false,
 'Not reachable by scooter. Ride to Om Beach, then trek via Half Moon Beach (about 1–1.5 hours one way) or take a boat when the sea allows.',
 'Long, exposed trail with little shade — start early, carry water and return before dusk. Do not attempt the trek in monsoon conditions.',
 'Park at Om Beach.',
 'https://www.google.com/maps/search/?api=1&query=Paradise+Beach+Gokarna', 14.5086, 74.3242,
 '{Half Moon Beach,Om Beach}', '{Remote cove,Full coastal trail,Boat access in season}', 6),

('mirjan-fort', 'Mirjan Fort', 'fort', 'Laterite walls wrapped in green',
 'A moss-covered 16th-century laterite fort near Kumta, with moats, ramparts and watchtowers.',
 'Mirjan Fort is a well-preserved laterite fort on the banks of the Aghanashini river, associated with the 16th-century Queen Chennabhairadevi. Its double walls, moat, steps and watchtowers are especially atmospheric after the rains, when the stone is covered in moss.',
 '/images/destinations/mirjan-fort.jpg',
 'Photo: Sydzo, CC BY-SA 3.0, via Wikimedia Commons', 24, '40–50 min', 'September – February; mornings for photography', 'road', true,
 'Paved roads via the national highway towards Kumta. Parking near the fort entrance.',
 'Highway traffic — ride carefully, wear helmets and avoid riding after dark. Stone steps can be slippery after rain.',
 'Parking available near the entrance.',
 'https://www.google.com/maps/search/?api=1&query=Mirjan+Fort', 14.4915, 74.4196,
 '{Kumta,Aghanashini river}', '{Laterite ramparts,Moat and watchtowers,Monsoon greenery}', 7),

('yana-caves', 'Yana Caves', 'cave', 'Black karst towers in the Western Ghats',
 'Towering black limestone rock formations deep in the Sahyadri forest, with a cave shrine.',
 'Yana is known for two massive karst rock outcrops — Bhairaveshwara Shikhara and Mohini Shikhara — rising out of dense forest. A cave temple sits at the base of the larger rock. The drive climbs into the Western Ghats through forest roads.',
 '/images/destinations/yana-caves.jpg',
 'Photo: Ashok Vootla, CC BY-SA 4.0, via Wikimedia Commons', 52, '1.5–2 hours', 'October – February', 'road_and_trek', true,
 'Long ride on highway and ghat roads to the parking area, followed by a short forest walk with steps (around 15–20 minutes). Only for confident riders.',
 'Ghat roads have sharp bends and limited mobile network. Ride in daylight, check fuel before leaving Gokarna, and avoid during heavy monsoon. Leeches are common after rain.',
 'Parking near the start of the walking path.',
 'https://www.google.com/maps/search/?api=1&query=Yana+Caves', 14.5897, 74.5627,
 '{Vibhuti Falls,Sirsi road}', '{Karst rock towers,Cave shrine,Forest walk}', 8),

('vibhuti-falls', 'Vibhuti Falls', 'waterfall', 'A hidden cascade over limestone',
 'A forest waterfall tumbling over limestone, often combined with a Yana day trip.',
 'Vibhuti Falls drops over limestone rocks in the forest near Yana, forming a pool at its base. The approach involves a ride on rural roads and a short walk. It is at its fullest after the monsoon.',
 '/images/destinations/vibhuti-falls.jpg',
 'Photo: SachinRM, CC BY-SA 4.0, via Wikimedia Commons', 55, '1.5–2 hours', 'September – January (after the monsoon)', 'road_and_trek', true,
 'Road access to a parking point, then a short walk on a rough path (around 10–15 minutes). Combine with Yana Caves in a full day.',
 'Do not enter the water during monsoon or high flow; rocks are slippery. No lifeguards. Ride back before dark.',
 'Small parking area near the trail head.',
 'https://www.google.com/maps/search/?api=1&query=Vibhuti+Falls', 14.6236, 74.5418,
 '{Yana Caves}', '{Limestone cascade,Forest trail,Post-monsoon flow}', 9);

-- ---------- Sightseeing routes ----------
insert into public.sightseeing_routes (slug, title, duration, summary, stops, total_distance_km, tips, display_order) values
('half-day-beach-hop', 'Half-day beach hop', 'half_day',
 'Temple streets in the morning light, then a scooter run down the coast to Kudle and Om Beach for sunset.',
 '[{"destination_slug":"mahabaleshwar-temple","time":"07:30","title":"Morning at the temple","note":"Walk the car street before the crowds.","access":"road"},
   {"destination_slug":"gokarna-main-beach","time":"09:00","title":"Main Beach","note":"Breakfast near the beach road.","access":"road"},
   {"destination_slug":"kudle-beach","time":"14:30","title":"Kudle Beach","note":"Park at the cliff top and walk down.","access":"road_and_trek"},
   {"destination_slug":"om-beach","time":"17:00","title":"Sunset at Om Beach","note":"Catch the Om-shaped coves from the viewpoint.","access":"road"}]',
 12, '{Carry water and sunscreen,Helmets on for every ride — even short hops,Head back before dark on the cliff roads}', 1),
('one-day-coast-and-coves', 'One day: coast, coves and the coastal trail', 'one_day',
 'Ride to Om Beach, then trek to Half Moon and Paradise beaches before riding back to town for dinner.',
 '[{"destination_slug":"om-beach","time":"07:30","title":"Ride to Om Beach","note":"Park here for the day.","access":"road"},
   {"destination_slug":"half-moon-beach","time":"08:15","title":"Trek to Half Moon Beach","note":"No road access — 30–40 min on foot or by boat.","access":"trek_or_boat"},
   {"destination_slug":"paradise-beach","time":"10:00","title":"Continue to Paradise Beach","note":"Longer exposed trail; start early.","access":"trek_or_boat"},
   {"destination_slug":"om-beach","time":"14:30","title":"Back to Om Beach","note":"Lunch and rest; boats may run back in season.","access":"trek_or_boat"},
   {"destination_slug":"kudle-beach","time":"17:30","title":"Sunset at Kudle","note":"Short ride from Om Beach.","access":"road_and_trek"}]',
 18, '{Wear proper shoes for the rocky trail,Carry at least 2 litres of water per person,The scooter stays parked at Om Beach during the trek}', 2),
('two-day-gokarna-and-ghats', 'Two days: beaches, a fort and the Western Ghats', 'two_day',
 'Day one on the beaches and in the temple town; day two riding inland to Mirjan Fort, Yana Caves and Vibhuti Falls.',
 '[{"destination_slug":"mahabaleshwar-temple","time":"Day 1 · 07:30","title":"Temple town","note":"Explore on foot.","access":"road"},
   {"destination_slug":"kudle-beach","time":"Day 1 · 11:00","title":"Kudle Beach","note":"Cafés and a swim if the sea is calm.","access":"road_and_trek"},
   {"destination_slug":"om-beach","time":"Day 1 · 16:30","title":"Om Beach sunset","note":"","access":"road"},
   {"destination_slug":"mirjan-fort","time":"Day 2 · 07:30","title":"Mirjan Fort","note":"About 45 minutes on the highway.","access":"road"},
   {"destination_slug":"yana-caves","time":"Day 2 · 10:30","title":"Yana Caves","note":"Ghat roads — ride steadily, fuel up first.","access":"road_and_trek"},
   {"destination_slug":"vibhuti-falls","time":"Day 2 · 13:30","title":"Vibhuti Falls","note":"Short walk to the falls.","access":"road_and_trek"}]',
 140, '{Day two is a long ride — only for confident riders,Fill the tank in Kumta before heading into the ghats,Mobile signal is weak near Yana — download offline maps}', 3);
