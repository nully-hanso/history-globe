-- 세계사 지구본: 회원·관리자·카드 확인 표 (Supabase SQL Editor에 통째로 붙여 넣고 Run)
-- 여러 번 돌려도 괜찮게 만들었어요. 자세한 순서는 supabase/README.md.

-- 1) 관리자 명단: 여기 있는 사람만 카드 확인을 저장할 수 있어요.
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.admins enable row level security;
drop policy if exists "admins: read own row" on public.admins;
create policy "admins: read own row" on public.admins
  for select to authenticated using (user_id = auth.uid());
revoke all on public.admins from anon, authenticated;
grant select on public.admins to authenticated;

create or replace function public.is_admin() returns boolean
  language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- 2) 카드 확인: 카드 id마다 한 줄. 누구나 읽고(앱이 '미확인'/'확인함'을 그림), 관리자만 쓴다.
create table if not exists public.card_checks (
  card_id text primary key check (card_id ~ '^[elnp]-[a-z0-9-]+$'),
  checked boolean not null,
  checked_at timestamptz not null default now(),
  checked_by uuid references auth.users (id) on delete set null
);
alter table public.card_checks enable row level security;
drop policy if exists "card_checks: anyone reads" on public.card_checks;
create policy "card_checks: anyone reads" on public.card_checks
  for select to anon, authenticated using (true);
drop policy if exists "card_checks: admin inserts" on public.card_checks;
create policy "card_checks: admin inserts" on public.card_checks
  for insert to authenticated with check (public.is_admin());
drop policy if exists "card_checks: admin updates" on public.card_checks;
create policy "card_checks: admin updates" on public.card_checks
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.card_checks from anon, authenticated;
grant select on public.card_checks to anon, authenticated;
grant insert, update on public.card_checks to authenticated;

-- 3) 기록: 누가 언제 확인·취소했는지(관리자만 읽음). 표는 트리거가 채운다.
create table if not exists public.card_check_log (
  id bigint generated always as identity primary key,
  card_id text not null,
  checked boolean not null,
  at timestamptz not null default now(),
  by_user uuid
);
alter table public.card_check_log enable row level security;
drop policy if exists "card_check_log: admin reads" on public.card_check_log;
create policy "card_check_log: admin reads" on public.card_check_log
  for select to authenticated using (public.is_admin());
revoke all on public.card_check_log from anon, authenticated;
grant select on public.card_check_log to authenticated;

create or replace function public.card_checks_stamp() returns trigger
  language plpgsql security definer set search_path = public
as $$
begin
  new.checked_at := now();
  new.checked_by := auth.uid();
  insert into public.card_check_log (card_id, checked, by_user) values (new.card_id, new.checked, auth.uid());
  return new;
end $$;
drop trigger if exists card_checks_stamp on public.card_checks;
create trigger card_checks_stamp before insert or update on public.card_checks
  for each row execute function public.card_checks_stamp();

-- 4) 처음 관리자 만들기 (앱 account.html에서 아이디를 만든 뒤, 아래 줄의 주소를 '내아이디@idDomain 값'으로 바꿔서 따로 Run)
-- insert into public.admins (user_id)
--   select id from auth.users where email = '내아이디@아이디용주소'
--   on conflict do nothing;
