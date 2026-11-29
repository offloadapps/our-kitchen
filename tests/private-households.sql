-- Run with psql from the repository root against an empty disposable Postgres database.
\set ON_ERROR_STOP on
create role anon;
create role authenticated;
create role service_role;
create schema auth;
grant usage on schema auth to anon, authenticated;
create table auth.users (id uuid primary key, email text not null, email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as
$$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid; $$;
create publication supabase_realtime;

\ir ../supabase.sql
\ir ../migrations/001_compare_and_write_kitchen_items.sql
insert into auth.users values
 ('10000000-0000-0000-0000-000000000001','operator@example.test',now()),
 ('10000000-0000-0000-0000-000000000002','legacy@example.test',now()),
 ('10000000-0000-0000-0000-000000000003','first@example.test',now()),
 ('10000000-0000-0000-0000-000000000004','second@example.test',now()),
 ('10000000-0000-0000-0000-000000000005','guest@example.test',now()),
 ('10000000-0000-0000-0000-000000000006','unverified@example.test',null),
 ('10000000-0000-0000-0000-000000000007','spare@example.test',now()),
 ('10000000-0000-0000-0000-000000000008','expired@example.test',now());
insert into public.kitchen_members values
 ('10000000-0000-0000-0000-000000000001'), ('10000000-0000-0000-0000-000000000002');
insert into public.kitchen_items values ('days','2026-11-29','{"recipe":"legacy"}');

\ir ../migrations/002_private_households.sql

set role anon;
do $$
begin
  if public.kitchen_beta_status() <> '{"signup_open":false,"can_manage":false}'::jsonb then
    raise exception 'public signup must start paused';
  end if;
  if has_function_privilege('anon','public.create_kitchen(text)','execute')
    or has_function_privilege('anon','public.accept_kitchen_invite(text)','execute') then
    raise exception 'anonymous account can manage kitchens';
  end if;
end;
$$;
reset role;

update kitchen_private.beta_settings set admin_user_id = '10000000-0000-0000-0000-000000000001';
set role authenticated;
set request.jwt.claim.sub = '10000000-0000-0000-0000-000000000003';
do $$
begin
  begin
    perform public.create_kitchen('First');
    raise exception 'paused signup succeeded';
  exception when insufficient_privilege then null; end;
  begin
    perform public.set_kitchen_signup(true);
    raise exception 'non-admin changed signup';
  exception when insufficient_privilege then null; end;
end;
$$;

set request.jwt.claim.sub = '10000000-0000-0000-0000-000000000001';
select public.set_kitchen_signup(true);
do $$
begin
  if (select value->>'recipe' from public.kitchen_items) <> 'legacy'
    or not public.compare_and_write_kitchen_items('[{"kind":"checks","item_id":"legacy","expected":null,"value":true}]') then
    raise exception 'legacy data or old client write was lost';
  end if;
end;
$$;
set request.jwt.claim.sub = '10000000-0000-0000-0000-000000000002';
do $$
begin
  if (select count(*) from public.kitchen_items) <> 2 then
    raise exception 'other existing household member lost access';
  end if;
end;
$$;
set request.jwt.claim.sub = '10000000-0000-0000-0000-000000000006';
do $$
begin
  begin
    perform public.create_kitchen('Unverified');
    raise exception 'unverified account created kitchen';
  exception when insufficient_privilege then null; end;
end;
$$;
set request.jwt.claim.sub = '10000000-0000-0000-0000-000000000003';
select public.create_kitchen(' First Kitchen ') as first_id \gset
select set_config('test.first_id', :'first_id', false);
do $$
begin
  if (select count(*) from public.kitchen_items) <> 0 then
    raise exception 'new kitchen can see existing items';
  end if;
  begin
    perform public.create_kitchen('Duplicate');
    raise exception 'second kitchen created by same account';
  exception when unique_violation then null; end;
end;
$$;
select public.compare_and_write_kitchen_items(
  '[{"kind":"days","item_id":"2026-11-29","expected":null,"value":{"recipe":"first"}}]', :'first_id');
select public.create_kitchen_invite() as first_invite \gset
select set_config('test.invite', :'first_invite', false);
select public.create_kitchen_invite() as revoked_token \gset
select public.create_kitchen_invite() as expired_token \gset
select set_config('test.revoked', :'revoked_token', false), set_config('test.expired', :'expired_token', false) \gset
reset role;
select id as spare_invite_id from kitchen_private.invites
where token_hash=sha256(convert_to(current_setting('test.revoked'),'UTF8')) \gset
set role authenticated;
select public.revoke_kitchen_invite(:'spare_invite_id');
reset role;
update kitchen_private.invites set expires_at=now()-interval '1 second' where token_hash=sha256(convert_to(current_setting('test.expired'),'UTF8'));
set role authenticated;
set request.jwt.claim.sub = '10000000-0000-0000-0000-000000000007';
do $$
begin
  begin
    perform public.accept_kitchen_invite(current_setting('test.revoked'));
    raise exception 'revoked invite succeeded';
  exception when insufficient_privilege then null; end;
end;
$$;
set request.jwt.claim.sub = '10000000-0000-0000-0000-000000000008';
do $$
begin
  begin
    perform public.accept_kitchen_invite(current_setting('test.expired'));
    raise exception 'expired invite succeeded';
  exception when invalid_parameter_value then null; end;
end;
$$;

set request.jwt.claim.sub = '10000000-0000-0000-0000-000000000004';
select public.create_kitchen('Second Kitchen') as second_id \gset
select set_config('test.second_id', :'second_id', false);
select public.compare_and_write_kitchen_items(
  '[{"kind":"days","item_id":"2026-11-29","expected":null,"value":{"recipe":"second"}}]', :'second_id');
do $$
begin
  if (select count(*) from public.kitchen_items) <> 1
    or (select value->>'recipe' from public.kitchen_items) <> 'second'
    or (select name from public.kitchen_households) <> 'Second Kitchen'
    or exists (select 1 from public.kitchen_items where household_id=current_setting('test.first_id')::uuid) then
    raise exception 'kitchen read isolation failed';
  end if;
  begin
    perform public.compare_and_write_kitchen_items('[]', current_setting('test.first_id')::uuid);
    raise exception 'cross-household write was permitted';
  exception when insufficient_privilege then null; end;
  begin
    perform public.compare_and_write_kitchen_items('[]');
    raise exception 'beta member was allowed through legacy write path';
  exception when insufficient_privilege then null; end;
  begin
    perform public.accept_kitchen_invite(current_setting('test.invite'));
    raise exception 'an existing member joined a second kitchen';
  exception when unique_violation then null; end;
  begin
    insert into public.kitchen_items values ('checks','direct','true',current_setting('test.second_id')::uuid);
    raise exception 'direct item write was permitted';
  exception when insufficient_privilege then null; end;
end;
$$;

set request.jwt.claim.sub = '10000000-0000-0000-0000-000000000001';
select public.set_kitchen_signup(false);
set request.jwt.claim.sub = '10000000-0000-0000-0000-000000000005';
do $$
begin
  if public.accept_kitchen_invite(current_setting('test.invite')) <> current_setting('test.first_id')::uuid
    or public.accept_kitchen_invite(current_setting('test.invite')) <> current_setting('test.first_id')::uuid
    or (select value->>'recipe' from public.kitchen_items) <> 'first'
    or (select role from public.kitchen_members) <> 'member' then
    raise exception 'one-time and idempotent invitation failed';
  end if;
  begin
    perform public.create_kitchen_invite();
    raise exception 'non-owner created invite';
  exception when insufficient_privilege then null; end;
  if not public.compare_and_write_kitchen_items(
    '[{"kind":"days","item_id":"2026-11-29","expected":{"recipe":"first"},"value":{"recipe":"shared"}}]',
    current_setting('test.first_id')::uuid) then
    raise exception 'invited household member could not share a write';
  end if;
  if public.compare_and_write_kitchen_items(
    '[{"kind":"days","item_id":"2026-11-29","expected":{"recipe":"first"},"value":{"recipe":"stale"}},{"kind":"checks","item_id":"partial","expected":null,"value":true}]',
    current_setting('test.first_id')::uuid) or exists (select 1 from public.kitchen_items where item_id='partial') then
    raise exception 'stale batch did not fail atomically';
  end if;
end;
$$;
set request.jwt.claim.sub = '10000000-0000-0000-0000-000000000003';
do $$
begin
  if (select value->>'recipe' from public.kitchen_items) <> 'shared'
    or jsonb_array_length(public.kitchen_access_list()->'invites') <> 0
    or jsonb_array_length(public.kitchen_access_list()->'members') <> 2 then
    raise exception 'owner did not see member changes or invitation status';
  end if;
end;
$$;
reset role;
do $$
begin
  if (select count(*) from kitchen_private.pre_beta_items) <> 1
    or (select count(*) from kitchen_private.pre_beta_members) <> 2
    or has_function_privilege('anon','public.authorize_kitchen_registration(text)','execute')
    or has_function_privilege('authenticated','public.authorize_kitchen_registration(text)','execute')
    or has_table_privilege('authenticated','kitchen_private.pre_beta_items','select') then
    raise exception 'pre-beta snapshot or function permissions incorrect';
  end if;
end;
$$;
set role service_role;
do $$
begin
  if public.authorize_kitchen_registration(null) <> 'denied'
    or public.authorize_kitchen_registration(current_setting('test.invite')) <> 'denied' then
    raise exception 'paused signup or redeemed invite permitted account registration';
  end if;
end;
$$;
reset role;
update kitchen_private.beta_settings set signup_open=true;
set role service_role;
do $$
begin
  for i in 1..30 loop
    if public.authorize_kitchen_registration(null) <> 'allowed' then
      raise exception 'open public registration failed';
    end if;
  end loop;
  if public.authorize_kitchen_registration(null) <> 'limited' then
    raise exception 'registration budget not enforced';
  end if;
end;
$$;
reset role;
select 'Private household migration, permissions and isolation verified' as result;
