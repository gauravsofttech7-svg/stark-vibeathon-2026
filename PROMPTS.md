# Prompts Log — Stark Vibe-a-thon 2026

> Complete log of structured AI prompts used to design, architect, build, polish, and verify **TableFlow** (Restaurant Table Reservations & Seating Management).

---

## Prompt 1 — Problem Analysis, Design Direction & Master Specification
**Goal:** Define the product scope, operational algorithms, authentic hospitality UI direction (non-AI look), and architecture before writing code.

```text
Design and build "TableFlow", a responsive web application (React + TypeScript + Vite + Tailwind CSS, persisted in localStorage behind a clean data service, deployable to GitHub Pages) to improve restaurant table reservations and seating management.

Core operational problems to solve:
1. Smart Table Utilization (Best-Fit Engine):
   - Assign the smallest available table matching party size and zone preference (Main Dining, Patio, Quiet Booths) to minimize wasted seats.
   - Automatically detect and propose combining adjacent tables (e.g., two 4-tops) for large parties (6–10 guests).
2. Double-Booking & Conflict Prevention:
   - Enforce a 90-minute dining window so the same table cannot be double-booked.
   - Compute real-time slot availability for guests directly from actual floor capacity.
3. Accurate Walk-In Waitlist:
   - Calculate dynamic wait-time estimates based on currently seated tables of matching size and their live dining stage (Just Seated → Mains → Check Dropped → Needs Cleaning).
   - Provide 1-click "Seat at Best Table" assignment.
4. No-Show & Turnover Control:
   - Flag overdue reservations past a 15-minute grace period so hosts can release tables to waiting walk-ins.
   - Enforce a "Needs Cleaning" busing state between parties before a table returns to Available.
5. Connected Two-Role Experience:
   - Host Stand View: Interactive visual floor plan, live reservations queue, walk-in waitlist, shift KPIs (Occupancy %, Covers, Avg Wait, No-Show Rate), and a 1-click "Reset Peak Rush Demo" control.
   - Guest Self-Booking View: Mobile-first zero-login booking flow with real-time slot availability, zone preference, special request tags (Birthday, Wheelchair, High Chair, Allergy), instant confirmation code (TF-XXXX), and reservation lookup/cancel.

Visual & UX Direction (Strict — No Generic AI Design):
- Use a calm, refined hospitality palette inspired by real restaurant floor tools: warm linen background (#FAF8F5), crisp white cards (#FFFFFF), subtle stone borders (#E7E5E4), deep charcoal typography (#1C1917), muted warm gray secondary text (#57534E), and restrained semantic status colors (forest green for Available, warm amber/terracotta for Reserved, slate for Seated, soft stone for Cleaning).
- NO purple/indigo gradients, NO neon glows, NO dark glassmorphism, NO emoji clutter, NO decorative pulsing badges.
- Crisp typography, generous whitespace, scannable hierarchy, clear focus states, and full desktop + mobile responsiveness.

Start by creating PLAN.md (requirements mapping, data model, edge cases, architecture trade-offs) and PROMPTS.md, then scaffold a fresh project and build an end-to-end working vertical slice pre-loaded with a realistic Friday dinner rush dataset.
```

**Outcome:** Established `PLAN.md`, `PROMPTS.md`, data model, seating algorithms, and restrained hospitality design system.

---

## Prompt 2 — Core Seating Engine, Dual-Role UI & Automated Verification
**Goal:** Implement the complete TableFlow seating engine, Friday Peak Dinner Rush dataset, localStorage persistence, Host Stand + Guest Self-Booking UI, and unit tests for all scheduling algorithms.

```text
Implement the TableFlow application in src/ aligned with PLAN.md and src/types.ts:
1. Core Engine & Data Layer:
   - src/engine/seatingEngine.ts: Best-Fit Table Matcher (smallest fitting table + zone preference + adjacent table combining for parties 6–10), 90-minute conflict guard, capacity-aware live slot availability calculator, dynamic walk-in wait-time estimator based on seated dining stages and cleaning buffers, 15-minute no-show grace detection, shift KPI calculator (deduplicating combined tables), and a +15m shift clock simulation helper.
   - src/data/seedData.ts: Friday 7:45 PM Peak Dinner Rush dataset (14 tables across Main Dining, Garden Patio, Quiet Booths with adjacency links up to 10–12 combined seats, 1 overdue reservation past 15-min grace, 1 cleaning table, upcoming combined-table reservation, and 3 active walk-ins).
   - src/services/storageService.ts: Defensive localStorage repository with 1-click Reset Peak Rush Demo.
2. Authentic Hospitality UI (warm linen #FAF8F5, crisp white cards, stone borders, charcoal ink, forest green / terracotta / slate semantic tokens — zero AI gradients or emoji clutter):
   - Header with simulated shift clock + "+15m" button, Host Stand | Guest Booking switcher, and Reset Demo.
   - Shift KPI strip (Seat Occupancy %, Covers Served, Est. Walk-In Wait, Active Waitlist, No-Show Rate).
   - Interactive Visual Floor Plan grouped by zone with Best-Fit hover highlights and slide-over Table Inspector (seat walk-in with optional combine, advance dining stages, cleaning buffer -> Mark Ready, release overdue no-show).
   - Operations Panel (Reservations with search/filter, overdue no-show alert banner, conflict-protected creation; Waitlist with live dynamic ETAs and 1-click Seat Best Fit).
   - Mobile-first Guest Self-Booking view with live capacity-aware slots, instant TF-XXXX confirmation card with copy button, and Manage/Lookup Booking cancellation flow.
3. Add automated unit tests (tests/seatingEngine.test.ts) covering best-fit matching, adjacent table combining (up to 10 guests), 90-minute conflict boundaries, slot capacity, dynamic wait-time estimation, +15m clock progression, and KPI deduplication, then verify npm test and npm run build pass with zero errors.
```

**Outcome:** Implemented the full seating engine, seed dataset, storage service, modular Host Stand & Guest Booking UI, and 7 passing unit tests (`npm test`), with a clean zero-error TypeScript + Vite production build (`npm run build`).

---

## Prompt 3 — Edge-Case Hardening & Live Browser E2E / Visual QA
**Goal:** Stress-test every operational guardrail (90-minute conflict guard, past-slot rejection, waitlist ETAs, combined-table holds, future-date bookings, React 19 state updates) and verify desktop & mobile rendering in headless Chrome.

```text
Audit TableFlow end-to-end and fix any scheduling, state, or visual regressions:
1. Enforce past-date and past-slot rejection across findBestFitForSlot, getSlotAvailability, Host Quick Reservation, and Guest Booking.
2. Enforce the 90-minute conflict guard inside TableInspector (blocking walk-ins and adjacent combinations when a confirmed reservation arrives within 90m) and automatically transition cleaned tables to Reserved when an imminent reservation (<30m) is assigned.
3. Preserve pre-assigned/held tables via preferredTableIds when seating reservations, link combinedWith on multi-table holds, and prevent future-date reservations from being seated during tonight's shift (displaying clear date badges in Host Stand and Manage Booking).
4. Fix dynamic wait-time estimation so open tables with queue ahead quote 0m ("Ready Now") and tables blocked by imminent reservations reflect realistic turnaround times rather than 5m.
5. Expand automated unit tests (11 tests), run real headless Chrome E2E & responsive checks (1440px desktop + 375px mobile), and fix any visual layout issues found in rendered screenshots.
```

**Outcome:** Fixed 11 functional and visual bugs (including Guest Booking tab pill overflow and truncated `"Dr."` table preview), expanded unit tests to 11/11 passing, and verified all end-to-end flows, `localStorage` persistence, and zero console/overflow errors in headless Chrome across desktop and mobile viewports.

