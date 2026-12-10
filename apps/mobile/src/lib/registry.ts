import type { Currency } from '@gift/shared';

export type Occasion = 'birthday' | 'wedding' | 'leaving' | 'work_milestone' | 'baby' | 'graduation' | 'other';

export const OCCASIONS: { id: Occasion; label: string }[] = [
  { id: 'birthday', label: 'Birthday' },
  { id: 'wedding', label: 'Wedding' },
  { id: 'leaving', label: 'Leaving do' },
  { id: 'work_milestone', label: 'Work milestone' },
  { id: 'baby', label: 'New baby' },
  { id: 'graduation', label: 'Graduation' },
  { id: 'other', label: 'Something else' },
];

export interface GuestWish {
  id: string;
  name: string;
  note: string | null;
  photo_path: string | null;
  priority: 'must_have' | 'nice_to_have';
}

export interface GuestRegistry {
  id: string;
  title: string;
  recipient: string;
  occasion: Occasion;
  message: string | null;
  event_date: string | null;
  currency: Currency;
  wishes: GuestWish[];
}

/** A share-link slug from a title, e.g. "Maya's 30th" -> "mayas-30th-k3f9". */
export function makeSlug(title: string): string {
  const base = title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30);
  const suffix = Math.random().toString(36).slice(2, 6).padEnd(4, '0');
  return base ? `${base}-${suffix}` : `registry-${suffix}`;
}

/** Pulls a slug out of a pasted share link, or returns the text if it is one. */
export function slugFromInput(input: string): string | null {
  const text = input.trim();
  const match = text.match(/\/r\/([a-z0-9-]{4,40})/i) ?? text.match(/^([a-z0-9-]{4,40})$/i);
  return match ? match[1].toLowerCase() : null;
}

/** "450" or "450.50" -> 45000 / 45050. Returns null if not a valid amount. */
export function parseMoneyToMinor(input: string): number | null {
  const text = input.trim().replace(/[£$,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const [whole, frac = ''] = text.split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}

export function formatDate(iso: string | null): string | null {
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  });
}
