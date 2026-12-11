# TableFlow — Architecture & Execution Plan

## 1. Problem Statement
**Topic:** *Design a solution to improve restaurant table reservations and seating management.*

During peak lunch and dinner rushes, restaurants lose revenue and frustrate guests due to five interconnected operational bottlenecks:
1. **Poor table utilization**: Seating a party of 2 at a 6-top wastes 4 covers; conversely, hosts struggle to combine adjacent tables for groups of 7–10.
2. **Double-bookings & timing conflicts**: Overlapping reservations on the same table without accounting for average dining duration (90 minutes).
3. **Inaccurate walk-in wait estimates**: Hosts guess wait times instead of computing them from currently seated tables and their dining stage.
4. **No-show & late-arrival leakage**: Reserved tables sit empty past the grace period while walk-ins leave.
5. **Disconnected guest booking**: Diners book without real-time floor visibility, forcing manual phone confirmations and rework at the host stand.

---

## 2. Target Users & Dual-Role Experience
1. **Restaurant Host / Floor Manager** (*Host Stand View*): Manages the live floor map, assigns optimal tables, tracks dining stages, manages the walk-in waitlist, handles no-shows, and monitors shift KPIs.
2. **Diner / Guest** (*Guest Booking View*): Checks live capacity-aware time slots, books a table with zone preference & special requests, receives an instant confirmation code, and looks up/modifies their reservation.

Both views share the same live state, so a guest booking immediately updates the Host Stand and table availability.

---

## 3. Requirement-to-Feature Mapping

| Problem Area | TableFlow Feature | How It Solves It |
| :--- | :--- | :--- |
| Table utilization | **Best-Fit Table Matcher & Table Combining** | Scores available tables to pick the smallest table $\ge$ party size matching zone preference, and proposes combining adjacent tables (e.g., T4 + T5) for large groups (6–10). |
| Double-booking | **90-Min Conflict Guard** | Blocks overlapping bookings on the same table within a 90-minute dining window and computes live slot availability dynamically from total floor capacity. |
| Walk-in wait chaos | **Dynamic Wait-Time Estimator** | Calculates realistic wait minutes from seated tables of matching capacity and their current dining stage (*Seated → Mains → Check Dropped → Cleaning*). |
| No-shows | **15-Min Grace Window Alerts** | Flags overdue reservations so hosts can 1-click release the table to the next matching walk-in. |
| Turnover blind spots | **4-Stage Table Lifecycle** | Tracks *Available → Reserved → Seated (with dining stage) → Needs Cleaning → Available*, preventing premature seating. |
| Guest friction | **Zero-Login Guest Self-Booking** | Instant booking with live slot availability, zone preference, dietary/accessibility tags, and a lookup confirmation code (`TF-XXXX`). |

---

## 4. Data Model
- **Table**: `id`, `label` (e.g., `M1`, `P2`, `B1`), `zone` (`main` | `patio` | `booth`), `capacity` (2, 4, 6, 8), `status` (`available` | `reserved` | `seated` | `cleaning`), `diningStage?` (`just_seated` | `mains` | `check_dropped`), `seatedAt?`, `currentPartyName?`, `currentPartySize?`, `adjacentTo: string[]`, `combinedWith?: string[]`.
- **Reservation**: `id`, `code` (`TF-XXXX`), `guestName`, `phone`, `partySize`, `date`, `timeSlot`, `zonePreference` (`any` | `main` | `patio` | `booth`), `assignedTableIds: string[]`, `status` (`confirmed` | `seated` | `completed` | `no_show` | `cancelled`), `tags: string[]` (`Birthday`, `Wheelchair`, `High Chair`, `Allergy`, `VIP`), `notes?`, `createdAt`, `isLate?: boolean`.
- **WaitlistEntry**: `id`, `guestName`, `phone`, `partySize`, `zonePreference`, `quotedWaitMin`, `joinedAt`, `status` (`waiting` | `seated` | `left`), `notes?`.

---

## 5. Edge Cases & Operational Guardrails
1. **Large parties exceeding single-table capacity (7–10 guests)**: Automatically detects combinable adjacent tables in the same zone and reserves/seats them as a linked pair.
2. **Duplicate / overlapping bookings**: Prevents assigning a table that already has a confirmed reservation within ±90 minutes.
3. **Cleaning buffer**: Completing a seated table moves it to `Needs Cleaning` first, requiring a 1-click *Mark Ready* before seating the next party.
4. **No-show recovery**: Late reservations display a clear alert banner with 1-click *Mark No-Show & Release Table*.
5. **Empty / invalid states**: Form validation on party size, guest name, and phone; clear empty states when a zone or queue has zero items.

---

## 6. Architecture, Tech Stack & Trade-offs
- **Stack**: React 19 + TypeScript + Vite + Tailwind CSS + Lucide Icons.
- **Design Direction**: Authentic hospitality aesthetic (warm stone/linen canvas `#FAF8F5`, crisp white surfaces `#FFFFFF`, deep charcoal ink `#1C1917`, terracotta accent `#B45309`, forest green `#2F6F4E` for available tables)—deliberately avoiding generic AI purple gradients or neon dark-mode clichés.
- **Persistence Strategy (`localStorage` behind `storageService`)**:
  - *Why*: Deploys as a zero-backend live demo on **GitHub Pages** so judges can test immediately on any device with zero latency and isolated sandboxes (judges don't overwrite each other's demo state).
  - *Production Scaling Path*: Swapping `storageService` for a Postgres/Supabase backend with Realtime subscriptions and optimistic locking (`SELECT ... FOR UPDATE`) handles multi-terminal host stands and SMS notifications.

---

## 7. Scope: MVP vs. Stretch Goals
- **MVP (Must Ship by 5:15 PM)**: Live interactive floor plan, Best-Fit matcher + table combining, Reservations queue with conflict guard & no-show handling, Smart Waitlist with dynamic ETA, Guest self-booking with confirmation lookup, Shift KPIs, and Reset Peak Rush Demo.
- **Stretch (60–75 min Buffer)**: Quick search/filter across reservations, zone occupancy breakdown, printable/copyable booking confirmation card, and table turnover simulation button (*Advance 15 min*).
