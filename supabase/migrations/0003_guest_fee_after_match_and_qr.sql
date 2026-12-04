-- =====================================================================
-- 0003 – Phí khách (đá lẻ) đặt SAU trận + ảnh QR nhận tiền
-- Chạy trong Supabase → SQL Editor sau 0001 và 0002.
-- =====================================================================

-- 1. Phí khách của từng buổi: để trống cho tới khi admin/đội trưởng chốt sau trận
alter table public.matches alter column guest_fee drop not null;
alter table public.matches alter column guest_fee drop default;
update public.matches m set guest_fee = null
where not exists (select 1 from public.dues d where d.match_id = m.id and d.kind = 'guest');

-- 2. Ảnh QR nhận tiền do admin tải lên
alter table public.settings add column if not exists qr_image_url text;

-- 3. Thêm khách: chỉ tạo khoản phí nếu buổi đó ĐÃ chốt phí
create or replace function public.add_match_guest(
  p_match_id uuid, p_name text, p_invited_by uuid, p_position text, p_skill int
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  g_id uuid;
  m matches%rowtype;
begin
  if not public.is_mod() then raise exception 'Chỉ admin hoặc đội trưởng'; end if;
  select * into m from matches where id = p_match_id;
  if not found then raise exception 'Không tìm thấy buổi đá'; end if;

  insert into match_guests (match_id, name, invited_by, position, skill)
  values (p_match_id, trim(p_name), p_invited_by, nullif(p_position, ''), coalesce(p_skill, 5))
  returning id into g_id;

  if coalesce(m.guest_fee, 0) > 0 then
    insert into dues (kind, member_id, guest_id, guest_name, match_id, title, amount)
    values ('guest', p_invited_by, g_id, trim(p_name), p_match_id,
            'Phí khách ' || trim(p_name) || ' – buổi ' || to_char(m.starts_at at time zone 'Asia/Ho_Chi_Minh', 'DD/MM'),
            m.guest_fee);
  end if;
  return g_id;
end;
$$;

-- 4. Chốt phí khách cho một buổi (sau trận). Có thể gọi lại để sửa:
--    khoản chưa đóng được cập nhật số tiền, khoản đã đóng giữ nguyên.
create or replace function public.set_guest_fees(p_match_id uuid, p_amount int) returns int
language plpgsql security definer set search_path = public as $$
declare
  m matches%rowtype;
  n int;
begin
  if not public.is_mod() then raise exception 'Chỉ admin hoặc đội trưởng'; end if;
  if p_amount is null or p_amount < 0 then raise exception 'Số tiền không hợp lệ'; end if;
  update matches set guest_fee = p_amount where id = p_match_id returning * into m;
  if not found then raise exception 'Không tìm thấy buổi đá'; end if;

  if p_amount = 0 then
    delete from dues where match_id = p_match_id and kind = 'guest' and status = 'unpaid';
    return 0;
  end if;

  update dues set amount = p_amount
  where match_id = p_match_id and kind = 'guest' and status = 'unpaid';

  insert into dues (kind, member_id, guest_id, guest_name, match_id, title, amount)
  select 'guest', g.invited_by, g.id, g.name, p_match_id,
         'Phí khách ' || g.name || ' – buổi ' || to_char(m.starts_at at time zone 'Asia/Ho_Chi_Minh', 'DD/MM'),
         p_amount
  from match_guests g
  where g.match_id = p_match_id
    and not exists (select 1 from dues d where d.guest_id = g.id and d.kind = 'guest');

  select count(*) into n from match_guests where match_id = p_match_id;
  return n;
end;
$$;

grant execute on function public.set_guest_fees(uuid, int) to authenticated, service_role;
grant execute on function public.add_match_guest(uuid, text, uuid, text, int) to authenticated, service_role;
