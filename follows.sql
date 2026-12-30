-- Sharer 팔로우 테이블
-- Supabase SQL Editor 에 붙여 넣고 실행하세요.

create table if not exists public.follows (
  id bigint generated always as identity primary key,
  follower_id text not null references public.users(id) on delete cascade,
  following_id text not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint follows_no_self check (follower_id <> following_id),
  constraint follows_unique_pair unique (follower_id, following_id)
);

create index if not exists follows_follower_id_idx
  on public.follows (follower_id, created_at desc);

create index if not exists follows_following_id_idx
  on public.follows (following_id, created_at desc);

alter table public.follows enable row level security;

-- 워커는 service role 키로 접근하므로 공개 정책은 두지 않습니다.
revoke all on table public.follows from anon, authenticated;
grant select, insert, delete on table public.follows to service_role;
