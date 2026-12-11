-- =====================================================================
-- 0019 – Lý do báo vắng
-- Chạy trong Supabase → SQL Editor sau 0018, TRƯỚC KHI deploy bản code đi kèm. Chạy lại cũng an toàn.
-- Khi đội hình đã chốt, người báo vắng phải ghi lý do; đổi sang "tham gia" thì lý do được xoá.
-- =====================================================================
alter table public.match_attendance add column if not exists reason text;
alter table public.match_attendance drop constraint if exists match_attendance_reason_check;
alter table public.match_attendance add constraint match_attendance_reason_check
  check (reason is null or (status = 'no' and char_length(reason) <= 300));
