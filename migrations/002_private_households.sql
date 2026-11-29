begin;

create schema kitchen_private;
revoke all on schema kitchen_private from public, anon, authenticated;
grant usage on schema kitchen_private to authenticated;

set local lock_timeout = '5s';
lock table public.kitchen_items, public.kitchen_members in access exclusive mode;
create table kitchen_private.pre_beta_items as table public.kitchen_items;
create table kitchen_private.pre_beta_members as table public.kitchen_members;
alter table kitchen_private.pre_beta_items enable row level security;
alter table kitchen_private.pre_beta_members enable row level security;

create table public.kitchen_households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  is_legacy boolean not null default false
);
create unique index kitchen_one_legacy_household on public.kitchen_households (is_legacy) where is_legacy;
insert into public.kitchen_households (name, is_legacy) values ('Our Kitchen', true);

alter table public.kitchen_members
  add column household_id uuid references public.kitchen_households(id),
  add column role text not null default 'member' check (role in ('owner', 'member'));
update public.kitchen_members
set household_id = (select id from public.kitchen_households where is_legacy), role = 'owner';
alter table public.kitchen_members alter column household_id set not null;
create index kitchen_members_household on public.kitchen_members (household_id);

alter table public.kitchen_items add column household_id uuid references public.kitchen_households(id);
update public.kitchen_items set household_id = (select id from public.kitchen_households where is_legacy);
alter table public.kitchen_items
  alter column household_id set not null,
  drop constraint kitchen_items_pkey,
  add primary key (household_id, kind, item_id);

alter table public.kitchen_households enable row level security;
revoke all on public.kitchen_households from public, anon, authenticated;
grant select on public.kitchen_households to authenticated;
create policy kitchen_own_household on public.kitchen_households for select to authenticated
using (id = (select m.household_id from public.kitchen_members m where m.user_id = (select auth.uid())));

drop policy kitchen_read on public.kitchen_items;
drop policy kitchen_insert on public.kitchen_items;
drop policy kitchen_update on public.kitchen_items;
revoke all on public.kitchen_items from public, anon, authenticated;
grant select on public.kitchen_items to authenticated;
create policy kitchen_read on public.kitchen_items for select to authenticated
using (household_id = (select m.household_id from public.kitchen_members m where m.user_id = (select auth.uid())));

create table kitchen_private.beta_settings (
  singleton boolean primary key default true check (singleton),
  signup_open boolean not null default false,
  admin_user_id uuid references auth.users(id) on delete set null
);
insert into kitchen_private.beta_settings default values;

create table kitchen_private.invites (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.kitchen_households(id),
  token_hash bytea not null unique,
  expires_at timestamptz not null default now() + interval '7 days',
  revoked boolean not null default false,
  accepted_at timestamptz
);
create index kitchen_invites_household on kitchen_private.invites (household_id, expires_at);

create function kitchen_private.create_household(kitchen_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare caller uuid := auth.uid(); created uuid;
begin
  if caller is null or not exists (
    select 1 from auth.users where id = caller and email_confirmed_at is not null
  ) then raise exception 'Create an Our Kitchen account before starting a kitchen.' using errcode = '42501'; end if;
  if not (select signup_open from kitchen_private.beta_settings where singleton for share) then
    raise exception 'New kitchens are paused.' using errcode = '42501';
  end if;
  if exists (select 1 from public.kitchen_members where user_id = caller) then
    raise exception 'Your account already belongs to a kitchen.' using errcode = '23505';
  end if;
  if kitchen_name is null or char_length(btrim(kitchen_name)) not between 1 and 60 then
    raise exception 'Enter a kitchen name of 1 to 60 characters.' using errcode = '22023';
  end if;
  insert into public.kitchen_households (name) values (btrim(kitchen_name)) returning id into created;
  insert into public.kitchen_members (user_id, household_id, role) values (caller, created, 'owner');
  return created;
end;
$$;

create function kitchen_private.owner_household()
returns uuid language plpgsql stable security invoker set search_path = '' as $$
declare owned uuid;
begin
  select household_id into owned from public.kitchen_members where user_id = (select auth.uid()) and role = 'owner';
  if owned is null then raise exception 'Only a kitchen owner can manage invites.' using errcode = '42501'; end if;
  return owned;
end;
$$;

create function kitchen_private.create_invite()
returns text language plpgsql security definer set search_path = '' as $$
declare owned uuid := kitchen_private.owner_household();
        token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  perform 1 from public.kitchen_households where id = owned for update;
  if (select count(*) from kitchen_private.invites where household_id = owned
      and not revoked and accepted_at is null and expires_at > now()) >= 12 then
    raise exception 'Revoke an unused invite before creating more links.' using errcode = '22023';
  end if;
  insert into kitchen_private.invites (household_id, token_hash)
  values (owned, sha256(convert_to(token, 'UTF8')));
  return token;
end;
$$;

create function kitchen_private.accept_invite(invite_token text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare caller uuid := auth.uid(); invitation kitchen_private.invites%rowtype; existing uuid;
begin
  if caller is null or not exists (select 1 from auth.users where id = caller and email_confirmed_at is not null) then
    raise exception 'Sign in before joining a kitchen.' using errcode = '42501';
  end if;
  if invite_token is null or invite_token !~ '^[0-9a-f]{64}$' then
    raise exception 'This invite is invalid or expired.' using errcode = '22023';
  end if;
  select * into invitation from kitchen_private.invites
  where token_hash = sha256(convert_to(invite_token, 'UTF8')) for update;
  if not found or invitation.revoked then
    raise exception 'This invite is invalid or expired.' using errcode = '42501';
  end if;
  select household_id into existing from public.kitchen_members where user_id = caller;
  if existing = invitation.household_id then return existing; end if;
  if invitation.expires_at <= now() or invitation.accepted_at is not null then
    raise exception 'This invite is invalid or expired.' using errcode = '22023';
  end if;
  if existing is not null then
    raise exception 'Your account already belongs to a kitchen.' using errcode = '23505';
  end if;
  insert into public.kitchen_members (user_id, household_id, role)
  values (caller, invitation.household_id, 'member');
  update kitchen_private.invites set accepted_at = now() where id = invitation.id;
  return invitation.household_id;
end;
$$;

create function kitchen_private.people_with_access()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare owned uuid := kitchen_private.owner_household();
begin
  return jsonb_build_object(
    'members', coalesce((select jsonb_agg(jsonb_build_object('email',u.email,'role',m.role) order by u.email)
      from public.kitchen_members m join auth.users u on u.id = m.user_id where m.household_id = owned), '[]'::jsonb),
    'invites', coalesce((select jsonb_agg(jsonb_build_object('id',id,'expires_at',expires_at) order by expires_at)
      from kitchen_private.invites where household_id = owned and not revoked and accepted_at is null and expires_at > now()), '[]'::jsonb));
end;
$$;

create function kitchen_private.revoke_invite(invitation_id uuid)
returns void language sql security definer set search_path = '' as $$
  update kitchen_private.invites set revoked = true
  where id = invitation_id and household_id = kitchen_private.owner_household() and accepted_at is null;
$$;

create function kitchen_private.beta_status()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('signup_open', signup_open, 'can_manage',
    coalesce(admin_user_id = (select auth.uid()), exists (
      select 1 from public.kitchen_members m join public.kitchen_households h on h.id=m.household_id
      where m.user_id=(select auth.uid()) and m.role='owner' and h.is_legacy
    )))
  from kitchen_private.beta_settings where singleton;
$$;

create function kitchen_private.set_signup(open_to_new_kitchens boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if open_to_new_kitchens is null then raise exception 'Specify whether signups are open.' using errcode = '22023'; end if;
  update kitchen_private.beta_settings set signup_open = open_to_new_kitchens
  where singleton and coalesce(admin_user_id = (select auth.uid()), exists (
    select 1 from public.kitchen_members m join public.kitchen_households h on h.id=m.household_id
    where m.user_id=(select auth.uid()) and m.role='owner' and h.is_legacy
  ));
  if not found then raise exception 'Only the beta administrator can change signups.' using errcode = '42501'; end if;
end;
$$;

create function kitchen_private.compare_and_write(changes jsonb, target_household uuid, legacy_only boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare current_household uuid;
begin
  select m.household_id into current_household
  from public.kitchen_members m join public.kitchen_households h on h.id = m.household_id
  where m.user_id = (select auth.uid())
    and (case when legacy_only then h.is_legacy else m.household_id = target_household end)
  for share of m;
  if current_household is null then raise exception 'Kitchen membership required.' using errcode = '42501'; end if;

  -- All app writes for this household are serialised until commit.
  perform pg_advisory_xact_lock(hashtextextended(current_household::text, 1817));
  if exists (
    select 1
    from jsonb_to_recordset(changes) as incoming(kind text, item_id text, expected jsonb, value jsonb)
    left join public.kitchen_items as stored on stored.household_id = current_household
      and stored.kind = incoming.kind and stored.item_id = incoming.item_id
    where (case when stored.value -> '__deleted' = 'true'::jsonb then null else stored.value end)
      is distinct from nullif(incoming.expected, 'null'::jsonb)
  ) then return false; end if;

  insert into public.kitchen_items (household_id, kind, item_id, value)
  select current_household, incoming.kind, incoming.item_id, incoming.value
  from jsonb_to_recordset(changes) as incoming(kind text, item_id text, value jsonb)
  on conflict (household_id, kind, item_id) do update set value = excluded.value;
  return true;
end;
$$;

create table kitchen_private.signup_budget (
  singleton boolean primary key default true check (singleton),
  hour_start timestamptz not null default date_trunc('hour',now()),
  hour_count integer not null default 0,
  day_start timestamptz not null default date_trunc('day',now()),
  day_count integer not null default 0
);
insert into kitchen_private.signup_budget default values;

create function public.authorize_kitchen_registration(invite_token text)
returns text language plpgsql security definer set search_path = '' as $$
declare current_hour timestamptz := date_trunc('hour',now());
        current_day timestamptz := date_trunc('day',now());
begin
  if invite_token is null then
    if not (select signup_open from kitchen_private.beta_settings where singleton) then return 'denied'; end if;
  elsif invite_token !~ '^[0-9a-f]{64}$' or not exists (
    select 1 from kitchen_private.invites
    where token_hash = sha256(convert_to(invite_token, 'UTF8'))
      and not revoked and accepted_at is null and expires_at > now()
  ) then return 'denied'; end if;

  update kitchen_private.signup_budget set
    hour_start=current_hour, day_start=current_day,
    hour_count=(case when hour_start=current_hour then hour_count else 0 end)+1,
    day_count=(case when day_start=current_day then day_count else 0 end)+1
  where singleton and (hour_start<>current_hour or hour_count<30)
    and (day_start<>current_day or day_count<100);
  if found then return 'allowed'; end if;
  return 'limited';
end;
$$;
revoke all on function public.authorize_kitchen_registration(text) from public, anon, authenticated;
grant execute on function public.authorize_kitchen_registration(text) to service_role;

-- PostgREST can invoke these public entry points. Privileged helpers stay
-- outside the exposed schema and independently verify the caller.
create function public.create_kitchen(kitchen_name text) returns uuid language sql set search_path = '' as
$$ select kitchen_private.create_household(kitchen_name); $$;
create function public.create_kitchen_invite() returns text language sql set search_path = '' as
$$ select kitchen_private.create_invite(); $$;
create function public.accept_kitchen_invite(invite_token text) returns uuid language sql set search_path = '' as
$$ select kitchen_private.accept_invite(invite_token); $$;
create function public.kitchen_access_list() returns jsonb language sql stable set search_path = '' as
$$ select kitchen_private.people_with_access(); $$;
create function public.revoke_kitchen_invite(invitation_id uuid) returns void language sql set search_path = '' as
$$ select kitchen_private.revoke_invite(invitation_id); $$;
create function public.kitchen_beta_status() returns jsonb language sql stable set search_path = '' as
$$ select kitchen_private.beta_status(); $$;
create function public.set_kitchen_signup(open_to_new_kitchens boolean) returns void language sql set search_path = '' as
$$ select kitchen_private.set_signup(open_to_new_kitchens); $$;
create function public.compare_and_write_kitchen_items(changes jsonb, target_household uuid)
returns boolean language sql set search_path = '' as
$$ select kitchen_private.compare_and_write(changes, target_household, false); $$;
create or replace function public.compare_and_write_kitchen_items(changes jsonb)
returns boolean language sql set search_path = '' as
$$ select kitchen_private.compare_and_write(changes, null, true); $$;

revoke all on all tables in schema kitchen_private from public, anon, authenticated;
revoke all on all functions in schema kitchen_private from public, anon, authenticated;
grant execute on all functions in schema kitchen_private to authenticated;
grant usage on schema kitchen_private to anon;
grant execute on function kitchen_private.beta_status() to anon;

revoke all on function public.create_kitchen(text), public.create_kitchen_invite(),
  public.accept_kitchen_invite(text), public.kitchen_access_list(), public.revoke_kitchen_invite(uuid),
  public.kitchen_beta_status(), public.set_kitchen_signup(boolean),
  public.compare_and_write_kitchen_items(jsonb, uuid), public.compare_and_write_kitchen_items(jsonb)
from public, anon, authenticated;
grant execute on function public.create_kitchen(text), public.create_kitchen_invite(),
  public.accept_kitchen_invite(text), public.kitchen_access_list(), public.revoke_kitchen_invite(uuid),
  public.set_kitchen_signup(boolean), public.compare_and_write_kitchen_items(jsonb, uuid),
  public.compare_and_write_kitchen_items(jsonb) to authenticated;
grant execute on function public.kitchen_beta_status() to anon, authenticated;

commit;
