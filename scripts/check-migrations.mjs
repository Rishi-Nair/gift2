// Runs every migration in supabase/migrations against an in-memory Postgres
// (PGlite) with a minimal stand-in for Supabase's auth schema, then checks
// the privacy rules: what owners and guests can and cannot see.
//
// Usage: npm run test:db
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";

const db = new PGlite({ extensions: { pgcrypto } });

// Minimal Supabase stand-ins.
await db.exec(`
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant usage on schema public to anon, authenticated;
`);

const dir = new URL("../supabase/migrations/", import.meta.url).pathname;
for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
  await db.exec(readFileSync(join(dir, file), "utf8"));
  console.log(`applied ${file}`);
}

const OWNER = "00000000-0000-0000-0000-00000000000a";
const GUEST = "00000000-0000-0000-0000-00000000000b";
const OTHER = "00000000-0000-0000-0000-00000000000c";

// Seed as the superuser, the way the server would.
await db.exec(`
  insert into auth.users values ('${OWNER}'), ('${GUEST}'), ('${OTHER}');
  insert into public.profiles (id, full_name) values
    ('${OWNER}', 'Maya Owner'), ('${GUEST}', 'Sam Real-Name'), ('${OTHER}', 'Other Person')
    on conflict (id) do update set full_name = excluded.full_name;
  insert into public.registries (id, owner_id, occasion, title, recipient_display_name, currency, slug)
    values ('10000000-0000-0000-0000-000000000001', '${OWNER}', 'birthday', 'Maya''s 30th', 'Maya', 'GBP', 'maya30');
  insert into public.wishes (id, registry_id, name, target_minor)
    values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'PS5', 48000);
  insert into public.registry_members (registry_id, user_id, alias)
    values ('10000000-0000-0000-0000-000000000001', '${GUEST}', 'Secret Squirrel');
  insert into public.contributions (registry_id, wish_id, giver_id, currency, gift_minor, service_fee_minor, tip_minor, total_minor, message, status)
    values ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '${GUEST}', 'GBP', 2000, 100, 0, 2100, 'Happy 30th!', 'succeeded');
`);

async function as(role, userId, fn) {
  await db.exec(`set role ${role}`);
  await db.exec(`select set_config('request.jwt.claim.sub', '${userId ?? ""}', false)`);
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
  }
}
const rows = async (sql, params) => (await db.query(sql, params)).rows;

let passed = 0;
async function check(name, fn) {
  await fn();
  passed++;
  console.log(`  ok  ${name}`);
}

await check("guest view from a link has wishes but no target or amounts", () =>
  as("anon", null, async () => {
    const [{ v }] = await rows("select public.guest_registry_view('maya30') as v");
    assert.equal(v.recipient, "Maya");
    assert.equal(v.wishes.length, 1);
    assert.equal(v.wishes[0].name, "PS5");
    assert.deepEqual(Object.keys(v.wishes[0]).sort(), ["id", "name", "note", "photo_path", "priority"]);
    const text = JSON.stringify(v);
    assert.ok(!text.includes("48000") && !text.includes("Squirrel"), "private data leaked");
  }));

await check("signed-out visitors can't read any table directly", () =>
  as("anon", null, async () => {
    for (const t of ["profiles", "registries", "wishes", "registry_members", "contributions"]) {
      await assert.rejects(rows(`select * from public.${t}`), undefined, `anon could read ${t}`);
    }
  }));

await check("guest cannot read wishes, registries or other people's data directly", () =>
  as("authenticated", GUEST, async () => {
    assert.equal((await rows("select * from public.wishes")).length, 0);
    assert.equal((await rows("select * from public.registries")).length, 0);
    assert.equal((await rows("select * from public.profiles where id <> $1", [GUEST])).length, 0);
  }));

await check("guest cannot see totals or messages", () =>
  as("authenticated", GUEST, async () => {
    assert.equal((await rows("select * from public.owner_wish_totals('10000000-0000-0000-0000-000000000001')")).length, 0);
    assert.equal((await rows("select * from public.owner_messages('10000000-0000-0000-0000-000000000001')")).length, 0);
  }));

await check("guest sees only their own contribution", () =>
  as("authenticated", GUEST, async () => {
    assert.equal((await rows("select * from public.contributions")).length, 1);
  }));

await check("guest cannot insert a contribution from the app", () =>
  as("authenticated", GUEST, async () => {
    await assert.rejects(rows(`insert into public.contributions (registry_id, wish_id, giver_id, currency, gift_minor, service_fee_minor, total_minor)
      values ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '${GUEST}', 'GBP', 100, 100, 200)`));
  }));

await check("owner sees totals per wish", () =>
  as("authenticated", OWNER, async () => {
    const [t] = await rows("select * from public.owner_wish_totals('10000000-0000-0000-0000-000000000001')");
    assert.equal(Number(t.raised_minor), 2000);
    assert.equal(Number(t.gift_count), 1);
  }));

await check("owner sees the giver's event username and message, not their real name or amount", () =>
  as("authenticated", OWNER, async () => {
    const msgs = await rows("select * from public.owner_messages('10000000-0000-0000-0000-000000000001')");
    assert.equal(msgs.length, 1);
    assert.equal(msgs[0].alias, "Secret Squirrel");
    assert.deepEqual(Object.keys(msgs[0]).sort(), ["alias", "created_at", "message", "wish_name"]);
    assert.ok(!JSON.stringify(msgs).includes("Sam Real-Name"), "real name leaked");
    assert.equal((await rows("select * from public.contributions")).length, 0);
    assert.equal((await rows("select * from public.registry_members")).length, 0);
  }));

await check("another user can't read someone else's registry totals", () =>
  as("authenticated", OTHER, async () => {
    assert.equal((await rows("select * from public.owner_wish_totals('10000000-0000-0000-0000-000000000001')")).length, 0);
  }));

await check("signing up creates a profile automatically", async () => {
  await db.exec("insert into auth.users values ('00000000-0000-0000-0000-00000000000d')");
  const r = await rows("select id from public.profiles where id = '00000000-0000-0000-0000-00000000000d'");
  assert.equal(r.length, 1);
});

await check("a guest joins with a username and sees it in their list", () =>
  as("authenticated", OTHER, async () => {
    await rows("select public.join_registry('maya30', 'Party Panda')");
    assert.equal((await rows("select public.my_alias('maya30') as a"))[0].a, "Party Panda");
    const joined = await rows("select * from public.my_joined_registries()");
    assert.equal(joined.length, 1);
    assert.equal(joined[0].title, "Maya's 30th");
  }));

await check("usernames are unique per event, and owners can't join their own", async () => {
  await as("authenticated", OTHER, () =>
    assert.rejects(rows("select public.join_registry('maya30', 'Secret Squirrel')"), /taken/));
  await as("authenticated", OWNER, () =>
    assert.rejects(rows("select public.join_registry('maya30', 'Me Myself')"), /own registry/));
  await as("anon", null, () =>
    assert.rejects(rows("select public.join_registry('maya30', 'Nobody Here')")));
});

console.log(`\n${passed} privacy checks passed`);
