-- =====================================================================
-- 0020 – Sửa lỗi "UPDATE requires a WHERE clause" khi chốt tiền buổi đá
-- Chạy trong Supabase → SQL Editor sau 0001–0019. Không cần deploy code đi kèm. Chạy lại cũng an toàn.
--
-- Supabase chặn mọi câu UPDATE/DELETE không có WHERE (pg_safeupdate). Hàm settle_match_fees (0016)
-- có một câu "update _settle set …" không WHERE để tính tiền từng người → chốt tiền luôn lỗi.
-- Bản này tính số tiền và nội dung ngay lúc insert, không còn câu UPDATE đó. Logic giữ nguyên.
-- =====================================================================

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
  insert into _settle (member_id, self, guests, amount, title)
  select t.id, t.self, t.guests,
         t.self * p_member_fee + t.guests * p_guest_fee,
         'Tiền buổi ' || day || case
           when t.guests > 0 and t.self = 1 then ' (bạn + ' || t.guests || ' khách)'
           when t.guests > 0 then ' (' || t.guests || ' khách mời)'
           else '' end
  from (
    select x.id, max(x.self) as self, sum(x.guests)::int as guests
    from (
      select unnest(picked) as id, 1 as self, 0 as guests
      union all
      select g.invited_by, 0, 1
      from match_guests g
      where g.match_id = p_match_id and g.invited_by is not null
        and not exists (select 1 from dues d where d.guest_id = g.id and d.kind = 'guest' and d.status <> 'unpaid')
    ) x
    group by x.id
  ) t;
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
