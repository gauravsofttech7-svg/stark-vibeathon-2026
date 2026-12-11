export type ZoneId = 'main' | 'patio' | 'booth';

export type TableStatus = 'available' | 'reserved' | 'seated' | 'cleaning';

export type DiningStage = 'just_seated' | 'mains' | 'check_dropped';

export type SpecialTag =
  | 'Birthday'
  | 'Anniversary'
  | 'Wheelchair'
  | 'High Chair'
  | 'Allergy'
  | 'VIP';

export interface RestaurantTable {
  id: string;
  label: string;
  zone: ZoneId;
  capacity: number;
  shape: 'square' | 'round' | 'rect';
  status: TableStatus;
  adjacentTo: string[];
  combinedWith?: string[];
  diningStage?: DiningStage;
  seatedAt?: number; // timestamp in ms
  currentReservationId?: string;
  currentWaitlistId?: string;
  currentGuestName?: string;
  currentPartySize?: number;
}

export type ReservationStatus =
  | 'confirmed'
  | 'seated'
  | 'completed'
  | 'no_show'
  | 'cancelled';

export interface Reservation {
  id: string;
  code: string;
  guestName: string;
  phone: string;
  partySize: number;
  date: string; // YYYY-MM-DD
  timeSlot: string; // HH:MM (24h, e.g., "19:30")
  zonePreference: ZoneId | 'any';
  assignedTableIds: string[];
  status: ReservationStatus;
  tags: SpecialTag[];
  notes?: string;
  createdAt: number;
  isLate?: boolean;
}

export type WaitlistStatus = 'waiting' | 'notified' | 'seated' | 'left';

export interface WaitlistEntry {
  id: string;
  token: string;
  guestName: string;
  phone: string;
  partySize: number;
  zonePreference: ZoneId | 'any';
  quotedWaitMin: number;
  joinedAt: number;
  status: WaitlistStatus;
  notifiedAt?: number;
  notifiedTableIds?: string[];
  notes?: string;
}

export interface TableMatchSuggestion {
  tableIds: string[];
  labels: string[];
  totalCapacity: number;
  wastedSeats: number;
  isCombined: boolean;
  zone: ZoneId;
  reason: string;
}

export interface RestaurantState {
  restaurantName: string;
  shiftTime: string; // Simulated current service time e.g. "19:45"
  tables: RestaurantTable[];
  reservations: Reservation[];
  waitlist: WaitlistEntry[];
  coversServedToday: number;
  totalNoShowsToday: number;
}
