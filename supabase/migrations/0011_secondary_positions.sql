-- =====================================================================
-- 0011 – Vị trí phụ của thành viên (do admin lưu)
-- Chạy trong Supabase → SQL Editor sau 0001–0010, TRƯỚC KHI deploy bản code đi kèm
-- (bản code mới đọc cột secondary_positions; bản code cũ vẫn chạy bình thường sau khi chạy file này).
-- Chạy lại cũng an toàn.
--
-- - Mọi thành viên đã duyệt xem được vị trí phụ (giống vị trí chính).
-- - Chỉ admin sửa được: thành viên tự sửa hồ sơ không đổi được cột này.
-- =====================================================================

-- 1. Cột mới: mảng các vị trí GK/DF/MF/FW, không trùng lặp, mặc định rỗng
alter table public.profiles
  add column if not exists secondary_positions text[] not null default '{}';

alter table public.profiles drop constraint if exists profiles_secondary_positions_check;
alter table public.profiles add constraint profiles_secondary_positions_check
  check (secondary_positions <@ array['GK', 'DF', 'MF', 'FW']::text[] and cardinality(secondary_positions) <= 4);

-- 2. Cho thành viên đã đăng nhập đọc cột này (0006 cấp quyền đọc theo từng cột)
grant select (secondary_positions) on public.profiles to authenticated;

-- 3. Chỉ admin được đổi vị trí phụ (thêm vào trigger chặn sửa role/skill/status/is_core)
create or replace function public.protect_profile_fields() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.role is distinct from old.role
       or new.skill is distinct from old.skill
       or new.status is distinct from old.status
       or new.is_core is distinct from old.is_core
       or new.secondary_positions is distinct from old.secondary_positions then
      raise exception 'Chỉ admin mới được thay đổi vai trò, điểm, trạng thái, vị trí phụ';
    end if;
  end if;
  return new;
end;
$$;
