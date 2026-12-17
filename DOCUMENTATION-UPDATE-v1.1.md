# Kings Gym Management System — Update v1.1

**Adds:** (A) Member Portal, (B) Trainer Training Packages
**Builds on:** DOCUMENTATION.md v1.0 (same stack: Node/Express/MongoDB, React/Vite/Ant Design)

---

## 0. Decisions Made (read first)

| # | Decision | Choice |
|---|---|---|
| D1 | Who creates a training package? | The **trainer** creates it in the Trainer module (`/trainer/packages`). It starts as `draft`, is submitted, and becomes sellable when the **owner approves** it (owner can edit the price). Owner can also create **gym-wide** packages with no trainer. |
| D2 | Who takes payment for a package? | **Receptionist / Owner only**, through the existing payments ledger. Trainers never handle money (matches current rule: trainers cannot see payments). |
| D3 | Where is a package sold? | Reception: Member profile → **"Sell training package"**. Member can also send a **purchase request** from the portal; reception completes it. |
| D4 | Where are credits tracked? | A `packagepurchases` record per sale, plus an append-only `creditledger`. |
| D5 | Member login | Members become `users` with `role: member` linked by `memberId`. Portal lives in the same React app under `/portal/*`. |
| D6 | One active plan rule | One **active workout plan** per member (enforced in `memberplans`). Multiple active package purchases are allowed (credits are consumed oldest-expiry first). |
| D7 | Credit deduction | On `completed` and `no_show`. Late cancellation (inside the branch window) also burns the credit. Cancelled outside the window returns it. |

> Confirm D1 and D7 with the gym owner before building. They are policy decisions, and everything below follows from them.

---

# PART A — MEMBER PORTAL

## A1. Purpose
Give each member a self-service view of their membership, workouts, sessions, progress, payments and notifications. It also closes the loop for trainer plans: members log workouts, and trainers see completion.

## A2. Account Creation and Login

**Schema change — `users`:**

| Field | Type | Notes |
|---|---|---|
| `memberId` | ObjectId → Member | Required when `role = member`. Unique (sparse). |
| `portalEnabled` | Boolean | Default false on members; set true when account is created. |

**How an account is created (two paths):**
1. **Reception creates it** — Member profile → "Create portal account". System generates a temp password (`mustChangePassword = true`) and shows it once / sends by SMS.
2. **Self-activation** — Member opens `/portal/activate`, enters phone + member code (e.g. `G1-000123`). System sends a 6-digit OTP by SMS; member sets a password. Rate-limit this (5 tries / 15 min / IP and phone) and return identical messages for "not found" and "wrong code" to avoid leaking who is a member.

**Login:** same `/api/auth/login` (phone or email + password). After login, the client routes by role: `member → /portal`.

**Rules**
- Deactivated members (`members.active = false`) cannot log in (checked in `requireAuth`, like deactivated staff).
- Member sessions use the same cookie JWT. Suggested: longer sliding timeout for members (e.g. 24 h) via a separate setting `memberSessionTimeoutMinutes`.
- Lockout and rate limits are the same as staff (5 wrong → 15 min).

## A3. Security Model (most important section)

1. New middleware `requireMember` → checks `role === 'member'` and loads `req.member` from `req.user.memberId`.
2. **Never accept a `memberId` from the request** on `/api/me/*`. Always use `req.member._id`. This prevents members reading each other's data.
3. **Fields never returned to members:** `trainernotes`, `memberhealthinfos.redFlags`, trainer-only audit data, other members, staff phone/email (return trainer name only), `soldBy`, internal discount reasons.
4. Member can **edit only:** phone, emergency contact, password, photo (optional approval), notification preferences. Everything else is read-only.
5. Health info: member may view/update their own PAR-Q and medical conditions (optional). Writes are audit-logged like trainer edits.
6. `GET /api/files/:filename` must also allow a member to fetch **only their own** photo/receipt files.
7. Add integration tests: "member A cannot read member B" for every `/api/me` route.

## A4. Portal Pages

| Page | Path | Content |
|---|---|---|
| **Home** | `/portal` | Greeting; membership card (status badge, plan name, end date, days left); **QR code** for check-in; next session; today's workout shortcut; unread notifications; low-credit / expiring warnings |
| **My Membership** | `/portal/membership` | Current and past subscriptions, freeze history, **Request renewal**, **Request freeze** |
| **Check-in QR** | `/portal/card` | Full-screen QR + member code + photo (works as a digital card) |
| **My Workout** | `/portal/workout` | Active plan → today's day → exercises with sets/reps/rest/tips/media. Tick off sets, log actual reps and weight. Plan history |
| **My Sessions** | `/portal/sessions` | Upcoming and past sessions; confirm; request cancel/reschedule (applies late-cancel rule and shows the warning); **request a session** from available slots |
| **My Packages** | `/portal/packages` | Training package credits (remaining, expiry), history, **Request a package** (see Part B) |
| **My Progress** | `/portal/progress` | Weight/measurement charts, goals and status, assessment results, add own weight entry |
| **Attendance** | `/portal/attendance` | Check-in heatmap, streak, attendance % |
| **Payments** | `/portal/payments` | History + receipt view/print. Read-only |
| **Messages** | `/portal/messages` | Chat with assigned trainer (see A6) |
| **Notifications** | `/portal/notifications` | Same component as staff |
| **Profile** | `/portal/profile` | Edit phone/emergency contact, change password, language (EN/አማ), notification prefs |

Layout: **mobile-first** (most members will use phones). A bottom tab bar on mobile (Home, Workout, Sessions, Progress, More). Consider shipping as a PWA ("Add to Home Screen").

## A5. New API — `/api/me` (role: member only)

| Method | Path | Description |
|---|---|---|
| GET | `/me/home` | Membership summary, QR payload, next session, today's workout, alerts, unread count |
| GET | `/me/membership` | Subscriptions + freezes |
| POST | `/me/requests` | Create a request: `{type: renewal/freeze/package/session/cancel_session/reschedule_session, payload, note}` |
| GET | `/me/requests` | Own requests + status |
| GET | `/me/workout/active` | Active member plan with days + exercises (snapshot) |
| GET | `/me/workout/today` | Today's day + exercises + logs already entered |
| POST | `/me/workout/logs` | Log `{memberPlanId, planExerciseId, date, setsDone, repsDone, weightUsed, notes}` |
| PUT | `/me/workout/logs/:id` | Edit own log (same day only) |
| GET | `/me/workout/history` | Past plans + completion % |
| GET | `/me/sessions` | Own sessions (`from`, `to`, `status`) |
| POST | `/me/sessions/:id/confirm` | Scheduled → Confirmed |
| POST | `/me/sessions/:id/cancel` | Cancel with reason; applies cancellation policy (A8) |
| GET | `/me/sessions/slots` | Bookable slots for assigned trainer (needs credits) |
| GET | `/me/packages` | Purchases, credits left, ledger |
| GET | `/me/progress` | Measurements + goals + assessments |
| POST | `/me/progress` | Member self-entry (flagged `source: member`) |
| GET | `/me/attendance` | Check-ins, streak, percentage |
| GET | `/me/payments` | Payments + receipt data |
| GET/POST | `/me/messages` | Thread with trainer |
| GET/PUT | `/me/profile` | Own profile (limited fields) |
| POST | `/me/photo` | Upload photo |
| GET | `/me/card` | QR payload |

Existing endpoints reused: `/auth/*`, `/notifications/*` (members are users, so no change).

## A6. New Collections for the Portal

#### `measurements` *(also fixes the missing Progress module for trainers)*
| Field | Type | Notes |
|---|---|---|
| `memberId` | ObjectId | |
| `branchId` | ObjectId | |
| `date` | Date | |
| `weightKg` | Number | |
| `bodyFatPct`, `chestCm`, `waistCm`, `hipsCm`, `armCm`, `thighCm` | Number | All optional |
| `photoUrls` | [String] | Optional progress photos (private) |
| `notes` | String | |
| `source` | Enum | `trainer` / `member` |
| `recordedBy` | ObjectId → User | |

Index: `{memberId, date}`.

#### `messages`
| Field | Type | Notes |
|---|---|---|
| `threadKey` | String | `trainerId:memberId` |
| `senderId` | ObjectId → User | |
| `recipientId` | ObjectId → User | |
| `body` | String | Max length ~2000 |
| `readAt` | Date | |
| `createdAt` | Date | |

Rules: member can message **only their currently assigned trainer**; trainer can message only assigned members. Creating a message creates a notification for the recipient. Messages are retained per your data-retention policy (suggest 12 months).

#### `memberrequests`
| Field | Type | Notes |
|---|---|---|
| `memberId`, `branchId` | ObjectId | |
| `type` | Enum | `renewal / freeze / package / session / cancel_session / reschedule_session` |
| `payload` | Mixed | e.g. `{planId}`, `{packageId}`, `{sessionId, newStart}` |
| `note` | String | |
| `status` | Enum | `pending / approved / rejected / completed / cancelled` |
| `handledBy` | ObjectId → User | |
| `handledAt` | Date | |
| `responseNote` | String | |

Reception sees pending requests as a badge and notification. Approving a request **opens the normal flow** (sell subscription, freeze, sell package), so all business rules and payment recording stay in one place. Members cannot create subscriptions or payments themselves in this phase.

#### Changes to existing collections
- `users`: `memberId`, (optional) `language` (`en/am`), `notifPrefs`.
- `members`: `portalEnabled` (Boolean), `portalActivatedAt` (Date).
- `notifications.type`: add `request_new`, `request_handled`, `session_reminder`, `plan_assigned`, `message_new`, `package_low_credits`, `package_expiring`.
- `workoutlogs`: already has `memberId`; add unique index `{memberPlanId, planExerciseId, date, setNumber?}` if you log per set (recommended), otherwise keep per-exercise-per-day with upsert.
- `memberplans`: add **snapshot** — see A7.

## A7. Plan Snapshot (fix required for the portal)
Right now `memberplans` references `planId`, so editing the template silently changes what members see. Fix:

- On `POST /trainer/plans/:id/assign`, **deep-copy** the plan into snapshot collections (or one embedded document): `memberplans.snapshot = { name, goal, days: [{dayNumber, title, isRest, exercises: [{exerciseId, name, mediaUrl, sets, reps, restSeconds, weight, tempo, rpe, notes, groupId, orderIndex}] }] }`.
- Member portal reads **only the snapshot**.
- `workoutlogs.planExerciseId` should reference the snapshot exercise's id (give each snapshot exercise its own `_id`).
- Trainer editing an assigned plan edits the snapshot (this member only) or the template (future assignments). Ask which, as the original spec says.
- Enforce **one active `memberplan` per member** (D6): assigning a new plan sets the previous one to `completed` after confirmation.

## A8. Business Rules (Portal)

| ID | Rule |
|---|---|
| MP-01 | A member sees only their own data. `memberId` always comes from the session, never the request. |
| MP-02 | Members cannot edit billing, subscriptions, trainer notes, or other members' data. |
| MP-03 | A member can log workouts only for their **active** plan, and only for today or the previous 2 days (configurable) to prevent back-filling months of fake data. |
| MP-04 | Session cancel by member: if more than `lateCancelHours` (new branch setting, default 12) before start → free cancel, credit returned. Inside the window → allowed, but the credit is burned and the UI warns first. |
| MP-05 | A member can request a session only if they have an assigned trainer and at least one valid credit (Part B) or the trainer's session is free under their membership (your policy). Show a clear reason otherwise. |
| MP-06 | Members with expired membership can still log in (to renew, view history) but cannot see workout plans or book sessions. Decide this; it is a retention tool. |
| MP-07 | Portal QR contains `memberCode` plus an HMAC signature. Check-in accepts the signed value only from the portal QR, but still accepts manual code entry at the desk. (Optional but recommended: stops screenshot sharing if you also rotate the token every 60 s.) |
| MP-08 | Progress self-entries are flagged `source: member` and shown in a different color to the trainer. |
| MP-09 | Messages: no attachments in v1.1; rate-limit sending (e.g. 30/hour). |
| MP-10 | Every member login/logout and profile edit is written to `auditlogs`. |

## A9. Dashboard and Reception Changes
- Reception dashboard: **"Portal requests (N pending)"** card → list → approve/reject.
- Member profile (staff view): new **Portal** section: portal status, last login, create account, reset password, disable.
- Trainer dashboard: add "members who haven't logged a workout this week" and "unread messages".
- Trainer member profile: **Workout logs** tab (planned vs actual, completion %).

---

# PART B — TRAINER TRAINING PACKAGES

## B1. Where it is created, in short

| Action | Who | Where in the UI |
|---|---|---|
| Design a package (name, sessions, price proposal) | Trainer | **Trainer → Packages** (`/trainer/packages`) — new menu item |
| Approve / edit price / activate | Owner | **Staff area → Training Packages** (`/packages`) or approval queue on the owner dashboard |
| Create a gym-wide package | Owner | Same `/packages` page, no trainer attached |
| Sell the package to a member and take payment | Receptionist or Owner | **Member profile → Sell training package** |
| Request a package | Member | **Portal → My Packages → Request** |
| Consume credits | System | When a session is marked completed/no-show |
| View balance | Member, trainer, reception | Portal, trainer member profile, staff member profile |

**Why this split:** the trainer knows what they offer; the owner controls prices and revenue; reception owns money handling and receipts. This keeps trainers out of the payments ledger and keeps the immutable-payment rule (BR-09) intact.

Relation to your two existing concepts:
- **Membership plans** (`plans`/`subscriptions`) = gym access (time-based).
- **Training packages** (`trainingpackages`/`packagepurchases`) = personal-training sessions (credit-based). A member typically needs an active membership **and** a package to train with a trainer. Keep these separate; do not reuse `plans`.

## B2. New Collections

#### `trainingpackages` (the catalogue)
| Field | Type | Notes |
|---|---|---|
| `branchId` | ObjectId → Branch | |
| `trainerId` | ObjectId → User | Null for gym-wide packages |
| `name` | String | e.g. "10 PT Sessions" |
| `nameAm` | String | Optional |
| `description` | String | What is included |
| `sessionType` | Enum | `personal / group / assessment` |
| `sessionCount` | Number | Credits granted, 1–200 |
| `sessionMinutes` | Number | 30/45/60/90 (informational and for scheduling) |
| `validityDays` | Number | Credits expire this many days after purchase, e.g. 60 |
| `proposedPrice` | Decimal128 | Set by trainer |
| `price` | Decimal128 | Final price set/approved by owner (never float) |
| `trainerCommissionPct` | Number | Optional override of the branch default |
| `status` | Enum | `draft / pending_approval / active / archived / rejected` |
| `approvedBy` | ObjectId → User | |
| `approvedAt` | Date | |
| `rejectReason` | String | |
| `soldCount` | Number | Incremented on every sale (like `plans.soldCount`) |

Rules: **sold packages are archived, never deleted**; price edits never affect past purchases.

#### `packagepurchases` (one per sale)
| Field | Type | Notes |
|---|---|---|
| `branchId` | ObjectId | |
| `memberId` | ObjectId → Member | |
| `packageId` | ObjectId → TrainingPackage | |
| `packageName` | String | **Copied at sale** |
| `sessionType` | String | Copied |
| `trainerId` | ObjectId → User | Trainer delivering the sessions (copied from package, or chosen for gym-wide) |
| `creditsTotal` | Number | Copied from `sessionCount` |
| `creditsUsed` | Number | Updated with each ledger entry |
| `creditsHeld` | Number | Booked but not yet completed (optional; see B4) |
| `listPrice` | Decimal128 | Copied |
| `discountAmount`, `discountReason` | | Same discount rules as BR-07 |
| `finalPrice` | Decimal128 | |
| `purchasedAt` | Date | |
| `startsAt` | Date | Default purchase date |
| `expiresAt` | Date | `startsAt + validityDays` (extended by any gym freeze, see PK-09) |
| `status` | Enum | `active / exhausted / expired / cancelled` |
| `soldBy` | ObjectId → User | |
| `paymentId` | ObjectId → Payment | |
| `cancelledReason`, `cancelledBy` | | |

Index: `{memberId, status, expiresAt}`, `{branchId, trainerId, status}`.

#### `creditledger` (append-only, like payments)
| Field | Type | Notes |
|---|---|---|
| `purchaseId` | ObjectId | |
| `memberId` | ObjectId | |
| `sessionId` | ObjectId → Session | Null for manual adjustments |
| `delta` | Number | `-1` on use, `+1` on return, any number on manual adjustment |
| `reason` | Enum | `purchase / session_completed / session_no_show / late_cancel / cancel_returned / manual_adjust / expiry / void` |
| `note` | String | Required for manual adjustments |
| `createdBy` | ObjectId → User | |
| `createdAt` | Date | |

Balance = `creditsTotal + sum(delta)`. `packagepurchases.creditsUsed` is a **denormalised cache**; verify in tests that it always equals the ledger.

#### Changes to existing collections
- `payments`: add `kind` (Enum `membership` / `package`, default `membership`) and `packagePurchaseId`. Make `subscriptionId` optional when `kind = package`. Same receipt sequence `R-G1-2026-000001`; receipt shows the package name and sessions included.
- `sessions`: add `packagePurchaseId` (ObjectId, null) and `creditCharged` (Boolean, default false) to prevent double-charging.
- `branches.settings`: add `lateCancelHours` (12), `noShowConsumesCredit` (true), `trainerCommissionPct` (default, e.g. 0), `packageExpiringSoonDays` (7), `lowCreditThreshold` (2), `requireActiveMembershipForSessions` (true).

## B3. Trainer UI — `/trainer/packages`

Tabs:
1. **My Packages** — cards with name, sessions, duration, price, status badge (Draft / Pending / Active / Rejected / Archived). Actions: Edit (draft/rejected only), **Submit for approval**, Duplicate, Archive.
2. **Create / Edit package modal** — name, description, session type, session count, minutes, validity days, **proposed price**.
3. **My Clients' Credits** — table: member, package, credits left, expiry, last session. Filter "low credits" and "expiring". Button **Book session** (uses the credit).
4. **Earnings (optional)** — commission summary per month (read-only), calculated from completed sessions. Hidden if commissions are not enabled.

Trainers **cannot**: set the final price, mark a package active, take payment, or change credits manually (they can only request an adjustment).

## B4. Staff UI Changes

**Owner — `/packages`:**
- Approval queue (pending → Approve / Edit price / Reject with reason).
- Create gym-wide packages.
- Table with sales count, revenue and active credits outstanding.

**Reception — Member profile:**
- New **Packages** tab: purchases, credits left, expiry, ledger.
- **Sell training package** flow (modeled on the existing sell-subscription flow):
  1. Pick an active package (filtered to the branch).
  2. Choose a trainer (preset for trainer packages; pick for gym-wide).
  3. Start date, discount + reason (same limits as BR-07), payment method (cash / transfer + reference).
  4. Preview → Confirm → **single transaction** creates the `packagepurchase`, `payment`, `creditledger (purchase)`, assigns the trainer if not yet assigned, notifies trainer and member, prints receipt.
- Void a package sale → owner only (creates reversal payment, sets purchase `cancelled`, writes `void` ledger entries; blocked if any session already completed unless the owner overrides with a reason).

## B5. How Sessions Consume Credits

```
Book personal session ─▶ pick purchase (earliest expiry with credit) ─▶ session.packagePurchaseId
                              │  (optional: creditsHeld +1 so the same credit can't be booked twice)
Completed ─────────────────▶ ledger -1 (session_completed), session.creditCharged = true
No-show ───────────────────▶ ledger -1 (session_no_show)       [if noShowConsumesCredit]
Cancelled > lateCancelHours ▶ release hold, no charge (cancel_returned if previously charged)
Cancelled < lateCancelHours ▶ ledger -1 (late_cancel)
Trainer cancels ───────────▶ always free: release hold / return credit
Expiry (daily job) ────────▶ remaining credits → ledger (expiry), status = expired
```

**Booking modes:** the simplest option is to deduct only on completion and prevent over-booking with the `creditsHeld` counter (booked sessions count against available credits). Available credits = `creditsTotal − creditsUsed − creditsHeld`.

## B6. Business Rules (Packages)

| ID | Rule |
|---|---|
| PK-01 | Package lifecycle: `draft → pending_approval → active → archived`. Only `active` packages can be sold. Rejected packages return to `draft` with a reason. |
| PK-02 | Only the owner can set the final `price` and activate. Trainer can only change a package while it is `draft`/`rejected`. Editing an `active` package creates a new draft version (price/credits changes never alter existing purchases). |
| PK-03 | Package data is **copied at sale** (name, credits, price, validity), consistent with BR-04. |
| PK-04 | Full payment at sale; amount must equal `finalPrice` (BR-08). No instalments. |
| PK-05 | Discount rules same as BR-07: reason required; receptionist capped by `receptionistMaxDiscountPct`. |
| PK-06 | A member must have an **active membership** to book package sessions (setting `requireActiveMembershipForSessions`). Staff can override with a reason. |
| PK-07 | Credits are consumed from the purchase with the **earliest `expiresAt`** first. A session never spans two purchases. |
| PK-08 | A credit is charged **once** per session (`creditCharged` flag). Changing a completed session back and forth must not double-charge; completion is idempotent. |
| PK-09 | `expiresAt` is extended by freeze days when the member's membership is frozen (days actually frozen, like BR-06). Configurable. |
| PK-10 | Manual credit adjustments: owner or receptionist only, require a note, written to `creditledger` and the audit log. Trainers can only request them. |
| PK-11 | Expired credits are not refunded. Owner can issue a manual adjustment as a goodwill extension. |
| PK-12 | Refunds: voiding a sale reverses the payment (BR-09). Partial refunds for unused credits are an owner decision: `refund = finalPrice × unusedCredits / creditsTotal`, recorded as a reversal payment. |
| PK-13 | A trainer sees credits only for their **own** clients/purchases. A member sees only their own. Enforce at API level. |
| PK-14 | Trainer commission (if enabled) is computed when a session is marked completed: `finalPrice / creditsTotal × commissionPct`. Stored in a `commissions` record per session. This is reporting only and never changes member prices. |
| PK-15 | Sessions without a package (e.g. trainer included in the membership, trial session) are still allowed; `packagePurchaseId` is null and no credit is used. Branch setting `allowSessionsWithoutPackage` (default true) controls it. |

## B7. New API — Packages

**Trainer (`/api/trainer/packages`)**
| Method | Path | Description |
|---|---|---|
| GET | `/trainer/packages` | Own packages (all statuses) |
| POST | `/trainer/packages` | Create draft |
| PUT | `/trainer/packages/:id` | Edit (draft/rejected only) |
| POST | `/trainer/packages/:id/submit` | `draft → pending_approval`, notifies owner |
| POST | `/trainer/packages/:id/archive` | Archive |
| POST | `/trainer/packages/:id/duplicate` | Clone as new draft |
| GET | `/trainer/package-purchases` | Own clients' purchases and credits (`status`, `memberId`, `lowCredits=1`) |
| POST | `/trainer/package-purchases/:id/adjust-request` | Ask for a credit adjustment with reason |

**Owner / Reception (`/api/packages`)**
| Method | Path | Access | Description |
|---|---|---|---|
| GET | `/packages` | Owner, Receptionist | List packages (`status`, `trainerId`, `all=1`) |
| POST | `/packages` | Owner | Create gym-wide package |
| PUT | `/packages/:id` | Owner | Edit/price |
| POST | `/packages/:id/approve` | Owner | `pending_approval → active` (body: final `price`) |
| POST | `/packages/:id/reject` | Owner | With reason |
| POST | `/package-purchases` | Owner, Receptionist | **Sell** package; atomic with payment (same transaction helper `dbTx` as subscriptions) |
| GET | `/package-purchases/preview` | Owner, Receptionist | Preview price, discount, expiry before saving |
| GET | `/package-purchases` | Owner, Receptionist | List/search (`memberId`, `trainerId`, `status`) |
| GET | `/package-purchases/:id` | Owner, Receptionist | Detail + ledger |
| POST | `/package-purchases/:id/adjust` | Owner, Receptionist | Manual credit adjustment (note required) |
| POST | `/package-purchases/:id/cancel` | Owner | Cancel/void with reason |

**Changes to existing endpoints**
- `POST /trainer/sessions` and `/api/me/sessions` booking: accept `packagePurchaseId` (optional, auto-picked per PK-07); validate credits, membership, and conflict rules.
- `POST /trainer/sessions/:id/complete`: run credit deduction inside the same transaction (idempotent per PK-08).
- `POST /trainer/sessions/:id/cancel` and `/me/sessions/:id/cancel`: apply the cancellation policy.
- `GET /trainer/dashboard`: add alerts for **low credits** and **packages expiring**.
- `GET /reports`: new `package-sales` and `credits-outstanding` reports (owner).

## B8. Notifications (Packages)
| Event | Recipients |
|---|---|
| Package submitted | Owner |
| Package approved / rejected | Trainer |
| Package sold | Member, trainer |
| Credits ≤ `lowCreditThreshold` | Member, trainer, reception |
| Package expiring in `packageExpiringSoonDays` | Member, trainer, reception |
| Package expired with unused credits | Member, trainer, reception |
| Credit adjusted manually | Member |

---

# PART C — SHARED CHANGES

## C1. Updated Role and Permission Matrix

| Feature | Owner | Receptionist | Trainer | Member |
|---|---|---|---|---|
| Member portal (`/portal/*`) | ❌ | ❌ | ❌ | ✅ (own data) |
| Create portal account for a member | ✅ | ✅ | ❌ | ❌ |
| Handle member requests | ✅ | ✅ | ❌ | create/view own |
| Create training package | ✅ (gym-wide) | ❌ | ✅ (draft) | ❌ |
| Approve training package / set price | ✅ | ❌ | ❌ | ❌ |
| Sell training package | ✅ | ✅ | ❌ | request only |
| Void package sale | ✅ | ❌ | ❌ | ❌ |
| Manual credit adjustment | ✅ | ✅ | request only | ❌ |
| View package credits | ✅ | ✅ | ✅ (own clients) | ✅ (own) |
| Log workouts | ❌ | ❌ | ❌ | ✅ |
| View workout logs | ✅ | ❌ | ✅ (own clients) | ✅ (own) |
| Add measurements | ✅ | ✅ | ✅ | ✅ (own, flagged) |
| Messages | ❌ | ❌ | ✅ (assigned members) | ✅ (own trainer) |
| Package reports | ✅ | ❌ | ✅ (own earnings) | ❌ |

## C2. Daily Job — New Steps (`jobs/daily.js`)
6. **Expire packages:** purchases past `expiresAt` → ledger `expiry`, status `expired` (or `exhausted` when credits = 0).
7. **Package notifications:** low credits, expiring soon, expired (use `dedupeKey` like existing alerts).
8. **Session reminders:** notify members of sessions starting tomorrow.
9. **Plan ending reminders:** workout plans ending in 7 days (already in the trainer spec; make sure it is implemented).
10. **Reconcile:** cache vs ledger check; log mismatches to the audit log (do not auto-fix).

## C3. Frontend Structure Additions

```
client/src/
├── portal/                    ← NEW: member pages
│   ├── PortalLayout.jsx       (bottom tabs on mobile, side nav on desktop)
│   ├── Home.jsx, Membership.jsx, Card.jsx, Workout.jsx, Sessions.jsx
│   ├── Packages.jsx, Progress.jsx, Attendance.jsx, Payments.jsx
│   ├── Messages.jsx, Profile.jsx, Activate.jsx
├── pages/trainer/Packages.jsx ← NEW
├── pages/Packages.jsx         ← NEW (owner/reception)
├── components/SellPackageModal.jsx, PackageLedgerDrawer.jsx, RequestsInbox.jsx
```
`App.jsx`: route guards by role (`member` → `/portal/*` only; staff → no `/portal`). The login redirect depends on role. `auth.jsx` already holds the user, so add `member` to the role handling.

## C4. Migration Checklist
1. Add `users.memberId`, `members.portalEnabled`, new branch settings (defaults), `payments.kind/packagePurchaseId`, `sessions.packagePurchaseId/creditCharged`.
2. Create new collections and indexes: `trainingpackages`, `packagepurchases`, `creditledger`, `measurements`, `messages`, `memberrequests` (and `commissions` if used).
3. Backfill: `payments.kind = 'membership'` for all existing payments.
4. Convert existing `memberplans` to snapshots (script: for each active/completed memberplan, deep-copy the plan into `snapshot`).
5. Enforce one active `memberplan` per member (script reports conflicts; do not auto-resolve).
6. Update `seed.js`: 2 member portal accounts (e.g. `member1@kingsgym.et / Member@123`), 2 trainer packages (one active, one pending), 2 purchases (one with 3 credits left, one nearly expired), a few measurements and workout logs.
7. Update `DOCUMENTATION.md` sections 4, 5, 8, 9, 10, 11 with the content above.

## C5. Tests to Add (pure-function where possible, as with your current tests)
- Credit balance from the ledger; earliest-expiry selection; idempotent completion (PK-08).
- Cancellation policy: free vs late, trainer-cancel always free.
- Package expiry with freeze extension.
- Package price/discount/receptionist-limit validation (reuse the discount helper).
- Package lifecycle transitions (only valid transitions allowed).
- **Authorization:** member A cannot read member B for every `/api/me` route; trainer cannot see other trainers' packages or clients; receptionist cannot approve packages; trainer cannot see payments.
- Signed QR verification (MP-07).

## C6. Recommended Build Order

**Phase 1 — Member Portal (first)**
1. `users.memberId`, `requireMember`, `/api/me/home|profile|membership|attendance|payments`, activation + login redirect.
2. Portal layout, Home + QR card, Membership, Attendance, Payments, Profile.
3. Plan snapshots (A7), `/me/workout/*`, Workout page with logging; trainer **Workout logs** tab.
4. `measurements`, Progress page, trainer Progress tab.
5. Notifications for members, `memberrequests` + reception inbox.
6. Messages.

**Phase 2 — Training Packages**
1. Collections + branch settings + `payments.kind`.
2. Trainer `/trainer/packages` + owner approval queue.
3. Reception sell flow + receipts.
4. Credit consumption in sessions (book/complete/cancel/no-show) + ledger.
5. Portal **My Packages** + requests + booking with credits.
6. Daily job steps, alerts, reports, commissions (optional).

## C7. Open Questions for the Owner
1. Can trainers propose their own price, or does the gym set all prices? (D1 assumes: propose, owner approves.)
2. Do no-shows consume a credit? Do late cancellations? Inside how many hours?
3. Is a trainer's pay a commission on packages, a salary, or both? (Decides if you need `commissions`.)
4. Can members book sessions themselves, or only request them?
5. Can members with expired memberships keep using the portal (read-only)?
6. Are partial refunds for unused credits allowed?
7. Which payment channels will you support online later (Telebirr, CBE Birr, Chapa)? Not needed for this release, but it affects the `payments` design.
8. SMS provider for OTP and reminders.
