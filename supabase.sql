begin;
create table if not exists public.kitchen_members (user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.kitchen_members enable row level security;
revoke all on public.kitchen_members from anon, authenticated;
grant select on public.kitchen_members to authenticated;
create policy own_membership on public.kitchen_members for select to authenticated using (user_id=(select auth.uid()));
create table if not exists public.kitchen_items (kind text not null, item_id text not null, value jsonb not null, primary key(kind,item_id));
alter table public.kitchen_items enable row level security;
revoke all on public.kitchen_items from anon, authenticated;
grant select,insert,update on public.kitchen_items to authenticated;
create policy kitchen_read on public.kitchen_items for select to authenticated using (exists(select 1 from public.kitchen_members where user_id=(select auth.uid())));
create policy kitchen_insert on public.kitchen_items for insert to authenticated with check (exists(select 1 from public.kitchen_members where user_id=(select auth.uid())));
create policy kitchen_update on public.kitchen_items for update to authenticated using (exists(select 1 from public.kitchen_members where user_id=(select auth.uid()))) with check (exists(select 1 from public.kitchen_members where user_id=(select auth.uid())));
alter publication supabase_realtime add table public.kitchen_items;
commit;
-- After creating both users in Authentication > Users, run separately:
-- insert into public.kitchen_members(user_id) select id from auth.users where email in ('YOUR_EMAIL','PARTNER_EMAIL') on conflict do nothing;
