-- =====================================================================
-- 0021 – Huỷ lịch đá của một đợt vote (sau hạn chót), kèm lý do
-- Chạy trong Supabase → SQL Editor sau 0020.
-- =====================================================================

alter table public.vote_rounds
  add column cancelled_at  timestamptz,
  add column cancel_reason text,
  add constraint vote_rounds_cancel_reason_check
    check (cancel_reason is null or (cancelled_at is not null and length(cancel_reason) between 1 and 300));
