import type { Reservation, WaitlistEntry } from '../types';

export const STAFF_KIOSK_PIN = '1234';
export const MAX_NAME_LENGTH = 60;
export const MAX_NOTES_LENGTH = 160;

const UNSAFE_HTML_PATTERN = /[<>]/;
const ALLOWED_PHONE_CHARS = /^[0-9+\-().\s]+$/;

export function normalizePhoneDigits(phone: string): string {
  return phone.replace(/\D/g, '');
}

export function validateGuestName(raw: string): { valid: boolean; value: string; error?: string } {
  const value = raw.trim().replace(/\s+/g, ' ');
  if (value.length < 2) {
    return { valid: false, value, error: 'Please enter a valid name (at least 2 characters).' };
  }
  if (value.length > MAX_NAME_LENGTH) {
    return { valid: false, value, error: `Name must be ${MAX_NAME_LENGTH} characters or fewer.` };
  }
  if (UNSAFE_HTML_PATTERN.test(value)) {
    return { valid: false, value, error: 'Special HTML characters (< or >) are not allowed.' };
  }
  return { valid: true, value };
}

export function validatePhoneNumber(raw: string): { valid: boolean; value: string; error?: string } {
  const value = raw.trim();
  if (!value || !ALLOWED_PHONE_CHARS.test(value)) {
    return {
      valid: false,
      value,
      error: 'Enter a valid phone number using digits (7–15 digits, no letters).',
    };
  }
  const digits = normalizePhoneDigits(value);
  if (digits.length < 7 || digits.length > 15) {
    return {
      valid: false,
      value,
      error: 'Phone number must contain between 7 and 15 digits.',
    };
  }
  return { valid: true, value };
}

export function sanitizeNotes(raw?: string): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace(/[<>]/g, '').trim().slice(0, MAX_NOTES_LENGTH);
  return cleaned.length > 0 ? cleaned : undefined;
}

export function findDuplicateActiveQueueEntry(
  waitlist: WaitlistEntry[],
  phone: string
): WaitlistEntry | null {
  const digits = normalizePhoneDigits(phone);
  if (digits.length < 7) return null;
  return (
    waitlist.find(
      (entry) =>
        (entry.status === 'waiting' || entry.status === 'notified') &&
        normalizePhoneDigits(entry.phone) === digits
    ) ?? null
  );
}

export function findDuplicateReservation(
  reservations: Reservation[],
  phone: string,
  date: string,
  timeSlot: string
): Reservation | null {
  const digits = normalizePhoneDigits(phone);
  if (digits.length < 7) return null;
  return (
    reservations.find(
      (res) =>
        res.status === 'confirmed' &&
        res.date === date &&
        res.timeSlot === timeSlot &&
        normalizePhoneDigits(res.phone) === digits
    ) ?? null
  );
}
