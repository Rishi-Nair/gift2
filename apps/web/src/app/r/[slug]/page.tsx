import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { formatDate, getGuestRegistry } from "@/lib/registry";

// Each visit reads the latest wishes, so this page renders on request.
export const instant = false;

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const registry = await getGuestRegistry(slug);
  return registry
    ? { title: `${registry.title} · Gift Registry`, description: `Chip in toward ${registry.recipient}'s wishes.` }
    : { title: "Registry not found" };
}

export default async function RegistryPage({ params }: Props) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{4,40}$/.test(slug)) notFound();
  const registry = await getGuestRegistry(slug);
  if (!registry) notFound();

  const appLink = `${process.env.NEXT_PUBLIC_APP_SCHEME ?? "giftregistry"}://join/${slug}`;
  const date = formatDate(registry.event_date);

  return (
    <main className="min-h-full bg-[#F7F6F2] text-[#1B1B1F]">
      <header className="bg-[#0E7C66] text-white px-6 pt-16 pb-10 rounded-b-[28px]">
        <div className="mx-auto max-w-xl flex flex-col gap-2">
          <p className="text-sm text-[#D6EEE6] font-medium">You&apos;re invited</p>
          <h1 className="text-3xl font-semibold leading-tight">{registry.title}</h1>
          {date ? <p className="text-sm text-[#D6EEE6]">{date}</p> : null}
        </div>
      </header>

      <div className="mx-auto max-w-xl px-6 py-8 flex flex-col gap-6">
        {registry.message ? (
          <figure className="bg-white border border-[#E4E2DB] rounded-2xl p-4">
            <blockquote className="text-[15px] leading-relaxed text-[#3D3C42]">“{registry.message}”</blockquote>
            <figcaption className="mt-2 text-sm font-semibold">{registry.recipient}</figcaption>
          </figure>
        ) : null}

        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">{registry.recipient}&apos;s wishes</h2>
          {registry.wishes.length === 0 ? (
            <p className="text-[#5F5E66]">No wishes posted yet. Check back soon.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {registry.wishes.map((w) => (
                <li key={w.id} className="bg-white border border-[#E4E2DB] rounded-2xl p-4">
                  <p className="font-semibold">{w.name}</p>
                  {w.note ? <p className="text-sm text-[#5F5E66]">{w.note}</p> : null}
                  <p className="text-sm text-[#5F5E66]">{w.priority === "must_have" ? "Must have" : "Nice to have"}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <a
            href={appLink}
            className="h-12 rounded-xl bg-[#0E7C66] text-white font-semibold flex items-center justify-center"
          >
            Open in the app to chip in
          </a>
          <p className="text-sm text-[#5F5E66] text-center">
            Givers stay anonymous: {registry.recipient} only sees the username you pick for this event.
          </p>
        </section>
      </div>
    </main>
  );
}
