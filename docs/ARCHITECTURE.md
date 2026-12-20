# Gokarna Ride — architecture & conventions

Single-owner scooter rental platform for Gokarna (Karnataka). Customers request
bookings online; admins approve, hold a vehicle, verify manual UPI/cash
payments, and run handover → return → completion. No marketplace, no
automatic payments.

## Stack (installed versions matter)

- **Next.js 16.5 App Router** — `src/proxy.ts` replaces middleware. `cacheComponents` is **off**:
  pages are dynamic by default; public content pages use `export const revalidate = 60`.
  `params`/`searchParams` are Promises (`await params`). Global helper types `PageProps<"/route/[slug]">`
  and `LayoutProps<"/route">` are generated (`npx next typegen`). Bundled docs: `node_modules/next/dist/docs/`.
- **React 19.3**, TypeScript strict, Tailwind v4 (tokens in `src/app/globals.css`).
- **shadcn/ui on Base UI** (`style: base-nova`, NOT Radix): there is **no `asChild`**.
  Use the `render` prop (`<DropdownMenuItem render={<Link href="/x" />}>`) or style a `<Link>`
  with `buttonVariants({ variant, size })` from `@/components/ui/button`.
  `Select` is Base UI: `<Select value onValueChange={(v) => ...}>` + `SelectTrigger/SelectValue/SelectContent/SelectItem value=...`.
  Dialog/Sheet: `open` + `onOpenChange`. Read the component file in `src/components/ui` before using it.
- **Zod 4** (`z.email()`, `z.uuid()`, `z.url()`; `error:` instead of `message:` for some params).
- **motion** (`import { motion } from "motion/react"`), **GSAP + ScrollTrigger**, **Lenis**, **lucide-react**, **recharts 3**, **sonner** (`toast`), **date-fns 4**.
- **Supabase** (Postgres 17, Auth, Storage). Local stack: `npx supabase start` (API 127.0.0.1:54321, DB 54322).

## Folders

```
src/app/(site)/...            public website (layout: header, footer, Lenis, WhatsApp button)
src/app/admin/login           admin sign-in
src/app/admin/(panel)/...     admin console (layout enforces role >= staff)
src/app/account/...           customer account area
src/app/api/...               route handlers (quote API, cron, CSV export)
src/features/<feature>/       business logic, server actions, feature components
src/components/ui             shadcn primitives (do not restyle globally)
src/components/site           website shell + motion primitives (motion.tsx: Reveal, SplitText, Magnetic, Parallax, Tilt, SmoothScroll)
src/components/admin          admin shell (PageHeader, StatCard, Panel), nav config
src/components/shared         StatusBadge + typed badges, SmartImage (designed fallback), QuoteBreakdown, Money, EmptyState
src/lib                       env, supabase clients, auth guards, action helpers, format, time, status metadata, rate limit
src/types/db.ts               row types for every table
supabase/migrations           schema, functions (booking engine), RLS, storage, default content
supabase/seed.sql             local demo data only
```

## Data access rules

| Need | Use |
|---|---|
| Public content in Server Components (vehicles, destinations, FAQs…) | `src/features/site/queries.ts` (anon client, RLS = published rows only) |
| Prices / quotes | **Only** `priceRequest()` (`src/features/booking/server.ts`) or `getVehicles()` (today's live rate). Never hardcode or compute prices in the client. |
| Admin pages (Server Components) | `await requireRole("staff" \| "admin" \| "super_admin", "/admin/...")` then `const supabase = await createClient()` (`@/lib/supabase/server`) — RLS applies as the user. |
| Mutations | Server actions (`"use server"`) wrapped in `runAction()` from `@/lib/action`, returning `ActionResult<T>`. First line: `await assertRole(...)` / `await assertPermission(...)`. Validate with zod. Call `revalidatePath(...)`. |
| Booking state changes | Only via `src/features/admin/booking-actions.ts` (wraps DB RPCs: approve_booking, confirm_booking, cancel_booking, record_payment, verify_payment, record_deposit, start_rental, complete_return, complete_booking, extend_booking, set_booking_quote, …). Do not update `bookings.status` directly. |
| Service-role client `@/lib/supabase/admin` | Server-only, only after validating input (public booking submission, lookups). Never in client components. |

Client components call server actions and show results with `toast.success/ toast.error`.
Pattern:

```tsx
const [pending, start] = useTransition();
start(async () => {
  const res = await approveBooking(id, unitId);
  res.ok ? toast.success(res.message ?? "Done") : toast.error(res.error);
});
```

Server actions refresh data via `revalidatePath`; client components may also call `router.refresh()`.

## Domain model (see `supabase/migrations/20261220000100_schema.sql`)

- `vehicles` = rentable **model listing** with its own pricing (e.g. "Honda Activa 6G").
  `fleet_units` = physical registered scooters of a vehicle. Customers book a vehicle; on approval the
  admin (or the system) assigns a **unit** and a temporary **hold** is placed on it.
- `vehicle_availability` = reservation ledger per unit (kinds hold/reservation/rental/maintenance) with a
  Postgres **exclusion constraint** — overlapping active entries for one unit are impossible.
- Booking statuses: new_request → (pending_confirmation | quotation_sent) → awaiting_payment (hold, expires)
  → confirmed (reservation) → handed_over → active (rental) → returned → completed; or cancelled / rejected / no_show / expired.
- Payment status is derived by DB triggers from **verified** payments & processed refunds. UPI payments
  start `pending` and need `payments.verify`. Deposits are tracked separately in `security_deposits`.
- Every status change is written to `booking_status_history` by trigger; price changes to
  `booking_price_snapshots`; manual quote changes to `pricing_overrides`; config changes to `audit_logs`.
- Roles: super_admin > admin > staff > customer. Staff extra permissions in `user_permissions`
  (`payments.record`, `payments.verify`, `bookings.view_all`, `deliveries.manage`, `customers.view_documents`).
- Pricing precedence per day: `pricing_calendar` (vehicle+date) > highest-priority live `pricing_rules` > `vehicles.base_daily_rate`.
  Engine: `src/features/pricing/engine.ts` (pure, tested in `engine.test.ts`).
- Time zone: Asia/Kolkata. Use `zonedDateTime(dateKey, "HH:mm")`, `localDateKey(date)`, `todayKey()` from `@/lib/time`
  and the formatters in `@/lib/format` (`formatINR`, `formatDateTime`, `formatDate`, `formatDateKey`, `formatPhone`).
- Status labels/tones: `@/lib/status`; badges: `@/components/shared/booking-status-badge`.
- WhatsApp: `whatsappLink(phone, text)`, `renderTemplate(body, vars)`, `bookingTemplateVars(...)` in
  `src/features/whatsapp/templates.ts`. Opening a link is never recorded as "sent" (use `logWhatsAppOpened`).

## Design language

Premium coastal editorial: sand background `bg-background` (#F6F3EB), deep green `text-primary`/`bg-primary`
(#176B59), gold `text-gold`/`bg-gold` (#D5A36B), charcoal `text-ink`, coral highlight `text-coral` (#E87545, sparingly).
Display font: `font-display` (Fraunces) for headings; body Manrope. Generous whitespace, `container-page` for width,
`eyebrow` for small overlines, rounded-2xl cards with subtle borders (`border bg-card`), no purple/blue gradients,
minimal glassmorphism. Respect `prefers-reduced-motion` (motion primitives already do). Mobile first; test at 375px.
Light mode default, dark mode via `.dark` tokens — use semantic classes (`bg-card`, `text-muted-foreground`) so both work.
Images: `SmartImage` (falls back to a designed placeholder when a URL is empty). Local photos live in `/public/images/...`.

## Things never to do

- Hardcode rental prices, fake reviews or ratings, or unverified business claims.
- Expose `SUPABASE_SERVICE_ROLE_KEY` or import `@/lib/supabase/admin` from client code.
- Claim a WhatsApp message was sent when only a link was opened.
- Mark a booking confirmed/paid without the RPCs (they check verified payments).
- Imply that Half Moon or Paradise Beach can be reached by scooter (use `ACCESS_TYPE` from `@/lib/status`).
