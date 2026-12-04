-- =====================================================================
-- 0004 – Đợt vote có hạn chót + nhắc nhở trước 2 ngày / 1 ngày
-- Chạy trong Supabase → SQL Editor sau 0001–0003.
-- =====================================================================

create table public.vote_rounds (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  deadline     timestamptz not null,
  reminded_2d  boolean not null default false,   -- đã gửi nhắc trước 2 ngày
  reminded_1d  boolean not null default false,   -- đã gửi nhắc trước 1 ngày
  created_by   uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now()
);

alter table public.proposals add column round_id uuid references public.vote_rounds(id) on delete cascade;
create index proposals_round_idx on public.proposals (round_id);

alter table public.vote_rounds enable row level security;
create policy "rounds: xem" on public.vote_rounds for select using (public.is_active());
create policy "rounds: mod thêm" on public.vote_rounds for insert with check (public.is_mod());
create policy "rounds: mod sửa" on public.vote_rounds for update using (public.is_mod());
create policy "rounds: mod xoá" on public.vote_rounds for delete using (public.is_mod());

grant select, insert, update, delete on public.vote_rounds to authenticated, service_role;

-- Không đề xuất thêm khung giờ vào đợt đã hết hạn
drop policy "proposals: thêm" on public.proposals;
create policy "proposals: thêm" on public.proposals for insert
  with check (
    public.is_active() and created_by = auth.uid()
    and (round_id is null or exists (select 1 from vote_rounds r where r.id = round_id and r.deadline > now()))
  );

-- Không vote / bỏ vote sau hạn chót
drop policy "votes: thêm" on public.proposal_votes;
create policy "votes: thêm" on public.proposal_votes for insert
  with check (
    public.is_active() and user_id = auth.uid()
    and exists (
      select 1 from proposals p
      left join vote_rounds r on r.id = p.round_id
      where p.id = proposal_id and p.status = 'open' and (r.id is null or r.deadline > now())
    )
  );

drop policy "votes: bỏ" on public.proposal_votes;
create policy "votes: bỏ" on public.proposal_votes for delete
  using (
    user_id = auth.uid()
    and exists (
      select 1 from proposals p
      left join vote_rounds r on r.id = p.round_id
      where p.id = proposal_id and (r.id is null or r.deadline > now())
    )
  );
