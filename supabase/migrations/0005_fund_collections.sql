-- =====================================================================
-- 0005 – Thu quỹ theo đợt (admin/đội trưởng báo đóng) thay cho quỹ tháng tự động
-- Chạy trong Supabase → SQL Editor sau 0001–0004.
-- =====================================================================

-- 1. Đợt thu quỹ
create table public.fund_collections (
  id                uuid primary key default gen_random_uuid(),
  title             text not null,
  amount            int  not null check (amount > 0),
  deadline          timestamptz not null,
  reminded_1d       boolean not null default false,   -- đã nhắc trước hạn 1 ngày
  reminded_overdue  boolean not null default false,   -- đã nhắc khi quá hạn
  created_by        uuid references public.profiles(id) on delete set null,
  created_at        timestamptz not null default now()
);

alter table public.fund_collections enable row level security;
create policy "collections: xem" on public.fund_collections for select using (public.is_active());
create policy "collections: mod sửa" on public.fund_collections for update using (public.is_mod());
grant select, update on public.fund_collections to authenticated;
grant select, insert, update, delete on public.fund_collections to service_role;

-- 2. Khoản thu thuộc đợt nào (kind = 'fund')
alter table public.dues drop constraint if exists dues_kind_check;
alter table public.dues add constraint dues_kind_check check (kind in ('monthly','guest','other','fund'));
alter table public.dues add column collection_id uuid references public.fund_collections(id) on delete set null;
create unique index dues_collection_unique on public.dues (collection_id, member_id) where collection_id is not null;

-- 3. Báo đóng quỹ: số tiền lấy theo mức trong cài đặt, chỉ tạo cho thành viên đang hoạt động
create or replace function public.create_fund_collection(p_title text, p_deadline timestamptz, p_member_ids uuid[])
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  fee int;
  c_id uuid;
begin
  if not public.is_mod() then raise exception 'Chỉ admin hoặc đội trưởng'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'Nhập tên đợt thu'; end if;
  if p_deadline is null or p_deadline <= now() then raise exception 'Hạn đóng phải ở tương lai'; end if;
  select monthly_fee into fee from settings where id = 1;
  if coalesce(fee, 0) <= 0 then raise exception 'Chưa cài mức đóng quỹ trong trang Quản trị'; end if;

  insert into fund_collections (title, amount, deadline, created_by)
  values (trim(p_title), fee, p_deadline, auth.uid())
  returning id into c_id;

  insert into dues (kind, member_id, collection_id, title, amount)
  select 'fund', p.id, c_id, trim(p_title), fee
  from profiles p
  where p.id = any(p_member_ids) and p.status = 'active';

  if not found then raise exception 'Chọn ít nhất 1 thành viên đang hoạt động'; end if;
  return c_id;
end;
$$;

-- 4. Huỷ đợt: xoá các khoản chưa thu, giữ lại khoản đã thu trong lịch sử quỹ
create or replace function public.cancel_fund_collection(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_mod() then raise exception 'Chỉ admin hoặc đội trưởng'; end if;
  delete from dues where collection_id = p_id and status <> 'paid';
  delete from fund_collections where id = p_id;
end;
$$;

-- 5. Xác nhận đã thu / huỷ xác nhận (admin hoặc đội trưởng)
create or replace function public.set_due_paid(p_due_id uuid, p_paid boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_mod() then raise exception 'Chỉ admin hoặc đội trưởng'; end if;
  if p_paid then
    update dues set status = 'paid', paid_at = now(), confirmed_by = auth.uid() where id = p_due_id;
  else
    update dues set status = 'unpaid', paid_at = null, confirmed_by = null, reported_at = null where id = p_due_id;
  end if;
  if not found then raise exception 'Không tìm thấy khoản thu'; end if;
end;
$$;

grant execute on function public.create_fund_collection(text, timestamptz, uuid[]) to authenticated, service_role;
grant execute on function public.cancel_fund_collection(uuid) to authenticated, service_role;
grant execute on function public.set_due_paid(uuid, boolean) to authenticated, service_role;
