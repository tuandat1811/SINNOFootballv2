-- =====================================================================
-- 0009 – Lựa chọn "Không đá được" trong đợt vote
-- Chạy trong Supabase → SQL Editor sau 0001–0008, TRƯỚC KHI deploy bản code đi kèm
-- (trang Lịch đá đọc bảng này; thiếu bảng thì phần vote báo lỗi).
--
-- Thành viên đã xem đợt vote nhưng không đá được khung nào thì bấm "Không đá được":
-- được tính là đã trả lời (không bị nhắc), và tách biệt với người chưa vote.
-- Chọn "Không đá được" sẽ bỏ các vote khung giờ của người đó trong đợt và ngược lại (làm ở server action).
-- =====================================================================

create table public.vote_round_skips (
  round_id   uuid not null references public.vote_rounds(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (round_id, user_id)
);

alter table public.vote_round_skips enable row level security;

create policy "skips: xem" on public.vote_round_skips for select using (public.is_active());
create policy "skips: tự báo" on public.vote_round_skips for insert
  with check (
    public.is_active() and user_id = auth.uid()
    and exists (select 1 from public.vote_rounds r where r.id = round_id and r.deadline > now())
  );
create policy "skips: tự bỏ" on public.vote_round_skips for delete
  using (
    user_id = auth.uid()
    and exists (select 1 from public.vote_rounds r where r.id = round_id and r.deadline > now())
  );

revoke all on public.vote_round_skips from anon;
grant select, insert, delete on public.vote_round_skips to authenticated;
grant select, insert, update, delete on public.vote_round_skips to service_role;
