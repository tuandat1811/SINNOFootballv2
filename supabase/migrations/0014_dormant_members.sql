-- =====================================================================
-- 0014 – Trạng thái "Ngừng hoạt động" (vẫn dùng app, không nhận nhắc nhở / thông báo chung)
-- Chạy trong Supabase → SQL Editor sau 0001–0013, TRƯỚC KHI deploy bản code đi kèm
-- (bản code mới đọc cột is_dormant; bản code cũ vẫn chạy bình thường sau khi chạy file này).
-- Chạy lại cũng an toàn.
--
-- Khác "Tạm khoá" (status = 'inactive' – không vào được app): người ngừng hoạt động vẫn có status = 'active',
-- nên mọi quyền trong app giữ nguyên. Admin hoặc chính người đó bật/tắt được.
-- =====================================================================

alter table public.profiles add column if not exists is_dormant boolean not null default false;

-- 0006 cấp quyền đọc profiles theo từng cột → cấp thêm cột mới (để hiện badge trên danh sách thành viên)
grant select (is_dormant) on public.profiles to authenticated;
