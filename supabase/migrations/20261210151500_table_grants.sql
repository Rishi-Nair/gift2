-- Explicit table permissions. The project does not grant API access to new
-- tables automatically, so each table gets exactly what the app needs here.
-- Row level security policies then limit which rows each person can touch.
-- The anon role (not signed in) gets no table access at all: the guest web
-- page reads only through guest_registry_view().

grant usage on schema public to anon, authenticated;

grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.registries to authenticated;
grant select, insert, update, delete on public.wishes to authenticated;
grant select, insert, update on public.registry_members to authenticated;
grant select on public.contributions to authenticated;
grant select on public.payout_accounts to authenticated;
grant select on public.payouts to authenticated;
