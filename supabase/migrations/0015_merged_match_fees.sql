-- =====================================================================
-- 0015 – Chốt tiền buổi đá gộp: quỹ trả + phí người đá + phí khách gộp vào người mời
-- Chạy trong Supabase → SQL Editor sau 0001–0014, TRƯỚC KHI deploy bản code đi kèm
-- (bản code cũ vẫn chạy bình thường sau khi chạy file này). Chạy lại cũng an toàn.
--
-- - matches.total_cost: tổng chi phí buổi (tiền sân, nước…) – chỉ để gợi ý / đối chiếu.
-- - matches.fund_paid + fund_expense_id: phần quỹ trả → ghi thành 1 khoản chi gắn với buổi (quỹ bị trừ).
-- - settle_match_fees(): mỗi thành viên 1 khoản duy nhất = phí người đá (nếu được tích) + phí khách × số khách
--   họ mời. Khách tự trả (không có người mời) vẫn là khoản riêng. Khoản đã đóng / đang chờ xác nhận giữ nguyên.
-- - add_match_guest(): không tự tạo khoản riêng cho khách có người mời nữa (đã gộp; bấm "Cập nhật" để tính lại).
-- =====================================================================

alter table public.matches add column if not exists total_cost int check (total_cost >= 0);
alter table public.matches add column if not exists fund_paid int not null default 0 check (fund_paid >= 0);
alter table public.matches add column if not exists fund_expense_id uuid references public.expenses(id) on delete set null;

create or replace function public.settle_match_fees(
  p_match_id uuid, p_member_fee int, p_guest_fee int, p_fund_paid int, p_total_cost int, p_member_ids uuid[]
) returns table (due_id uuid, member_id uuid, amount int)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  m matches%rowtype;
  picked uuid[];
  day text;
  exp_id uuid;
begin
  if not public.is_mod() then raise exception 'Chỉ admin hoặc đội trưởng'; end if;
  if p_member_fee is null or p_member_fee < 0 or p_guest_fee is null or p_guest_fee < 0
     or coalesce(p_fund_paid, 0) < 0 or coalesce(p_total_cost, 0) < 0 then
    raise exception 'Số tiền không hợp lệ';
  end if;

  select * into m from matches where id = p_match_id for update;
  if not found then raise exception 'Không tìm thấy buổi đá'; end if;
  if m.status = 'cancelled' then raise exception 'Buổi đá đã huỷ'; end if;
  day := to_char(m.starts_at at time zone 'Asia/Ho_Chi_Minh', 'DD/MM');

  select coalesce(array_agg(p.id), '{}') into picked
  from profiles p where p.id = any(coalesce(p_member_ids, '{}')) and p.status = 'active';
  if p_member_fee > 0 and cardinality(picked) = 0 then raise exception 'Chọn ít nhất 1 người phải đóng'; end if;

  -- 1. Quỹ trả: 1 khoản chi gắn với buổi (sửa / thêm / xoá theo số tiền)
  exp_id := m.fund_expense_id;
  if coalesce(p_fund_paid, 0) > 0 then
    if exp_id is not null then
      update expenses set amount = p_fund_paid, title = 'Quỹ trả – buổi ' || day where id = exp_id;
      if not found then exp_id := null; end if;
    end if;
    if exp_id is null then
      insert into expenses (spent_on, title, amount, match_id, created_by)
      values ((m.starts_at at time zone 'Asia/Ho_Chi_Minh')::date, 'Quỹ trả – buổi ' || day, p_fund_paid, p_match_id, auth.uid())
      returning id into exp_id;
    end if;
  elsif exp_id is not null then
    delete from expenses where id = exp_id;
    exp_id := null;
  end if;

  update matches
  set member_fee = p_member_fee, guest_fee = p_guest_fee, fund_paid = coalesce(p_fund_paid, 0),
      total_cost = p_total_cost, fund_expense_id = exp_id, fee_reminded = true
  where id = p_match_id;

  -- 2. Khách có người mời: bỏ khoản riêng chưa đóng (gộp vào khoản của người mời)
  delete from dues d
  using match_guests g
  where d.guest_id = g.id and d.kind = 'guest' and d.status = 'unpaid'
    and g.match_id = p_match_id and g.invited_by is not null;

  -- 3. Khách tự trả: khoản riêng như cũ
  if p_guest_fee > 0 then
    update dues d set amount = p_guest_fee
    from match_guests g
    where d.guest_id = g.id and d.kind = 'guest' and d.status = 'unpaid'
      and g.match_id = p_match_id and g.invited_by is null and d.amount <> p_guest_fee;
    insert into dues (kind, member_id, guest_id, guest_name, match_id, title, amount)
    select 'guest', null, g.id, g.name, p_match_id, 'Phí khách ' || g.name || ' – buổi ' || day, p_guest_fee
    from match_guests g
    where g.match_id = p_match_id and g.invited_by is null
      and not exists (select 1 from dues d where d.guest_id = g.id and d.kind = 'guest');
  else
    delete from dues d using match_guests g
    where d.guest_id = g.id and d.kind = 'guest' and d.status = 'unpaid'
      and g.match_id = p_match_id and g.invited_by is null;
  end if;

  -- 4. Mỗi thành viên 1 khoản gộp. Khách đã đóng riêng (khoản 'guest' chờ xác nhận / đã đóng) không tính lại.
  create temp table if not exists _settle (member_id uuid primary key, self int, guests int, amount int, title text) on commit drop;
  truncate _settle;
  insert into _settle (member_id, self, guests)
  select x.id, max(x.self), sum(x.guests)
  from (
    select unnest(picked) as id, 1 as self, 0 as guests
    union all
    select g.invited_by, 0, 1
    from match_guests g
    where g.match_id = p_match_id and g.invited_by is not null
      and not exists (select 1 from dues d where d.guest_id = g.id and d.kind = 'guest' and d.status <> 'unpaid')
  ) x
  group by x.id;
  update _settle s set
    amount = s.self * p_member_fee + s.guests * p_guest_fee,
    title = 'Tiền buổi ' || day || case
      when s.guests > 0 and s.self = 1 then ' (bạn + ' || s.guests || ' khách)'
      when s.guests > 0 then ' (' || s.guests || ' khách mời)'
      else '' end;
  delete from _settle where amount <= 0;

  -- Người không còn phải trả: xoá khoản chưa đóng
  delete from dues d
  where d.match_id = p_match_id and d.kind = 'match' and d.status = 'unpaid'
    and not exists (select 1 from _settle s where s.member_id = d.member_id);

  return query
  with upd as (
    update dues d set amount = s.amount, title = s.title
    from _settle s
    where d.match_id = p_match_id and d.kind = 'match' and d.status = 'unpaid'
      and d.member_id = s.member_id and (d.amount <> s.amount or d.title <> s.title)
    returning d.id, d.member_id, d.amount
  ), ins as (
    insert into dues (kind, member_id, match_id, title, amount)
    select 'match', s.member_id, p_match_id, s.title, s.amount
    from _settle s
    where not exists (select 1 from dues d where d.match_id = p_match_id and d.kind = 'match' and d.member_id = s.member_id)
    returning dues.id, dues.member_id, dues.amount
  )
  select * from upd union all select * from ins;
end;
$$;

revoke execute on function public.settle_match_fees(uuid, int, int, int, int, uuid[]) from public, anon;
grant execute on function public.settle_match_fees(uuid, int, int, int, int, uuid[]) to authenticated, service_role;

-- Thêm khách: chỉ tạo khoản riêng cho khách TỰ TRẢ khi buổi đã có phí khách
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

  if coalesce(m.guest_fee, 0) > 0 and p_invited_by is null then
    insert into dues (kind, member_id, guest_id, guest_name, match_id, title, amount)
    values ('guest', null, g_id, trim(p_name), p_match_id,
            'Phí khách ' || trim(p_name) || ' – buổi ' || to_char(m.starts_at at time zone 'Asia/Ho_Chi_Minh', 'DD/MM'),
            m.guest_fee);
  end if;
  return g_id;
end;
$$;
