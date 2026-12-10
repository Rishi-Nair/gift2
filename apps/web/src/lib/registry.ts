export interface GuestWish {
  id: string;
  name: string;
  note: string | null;
  priority: "must_have" | "nice_to_have";
}

export interface GuestRegistry {
  id: string;
  title: string;
  recipient: string;
  message: string | null;
  event_date: string | null;
  currency: "GBP" | "USD";
  wishes: GuestWish[];
}

/** Reads what a guest may see of a registry. Returns null if it doesn't exist or is closed. */
export async function getGuestRegistry(slug: string): Promise<GuestRegistry | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Missing Supabase settings: copy apps/web/.env.example to apps/web/.env.local");

  const res = await fetch(`${url}/rest/v1/rpc/guest_registry_view`, {
    method: "POST",
    headers: { apikey: key, "Content-Type": "application/json" },
    body: JSON.stringify({ p_slug: slug }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Couldn't load the registry (${res.status})`);
  return (await res.json()) as GuestRegistry | null;
}

export function formatDate(iso: string | null): string | null {
  if (!iso) return null;
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  });
}
