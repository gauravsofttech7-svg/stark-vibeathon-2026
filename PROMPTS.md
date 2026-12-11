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

---

## Prompt 4 — Outside-Restaurant Live Queue, Digital Queue Pass, Lobby Display & Mobile Host Stand UX
**Goal:** Directly solve the restaurant entrance crowding / outside waiting problem with a connected 3-view experience (Host Stand, Guest Portal, Lobby Display) while keeping both desktop and mobile layouts crisp, visible, and overflow-free.

```text
Solve the outside-of-restaurant waiting issue end-to-end and keep both desktop and mobile views clear, visible, and clean:
1. Extend data model (src/types.ts, src/data/seedData.ts, src/services/storageService.ts):
   - Add 'notified' status to WaitlistStatus ('waiting' | 'notified' | 'seated' | 'left'), sequential queue tokens (Q-101, Q-102, Q-103), notifiedAt, notifiedTableIds, and currentWaitlistId on held tables.
   - Add generateQueueToken, maskGuestName, and getLiveWaitTimesByBracket helpers to src/engine/seatingEngine.ts.
2. Guest Portal Self-Join Live Queue & Digital Queue Pass (src/components/GuestBookingView.tsx, src/components/DigitalQueuePass.tsx):
   - 3 clean responsive tabs: Join Live Queue | Reserve a Table | Check Pass / Booking.
   - Live Wait Times Right Now strip (1–2, 3–4, 5–6, 7–8 Guests) computed from live floor capacity.
   - Zero-login walk-in self-join issuing an instant Live Digital Queue Pass (Q-104) with 3-stage progress (In Queue -> Table Ready 5-min hold -> Seated), live queue position, dynamic ETA, table-ready banner when notified, and 1-click Leave Queue.
   - Unified lookup for both reservation codes (TF-XXXX) and queue tokens (Q-XXX) with quick-lookup demo chips.
3. Host Stand "Call / Notify Guest" Flow (src/components/OperationsPanel.tsx, src/components/FloorPlan.tsx, src/components/TableInspector.tsx, src/App.tsx):
   - Show queue tokens, live ETAs, and "Call / Notify" button holding Best-Fit table(s) for 5 minutes with simulated SMS toast.
   - Show "Called — 5m hold" badge with 1-click "Seat Now" and "No-Show / Release", keeping Floor Plan, Table Inspector, and Waitlist 100% consistent.
4. Outside Entrance Lobby Display (src/components/LobbyBoard.tsx, src/components/Header.tsx):
   - 3-view Header switcher (Host Stand | Guest Portal | Lobby Display) with zero overflow on 375px mobile and 1440px desktop.
   - High-contrast warm hospitality entrance board featuring Now Calling (tokens, privacy-masked names, party size, ready table/zone), Live Wait Times by party size, Up Next in Queue, and "Join Queue on Your Phone ->" CTA.
5. Mobile Host Stand UX:
   - Add a clean < lg top sub-tab switcher (Floor Plan | Reservations | Waitlist) so mobile hosts never scroll past 14 tables to reach Reservations or Waitlist, preserving side-by-side layout on lg+ desktop.
6. Expand automated unit tests and verify npm test and npm run build pass with zero errors.
```

**Outcome:** Implemented the complete outside-waiting queue workflow (self-join live queue, Live Digital Queue Pass, Host Stand Call/Notify 5-min hold flow, Lobby Display entrance board, and Mobile Host Stand sub-tab navigation), expanded automated unit tests to 15/15 passing, and verified TypeScript + Vite production build (`npm run build`) with zero errors.



---

## Prompt 4 — Outside-Restaurant Digital Queue, Lobby Display, RBAC Kiosk Lock & Input Security
**Goal:** Eliminate crowding outside the restaurant with self-join digital queue passes, an entrance Lobby Display with masked PII, Role-Based Staff PIN Kiosk Lock, and strict validation/anti-spam hardening.

```text
1. Solve outside-restaurant waiting end-to-end:
   - Add a zero-login "Join Live Queue" flow in Guest Portal showing live wait times by party size before joining, issuing a Digital Queue Pass (Q-XXX) with live position, dynamic ETA, 3-step progress (In Queue -> Table Ready 5-min hold -> Seated), and 1-click Leave Queue.
   - Add Host Stand "Call / Notify Guest" (5-min table hold with simulated SMS toast) and 1-click Seat Now.
   - Add a read-only "Lobby Display" entrance board showing Now Calling tokens, Up Next queue with masked PII (e.g. "Priya M."), and live wait brackets.
   - Add mobile Host Stand sub-tabs (Floor Plan | Reservations | Waitlist) for crisp mobile usability.
2. Add Role-Based Access Control (Kiosk Lock with Staff PIN 1234) and centralized input validation & anti-spam security (src/utils/validation.ts):
   - Reject HTML/XSS characters (< >), validate 7-15 digit phone numbers, cap notes at 160 chars, block duplicate-phone queue/booking spam, and keep defensive localStorage validation.
3. Expand unit tests (19 total), verify zero-error production build, finalize README.md, and deploy to GitHub Pages.
```

**Outcome:** Implemented `DigitalQueuePass.tsx`, `LobbyBoard.tsx`, `src/utils/validation.ts`, Staff PIN (`1234`) Kiosk Lock modal, 19/19 passing unit tests, clean production build, and live GitHub Pages deployment.
