# Gym Management System — Kings Gym (MERN)

A web application that replaces the paper records of two gym branches: members,
plans, subscriptions (sell / renew / freeze / discounts), cash & transfer
payments with printable receipts, card check-in with instant green/orange/red
decisions, staff notifications, dashboards and reports, and an append-only
audit log. Built to the SRS v1.0 + Phase 2/3 addendum (Phase 1 scope, plus the
four cheap Phase 2 preparation fields from addendum §2.3).

## Stack

| Layer    | Technology |
|----------|------------|
| Frontend | React 18 + Vite (JavaScript), React Router, custom CSS design system |
| Backend  | Node.js + Express 4 (JavaScript) |
| Database | MongoDB + Mongoose 8 (money stored as Decimal128 — never floats) |
| Auth     | JWT in HTTP-only cookie sessions, bcrypt password hashing, login lockout |
| Jobs     | node-cron daily job (statuses, freeze ends, expiry alerts, 90-day purge) |

## Quick start

Requirements: **Node.js 18+** and **MongoDB** (Atlas free tier or local).

```bash
# 1. Server
cd server
cp .env.example .env        # set MONGO_URI + JWT_SECRET
npm install
npm run seed                # demo data: 2 branches, users, plans, 24 members
npm run dev                 # API on http://localhost:5000

# 2. Client (new terminal)
cd client
npm install
npm run dev                 # UI on http://localhost:5173 (proxies /api to :5000)
```

### MongoDB notes

- **Atlas (easiest):** create a free cluster, put its URI in `server/.env`.
- **Local:** transactions (atomic subscription+payment) need a replica set:
  `mongod --replSet rs0 --dbpath ./data` then `mongosh --eval "rs.initiate()"`.
  On a standalone Mongo the app still runs — it falls back to sequential
  writes with a console warning (fine for development).

### Demo logins (after `npm run seed`)

| Role | Login | Password | Scope |
|------|-------|----------|-------|
| Owner | `owner@kingsgym.et` | `Owner@123` | Both branches + combined |
| Receptionist | `recep1@kingsgym.et` | `Staff@123` | Kings Gym — Bole (G1) |
| Receptionist | `recep2@kingsgym.et` | `Staff@123` | Kings Gym — Piassa (G2) |
| Trainer | `trainer1@kingsgym.et` | `Trainer@123` | G1 (sessions in Phase 2) |

Seed members cover every state: active, expiring soon, expired, frozen, and a
scheduled future renewal — so dashboards, lists and check-in are alive at once.

## What is implemented (Phase 1)

**Auth & roles** — login by phone/email (FR-AUTH-01), 4 roles (02), owner
manages staff accounts (03), bcrypt ≥8 chars (04), change own password (05),
temporary passwords that force change at next login (06), lockout 5×15 min
(07), 30-min sliding session timeout (08), deactivated users rejected with
history kept (09), server-side role check on every request (10).

**Branches** — CRUD with name/code/address/phone (FR-BR-01), every record
belongs to one branch (02), staff pinned to their branch (03), owner switch
G1/G2/All incl. side-by-side comparison (04), separate member records per gym
(05), per-branch plans and prices (06), third branch = configuration only
(NFR-15).

**Members** — register with required name/phone/ID + optional photo/DOB/
gender/emergency/notes (FR-MEM-01), auto member code `G1-000123` (02), unique
phone per branch with duplicate protection (03), photo upload with automatic
browser-side resize (04), edits audit-logged (05), deactivate-never-delete
(06), partial search <1 s at 5k members (07), full profile (08), status
filters + sorting (09), CSV export (10), printable QR membership card (11),
logged reprints for lost cards (12).

**Plans** — per-branch EN/AM names, duration, price (FR-PLN-01), sold plans
deactivated not deleted (04), price changes never touch past sales (03, BR-04).

**Subscriptions** — sell/renew with end-date + price preview before saving
(FR-SUB-01), inclusive end date `start + duration − 1` (02, BR-01), early
renewal starts the day after the current end so no paid day is lost (03,
BR-02), statuses computed from dates + freezes by the daily job (05/06, BR-13),
no overlapping subscriptions (07, BR-03), one-click renew (08), cancel with
reason + audit (09).

**Freeze** — start/end dates + reason (FR-FRZ-01), check-in refused while
frozen (02), end date extended by days actually frozen (03, BR-06), early end
(04), min/max limits with owner override (05/06), freeze history (07).

**Discounts** — fixed ETB or percent with required reason (FR-DSC-01),
owner-configurable receptionist limit (02, AC-08), stored separately and shown
on receipts (03).

**Payments** — cash/transfer with reference required for transfers (FR-PAY-02,
BR-08, AC-03), sequential receipt numbers `R-G1-2026-000045` per branch/year
(03, BR-10), printable receipt (04, Appendix B), no edit/delete — owner void
with reason creates a reversing record (05, BR-09, AC-09), daily till summary
per receptionist (06), category + verification-status fields ready for Phase 2
(addendum 2.3).

**Check-in** — scanner-as-keyboard or typing (FR-CHK-01), photo/name/plan/days-
left with green/orange/red verdicts (02), entry only with active subscription
(03, BR-05), expired message + renew shortcut (04), frozen refusal (05),
duplicate-window (10), owner exception allow (11), auto-clear + refocus (12),
every scan logged incl. refusals (09), daily attendance list with counts (13).

**Notifications** — bell + unread counter (FR-NOT-01), daily job creates
7-day/1-day/expired alerts and the daily summary (02/03), owner alerts on
voids and large discounts (04), mark one/all read, 90-day purge (06).

**Dashboards & reports** — owner KPIs per branch or combined (FR-RPT-01),
side-by-side comparison (02), receptionist dashboard (03), filterable income
report with discounts and voids (04), member counts (05), expiring/expired
call list with phones (06), plan-sales report (08), CSV export everywhere
(09), strict branch separation (12).

**Audit log** — all listed actions with old/new values (FR-AUD-01/02),
owner-only view (03), append-only, ≥2 years (04).

**Settings** — gym name/logo/address/phone/receipt footer per branch +
expiring window, freeze limits, discount limit, session timeout, check-in
repeat window (FR-SET-01/02).

## Business-rule tests

```bash
cd server && npm test      # 10 pure-function tests: BR-01/02/06/13, check-in
                           # decisions, discounts, decimal money, phone formats
```

An end-to-end suite (in-memory MongoDB + real HTTP, 28 checks covering
AC-01…AC-13) was used during development and can be re-run from
`scripts/smoke.js` of the delivery workspace.

## Deliberate deviations (agreed with the client)

1. **MERN instead of Next.js/Prisma/PostgreSQL** — the SRS §9.2 names a
   Next.js stack; the client chose MERN. MongoDB transactions (replica set)
   provide the atomic subscription+payment save (NFR-10); money uses
   Decimal128.
2. **English-only UI** — FR-LOC (English + Amharic) is intentionally reduced
   to English for this release. Amharic name fields are kept in the data
   model (plans have `nameAm`), and all texts live in components ready for an
   i18n layer in a later release.
3. **`Scheduled` status added** — FR-SUB-03 creates renewals that start in the
   future; the SRS status list has no state for that, so `scheduled` is used
   and displayed (SRS statuses otherwise unchanged).
4. **Phase 2/3 features** — not built (portal, PT, lockers, verification
   queue, Ethiopian calendar, push). Their data preparations are in place.

## Project structure

```
server/
  src/
    config.js  db.js  server.js
    models/        Branch, User, Member, Plan, Subscription, Freeze,
                   Payment, Attendance, Notification, AuditLog, Counter
    middleware/    auth.js (JWT + RBAC + branch scope), error.js
    services/      subscription.js, checkin.js, payment.js, audit.js, notify.js
    routes/        auth, members, billing (plans/subscriptions/freeze),
                   payments, checkin, notifications, reports, admin, files
    jobs/daily.js  nightly statuses + alerts
    seed/seed.js   demo data
    utils/         dates.js (Addis business days), money.js (Decimal128),
                   validate.js, dbTx.js (transaction fallback)
    tests/rules.test.js
client/
  src/
    pages/         Login, Dashboard, CheckIn, Members, MemberForm,
                   MemberProfile, Payments, Plans, Staff, Branches, Reports,
                   Notifications, AuditLog
    components/    Layout (sidebar + bell), ui (badges/modals), Print
                   (receipt + membership card sheets)
    api.js  auth.jsx  styles.css
```

## Production checklist (when going live)

- Set a strong `JWT_SECRET`, `NODE_ENV=production` (secure cookies).
- Use a replica set (Atlas) so sales are transactional.
- Serve the client build (`npm run build` → static hosting or the same origin)
  behind HTTPS (NFR: TLS 1.2+).
- Back up the database daily and test restores (NFR-04/05, AC-14).
- Replace seed passwords and create the real staff accounts.
