-- Joining a registry, listing joined registries, and automatic profiles.

-- Create a profile row whenever someone signs up.
create function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Join an open registry from its share link with a username for that event.
-- Calling it again changes the username. Owners can't join their own.
create function public.join_registry(p_slug text, p_alias text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_registry_id uuid;
  v_owner uuid;
  v_alias text := btrim(p_alias);
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = '28000';
  end if;
  if char_length(v_alias) not between 2 and 30 then
    raise exception 'Username must be 2 to 30 characters' using errcode = '22023';
  end if;

  select r.id, r.owner_id into v_registry_id, v_owner
  from public.registries r where r.slug = p_slug and r.is_open;
  if v_registry_id is null then
    raise exception 'Registry not found' using errcode = 'P0002';
  end if;
  if v_owner = auth.uid() then
    raise exception 'This is your own registry' using errcode = '22023';
  end if;

  insert into public.profiles (id) values (auth.uid()) on conflict (id) do nothing;

  insert into public.registry_members (registry_id, user_id, alias)
  values (v_registry_id, auth.uid(), v_alias)
  on conflict (registry_id, user_id) do update set alias = excluded.alias;

  return v_registry_id;
exception
  when unique_violation then
    raise exception 'That username is taken for this event' using errcode = '23505';
end;
$$;

-- Registries the signed-in person has joined as a guest, with their username.
create function public.my_joined_registries()
returns table (slug text, title text, recipient text, event_date date, alias text)
language sql stable security definer set search_path = ''
as $$
  select r.slug, r.title, r.recipient_display_name, r.event_date, m.alias
  from public.registry_members m
  join public.registries r on r.id = m.registry_id
  where m.user_id = auth.uid()
  order by m.created_at desc;
$$;

-- The signed-in person's username for one registry, if they've joined it.
create function public.my_alias(p_slug text)
returns text
language sql stable security definer set search_path = ''
as $$
  select m.alias
  from public.registry_members m
  join public.registries r on r.id = m.registry_id
  where r.slug = p_slug and m.user_id = auth.uid();
$$;

revoke all on function public.join_registry(text, text) from public;
revoke all on function public.my_joined_registries() from public;
revoke all on function public.my_alias(text) from public;
grant execute on function public.join_registry(text, text) to authenticated;
grant execute on function public.my_joined_registries() to authenticated;
grant execute on function public.my_alias(text) to authenticated;
