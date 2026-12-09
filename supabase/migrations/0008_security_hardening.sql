-- =====================================================================
-- 0008 – Siết bảo mật
-- Chạy trong Supabase → SQL Editor sau 0001–0007. Chạy trước hay sau khi deploy code đều được.
--
-- 1. Người chưa đăng nhập (anon) không gọi được hàm nào trong schema public.
--    Postgres mặc định cho PUBLIC quyền EXECUTE mọi hàm, nên trước đây chỉ cần publishable key
--    là gọi được generate_monthly_dues (hàm này để lọt khi auth.uid() rỗng) và tạo khoản quỹ
--    cho mọi thành viên. Hàm đó không còn dùng từ 0005 nên xoá hẳn.
-- 2. Chỉ thành viên đã được duyệt mới tải được file lên bucket avatars; bucket chỉ nhận ảnh ≤ 2 MB.
-- 3. Đề xuất lịch: chỉ admin/đội trưởng được sửa; người tạo chỉ được xoá khi đề xuất còn mở.
-- =====================================================================

-- 1. Hàm: bỏ quyền của PUBLIC / anon -----------------------------------
drop function if exists public.generate_monthly_dues(text);

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;

-- Hàm tạo sau này cũng không tự cấp cho PUBLIC / anon.
-- Quyền mặc định của PUBLIC là quyền toàn cục nên phải thu hồi không kèm "in schema".
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon;

-- 2. Storage: chỉ thành viên đã duyệt được tải ảnh -----------------------
update storage.buckets
set file_size_limit = 2 * 1024 * 1024,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
where id = 'avatars';

drop policy if exists "avatars: tự tải lên" on storage.objects;
create policy "avatars: tự tải lên" on storage.objects for insert
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text and public.is_active());

drop policy if exists "avatars: tự sửa" on storage.objects;
create policy "avatars: tự sửa" on storage.objects for update
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text and public.is_active())
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text and public.is_active());

-- 3. Đề xuất lịch ---------------------------------------------------------
drop policy if exists "proposals: sửa" on public.proposals;
create policy "proposals: sửa" on public.proposals for update
  using (public.is_mod()) with check (public.is_mod());

drop policy if exists "proposals: xoá" on public.proposals;
create policy "proposals: xoá" on public.proposals for delete
  using (public.is_mod() or (created_by = auth.uid() and status = 'open'));
