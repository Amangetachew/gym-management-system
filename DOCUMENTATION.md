# Kings Gym Management System — Technical Documentation

**Version:** 1.0  
**Stack:** Node.js + Express + MongoDB Atlas (server) · React + Vite + Ant Design (client)  
**Branches:** 2 (Bole G1, Piassa G2) — expandable via config only  

---

## Table of Contents

1. [System Overview](#1-system-overview)
2. [Architecture](#2-architecture)
3. [Environment & Configuration](#3-environment--configuration)
4. [Database Structure](#4-database-structure)
5. [Backend API Reference](#5-backend-api-reference)
6. [Business Rules & Logic](#6-business-rules--logic)
7. [Authentication & Security](#7-authentication--security)
8. [Frontend Modules](#8-frontend-modules)
9. [Trainer Modules](#9-trainer-modules)
10. [Daily Background Job](#10-daily-background-job)
11. [Role & Permission Matrix](#11-role--permission-matrix)
12. [Running the Project](#12-running-the-project)
13. [Seed Data & Demo Accounts](#13-seed-data--demo-accounts)

---

## 1. System Overview

Kings Gym Management System is a full-stack web application for managing a multi-branch gym in Addis Ababa, Ethiopia. It covers:

- Member registration and profile management
- Membership plan selling, renewal, freezing, and cancellation
- Daily member check-in via QR code or manual code entry
- Payment recording with sequential receipt numbers
- Staff management (receptionists and trainers)
- Branch-level configurable business rules
- Automated nightly jobs (status updates, expiry notifications)
- Trainer-specific tools: schedule, assigned members, workout plans, exercise library

---

## 2. Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        CLIENT (React)                       │
│  Vite dev server :5173  →  proxies /api/* to :5000          │
│  Ant Design UI · React Router · Axios                       │
└────────────────────────────┬────────────────────────────────┘
                             │ HTTP (cookie auth)
┌────────────────────────────▼────────────────────────────────┐
│                     SERVER (Express)  :5000                  │
│  Helmet · CORS · cookie-parser · express-rate-limit         │
│  Routes → Services → Models → MongoDB Atlas                 │
│  node-cron daily job at 03:00 server time                   │
└────────────────────────────┬────────────────────────────────┘
                             │ Mongoose ODM
┌────────────────────────────▼────────────────────────────────┐
│               MongoDB Atlas (cloud, UTC+3 tz)               │
└─────────────────────────────────────────────────────────────┘
```

### Directory layout

```
gym-management-system/
├── client/                  React frontend
│   └── src/
│       ├── pages/           One file per page/route
│       ├── pages/trainer/   Trainer-specific pages
│       ├── components/      Layout, Bell, MemberFormModal, etc.
│       ├── App.jsx          Route definitions
│       ├── auth.jsx         AuthContext (login/logout/me)
│       ├── api.js           Axios instance + formatting helpers
│       └── styles.css       Global CSS overrides
└── server/
    └── src/
        ├── config.js        Env-var loader
        ├── db.js            Mongoose connect + syncIndexes
        ├── server.js        Express app + route mounting
        ├── models/          23 Mongoose models
        ├── routes/          REST route handlers
        ├── routes/trainer/  Trainer module routes
        ├── services/        Business logic (audit, checkin, notify…)
        ├── jobs/            Cron jobs (daily.js)
        ├── middleware/      auth.js, error.js
        ├── utils/           dates, money, validate, dbTx
        └── seed/            seed.js — demo data
```

---

## 3. Environment & Configuration

**File:** `server/.env` (copy from `.env.example`)

| Variable | Purpose | Default |
|---|---|---|
| `PORT` | Express listen port | `5000` |
| `MONGO_URI` | MongoDB Atlas connection string | `mongodb://127.0.0.1:27017/gym_management` |
| `JWT_SECRET` | Signs JWT tokens — keep secret | `dev-secret-change-me` |
| `NODE_ENV` | `development` or `production` | `development` |
| `CLIENT_ORIGIN` | CORS allowed origin | `http://localhost:5173` |
| `TZ_OFFSET_HOURS` | UTC offset for "today" date logic (Addis Ababa = UTC+3) | `3` |
| `UPLOAD_DIR` | Folder for member photos and screenshots | `uploads` |

**Generate a strong JWT secret:**
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

---

## 4. Database Structure

### Core Collections

#### `branches`
Stores gym branch info and all configurable business rules.

| Field | Type | Notes |
|---|---|---|
| `name` | String | e.g. "Kings Gym — Bole" |
| `code` | String | Short code, e.g. "G1" — used in member codes |
| `address` | String | |
| `phone` | String | |
| `active` | Boolean | Soft-delete support |
| `settings.gymName` | String | Printed on receipts/cards |
| `settings.expiringSoonDays` | Number | Default 7 — alert threshold |
| `settings.freezeMinDays` | Number | Default 7 |
| `settings.freezeMaxDays` | Number | Default 30 |
| `settings.receptionistMaxDiscountPct` | Number | Default 10 |
| `settings.sessionTimeoutMinutes` | Number | Default 30 |
| `settings.checkinRepeatMinutes` | Number | Default 5 |
| `settings.receiptFooter` | String | Printed at bottom of receipts |

---

#### `users`
Login accounts for all staff roles.

| Field | Type | Notes |
|---|---|---|
| `name` | String | Display name |
| `phone` | String | Used as login identifier |
| `email` | String | Used as login identifier |
| `passwordHash` | String | bcrypt hash |
| `role` | Enum | `owner` / `receptionist` / `trainer` / `member` |
| `branchId` | ObjectId → Branch | null for owner |
| `active` | Boolean | Deactivated users cannot log in |
| `mustChangePassword` | Boolean | Forced at next login (temp passwords) |
| `failedAttempts` | Number | Lockout counter |
| `lockUntil` | Date | Account locked until this time |
| `lastLoginAt` | Date | |
| `lastSeenAt` | Date | Updated on each request (sliding session) |

**Indexes:** `phone`, `email`, `{role,active}`, `{branchId,role,active}`

---

#### `members`
Every gym member — never deleted once they have history.

| Field | Type | Notes |
|---|---|---|
| `branchId` | ObjectId → Branch | Members belong to one branch |
| `memberCode` | String | Auto-generated: `G1-000001` format |
| `fullName` | String | |
| `phone` | String | Unique within branch |
| `idNumber` | String | National ID or passport |
| `photoUrl` | String | Path to uploaded photo file |
| `dateOfBirth` | Date | Optional |
| `gender` | Enum | `male` / `female` / `""` |
| `emergencyName` | String | |
| `emergencyPhone` | String | |
| `notes` | String | Medical conditions etc. |
| `joinDate` | Date | Set to today on registration |
| `active` | Boolean | Deactivated (not deleted) |
| `currentStatus` | Enum | `none/active/expiring_soon/frozen/expired` — **denormalised** |
| `currentSubscriptionId` | ObjectId → Subscription | Denormalised for fast filters |
| `membershipEndDate` | Date | Denormalised for fast filters |
| `cardReprints` | Number | Counts of reprinted cards |

**Indexes:** unique `{branchId,phone}`, unique `{branchId,memberCode}`, `{branchId,currentStatus,membershipEndDate}`, text index on name/phone/idNumber/memberCode

---

#### `plans`
Membership plan templates defined per branch.

| Field | Type | Notes |
|---|---|---|
| `branchId` | ObjectId → Branch | |
| `name` | String | English name |
| `nameAm` | String | Amharic name (optional) |
| `durationMonths` | Number | 1–60 |
| `price` | Decimal128 | Exact decimal, never float |
| `soldCount` | Number | Incremented on every sale |
| `active` | Boolean | Deactivated plans cannot be sold |

**Rule:** Sold plans are deactivated, never deleted. Price changes never affect past subscriptions.

---

#### `subscriptions`
One subscription record per membership sale.

| Field | Type | Notes |
|---|---|---|
| `branchId` | ObjectId | |
| `memberId` | ObjectId → Member | |
| `planId` | ObjectId → Plan | |
| `planName` | String | **Copied at sale** — plan name can change later |
| `durationMonths` | Number | Copied at sale |
| `startDate` | Date | |
| `endDate` | Date | Computed: start + duration − 1 day (inclusive) |
| `status` | Enum | `scheduled/active/frozen/expired/cancelled` |
| `listPrice` | Decimal128 | Plan price at time of sale |
| `discountAmount` | Decimal128 | |
| `discountPercent` | Number | |
| `discountReason` | String | Required if discount > 0 |
| `finalPrice` | Decimal128 | listPrice − discountAmount |
| `freezeDaysUsed` | Number | Cumulative days frozen |
| `soldBy` | ObjectId → User | Staff who sold it |
| `cancelledReason` | String | |
| `cancelledBy` | ObjectId → User | |

**Indexes:** `{memberId,startDate}`, `{branchId,status,endDate}`, `{status,endDate}`

---

#### `freezes`
One record per freeze event on a subscription.

| Field | Type | Notes |
|---|---|---|
| `branchId` | ObjectId | |
| `subscriptionId` | ObjectId → Subscription | |
| `memberId` | ObjectId → Member | |
| `startDate` | Date | |
| `plannedEndDate` | Date | Optional — open-ended freezes have null |
| `actualEndDate` | Date | Null while freeze is active |
| `daysApplied` | Number | Days the subscription end was extended |
| `reason` | String | Required |
| `endedEarly` | Boolean | True if ended before plannedEndDate |
| `createdBy` | ObjectId → User | |
| `endedBy` | ObjectId → User | |

---

#### `payments`
Immutable payment ledger — payments are never edited or deleted.

| Field | Type | Notes |
|---|---|---|
| `branchId` | ObjectId | |
| `receiptNo` | String | Sequential: `R-G1-2026-000001` |
| `memberId` | ObjectId → Member | |
| `subscriptionId` | ObjectId → Subscription | |
| `amount` | Decimal128 | Exact decimal |
| `method` | Enum | `cash` / `transfer` |
| `transferReference` | String | Required for transfer payments |
| `transferChannel` | String | e.g. "CBE", "Telebirr" |
| `verificationStatus` | Enum | `not_required/pending/verified/rejected` |
| `type` | Enum | `payment` / `reversal` |
| `voided` | Boolean | |
| `voidedReason` | String | |
| `receivedBy` | ObjectId → User | |
| `receivedByName` | String | Denormalised staff name |
| `paidAt` | Date | |

**Indexes:** `{branchId,paidAt}`, `{branchId,receivedBy,paidAt}`

---

#### `attendance`
Every check-in scan is logged — allowed and refused alike.

| Field | Type | Notes |
|---|---|---|
| `branchId` | ObjectId | |
| `memberId` | ObjectId → Member | null if member not found |
| `memberCode` | String | The scanned code (even if not found) |
| `staffId` | ObjectId → User | Who was at the desk |
| `result` | Enum | `allowed/refused/duplicate/exception` |
| `reason` | String | Shown on the UI for refused scans |
| `scannedAt` | Date | Exact timestamp |
| `businessDate` | Date | Addis Ababa business day (UTC+3) |

---

#### `notifications`
In-app notifications for staff. Purged after 90 days.

| Field | Type | Notes |
|---|---|---|
| `userId` | ObjectId → User | Recipient |
| `type` | Enum | `expiring_soon/expired/daily_summary/payment_voided/high_discount/…` |
| `title` | String | Short title |
| `body` | String | Full message |
| `link` | String | Frontend route to navigate to |
| `dedupeKey` | String | Prevents duplicate daily alerts |
| `read` | Boolean | |
| `readAt` | Date | |

**Indexes:** `{userId,createdAt}`, `{userId,read}`, `{dedupeKey}`

---

#### `auditlogs`
Append-only audit trail of every mutating action.

| Field | Type | Notes |
|---|---|---|
| `userId` | ObjectId | Actor |
| `userName` | String | Denormalised |
| `userRole` | String | |
| `branchId` | ObjectId | |
| `action` | String | e.g. `member.create`, `payment.void` |
| `entity` | String | e.g. `member`, `subscription` |
| `entityId` | ObjectId | |
| `before` | Mixed | Snapshot before change |
| `after` | Mixed | Snapshot after change |
| `detail` | String | Human-readable note |
| `ip` | String | |

---

#### `counters`
Atomic sequence counters (member codes, receipt numbers).

| Field | Type | Notes |
|---|---|---|
| `key` | String | e.g. `member:branchId`, `receipt:branchId:2026` |
| `seq` | Number | Auto-incremented atomically via `findOneAndUpdate` |

---

### Trainer Collections

#### `trainerassignments`
Links a trainer to a member.

| Field | Type |
|---|---|
| `trainerId` | ObjectId → User |
| `memberId` | ObjectId → Member |
| `branchId` | ObjectId → Branch |
| `startDate` | Date |
| `endDate` | Date |
| `status` | Enum: `active/ended` |

---

#### `sessions`
Training sessions on the trainer's schedule.

| Field | Type | Notes |
|---|---|---|
| `trainerId` | ObjectId → User | |
| `memberId` | ObjectId → Member | null for group/blocked |
| `type` | Enum | `personal/group/assessment/blocked` |
| `title` | String | For group classes / blocked time |
| `startAt` | Date | |
| `endAt` | Date | |
| `status` | Enum | `scheduled/confirmed/completed/cancelled/no_show` |
| `cancelReason` | String | |
| `recurrenceId` | ObjectId | Groups recurring sessions |
| `recurrenceRule` | String | e.g. `WEEKLY:MON,WED,FRI:8` |
| `completedAt` | Date | |

---

#### `traineravailabilities`
Weekly working hours per trainer.

| Field | Type | Notes |
|---|---|---|
| `trainerId` | ObjectId → User | |
| `weekday` | Number | 1=Monday … 7=Sunday |
| `startTime` | String | `HH:mm` format |
| `endTime` | String | `HH:mm` format |
| `slotMinutes` | Number | Default 60 |
| `bufferMinutes` | Number | Default 10 |

---

#### `membergoals`
Fitness goals set by the trainer for a member.

| Field | Type | Enum values |
|---|---|---|
| `memberId` | ObjectId → Member | |
| `trainerId` | ObjectId → User | |
| `goalType` | Enum | `weight_loss/muscle_gain/endurance/strength/rehab/general_fitness/other` |
| `targetValue` | String | e.g. "75 kg" |
| `targetDate` | Date | |
| `motivation` | String | |
| `status` | Enum | `active/achieved/paused/cancelled` |

---

#### `memberhealthinfos`
Sensitive health data — audit-logged on every access.

| Field | Type |
|---|---|
| `memberId` | ObjectId → Member (unique) |
| `conditions` | String |
| `injuries` | String |
| `allergies` | String |
| `medications` | String |
| `parqAnswers` | Mixed (JSON) |
| `doctorClearance` | Boolean |
| `redFlags` | String |
| `updatedBy` | ObjectId → User |

---

#### `trainernotes`
Private trainer notes — never shown in member portal.

| Field | Type | Notes |
|---|---|---|
| `memberId` | ObjectId → Member | |
| `trainerId` | ObjectId → User | |
| `note` | String | |
| `tag` | Enum | `general/injury/motivation/nutrition/progress/other` |

---

#### `exercises`
Exercise library shared across trainers.

| Field | Type | Notes |
|---|---|---|
| `name` | String | |
| `category` | Enum | `strength/cardio/mobility/stretching/hiit/other` |
| `primaryMuscle` | String | e.g. "Chest" |
| `secondaryMuscles` | [String] | |
| `equipment` | Enum | `barbell/dumbbell/machine/cable/bodyweight/…` |
| `difficulty` | Enum | `beginner/intermediate/advanced` |
| `instructions` | String | Step-by-step text |
| `tips` | String | Common mistakes / safety |
| `mediaUrl` | String | Image, GIF or YouTube link |
| `isGlobal` | Boolean | True = admin-shared; false = trainer's own |
| `createdBy` | ObjectId → User | |
| `active` | Boolean | Soft delete |

---

#### `workoutplans`
Plan headers created by trainers.

| Field | Type |
|---|---|
| `trainerId` | ObjectId → User |
| `name` | String |
| `goal` | Enum: `weight_loss/muscle_gain/strength/endurance/rehab/general_fitness/other` |
| `level` | Enum: `beginner/intermediate/advanced` |
| `durationWeeks` | Number |
| `daysPerWeek` | Number |
| `description` | String |
| `isTemplate` | Boolean |
| `isGlobal` | Boolean |
| `active` | Boolean |

---

#### `plandays`
One training day inside a WorkoutPlan.

| Field | Type |
|---|---|
| `planId` | ObjectId → WorkoutPlan |
| `dayNumber` | Number |
| `title` | String |
| `isRest` | Boolean |

---

#### `planexercises`
One exercise entry inside a PlanDay.

| Field | Type | Notes |
|---|---|---|
| `planDayId` | ObjectId → PlanDay | |
| `exerciseId` | ObjectId → Exercise | |
| `orderIndex` | Number | For drag-and-drop ordering |
| `groupId` | String | Superset / circuit grouping key |
| `sets` | Number | |
| `reps` | String | e.g. "10", "8-12", "30s" |
| `restSeconds` | Number | |
| `weight` | String | e.g. "60 kg", "70% 1RM" |
| `tempo` | String | e.g. "3-1-2" |
| `rpe` | Number | 1–10 |
| `notes` | String | |

---

#### `memberplans`
Assignment of a workout plan to a specific member.

| Field | Type |
|---|---|
| `memberId` | ObjectId → Member |
| `planId` | ObjectId → WorkoutPlan |
| `trainerId` | ObjectId → User |
| `startDate` | Date |
| `endDate` | Date |
| `status` | Enum: `active/completed/cancelled` |

---

#### `workoutlogs`
Member's actual performance for one exercise session.

| Field | Type |
|---|---|
| `memberPlanId` | ObjectId → MemberPlan |
| `planExerciseId` | ObjectId → PlanExercise |
| `memberId` | ObjectId → Member |
| `date` | Date |
| `setsDone` | Number |
| `repsDone` | String |
| `weightUsed` | String |
| `notes` | String |

---

## 5. Backend API Reference

Base URL: `http://localhost:5000/api`  
All routes require an authenticated session cookie unless stated.

---

### Authentication — `/api/auth`

| Method | Path | Body | Access | Description |
|---|---|---|---|---|
| POST | `/login` | `{identifier, password}` | Public | Login with phone or email. Returns user object + sets `gms_token` cookie |
| POST | `/logout` | — | Any | Clears the auth cookie |
| GET | `/me` | — | Any | Returns current user + branch settings |
| POST | `/change-password` | `{currentPassword, newPassword}` | Any | Changes password; min 8 chars |

---

### Members — `/api/members`

| Method | Path | Access | Description |
|---|---|---|---|
| GET | `/` | Owner, Receptionist, Trainer | List members. Params: `q`, `status`, `sort`, `order`, `branchId`, `format=csv` |
| POST | `/` | Owner, Receptionist | Register new member |
| GET | `/:id` | Owner, Receptionist, Trainer | Full profile with subs, freezes, payments, attendance |
| PUT | `/:id` | Owner, Receptionist | Edit member details + optional photo upload |
| POST | `/:id/deactivate` | Owner, Receptionist | Deactivate (not delete) |
| POST | `/:id/activate` | Owner, Receptionist | Reactivate |
| POST | `/:id/card/reprint` | Owner, Receptionist | Log a card reprint |
| POST | `/:id/photo` | Owner, Receptionist | Upload member photo |

---

### Plans — `/api/plans`

| Method | Path | Access | Description |
|---|---|---|---|
| GET | `/plans` | Owner, Receptionist | List plans. Param: `all=1` to include inactive |
| POST | `/plans` | Owner | Create plan |
| PUT | `/plans/:id` | Owner | Edit or deactivate plan |

---

### Subscriptions — `/api/subscriptions`

| Method | Path | Access | Description |
|---|---|---|---|
| GET | `/subscriptions/preview` | Owner, Receptionist | Preview end date + discount before saving |
| POST | `/subscriptions` | Owner, Receptionist | Sell/renew subscription (atomic with payment) |
| POST | `/subscriptions/:id/cancel` | Owner, Receptionist | Cancel with reason |
| POST | `/subscriptions/:id/freeze` | Owner, Receptionist | Freeze with start/end date + reason |
| POST | `/freezes/:id/end` | Owner, Receptionist | End a freeze early or on schedule |

---

### Payments — `/api/payments`

| Method | Path | Access | Description |
|---|---|---|---|
| GET | `/` | Owner, Receptionist | List payments. Params: `from`, `to`, `method`, `branchId`, `format=csv` |
| POST | `/:id/void` | Owner only | Void a payment (creates reversal record) |
| GET | `/summary/daily` | Owner, Receptionist | Daily till summary: cash/transfer totals |

---

### Check-in — `/api/checkin`

| Method | Path | Access | Description |
|---|---|---|---|
| POST | `/` | Owner, Receptionist, Trainer | Scan/type a member code. Returns `{result, color, reason, member}` |
| GET | `/list` | Owner, Receptionist, Trainer | Daily attendance list with counts |

---

### Reports — `/api/reports`

| Method | Path | Access | Description |
|---|---|---|---|
| GET | `/dashboard` | Owner, Receptionist, Trainer | KPI summary cards |
| GET | `/income` | Owner | Income report with totals (per branch) |
| GET | `/members` | Owner, Receptionist, Trainer | Member count stats for a period |
| GET | `/plan-sales` | Owner, Receptionist | Plan sales aggregation |
| GET | `/expiring` | Owner, Receptionist, Trainer | Expiring-soon or expired member call list |

---

### Notifications — `/api/notifications`

| Method | Path | Access | Description |
|---|---|---|---|
| GET | `/` | Any | Paginated notification list |
| GET | `/unread-count` | Any | Count of unread (used by Bell badge) |
| POST | `/:id/read` | Any | Mark one notification read |
| POST | `/read-all` | Any | Mark all read |

---

### Admin — `/api/branches`, `/api/users`, `/api/audit`

| Method | Path | Access | Description |
|---|---|---|---|
| GET | `/branches` | Any | Staff see own branch; owner sees all |
| POST | `/branches` | Owner | Create branch |
| PUT | `/branches/:id` | Owner | Edit branch + settings |
| GET | `/users` | Owner | List receptionists and trainers |
| POST | `/users` | Owner | Create staff account (auto-generates temp password) |
| PUT | `/users/:id` | Owner | Edit staff (name, phone, branch, active) |
| POST | `/users/:id/reset-password` | Owner | Issue new temporary password |
| GET | `/audit` | Owner | Audit log. Params: `action`, `entity`, `from`, `to` |

---

### Trainer API — `/api/trainer`

| Method | Path | Description |
|---|---|---|
| GET | `/dashboard` | Trainer home: stats, today's sessions, alerts, recent check-ins |
| GET | `/sessions` | List sessions (params: `from`, `to`, `status`, `memberId`) |
| POST | `/sessions` | Create session (supports recurrence) |
| PUT | `/sessions/:id` | Edit/reschedule (supports scope: one/following/all) |
| POST | `/sessions/:id/complete` | Mark session completed |
| POST | `/sessions/:id/cancel` | Cancel with reason |
| DELETE | `/sessions/:id` | Delete single session |
| GET | `/sessions/availability` | Get trainer's weekly working hours |
| PUT | `/sessions/availability` | Set weekly working hours |
| GET | `/members` | List assigned members |
| POST | `/members/assign` | Assign member to trainer |
| DELETE | `/members/:memberId/unassign` | Remove assignment |
| GET | `/members/:memberId` | Full profile (tabs: overview, goals, health, notes, sessions, plans, attendance) |
| GET/POST | `/members/:memberId/goals` | List / add goals |
| PUT | `/members/:memberId/goals/:id` | Update goal |
| GET/PUT | `/members/:memberId/health` | Get / update health info (audit-logged) |
| GET/POST | `/members/:memberId/notes` | List / add private trainer notes |
| DELETE | `/members/:memberId/notes/:noteId` | Delete note |
| GET | `/exercises` | List exercises (global + own) |
| POST | `/exercises` | Create custom exercise |
| PUT | `/exercises/:id` | Edit exercise |
| DELETE | `/exercises/:id` | Soft-delete exercise |
| GET | `/plans` | List plans |
| POST | `/plans` | Create plan |
| GET | `/plans/:id` | Full plan with days + exercises |
| PUT | `/plans/:id` | Edit plan header |
| DELETE | `/plans/:id` | Soft-delete |
| POST | `/plans/:id/duplicate` | Clone plan |
| POST | `/plans/:id/template` | Save as template |
| POST | `/plans/:id/days` | Add day to plan |
| PUT | `/plans/:planId/days/:dayId` | Edit day |
| DELETE | `/plans/:planId/days/:dayId` | Delete day + its exercises |
| POST | `/plans/:planId/days/:dayId/exercises` | Add exercise to day |
| PUT | `/plans/:planId/days/:dayId/exercises/:exId` | Edit exercise entry |
| DELETE | `/plans/:planId/days/:dayId/exercises/:exId` | Remove exercise |
| POST | `/plans/:planId/days/:dayId/exercises/reorder` | Reorder exercises |
| GET | `/plans/assigned` | List plans assigned to members |
| POST | `/plans/:id/assign` | Assign plan to member |
| PUT | `/plans/assigned/:mpId` | Update assigned plan status |

---

### Files — `/api/files`

| Method | Path | Description |
|---|---|---|
| GET | `/:filename` | Serve uploaded file. Auth-required; verifies branch ownership |

---

## 6. Business Rules & Logic

### BR-01: End date calculation
End date = start date + duration in months − 1 day (inclusive last day).  
Example: monthly plan from 1 March ends on **31 March**, not 1 April.

### BR-02: Renewal start date
- If renewing while **active**: new subscription starts the day **after** current end date.
- If renewing while **expired**: new subscription starts on the chosen date.
- Prevents gaps between subscriptions.

### BR-03: No overlapping subscriptions
Two non-cancelled subscriptions for the same member may not cover the same calendar day. The API returns HTTP 409 if overlap is detected.

### BR-04: Plan data copied at sale
When a subscription is created, `planName`, `durationMonths`, `listPrice` are copied from the plan. Future plan edits (name or price) do not change past subscriptions.

### BR-05: Check-in decision engine
The `decideCheckIn()` function (pure, testable, no DB) evaluates:
1. Member not found → **refused** (red)
2. Member from other branch → **refused**
3. Member deactivated → **refused**
4. Already checked in within `checkinRepeatMinutes` → **duplicate** (orange)
5. No subscription covering today → **refused**
6. Subscription frozen → **refused**
7. Active, ends within `expiringSoonDays` → **allowed, warning** (orange)
8. Active, plenty of time → **allowed** (green)

### BR-06: Freeze extension
When a freeze ends, the subscription end date is extended by the number of days **actually frozen** (not planned). Early-end freezes extend by fewer days.

### BR-07: Discount rules
- Any discount requires a written reason.
- Receptionist cannot apply more than `receptionistMaxDiscountPct` (branch setting, default 10%).
- Owner can apply any discount.
- Discount is validated against list price (cannot exceed 100%).

### BR-08: Payment at sale
Full payment is required at time of subscription sale. No instalment plans. Payment amount must exactly match the final (discounted) price.

### BR-09: Payment immutability
Payments are never edited or deleted. Voids create a **reversal** record (negative amount) that nets out the original. Both records are kept in the ledger.

### BR-10: Sequential receipt numbers
Receipt numbers are sequential per branch per year, format: `R-G1-2026-000001`. Generated using an atomic `Counter` document with `findOneAndUpdate + upsert`.

### BR-11: Member code format
`{branchCode}-{6-digit-sequence}` e.g. `G1-000123`. Never reused.

### BR-13: Status computed from dates
Subscription status is never typed manually by users — it is always computed from dates and active freeze records by `computeStatus()`. The daily job re-runs this for all subscriptions at 03:00.

---

## 7. Authentication & Security

### Cookie-based JWT
- Login sets an HTTP-only, SameSite=lax cookie named `gms_token`.
- Cookie contains a JWT signed with `JWT_SECRET`, hard-capped at 12 hours.
- Effective session length is controlled per branch by `sessionTimeoutMinutes` (sliding window).
- The cookie max-age is refreshed on every request (at most once per minute to avoid churn).

### Middleware flow
Every protected route passes through:
1. `requireAuth` — verifies JWT, reloads user from DB (catches deactivated accounts), refreshes cookie.
2. `requireRole(...roles)` — checks `req.user.role` against allowed roles.
3. `resolveBranch(req)` — returns `{branchId, all}`:
   - Owner: can see `all: true` or choose a specific branch via `?branchId=`
   - Receptionist/Trainer: pinned to their own branch; `branchId` is their `user.branchId`

### Account lockout
5 consecutive wrong passwords → account locked for 15 minutes. Counter resets on successful login.

### Rate limiting
Login endpoint: 30 attempts per 15-minute window per IP.

### Security headers
`helmet` sets: `X-Frame-Options`, `Content-Security-Policy`, `X-Content-Type-Options`, `Strict-Transport-Security` (in production).

---

## 8. Frontend Modules

### Pages and their roles

| Page | Path | Roles | Key features |
|---|---|---|---|
| **Login** | `/login` | Public | Frosted glass card over gym background, demo accounts shown |
| **Dashboard** | `/` | All | Greeting bar, KPI cards, income cards (hidden from trainer), branch comparison table (owner), quick actions |
| **Check-in** | `/checkin` | All | Auto-focused scan input, colour-coded result card (green/orange/red), daily attendance table |
| **Members** | `/members` | All | Searchable/filterable table, register modal, profile modal with View/Deactivate actions |
| **Member Profile** | Modal | All | Tabs: subscriptions, payments, attendance. Actions: sell, freeze, card, edit |
| **Payments** | `/payments` | Owner, Rec | Daily till summary, payment list, void modal, receipt print |
| **Plans** | `/plans` | Owner, Rec | Plan table, create/edit modal (owner only) |
| **Staff** | `/staff` | Owner | Create receptionist/trainer, reset password, deactivate |
| **Branches** | `/branches` | Owner | Branch cards with all 9 settings, create/edit modal |
| **Reports** | `/reports` | All* | Tabs: Income (owner only), Members, Plan Sales (owner/rec), Expiring, Expired |
| **Notifications** | `/notifications` | All | Read/unread list with mark-read buttons |
| **Audit log** | `/audit` | Owner | Filterable by action, entity, date range |

*Trainer sees Members, Expiring, Expired tabs only.

### Component architecture

```
App.jsx
 └── AppLayout (Layout.jsx)
      ├── Sider — fixed sidebar with nav sections
      │    └── User card (bottom) → Dropdown: change password / sign out
      ├── Header — Bell (unread count), user avatar + dropdown
      └── Content — page components

Shared components:
  MemberFormModal    — register / edit member in-place
  MemberProfileModal — full profile with sub-modals (sell, freeze, cancel, card, receipt)
  Bell               — polls /notifications/unread-count every 30s
  Print.jsx          — ReceiptSheet, CardSheet (QR code), printArea()
  ui.jsx             — StatusBadge, ErrorBox, OkBox, Avatar (fallback)
```

### State management
No global state library. Each page manages its own state with `useState` / `useEffect`. Auth is provided by `AuthContext` (auth.jsx) which loads `/auth/me` on mount.

### API utility functions (api.js)
- `fmt(v)` — format ETB amount: `"1234.5"` → `"1,234.50"`
- `fmtDate(d)` — `"3 Jan 2026"`
- `fmtDateTime(d)` — `"3 Jan 2026, 09:30"`
- `todayStr()` — today's date in Addis Ababa timezone (`UTC+3`)
- `downloadCsv(url, params)` — opens CSV export in new tab
- `STATUS_LABEL` — display labels for subscription statuses

---

## 9. Trainer Modules

### Trainer Dashboard (`/trainer`)
Displays:
- **4 KPI cards:** assigned members, sessions today, completed this week, pending alerts
- **Alerts banner:** memberships expiring within 7 days, members with no membership, members absent 7+ days, plans ending soon
- **Today's schedule:** timeline of sessions with inline "Mark done" button
- **Recent check-ins:** last 10 check-ins from assigned members
- **Upcoming sessions:** next 7 days
- **Quick actions:** Add Session, My Members, Workout Plans, Exercise Library

### Schedule (`/trainer/schedule`)
- Week view (default) and Day view calendar grid with hourly slots
- Color-coded session chips by type (purple=personal, green=group, purple=assessment, grey=blocked)
- Click any empty slot to pre-fill the create session form
- Inline actions on chips: ✓ complete, ✎ edit, ✕ cancel
- Create/edit modal supports:
  - Session types: personal training, group class, assessment, block time
  - Date, start time, duration (30/45/60/75/90/120 min)
  - Recurrence: daily or weekly on selected days with N occurrences
  - Edit scope for recurring: this only / this and following / all

### My Members (`/trainer/members`)
- Table of assigned members with last check-in column
- Assign member button (searches all active members)
- Remove assignment with confirmation
- Profile modal with 7 tabs:
  - **Overview** — contact, membership status, emergency info
  - **Goals** — goal type, target, deadline, motivation
  - **Health info** — conditions, injuries, allergies, medications, red flags (audit-logged)
  - **My notes** — private trainer notes with tags (injury, motivation, etc.)
  - **Sessions** — session history with this member
  - **Plans** — assigned workout plans
  - **Attendance** — check-in history

### Workout Plans (`/trainer/plans`)
Three-tab page:

**My Plans**
- Plan cards showing goal tag, level, duration, days/week
- Build button opens the Plan Builder modal
- Clone, Delete actions

**Plan Builder**
- Collapsible day list (Day 1: Push, Day 2: Pull, etc.)
- Exercise table per day with sets, reps, rest, weight, group (superset)
- Add day / Add exercise / Reorder / Remove
- Assign to member button (creates MemberPlan record)

**Assigned Plans**
- Table of which member has which plan, status, start/end dates

**Exercise Library tab**
- Search + filter by category, equipment
- Create custom exercises with instructions, media URL, tips
- Global exercises (admin-promoted) shown with gold badge, not deletable by trainers

---

## 10. Daily Background Job

**File:** `server/src/jobs/daily.js`  
**Schedule:** 03:00 server time + on boot  

### Steps (in order)

1. **End overdue freezes** — finds freezes whose `plannedEndDate` has passed and `actualEndDate` is null. Sets `actualEndDate = plannedEndDate + 1 day`. Extends subscription end date by days actually frozen.

2. **Recompute subscription statuses** — runs `computeStatus()` on every non-cancelled subscription. Updates status if changed.

3. **Refresh member denormalised status** — calls `refreshMember()` for every active member. Updates `currentStatus`, `currentSubscriptionId`, `membershipEndDate`.

4. **Create expiry notifications** — for each branch:
   - 7 days before expiry: sends `expiring_soon` notification to receptionists + owners
   - 1 day before expiry: same
   - On expiry day: sends `expired` notification
   - Daily summary: "X memberships expire in next N days" to receptionists + owners

5. **Purge old notifications** — deletes notifications older than 90 days.

---

## 11. Role & Permission Matrix

| Feature | Owner | Receptionist | Trainer |
|---|---|---|---|
| Dashboard (gym KPIs) | ✅ | ✅ | ✅ (no income) |
| Check-in | ✅ | ✅ | ✅ |
| Check-in owner exception | ✅ | ❌ | ❌ |
| Members list + profile | ✅ | ✅ (own branch) | ✅ (read-only) |
| Register / edit members | ✅ | ✅ | ❌ |
| Deactivate members | ✅ | ✅ | ❌ |
| Sell subscription | ✅ | ✅ | ❌ |
| Freeze / cancel subscription | ✅ | ✅ | ❌ |
| Plans (view) | ✅ | ✅ | ❌ |
| Plans (create / edit) | ✅ | ❌ | ❌ |
| Payments list | ✅ | ✅ | ❌ |
| Void payment | ✅ | ❌ | ❌ |
| Reports — income | ✅ | ❌ | ❌ |
| Reports — members / expiring | ✅ | ✅ | ✅ |
| Reports — plan sales | ✅ | ✅ | ❌ |
| Staff management | ✅ | ❌ | ❌ |
| Branch settings | ✅ | ❌ | ❌ |
| Audit log | ✅ | ❌ | ❌ |
| Notifications | ✅ | ✅ | ✅ |
| Trainer dashboard | ✅ | ❌ | ✅ |
| Trainer schedule | ✅ | ❌ | ✅ |
| Trainer members | ✅ | ❌ | ✅ (own only) |
| Workout plans + exercises | ✅ | ❌ | ✅ |

---

## 12. Running the Project

### Prerequisites
- Node.js ≥ 18
- MongoDB Atlas account (or local MongoDB with `mongod`)
- Two terminal windows

### Server
```bash
cd server
npm install
# Create server/.env from server/.env.example (fill in MONGO_URI and JWT_SECRET)
npm run dev
```
Server starts at `http://localhost:5000`

### Client
```bash
cd client
npm install
npm run dev
```
Client starts at `http://localhost:5173`

### Seed demo data
Run once after the server is started:
```bash
cd server
npm run seed
```
This wipes and re-creates all data: 2 branches, 5 staff accounts, 3 plans per branch, 24 demo members in every status state.

### Run tests (server)
```bash
cd server
npm test
```
Tests are pure-function unit tests (no DB) covering all business rules: date math, status computation, freeze extension, check-in decisions, discounts, money precision, phone validation.

---

## 13. Seed Data & Demo Accounts

After running `npm run seed`:

| Role | Email | Password | Branch |
|---|---|---|---|
| Owner | `owner@kingsgym.et` | `Owner@123` | Both |
| Receptionist | `recep1@kingsgym.et` | `Staff@123` | Bole (G1) |
| Receptionist | `recep2@kingsgym.et` | `Staff@123` | Piassa (G2) |
| Trainer | `trainer1@kingsgym.et` | `Trainer@123` | Bole (G1) |
| Trainer | `trainer2@kingsgym.et` | `Trainer@123` | Piassa (G2) |

Also available via phone:

| Role | Phone | Password |
|---|---|---|
| Owner | `0911111100` | `Owner@123` |
| Receptionist G1 | `0911111101` | `Staff@123` |
| Receptionist G2 | `0911111102` | `Staff@123` |

### Demo member states
The seed creates 24 members spread across 5 states:
- `active` — normal active subscription
- `expiring_soon` — membership ends within 7 days
- `expired` — membership already expired
- `frozen` — membership currently frozen
- `scheduled_renewal` — has an upcoming scheduled subscription

---

*Documentation generated from source code — Kings Gym Management System v1.0*
