# TableFlow — Restaurant Table Reservations & Seating Management

> Built for **Stark Vibe-a-thon 2026**
> **Live Demo:** [https://gauravsofttech7-svg.github.io/stark-vibeathon-2026/](https://gauravsofttech7-svg.github.io/stark-vibeathon-2026/)

TableFlow is a dual-role restaurant floor operations and guest self-booking web application designed to eliminate peak-hour seating chaos, table underutilization, double-bookings, no-show leakage, and inaccurate walk-in wait quotes.

---

## Key Features

### 1. Host Stand Operations
- **Interactive Visual Floor Plan**: 14 tables (54 seats) grouped across *Main Dining*, *Garden Patio*, and *Quiet Booths* with real-time status states (*Available*, *Reserved*, *Seated*, *Needs Cleaning*), zone filters, and hover-triggered Best-Fit highlights.
- **Best-Fit Table Matcher & Adjacent Combining**: Automatically assigns the smallest available table matching party size and zone preference, and seamlessly combines adjacent tables (e.g., `M4 + M5` or `B3 + B4`) for large groups of 6–10 guests.
- **90-Minute Conflict Guard**: Prevents overlapping bookings and walk-in collisions within a 90-minute dining window across both Host Stand and Guest Booking.
- **15-Minute No-Show Grace Alerts**: Flags overdue reservations past the grace period with 1-click **Mark No-Show & Release Table**.
- **4-Stage Table Lifecycle**: Tracks *Just Seated → Mains Served → Check Dropped → Needs Cleaning → Available*, enforcing a busing buffer before re-seating.
- **Dynamic Walk-In Waitlist**: Computes live wait-time quotes from seated dining stages, cleaning turnaround, and queue position, with 1-click **Seat Best Fit**.
- **Live Shift KPIs & Clock Simulator**: Tracks Seat Occupancy %, Covers Served, Estimated Walk-In Wait, Active Waitlist, and No-Show Rate, plus a **+15m** service simulator and **Reset Demo** button.

### 2. Guest Self-Booking (Zero-Login, Live Synced)
- **Capacity-Aware Live Time Slots**: Displays *Open*, *Last table*, or *Full* dynamically from real floor capacity and 90-minute windows.
- **Special Occasion & Accessibility Tags**: Supports *Birthday*, *Anniversary*, *Wheelchair*, *High Chair*, and *Allergy* notes.
- **Instant Confirmation & Self-Service Management**: Generates a copyable `TF-XXXX` confirmation code and lets guests look up live status or cancel (immediately freeing tables on the Host Stand).

---

## 2-Minute Judge Walkthrough

1. **Overdue No-Show Recovery**: On load (Friday 7:45 PM peak rush), click **Mark No-Show & Release** on overdue `TF-4821` (Marcus Vance) — Table `M6` immediately returns to Available.
2. **Large-Party Table Combining**: Open the **Waitlist** tab and hover/click **Seat Best Fit (M4+M5)** on Nadia Kapoor (party of 7) — `M4` and `M5` seat together as a linked `Combined M4+M5` group.
3. **Cleaning Buffer & Turnover**: Click `P1` (*Cleaning*) → **Mark Ready (Available)**, or click **+15m** in the top bar to watch dining stages progress, bused tables open up, and late arrivals trigger alerts.
4. **Live Guest Booking Sync**: Switch to **Guest Booking**, book a party of 9 at `9:30 PM`, copy the generated `TF-XXXX` code, click **View Live on Host Stand**, then test cancelling it under **Manage Booking**.

---

## Architecture & Tech Stack

- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4, Lucide Icons.
- **Design System**: Calm, editorial hospitality palette (warm linen `#FAF8F5`, crisp white cards `#FFFFFF`, warm charcoal `#1C1917`, forest green `#2F6F4E`, warm amber `#B45309`, slate `#334155`).
- **Persistence**: Clean `storageService` abstraction backed by `localStorage` for instant zero-backend GitHub Pages sandboxing (swappable for Postgres/Supabase with row-level locking in production).
- **Documentation**: See [PLAN.md](./PLAN.md) for architecture & requirement mapping and [PROMPTS.md](./PROMPTS.md) for the full AI prompt log.

---

## Local Development & Verification

```bash
npm install
npm test        # Runs automated unit tests for the seating & scheduling engine
npm run build   # Strict TypeScript check + Vite production bundle
npm run dev     # Starts local dev server
```
