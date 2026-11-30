-- =========================================================
-- 우리집 가계부 · Supabase 저장소 준비 (SQL Editor에서 한 번만 실행)
-- 프로젝트: https://vmrcstnytblkogsvepkz.supabase.co
-- =========================================================

create table if not exists public.budgets (
  room_id    text primary key,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 페이지가 쓰는 publishable key는 anon 역할로 동작합니다.
grant select, insert, update on public.budgets to anon;

alter table public.budgets enable row level security;

drop policy if exists "budgets read"   on public.budgets;
drop policy if exists "budgets insert" on public.budgets;
drop policy if exists "budgets update" on public.budgets;

create policy "budgets read"   on public.budgets for select to anon using (true);
create policy "budgets insert" on public.budgets for insert to anon with check (true);
create policy "budgets update" on public.budgets for update to anon using (true) with check (true);

-- Realtime(postgres_changes)로 다른 기기의 변경을 즉시 받기 위해 publication에 넣습니다.
do $$
begin
  alter publication supabase_realtime add table public.budgets;
exception when duplicate_object then null;
end $$;
