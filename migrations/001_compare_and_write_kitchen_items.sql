begin;

-- Run after supabase.sql. Every write in the supplied batch succeeds together,
-- or no items are written. NULL expected values mean the key is absent or tombstoned.
create or replace function public.compare_and_write_kitchen_items(changes jsonb)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.kitchen_members where user_id = (select auth.uid())
  ) then
    raise exception 'Household membership required' using errcode = '42501';
  end if;

  lock table public.kitchen_items in share row exclusive mode;

  if exists (
    select 1
    from jsonb_to_recordset(changes) as incoming(kind text, item_id text, expected jsonb, value jsonb)
    left join public.kitchen_items as stored using (kind, item_id)
    where (
      case when stored.value -> '__deleted' = 'true'::jsonb then null else stored.value end
    ) is distinct from nullif(incoming.expected, 'null'::jsonb)
  ) then
    return false;
  end if;

  insert into public.kitchen_items (kind, item_id, value)
  select incoming.kind, incoming.item_id, incoming.value
  from jsonb_to_recordset(changes) as incoming(kind text, item_id text, value jsonb)
  on conflict (kind, item_id) do update set value = excluded.value;

  return true;
end;
$$;

revoke all on function public.compare_and_write_kitchen_items(jsonb) from public, anon, authenticated;
grant execute on function public.compare_and_write_kitchen_items(jsonb) to authenticated;

commit;
