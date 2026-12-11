# TableFlow — Restaurant Table Reservations & Seating Management

**Stark Vibe-a-thon 2026 Submission**  
**Live Demo (GitHub Pages):** https://gauravsofttech7-svg.github.io/stark-vibeathon-2026/

---

## 1. Problem Understanding
Busy restaurants lose covers and frustrate diners during peak service because of five connected operational bottlenecks:
1. **Outside-restaurant waiting & crowding**: Walk-in guests gather around the host stand without knowing real wait times or queue position.
2. **Poor table utilization**: Seating a party of 2 at a 6-top wastes seats, while large groups (7–10) struggle to get adjacent tables combined cleanly.
3. **Double-bookings & timing overlaps**: Bookings collide when dining duration (90 minutes) isn't enforced across floor capacity.
4. **No-show revenue leakage**: Reserved tables sit empty past the grace period while walk-ins leave.
5. **Turnover & cleaning blind spots**: Hosts lack live visibility into dining stages (*Just Seated → Mains → Check Dropped → Needs Cleaning*).

---

## 2. Solution Overview — 3 Roles, One Live State
**TableFlow** is a responsive, hospitality-first web application combining three connected roles over a unified real-time operational engine:

| Role | Workspace | Capabilities |
| :--- | :--- | :--- |
| **Host / Staff** | **Host Stand** | Interactive floor plan across 3 zones (*Main Dining, Garden Patio, Quiet Booths*), Best-Fit seating & adjacent table combining (`M4 + M5`), 4-stage turnover + cleaning buffer, 15-min no-show recovery, Reservations Queue, Waitlist **Call/Notify (5-min hold)**, `+15m` shift simulator, and live Shift KPIs. |
| **Guest / Diner** | **Guest Portal** | Zero-login **Self-Join Live Queue** with live wait times by party size before joining, instant **Digital Queue Pass (`Q-XXX`)** with live status (`In Queue → Table Ready → Seated`) & 1-click *Leave Queue*, capacity-aware **Reserve a Table** with instant **`TF-XXXX`** confirmation code, and self-service pass/booking lookup. |
| **Outside Entrance Screen** | **Lobby Display** | Read-only entrance display showing **Now Calling** tokens, **Up Next** queue with **masked PII** (`Priya M.`, zero phone numbers or private notes), and live wait estimates by party size. |

### Built-In Validation, Security & RBAC
- **Kiosk Lock (Staff PIN `1234`)**: Lock the tablet into Guest/Lobby mode so diners outside cannot access Host Stand controls without entering the Staff PIN (`1234`).
- **Centralized Input Validation (`src/utils/validation.ts`)**: Rejects HTML/XSS characters (`<` `>`), validates phone formats (7–15 digits), enforces party size bounds (`1–10`), caps notes (`160` chars), blocks past dates/slots, and prevents **duplicate-phone queue/booking spam**.
- **Privacy & Storage Safety**: Lobby Display masks surnames and hides all phone/dietary details; `storageService.ts` validates persisted JSON defensively and falls back safely on corruption.

---

## 3. Architecture & Engineering Trade-offs
See [PLAN.md](./PLAN.md) for the full design document and [PROMPTS.md](./PROMPTS.md) for the complete iterative prompt log.

- **Stack**: React 19 + TypeScript + Vite + Tailwind CSS v4 + Lucide Icons.
- **Persistence (`localStorage` behind `storageService`)**: Runs 100% client-side on GitHub Pages so every evaluator gets an instant, zero-latency isolated sandbox on any phone or laptop without overwriting other testers. In production, `storageService` swaps cleanly to Postgres/Supabase Realtime with row-level locking (`SELECT ... FOR UPDATE`).
- **Design Direction**: Calm hospitality palette (`#FAF8F5` linen canvas, `#FFFFFF` cards, `#1C1917` charcoal ink, forest green / warm amber / slate status semantics) — deliberately avoiding generic AI gradients or visual clutter.

---

## 4. Run Locally

```bash
npm install
npm test        # Runs 19 automated engine & validation unit tests
npm run dev     # Starts local dev server at http://localhost:5173/stark-vibeathon-2026/
npm run build   # Type-checks and builds production bundle into dist/
```

---

## 5. 2-Minute Live Demo Walkthrough
1. **Peak Rush Overview (Host Stand)**: Explore the Friday 7:45 PM dinner rush floor plan (14 tables / 54 seats across 3 zones) and live KPIs.
2. **Solve Outside Waiting**: Switch to **Guest Portal → Join Live Queue**, check live wait brackets, join to get **Live Queue Pass (`Q-104`)**, view **Lobby Display** (masked PII), then switch to **Host Stand → Waitlist → Call / Notify → Seat Now**.
3. **Smart Floor Operations**: Release the overdue reservation (`TF-4821`) in 1 click, seat a party of 8 at combined **`M4 + M5`**, and advance a table through **Check Dropped → Needs Cleaning → Mark Ready**.
4. **Guest Self-Booking & Conflict Guard**: Book a table in **Guest Portal → Reserve a Table**, copy the `TF-XXXX` confirmation code, verify it syncs live to Host Stand, and toggle **Kiosk Lock (PIN `1234`)**.
5. **Live Shift Simulation**: Click **`+15m`** in the header to watch dining stages progress, cleaning finish, and wait times recalculate dynamically—or click **Reset Demo** anytime.
