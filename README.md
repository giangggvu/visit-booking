# Hẹn Thăm - nursing home visit booking

[![CI](https://github.com/giangggvu/visit-booking/actions/workflows/ci.yml/badge.svg)](https://github.com/giangggvu/visit-booking/actions/workflows/ci.yml)
![Next.js](https://img.shields.io/badge/Next.js-16-black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791)
![License](https://img.shields.io/badge/license-MIT-green)

Families book visits to relatives living in a nursing home; staff manage visiting hours, capacity and
check-in at the front desk. The interface is in Vietnamese and designed for older users.

**The core technical promise: a visiting slot can never hold more visitors than its capacity, even when
many people book the same slot at the same moment.** A test fires 20 simultaneous requests at a 6-place slot
and checks that exactly 6 succeed.

This project grew out of nine months volunteering with the Đà Nẵng Association of the Elderly and a survey I
ran among older people: visits matter a lot to residents, and crowded visiting hours are tiring for them.

| Family: choose a time                                             | Family: booking with QR code                      |
| ----------------------------------------------------------------- | ------------------------------------------------- |
| ![Choose date and time](docs/screenshots/02-book-choose-slot.png) | ![Booking QR](docs/screenshots/03-booking-qr.png) |
| **Staff: today at the front desk**                                | **Staff: week view (places left)**                |
| ![Staff today](docs/screenshots/04-staff-today.png)               | ![Week view](docs/screenshots/05-staff-week.png)  |

## Features

**Families (`FAMILY`)**

- Ask to be linked to a resident by full name and room number (the resident list is never shown to them).
- Book in three steps: relative → date and slot with free places → number of visitors → confirm.
  With only one linked relative, step 1 is skipped.
- "My visits": QR code and short code for the front desk, cancel, download an `.ics` file for the phone calendar.

**Staff (`STAFF`)**

- **Today**: visitors grouped by slot, check-in by typed code or by scanning the QR code with the camera
  (`BarcodeDetector`, where the browser supports it), mark no-shows once the slot has ended.
- **Week view**: places left in every slot.
- Approve or reject link requests, manage residents, add closures (holidays, outbreaks), edit visiting hours
  and every booking rule.

**Accessibility**: 18 px base font, text contrast ≥ 7:1 for body text, 56 px buttons, visible focus ring,
skip link, labelled forms with announced errors, fully usable with the keyboard. Lighthouse Accessibility scores **100** on all 13 pages, and the end-to-end test runs
[axe](https://github.com/dequelabs/axe-core) on the key pages.

## Booking rules

All rules live on the `Facility` row, are editable by staff and seeded with these defaults.
The pure rule functions are in [`src/lib/booking/rules.ts`](src/lib/booking/rules.ts) and each one has tests.

| Rule                            | Default                                                                                                                  |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Visiting hours, per weekday     | 09:00 - 11:00 and 14:30–17:00                                                                                              |
| Slot length                     | 30 minutes (a slot must fit entirely inside a window)                                                                    |
| Capacity per slot               | 6 visitors                                                                                                               |
| Visitors per booking            | 1 to 3                                                                                                                   |
| Booking window                  | today up to 14 days ahead, in the facility's local date                                                                  |
| Cancellation                    | at least 2 hours before the visit                                                                                        |
| Closures                        | no booking in any slot that overlaps a closure; adding a closure cancels the bookings it overlaps and frees their places |
| Who can book                    | only families whose link to that resident is `APPROVED`, and only for active residents                                   |
| One visit per resident per slot | a resident can't receive two bookings in the same slot                                                                   |
| Check-in                        | on the day of the visit only, once                                                                                       |
| No-show                         | only after the slot has ended                                                                                            |

Every violation has a stable error code and a clear Vietnamese message, e.g. `SLOT_FULL` →
"Khung giờ này đã đủ người. Vui lòng chọn khung giờ khác."

### Time zones

Everything is stored in UTC. Opening hours are stored as minutes after **local** midnight, and are turned into
UTC slot times with the facility's time zone (`Asia/Ho_Chi_Minh`) using `date-fns-tz`. "Today", the booking
window and the check-in day are all computed in local time, so 00:30 in Hồ Chí Minh City is already the next
day even though it is still the previous day in UTC. There are tests for exactly this.

## Never over capacity

`Slot` rows are created lazily on the first booking and hold a `bookedCount`. Booking is one transaction
([`src/lib/booking/service.ts`](src/lib/booking/service.ts)):

```sql
-- 1. Create the slot if it doesn't exist yet (two first bookings can race here; only one insert wins)
INSERT INTO "Slot" (id, "facilityId", "startsAt", "bookedCount") VALUES (…, 0)
ON CONFLICT ("facilityId", "startsAt") DO NOTHING;

-- 2. Lock the row. Any other transaction for this slot now waits here.
SELECT id, "bookedCount" FROM "Slot" WHERE "facilityId" = … AND "startsAt" = … FOR UPDATE;

-- 3. In application code: bookedCount + visitorCount <= capacity, else SLOT_FULL
--    (and: no other active booking for this resident in this slot)

-- 4. Create the booking and add to the count, then COMMIT (which releases the lock)
INSERT INTO "Booking" …;
UPDATE "Slot" SET "bookedCount" = "bookedCount" + … WHERE id = …;
```

```mermaid
sequenceDiagram
    participant A as Request A
    participant DB as Postgres
    participant B as Request B
    A->>DB: INSERT slot ON CONFLICT DO NOTHING
    B->>DB: INSERT slot ON CONFLICT DO NOTHING
    A->>DB: SELECT … FOR UPDATE (gets the lock, count = 5)
    B->>DB: SELECT … FOR UPDATE (waits)
    A->>DB: count 5 + 1 ≤ 6 → INSERT booking, count = 6, COMMIT
    DB-->>B: lock granted, reads count = 6
    B->>B: 6 + 1 > 6 → SLOT_FULL, ROLLBACK
```

Why it holds: the check and the write happen while the row is locked, so no two transactions can both read
"5" and both write "6". Cancelling and closures take the same lock before giving places back, so a place is
never released twice (there is a test with 5 concurrent cancels of the same booking). Check-in and no-show use
a conditional `UPDATE … WHERE status = 'BOOKED'` so they are also safe under races.

**The test proves it.** [`tests/integration/booking.test.ts`](tests/integration/booking.test.ts) sends 20
concurrent single-visitor bookings at one slot against a real Postgres database: exactly 6 succeed and 14 get
`SLOT_FULL` with the Vietnamese message. With the `FOR UPDATE` removed, the same test fails with 11 bookings in a
6-place slot.

## Data model

No health information about residents is stored: only name, room and whether they currently accept visits.

```mermaid
erDiagram
    Facility ||--o{ OpeningHours : "has"
    Facility ||--o{ Closure : "has"
    Facility ||--o{ Resident : "houses"
    Facility ||--o{ Slot : "has"
    User ||--o{ Session : "signs in with"
    User ||--o{ FamilyLink : "requests"
    User ||--o{ Booking : "makes"
    Resident ||--o{ FamilyLink : "linked to"
    Resident ||--o{ Booking : "visited in"
    Slot ||--o{ Booking : "holds"

    Facility {
        string id PK
        string name
        string timezone "Asia/Ho_Chi_Minh"
        int slotMinutes "30"
        int slotCapacity "6"
        int maxVisitorsPerBooking "3"
        int bookingWindowDays "14"
        int cancelCutoffMinutes "120"
    }
    OpeningHours {
        int weekday "0 = Sunday"
        int startMinute "local"
        int endMinute "local"
    }
    Closure {
        datetime startsAt "UTC"
        datetime endsAt "UTC, exclusive"
        string reason
    }
    User {
        string email UK
        string passwordHash "bcrypt"
        string fullName
        Role role "FAMILY | STAFF"
    }
    Session {
        string id PK "sha256(cookie token)"
        datetime expiresAt
    }
    Resident {
        string fullName
        string room
        bool active
    }
    FamilyLink {
        string relationship
        LinkStatus status "PENDING | APPROVED | REJECTED"
    }
    Slot {
        datetime startsAt "UTC; unique with facilityId"
        int bookedCount
    }
    Booking {
        string code UK "6 chars"
        int visitorCount
        BookingStatus status "BOOKED | CANCELLED | CHECKED_IN | NO_SHOW"
        string cancelReason
    }
```

## Tech stack

- **Next.js 16** (App Router, Server Components, Server Actions), **TypeScript** strict, **Tailwind CSS 4**
- **PostgreSQL 16** + **Prisma 7** (driver adapter `@prisma/adapter-pg`), migrations and seed
- **Zod** for every form and Server Action input
- **Auth**: email + password (bcrypt, cost 12), server-side sessions in Postgres, `httpOnly` `SameSite=Lax`
  cookie. The cookie holds a random token; the database only stores its SHA-256 hash. Auth.js v5 is still in
  beta, so this small, explicit version is used instead. Every page and every Server Action checks the role
  itself ([`src/lib/auth/dal.ts`](src/lib/auth/dal.ts)).
- **date-fns-tz**, **qrcode**
- **Vitest** (unit + integration against real Postgres), **Playwright** + **axe** (end to end)
- **Docker Compose** for Postgres, **GitHub Actions** for lint, type check, migration drift check, tests,
  build and the end-to-end test

## Run it locally

Requirements: Node.js 20.19+ and Docker.

```bash
git clone https://github.com/giangggvu/visit-booking.git
cd visit-booking
npm install
docker compose up -d
npm run dev
```

`npm run dev` applies migrations and, the first time, seeds the demo data. No `.env` file is needed for the
Docker setup (copy `.env.example` to `.env` to point somewhere else). Open http://localhost:3000.

Demo accounts (password `hentham123` for all):

| Role   | Email                                          | Notes                                     |
| ------ | ---------------------------------------------- | ----------------------------------------- |
| Staff  | `nhanvien1@hentham.vn`, `nhanvien2@hentham.vn` |                                           |
| Family | `lan@example.com`                              | linked to two residents                   |
| Family | `minh@example.com`                             |                                           |
| Family | `thao@example.com`                             | has one link request waiting for approval |

To link a new family account to a seeded resident, use for example **Võ Văn Thành**, room **B101**.

| Command                              | What it does                                                                      |
| ------------------------------------ | --------------------------------------------------------------------------------- |
| `npm run db:seed`                    | Reset the demo data (wipes the tables)                                            |
| `npm test`                           | Unit and integration tests (uses `visit_booking_test`, created by Docker Compose) |
| `npm run test:e2e`                   | Playwright end-to-end test (run `npm run db:seed` first)                          |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript                                                               |

## Project structure

```
prisma/
  schema.prisma            data model
  migrations/              SQL migrations
  seed.ts                  demo data
src/
  app/
    actions/               Server Actions (auth, family, staff) — validate, authorise, call the services
    gia-dinh/              family pages: my visits, booking wizard, booking detail + .ics, relatives
    nhan-vien/             staff pages: today, week, links, residents, closures, settings
  lib/
    booking/rules.ts       pure booking rules (no DB, no clock)
    booking/service.ts     transactions: create, cancel, check-in, no-show, closures, availability
    links/service.ts       family link requests and review
    auth/                  password hashing, sessions, data access guard
    time.ts                UTC ↔ local time helpers
tests/
  unit/                    rules, .ics, validation
  integration/             services against real Postgres, including the concurrency tests
  e2e/                     one journey across both roles, with axe checks
```

## Decisions and limits

- **Lazy slots.** Slot rows only exist once someone books, so changing opening hours never requires
  regenerating a calendar. Availability for empty slots is computed from the rules.
- **Changing rules doesn't touch existing bookings.** Lowering capacity, for example, keeps bookings already made.
- **One facility.** The schema supports several (`facilityId` everywhere), the UI assumes one.
- **Cache Components is off.** Every page depends on the signed-in user and live counts, so nothing would be
  prerendered anyway.
- Not done yet: email/SMS notifications, password reset, rate limiting on login, deployment.

## License

[MIT](LICENSE) © Vũ Hương Giang
