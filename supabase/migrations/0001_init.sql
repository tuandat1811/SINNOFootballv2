-- =====================================================================
-- SINNOFootball – schema khởi tạo
-- Chạy toàn bộ file này trong Supabase Dashboard → SQL Editor → Run.
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- PROFILES
-- ---------------------------------------------------------------------
create table public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  full_name     text not null default '',
  nickname      text,
  phone         text,
  avatar_url    text,
  position      text check (position in ('GK','DF','MF','FW')),
  shirt_number  int  check (shirt_number between 0 and 99),
  skill         int  not null default 5 check (skill between 1 and 10),
  role          text not null default 'member' check (role in ('admin','captain','member')),
  status        text not null default 'pending' check (status in ('pending','active','rejected','inactive')),
  is_core       boolean not null default true,   -- thành viên chính thức (đóng quỹ tháng)
  created_at    timestamptz not null default now()
);

-- Helpers (security definer để dùng trong RLS mà không đệ quy)
create or replace function public.is_active() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles where id = auth.uid() and status = 'active');
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles where id = auth.uid() and status = 'active' and role = 'admin');
$$;

-- admin hoặc đội trưởng
create or replace function public.is_mod() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles where id = auth.uid() and status = 'active' and role in ('admin','captain'));
$$;

-- Tự tạo profile khi có user mới. User đầu tiên trở thành admin.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  first_user boolean;
begin
  select not exists(select 1 from profiles) into first_user;
  insert into profiles (id, full_name, phone, role, status)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data->>'phone',
    case when first_user then 'admin' else 'member' end,
    case when first_user then 'active' else 'pending' end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Không cho thành viên thường tự sửa role/skill/status/is_core
create or replace function public.protect_profile_fields() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.role is distinct from old.role
       or new.skill is distinct from old.skill
       or new.status is distinct from old.status
       or new.is_core is distinct from old.is_core then
      raise exception 'Chỉ admin mới được thay đổi vai trò, điểm, trạng thái';
    end if;
  end if;
  return new;
end;
$$;

create trigger profiles_protect
  before update on public.profiles
  for each row execute function public.protect_profile_fields();

alter table public.profiles enable row level security;

create policy "profiles: xem" on public.profiles for select
  using (id = auth.uid() or public.is_active());
create policy "profiles: tự sửa" on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());
create policy "profiles: admin sửa" on public.profiles for update
  using (public.is_admin());

-- ---------------------------------------------------------------------
-- SETTINGS (1 dòng duy nhất)
-- ---------------------------------------------------------------------
create table public.settings (
  id            int primary key default 1 check (id = 1),
  monthly_fee   int not null default 200000,
  guest_fee     int not null default 50000,
  bank_bin      text,         -- mã BIN ngân hàng (VietQR)
  bank_account  text,
  account_name  text,
  updated_at    timestamptz not null default now()
);
insert into public.settings (id) values (1);

alter table public.settings enable row level security;
create policy "settings: xem" on public.settings for select using (public.is_active());
create policy "settings: admin sửa" on public.settings for update using (public.is_admin());

-- ---------------------------------------------------------------------
-- ĐỀ XUẤT LỊCH + VOTE
-- ---------------------------------------------------------------------
create table public.proposals (
  id          uuid primary key default gen_random_uuid(),
  starts_at   timestamptz not null,
  duration_minutes int not null default 90,
  location    text,
  note        text,
  status      text not null default 'open' check (status in ('open','chosen','closed')),
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

create table public.proposal_votes (
  proposal_id uuid references public.proposals(id) on delete cascade,
  user_id     uuid references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (proposal_id, user_id)
);

alter table public.proposals enable row level security;
alter table public.proposal_votes enable row level security;

create policy "proposals: xem" on public.proposals for select using (public.is_active());
create policy "proposals: thêm" on public.proposals for insert
  with check (public.is_active() and created_by = auth.uid());
create policy "proposals: sửa" on public.proposals for update
  using (public.is_mod() or created_by = auth.uid());
create policy "proposals: xoá" on public.proposals for delete
  using (public.is_mod() or created_by = auth.uid());

create policy "votes: xem" on public.proposal_votes for select using (public.is_active());
create policy "votes: thêm" on public.proposal_votes for insert
  with check (
    public.is_active() and user_id = auth.uid()
    and exists(select 1 from proposals p where p.id = proposal_id and p.status = 'open')
  );
create policy "votes: bỏ" on public.proposal_votes for delete using (user_id = auth.uid());

-- ---------------------------------------------------------------------
-- BUỔI ĐÁ
-- ---------------------------------------------------------------------
create table public.matches (
  id           uuid primary key default gen_random_uuid(),
  starts_at    timestamptz not null,
  duration_minutes int not null default 90,
  location     text,
  note         text,
  status       text not null default 'scheduled' check (status in ('scheduled','cancelled')),
  guest_fee    int not null default 50000,
  teams        jsonb,                          -- {"a": [...], "b": [...]} – mỗi phần tử {"kind":"m"|"g","id":"uuid"}
  teams_locked boolean not null default false,
  proposal_id  uuid references public.proposals(id) on delete set null,
  created_by   uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now()
);

create table public.match_attendance (
  match_id   uuid references public.matches(id) on delete cascade,
  user_id    uuid references public.profiles(id) on delete cascade,
  status     text not null check (status in ('yes','no')),
  updated_at timestamptz not null default now(),
  primary key (match_id, user_id)
);

create table public.match_guests (
  id          uuid primary key default gen_random_uuid(),
  match_id    uuid not null references public.matches(id) on delete cascade,
  name        text not null,
  invited_by  uuid references public.profiles(id) on delete set null,
  position    text check (position in ('GK','DF','MF','FW')),
  skill       int not null default 5 check (skill between 1 and 10),
  created_at  timestamptz not null default now()
);

alter table public.matches enable row level security;
alter table public.match_attendance enable row level security;
alter table public.match_guests enable row level security;

create policy "matches: xem" on public.matches for select using (public.is_active());
create policy "matches: mod thêm" on public.matches for insert with check (public.is_mod());
create policy "matches: mod sửa" on public.matches for update using (public.is_mod());
create policy "matches: mod xoá" on public.matches for delete using (public.is_mod());

create policy "attendance: xem" on public.match_attendance for select using (public.is_active());
create policy "attendance: tự đăng ký" on public.match_attendance for insert
  with check ((public.is_active() and user_id = auth.uid()) or public.is_mod());
create policy "attendance: tự sửa" on public.match_attendance for update
  using (user_id = auth.uid() or public.is_mod());
create policy "attendance: xoá" on public.match_attendance for delete
  using (user_id = auth.uid() or public.is_mod());

create policy "guests: xem" on public.match_guests for select using (public.is_active());
create policy "guests: mod thêm" on public.match_guests for insert with check (public.is_mod());
create policy "guests: mod sửa" on public.match_guests for update using (public.is_mod());
create policy "guests: mod xoá" on public.match_guests for delete using (public.is_mod());

-- ---------------------------------------------------------------------
-- QUỸ: KHOẢN THU + KHOẢN CHI
-- ---------------------------------------------------------------------
create table public.dues (
  id           uuid primary key default gen_random_uuid(),
  code         bigint generated always as identity unique,   -- dùng trong nội dung chuyển khoản
  kind         text not null check (kind in ('monthly','guest','other')),
  member_id    uuid references public.profiles(id) on delete set null,  -- người phải trả
  guest_id     uuid references public.match_guests(id) on delete set null,
  guest_name   text,
  match_id     uuid references public.matches(id) on delete set null,
  period       text,               -- 'YYYY-MM' cho quỹ tháng
  title        text not null,
  amount       int not null check (amount >= 0),
  status       text not null default 'unpaid' check (status in ('unpaid','pending','paid')),
  reported_at  timestamptz,        -- thời điểm thành viên bấm "Đã chuyển"
  paid_at      timestamptz,
  confirmed_by uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now()
);
create unique index dues_monthly_unique on public.dues (member_id, period) where kind = 'monthly';
create unique index dues_guest_unique on public.dues (guest_id) where kind = 'guest';

create table public.expenses (
  id          uuid primary key default gen_random_uuid(),
  spent_on    date not null default current_date,
  title       text not null,
  amount      int not null check (amount > 0),
  match_id    uuid references public.matches(id) on delete set null,
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

alter table public.dues enable row level security;
alter table public.expenses enable row level security;

-- Quỹ minh bạch: mọi thành viên active đều xem được
create policy "dues: xem" on public.dues for select using (public.is_active());
create policy "dues: admin thêm" on public.dues for insert with check (public.is_admin());
create policy "dues: admin sửa" on public.dues for update using (public.is_admin());
create policy "dues: admin xoá" on public.dues for delete using (public.is_admin());

create policy "expenses: xem" on public.expenses for select using (public.is_active());
create policy "expenses: admin thêm" on public.expenses for insert with check (public.is_admin());
create policy "expenses: admin sửa" on public.expenses for update using (public.is_admin());
create policy "expenses: admin xoá" on public.expenses for delete using (public.is_admin());

-- Thành viên báo "đã chuyển khoản" cho khoản của mình
create or replace function public.report_due_paid(p_due_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update dues set status = 'pending', reported_at = now()
  where id = p_due_id and member_id = auth.uid() and status = 'unpaid' and public.is_active();
  if not found then
    raise exception 'Không thể cập nhật khoản thu này';
  end if;
end;
$$;

-- Admin tạo khoản quỹ tháng cho mọi thành viên chính thức đang hoạt động (không tạo trùng)
create or replace function public.generate_monthly_dues(p_period text) returns int
language plpgsql security definer set search_path = public as $$
declare
  fee int;
  n int;
begin
  if auth.uid() is not null and not public.is_admin() then
    raise exception 'Chỉ admin';
  end if;
  if p_period !~ '^\d{4}-\d{2}$' then
    raise exception 'Kỳ không hợp lệ';
  end if;
  select monthly_fee into fee from settings where id = 1;
  insert into dues (kind, member_id, period, title, amount)
  select 'monthly', p.id, p_period,
         'Quỹ tháng ' || substr(p_period, 6, 2) || '/' || substr(p_period, 1, 4), fee
  from profiles p
  where p.status = 'active' and p.is_core
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Số dư quỹ
create or replace view public.fund_summary with (security_invoker = true) as
select
  coalesce((select sum(amount) from dues where status = 'paid'), 0)::bigint as total_income,
  coalesce((select sum(amount) from expenses), 0)::bigint as total_expense,
  coalesce((select sum(amount) from dues where status <> 'paid'), 0)::bigint as total_outstanding;

-- ---------------------------------------------------------------------
-- THÔNG BÁO + PUSH
-- ---------------------------------------------------------------------
create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  title      text not null,
  body       text,
  url        text,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);

alter table public.notifications enable row level security;
alter table public.push_subscriptions enable row level security;

-- Thông báo được tạo bằng service role ở server; người dùng chỉ đọc / đánh dấu đã đọc của mình
create policy "notif: xem của mình" on public.notifications for select using (user_id = auth.uid());
create policy "notif: đánh dấu đã đọc" on public.notifications for update using (user_id = auth.uid());
create policy "notif: xoá của mình" on public.notifications for delete using (user_id = auth.uid());

create policy "push: xem của mình" on public.push_subscriptions for select using (user_id = auth.uid());
create policy "push: thêm của mình" on public.push_subscriptions for insert with check (user_id = auth.uid());
create policy "push: sửa của mình" on public.push_subscriptions for update using (user_id = auth.uid());
create policy "push: xoá của mình" on public.push_subscriptions for delete using (user_id = auth.uid());

-- ---------------------------------------------------------------------
-- STORAGE: ảnh đại diện
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true)
on conflict (id) do nothing;

create policy "avatars: ai cũng xem" on storage.objects for select using (bucket_id = 'avatars');
create policy "avatars: tự tải lên" on storage.objects for insert
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars: tự sửa" on storage.objects for update
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars: tự xoá" on storage.objects for delete
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------
-- KHÁCH VÃNG LAI (admin/đội trưởng) – tạo kèm khoản phí khách
-- ---------------------------------------------------------------------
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

  if m.guest_fee > 0 then
    insert into dues (kind, member_id, guest_id, guest_name, match_id, title, amount)
    values ('guest', p_invited_by, g_id, trim(p_name), p_match_id,
            'Phí khách ' || trim(p_name) || ' – buổi ' || to_char(m.starts_at at time zone 'Asia/Ho_Chi_Minh', 'DD/MM'),
            m.guest_fee);
  end if;
  return g_id;
end;
$$;

create or replace function public.remove_match_guest(p_guest_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_mod() then raise exception 'Chỉ admin hoặc đội trưởng'; end if;
  delete from dues where guest_id = p_guest_id and kind = 'guest' and status <> 'paid';
  delete from match_guests where id = p_guest_id;
end;
$$;
