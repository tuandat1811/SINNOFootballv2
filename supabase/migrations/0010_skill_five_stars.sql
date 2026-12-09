-- =====================================================================
-- 0010 – Điểm trình độ đổi từ thang 10 sang thang 5 (1–5 sao)
-- Chạy trong Supabase → SQL Editor sau 0001–0009, NGAY TRƯỚC KHI deploy bản code đi kèm.
-- Chạy lại cũng an toàn: bảng nào đã ở thang 5 thì bỏ qua, không chia đôi điểm lần nữa.
--
-- Quy đổi điểm cũ: 1–2 → 1★, 3–4 → 2★, 5–6 → 3★, 7–8 → 4★, 9–10 → 5★ (làm tròn lên).
-- Điểm mặc định: 5/10 → 3★.
-- =====================================================================

-- 1–2. Thành viên + khách vãng lai: chỉ quy đổi khi ràng buộc còn là thang 10
do $$
declare
  t text;
begin
  foreach t in array array['profiles', 'match_guests'] loop
    if exists (
      select 1 from pg_constraint
      where conrelid = ('public.' || t)::regclass and conname = t || '_skill_check'
        and pg_get_constraintdef(oid) like '%10%'
    ) then
      execute format('alter table public.%I drop constraint %I', t, t || '_skill_check');
      execute format('update public.%I set skill = ceil(skill / 2.0)::int', t);
      execute format('alter table public.%I alter column skill set default 3', t);
      execute format('alter table public.%I add constraint %I check (skill between 1 and 5)', t, t || '_skill_check');
    end if;
  end loop;
end $$;

-- 3. Thêm khách: mặc định 3★ khi không nhập (giữ nguyên phần còn lại của 0003)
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
  values (p_match_id, trim(p_name), p_invited_by, nullif(p_position, ''), coalesce(p_skill, 3))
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
