-- =====================================================================
-- 0013 – Chốt tiền buổi đá cho người đi đá
-- Chạy trong Supabase → SQL Editor sau 0001–0012, TRƯỚC KHI deploy bản code đi kèm
-- (bản code cũ vẫn chạy bình thường sau khi chạy file này). Chạy lại cũng an toàn.
--
-- - Khoản thu loại 'match': mỗi người đi đá 1 khoản cho mỗi buổi.
-- - matches.member_fee: số tiền mỗi người đã chốt (null = chưa chốt).
-- - matches.fee_reminded: đã gửi thông báo "chốt tiền" cho admin/đội trưởng chưa (cron sáng hôm sau).
-- - settle_match_fee(): admin hoặc đội trưởng chốt tiền (RLS chỉ cho admin thêm khoản thu nên cần hàm này).
-- =====================================================================

-- 1. Loại khoản thu mới + mỗi người tối đa 1 khoản/buổi
alter table public.dues drop constraint if exists dues_kind_check;
alter table public.dues add constraint dues_kind_check check (kind in ('monthly', 'guest', 'other', 'fund', 'match'));
create unique index if not exists dues_match_unique on public.dues (match_id, member_id) where kind = 'match';

-- 2. Trạng thái chốt tiền của buổi đá
alter table public.matches add column if not exists member_fee int check (member_fee >= 0);
alter table public.matches add column if not exists fee_reminded boolean not null default false;
-- Buổi đá cũ không cần nhắc nữa
update public.matches set fee_reminded = true where starts_at < now() - interval '3 days' and not fee_reminded;

-- 3. Chốt tiền: tạo / cập nhật / xoá khoản chưa đóng. Khoản đang chờ xác nhận hoặc đã đóng giữ nguyên.
--    Trả về các khoản mới tạo hoặc vừa đổi số tiền (để gửi thông báo).
create or replace function public.settle_match_fee(p_match_id uuid, p_amount int, p_member_ids uuid[])
returns table (due_id uuid, member_id uuid)
language plpgsql security definer set search_path = public as $$
declare
  m matches%rowtype;
  picked uuid[];
begin
  if not public.is_mod() then raise exception 'Chỉ admin hoặc đội trưởng'; end if;
  if p_amount is null or p_amount < 0 then raise exception 'Số tiền không hợp lệ'; end if;

  select * into m from matches where id = p_match_id;
  if not found then raise exception 'Không tìm thấy buổi đá'; end if;
  if m.status = 'cancelled' then raise exception 'Buổi đá đã huỷ'; end if;

  -- Chỉ tính người đang hoạt động
  select coalesce(array_agg(p.id), '{}') into picked
  from profiles p where p.id = any(coalesce(p_member_ids, '{}')) and p.status = 'active';
  if p_amount > 0 and cardinality(picked) = 0 then raise exception 'Chọn ít nhất 1 người phải đóng'; end if;

  update matches set member_fee = p_amount, fee_reminded = true where id = p_match_id;

  -- Người bị bỏ tích (hoặc buổi miễn phí): xoá khoản chưa đóng
  delete from dues d
  where d.match_id = p_match_id and d.kind = 'match' and d.status = 'unpaid'
    and (p_amount = 0 or not (d.member_id = any(picked)));
  if p_amount = 0 then return; end if;

  return query
  with upd as (
    update dues d set amount = p_amount
    where d.match_id = p_match_id and d.kind = 'match' and d.status = 'unpaid'
      and d.member_id = any(picked) and d.amount <> p_amount
    returning d.id, d.member_id
  ), ins as (
    insert into dues (kind, member_id, match_id, title, amount)
    select 'match', x, p_match_id,
           'Tiền sân buổi ' || to_char(m.starts_at at time zone 'Asia/Ho_Chi_Minh', 'DD/MM'), p_amount
    from unnest(picked) as x
    where not exists (select 1 from dues d where d.match_id = p_match_id and d.kind = 'match' and d.member_id = x)
    returning id, dues.member_id
  )
  select * from upd union all select * from ins;
end;
$$;

revoke execute on function public.settle_match_fee(uuid, int, uuid[]) from public, anon;
grant execute on function public.settle_match_fee(uuid, int, uuid[]) to authenticated, service_role;
