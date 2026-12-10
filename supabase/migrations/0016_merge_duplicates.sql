-- =====================================================================
-- 0016 – Gộp tính năng trùng lặp + dọn phần cũ
-- Chạy trong Supabase → SQL Editor sau 0001–0015, TRƯỚC KHI deploy bản code đi kèm
-- (bản code cũ vẫn chạy bình thường sau khi chạy file này). Chạy lại cũng an toàn.
--
-- 1. "Tạo khoản thu" thay cho cả "Báo đóng quỹ" lẫn "Thêm khoản thu khác": tự nhập số tiền, hạn đóng không bắt buộc.
-- 2. Chốt tiền buổi đá: tổng chi phí = khoản chi của quỹ cho buổi đó (không ghi thêm khoản "Quỹ trả" riêng nữa,
--    tránh trừ quỹ 2 lần khi đã ghi tiền sân ở trang Quỹ). matches.fund_paid chỉ còn là "quỹ trả dự kiến" để gợi ý phí.
-- 3. Xoá các hàm không còn dùng: set_guest_fees (phí khách kiểu cũ), settle_match_fee (bản đầu của chốt tiền).
-- =====================================================================

-- 1. Khoản thu chung (bảng fund_collections, khoản thu loại 'fund')
alter table public.fund_collections alter column deadline drop not null;

create or replace function public.create_collection(p_title text, p_amount int, p_deadline timestamptz, p_member_ids uuid[])
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  c_id uuid;
begin
  if not public.is_mod() then raise exception 'Chỉ admin hoặc đội trưởng'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'Nhập nội dung khoản thu'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Nhập số tiền mỗi người'; end if;
  if p_deadline is not null and p_deadline <= now() then raise exception 'Hạn đóng phải ở tương lai'; end if;

  -- Không có hạn → không có mốc nhắc
  insert into fund_collections (title, amount, deadline, created_by, reminded_1d, reminded_overdue)
  values (trim(p_title), p_amount, p_deadline, auth.uid(), p_deadline is null, p_deadline is null)
  returning id into c_id;

  insert into dues (kind, member_id, collection_id, title, amount)
  select 'fund', p.id, c_id, trim(p_title), p_amount
  from profiles p
  where p.id = any(p_member_ids) and p.status = 'active';

  if not found then raise exception 'Chọn ít nhất 1 thành viên đang hoạt động'; end if;
  return c_id;
end;
$$;

revoke execute on function public.create_collection(text, int, timestamptz, uuid[]) from public, anon;
grant execute on function public.create_collection(text, int, timestamptz, uuid[]) to authenticated, service_role;

-- 2. Chốt tiền buổi đá – phần chi phí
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
  other_cost int;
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

  -- 1. Chi phí buổi do quỹ trả: các khoản chi đã ghi cho buổi (trang Quỹ) + 1 khoản bù cho đủ tổng chi phí.
  --    Tiền thu từ người đá / khách vào quỹ → quỹ thực chịu = tổng chi phí − tiền thu. Không ghi riêng "quỹ trả".
  exp_id := m.fund_expense_id;
  select coalesce(sum(e.amount), 0) into other_cost
  from expenses e where e.match_id = p_match_id and e.id is distinct from exp_id;
  if p_total_cost is not null and p_total_cost < other_cost then
    raise exception 'Tổng chi phí không được nhỏ hơn số đã ghi chi cho buổi này (% đ)', other_cost;
  end if;
  if p_total_cost is not null and p_total_cost > other_cost then
    if exp_id is not null then
      update expenses set amount = p_total_cost - other_cost, title = 'Chi phí buổi ' || day where id = exp_id;
      if not found then exp_id := null; end if;
    end if;
    if exp_id is null then
      insert into expenses (spent_on, title, amount, match_id, created_by)
      values ((m.starts_at at time zone 'Asia/Ho_Chi_Minh')::date, 'Chi phí buổi ' || day, p_total_cost - other_cost, p_match_id, auth.uid())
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

-- Buổi đã chốt bằng bản 0015 (khoản chi "Quỹ trả – buổi …"): đổi sang cách tính mới nếu biết tổng chi phí
do $$
declare
  r record;
  other int;
begin
  for r in
    select m.id, m.total_cost, m.fund_expense_id, to_char(m.starts_at at time zone 'Asia/Ho_Chi_Minh', 'DD/MM') as day
    from matches m join expenses e on e.id = m.fund_expense_id
    where m.total_cost is not null and e.title like 'Quỹ trả – buổi %'
  loop
    select coalesce(sum(amount), 0) into other from expenses where match_id = r.id and id <> r.fund_expense_id;
    if r.total_cost > other then
      update expenses set amount = r.total_cost - other, title = 'Chi phí buổi ' || r.day where id = r.fund_expense_id;
    else
      delete from expenses where id = r.fund_expense_id;
      update matches set fund_expense_id = null where id = r.id;
    end if;
  end loop;
end $$;

-- 3. Dọn hàm không còn dùng
drop function if exists public.set_guest_fees(uuid, int);
drop function if exists public.settle_match_fee(uuid, int, uuid[]);
