# Gokarna Ride — scooter rental platform

A booking and operations platform for a single-owner scooter and motorcycle rental shop in Gokarna, Karnataka. Every vehicle belongs to the business. It is not a marketplace.

- **Customer website** (responsive and installable as a PWA): the fleet with live prices, a booking request flow with an itemised quotation, hotel delivery or shop pickup, booking tracking, Gokarna sightseeing guides and itineraries, reviews, gallery and FAQ.
- **Admin dashboard** (`/admin`): request approval, temporary vehicle holds, manual UPI or cash payment verification, delivery tasks, handover and return inspection, deposits and refunds, dynamic pricing calendar and rules, fleet units and maintenance, customers, coupons, content, reports with CSV export, staff and permissions, business settings and audit logs.

Stack: Next.js 16 (App Router, TypeScript strict), Tailwind CSS v4, shadcn/ui (Base UI), Lucide, GSAP + ScrollTrigger, Motion, Lenis, Supabase (Postgres, Auth, Storage, RLS), Vercel.

---

## 0. Demo mode (no backend needed)

When `NEXT_PUBLIC_SUPABASE_URL` is not set (or `NEXT_PUBLIC_DEMO_MODE=true`), the app runs as a **self-contained demo**: deploy it to Vercel with no environment variables at all.

- Postgres runs inside the server process ([PGlite](https://pglite.dev)). At startup it replays the real `supabase/migrations` and `supabase/seed.sql`, so the schema, RLS policies and booking functions are the same ones production uses. A small adapter in `src/lib/demo` answers the app's Supabase calls: queries, RPCs, sign-in and file storage.
- `src/lib/demo/seed.ts` adds demo accounts and 13 bookings in every stage: new requests, held, payment awaiting verification, confirmed, active, overdue, completed, cancelled and rejected. They are created through the real booking functions, with dates relative to today.
- **Data is in memory.** It resets when the server restarts and at least every 24 h (`DEMO_RESET_HOURS`). On Vercel several server instances can run at once, and each has its own copy, so a change made on one may not show on another. The demo data itself has the same ids, booking references and pass codes on every instance, so a page from one works with the next. That is fine for a demo; a real business needs Supabase (section 4).
- Demo sign-ins (shown on the login pages of a demo deployment):

  | Who | Email | Password |
  | --- | --- | --- |
  | Owner (super admin) | `admin@gokarnaride.local` | `Gokarna@123` |
  | Staff | `staff@gokarnaride.local` | `Staff@12345` |
  | Customer | `rider@gokarnaride.local` | `Rider@12345` |
  | Guest | "Continue as guest" button | read-only: every database write is refused |

- The site shows a small "Demo" notice, and My Booking suggests a confirmed demo booking so visitors can open a rental pass.
- Optional: set `DEMO_SESSION_SECRET` to any long random string so demo session cookies are signed with your own key.
- These accounts exist only in the demo database. Setting the Supabase variables turns demo mode off completely.

`tests/booking-flow.test.ts` runs the full booking lifecycle against both the local Supabase stack and the demo database.

---

## 1. Run it locally

Requirements: Node 20+ and Docker Desktop (running).

```bash
npm install
cp .env.example .env.local      # then fill in the values printed by `supabase start` (see below)
npm run setup:local             # starts Supabase, applies migrations + demo seed, creates dev accounts
npm run dev                     # http://localhost:3000  ·  admin: http://localhost:3000/admin
```

`npx supabase status -o env` prints the local `API_URL`, `ANON_KEY` and `SERVICE_ROLE_KEY`. Put them into `.env.local` as `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY`.

Useful commands:

| Command | What it does |
|---|---|
| `npm run db:start` / `npx supabase stop` | Start or stop the local Supabase containers |
| `npm run db:reset` | Re-create the database from `supabase/migrations` and `supabase/seed.sql` (also deletes the dev accounts, so run `npm run seed:users` again) |
| `npm run seed:users` | Create the development admin and staff accounts |
| `npm test` | Pricing-engine unit tests and the end-to-end booking lifecycle test against the local database (the latter is skipped when the local stack isn't running) |
| `npm run typecheck`, `npm run lint`, `npm run build` | Static checks and the production build |

### Development login credentials (local only)

| Role | Email | Password |
|---|---|---|
| Super Admin | `admin@gokarnaride.local` | `Gokarna@123` |
| Staff (record payments, view all bookings, manage deliveries) | `staff@gokarnaride.local` | `Staff@12345` |

These accounts exist only after `npm run seed:users`. The seed script **refuses to run against a non-local Supabase URL** or with `NODE_ENV=production`, and you can override the emails and passwords with the `DEV_*` variables in `.env.example`. The accounts are flagged as development seed accounts: the admin panel shows a warning while any of them is active, and **Staff → "Disable all development seed accounts"** turns them off before go-live.

---

## 2. Environment variables

| Variable | Required | Where | Purpose |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | yes | browser + server | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | browser + server | Anon/publishable key. Safe to expose, because RLS protects all data |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | **server only** | Used only in server code (`src/lib/supabase/admin.ts`, marked `server-only`) for public booking requests and lookups. Never prefix it with `NEXT_PUBLIC_` |
| `NEXT_PUBLIC_SITE_URL` | yes | both | Canonical URL for metadata, sitemap and links |
| `CRON_SECRET` | yes (prod) | server | Bearer secret for `/api/cron/release-holds` (Vercel Cron sends it automatically) |
| `WHATSAPP_CLOUD_API_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | optional | server | Turns on "Send via API" for WhatsApp templates. Without them the app uses click-to-chat links only |
| `RESEND_API_KEY`, `EMAIL_FROM` | optional | server | Booking emails through Resend. Skipped when empty |

---

## 3. Database

All schema lives in `supabase/migrations` and is applied in order:

1. `…0100_schema.sql`: tables, enums and indexes. Vehicles (models with pricing) are separate from **fleet units** (registered vehicles). `vehicle_availability` is the booking ledger. A GiST **exclusion constraint** (`unit_id WITH =, period WITH &&`) makes double-booking impossible, even under concurrent requests.
2. `…0200_functions.sql`: the booking state machine as `SECURITY DEFINER` functions with role and permission checks inside them (`approve_booking`, `record_payment`, `verify_payment`, `start_rental`, `complete_return`, `complete_booking`, `cancel_booking`, `extend_booking`, …), plus triggers for status history, audit logs and payment status.
3. `…0300_rls.sql`: Row Level Security on every table.
4. `…0400_storage.sql`: the public `media` bucket and the private `rental-private` bucket (ID documents, receipts and inspection photos, served only through 5-minute signed URLs).
5. `…0500_default_content.sql`: WhatsApp templates, the 9 Gokarna destinations and 3 itineraries.
6. `…0600_deposit_settlement.sql`: amounts deducted from a security deposit are recorded as a verified settlement payment, so balances and reports stay correct.
7. `…0700_trusted_sessions.sql`: lets direct database-owner sessions (the Supabase SQL editor) do privileged bootstrap tasks such as creating the first super admin. API requests can never match this.
8. `…0800_rental_pass.sql`: gives every booking an unguessable `pass_token` for the rental pass QR code, returns it to the customer only once the booking is confirmed, and adds the pass link to the "booking confirmed" WhatsApp template.

`supabase/seed.sql` holds **demo data for development only**: settings, 6 vehicles and 10 units, delivery zones, extras, pricing rules (weekend, festival, monsoon, long-rental), a coupon, FAQs, trust points and gallery entries. Every price, policy and contact detail in it is a placeholder that you edit in the admin panel. No reviews are seeded.

### Booking lifecycle

`new_request → (quotation_sent) → awaiting_payment` (admin approves; a unit is **held** until `hold_expires_at`) `→ confirmed` (advance verified; the hold becomes a reservation) `→ handed_over → active → returned` (inspection, late fee, extras, deposit deduction) `→ completed`. Side exits: `rejected`, `cancelled`, `no_show`, `expired`.

- A request never reserves a vehicle. Only admin approval does.
- Recording a payment never confirms anything. Only a **verified** payment counts, and UPI payments require a UTR. Opening a WhatsApp link is logged as "link opened", not "sent".
- Holds expire automatically: when the admin panel loads, when another booking is approved, and through the daily cron.
- Prices are always computed on the server (`src/features/pricing/engine.ts`) from admin-managed data. Each booking keeps versioned price snapshots, so a later price change never alters an existing booking.

### Rental pass (QR check-in)

Once a booking is **confirmed** (advance verified), My Booking shows the customer a **rental pass** with a QR code, their booking reference, pickup details and what is still to pay. They can save the QR or print or save the pass as a PDF. The "booking confirmed" WhatsApp message links to it.

At pickup, staff scan the QR with **Admin → Scan pass** (camera in the browser) or with the phone's own camera app. Either way it opens `/admin/scan/<token>`, which:

- requires a signed-in staff account. If the session has expired, staff sign in and land back on the scanned pass;
- reads the **live** booking, never anything printed on the pass. A screenshot of an unpaid, cancelled or fake pass shows a red "do not hand over" verdict;
- shows the customer, vehicle and number plate, the balance and deposit still to collect, and a reminder to check the licence and ID;
- has one button to the next step: handover, return inspection or deposit settlement.

If a QR won't scan, enter the booking reference on the same page.

`tests/booking-flow.test.ts` runs this whole lifecycle (plus role checks for anonymous visitors and staff) against the real database.

---

## 4. Deploy (Supabase + Vercel)

1. **Create a Supabase project** (region: Mumbai `ap-south-1` is closest to Gokarna).
2. Link and push the schema **without the demo seed**:
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push            # applies supabase/migrations only; seed.sql is NOT pushed
   ```
3. In Supabase → Authentication:
   - Set **Site URL** to your domain and add `https://<domain>/**` to redirect URLs.
   - Configure SMTP (or keep the built-in sender for low volume) if customers will sign up for accounts.
4. **Create the first super admin** for production. Do not use the dev seed. In Supabase → Authentication → Users → *Add user* (with a strong password), then run in the SQL editor:
   ```sql
   update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role":"super_admin"}' where email = 'owner@yourdomain.com';
   update public.profiles set role = 'super_admin' where email = 'owner@yourdomain.com';
   ```
   Add further staff from **Admin → Staff** (they get a one-time temporary password and must change it at first sign-in).
5. **Import the project into Vercel** and set the environment variables from section 2. Generate `CRON_SECRET` with `openssl rand -hex 32`.
6. Deploy. `vercel.json` schedules `/api/cron/release-holds` daily, which is the limit on the Hobby plan. On Pro you can change it to every 15 minutes (`*/15 * * * *`). Holds are also released on demand, so the cron is only a safety net.
7. Add your domain in Vercel, then set `NEXT_PUBLIC_SITE_URL` to it and redeploy.

### Go-live checklist

- [ ] Admin → Settings: business name, phone, **WhatsApp number**, UPI ID, address, map pin, opening hours, billing mode, grace period, late fees, hold expiry, advance %, delivery slots, and all policy texts.
- [ ] Admin → Fleet: your real vehicles, photos, registration numbers, insurance and PUC dates. Remove the demo vehicles.
- [ ] Admin → Pricing: base rates, weekend and festival rules, delivery zones and fees, extras.
- [ ] Admin → Content: FAQs, gallery, and **only verified** trust points. Review the WhatsApp templates.
- [ ] Admin → Sightseeing: check the distances, travel times and access notes (seeded values are approximate).
- [ ] Replace the placeholder policies with your own cancellation policy and rental terms.
- [ ] Confirm no development seed accounts exist in production (Admin → Staff).
- [ ] Turn on Supabase backups (PITR on paid plans) and review Auth rate limits.

---

## 5. Integrations still needed from third parties

| Integration | Status | What you need |
|---|---|---|
| WhatsApp click-to-chat | ✅ works now | Only your WhatsApp number in Settings |
| WhatsApp Business **Cloud API** (automatic sending) | Ready, off | A Meta Business account, a verified WhatsApp Business number, a permanent access token and a phone number ID, plus Meta-approved message templates for business-initiated messages outside the 24-hour window |
| Email notifications | Ready, off | A Resend account, a verified sending domain, `RESEND_API_KEY` and `EMAIL_FROM` |
| Online payments (Razorpay/Cashfree/PhonePe) | Not built (out of scope) | Payments are manual UPI or cash with admin verification. A gateway would need a merchant account plus webhook verification |
| SMS / WhatsApp OTP for booking lookup | Not built | Lookup uses reference + mobile with rate limiting. An OTP provider (MSG91, Twilio, …) would make it stronger |
| Distributed rate limiting | In-memory | Works per server instance. For multi-region traffic, plug in Upstash Redis in `src/lib/rate-limit.ts` |
| Google Maps | Not required | Maps use keyless Google Maps links and embeds. A Maps JavaScript API key is only needed for richer interactive maps |
| Error monitoring | Not configured | Optional, for example Sentry or Vercel Observability |

---

## 6. Project layout

```
src/app/(site)        customer website (home, scooters, book, explore, my-booking, …)
src/app/account       customer account area
src/app/admin         admin login + (panel) dashboard modules
src/app/api           cron + CSV export route handlers
src/features/*        domain logic: pricing engine, booking actions, admin actions, WhatsApp, …
src/lib               auth/roles, Supabase clients, formatting, time zone (Asia/Kolkata)
supabase/             migrations, demo seed, config
scripts/              dev seed accounts
tests/                database lifecycle tests
docs/ARCHITECTURE.md  conventions and the never-do list
```

## 7. Photo credits

The photos in `public/images` come from Wikimedia Commons under CC0, CC BY and CC BY-SA licences. Attribution appears on `/credits`, and `public/images/credits.json` lists the source of every file. Replace them with your own photos before launch where you can.
