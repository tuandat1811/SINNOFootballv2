-- =====================================================================
-- 0012 – Ẩn vị trí phụ khỏi thành viên thường
-- Chạy trong Supabase → SQL Editor SAU KHI bản code đi kèm đã deploy xong
-- (bản code cũ đọc thẳng cột secondary_positions sẽ lỗi sau khi chạy file này;
--  bản code mới chạy được cả trước lẫn sau). Chạy lại cũng an toàn.
--
-- Vị trí phụ chỉ dùng để chia đội cân bằng: chỉ admin/đội trưởng đọc được,
-- qua hàm get_secondary_positions() (giống get_skills() ở 0006). Chỉ admin sửa được (0011).
-- =====================================================================

-- 1. Bỏ quyền đọc trực tiếp cột (0011 đã cấp theo cột cho authenticated)
revoke select (secondary_positions) on public.profiles from authenticated, anon;

-- 2. Admin/đội trưởng đọc vị trí phụ của mọi người; người khác nhận danh sách rỗng
create or replace function public.get_secondary_positions() returns table (id uuid, secondary_positions text[])
language sql stable security definer set search_path = public as $$
  select p.id, p.secondary_positions from profiles p
  where public.is_mod() and cardinality(p.secondary_positions) > 0;
$$;

revoke execute on function public.get_secondary_positions() from public, anon;
grant execute on function public.get_secondary_positions() to authenticated, service_role;
