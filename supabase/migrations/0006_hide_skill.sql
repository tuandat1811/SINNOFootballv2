-- =====================================================================
-- 0006 – Ẩn điểm trình độ (profiles.skill) khỏi thành viên thường
-- Chạy trong Supabase → SQL Editor sau 0001–0005, NGAY TRƯỚC KHI deploy bản code đi kèm
-- (bản code cũ dùng select("*") trên profiles sẽ lỗi sau khi chạy file này).
--
-- Trước đây RLS cho mọi thành viên đọc toàn bộ cột của profiles, nên ai cũng gọi thẳng
-- API (publishable key + phiên đăng nhập của mình) để xem điểm của người khác.
-- Giờ: không ai đọc trực tiếp được cột skill; điểm chỉ lấy qua hàm get_skills():
--   - admin / đội trưởng: điểm của mọi người
--   - người khác: chỉ điểm của chính mình
-- =====================================================================

-- 1. Bỏ quyền SELECT cả bảng, cấp lại theo từng cột (trừ skill)
revoke select on public.profiles from anon, authenticated;
grant select (id, full_name, nickname, phone, avatar_url, position, shirt_number, role, status, is_core, created_at)
  on public.profiles to authenticated;

-- 2. Đọc điểm trình độ theo quyền
create or replace function public.get_skills() returns table (id uuid, skill int)
language sql stable security definer set search_path = public as $$
  select p.id, p.skill from profiles p
  where p.id = auth.uid() or public.is_mod();
$$;

revoke execute on function public.get_skills() from public, anon;
grant execute on function public.get_skills() to authenticated, service_role;
