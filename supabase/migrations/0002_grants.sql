-- =====================================================================
-- Cấp quyền cho Data API (project Supabase mới không tự cấp nữa).
-- Dữ liệu vẫn được bảo vệ bởi Row Level Security trong 0001_init.sql.
-- =====================================================================

grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;

-- Áp dụng cho bảng/hàm tạo sau này
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema public
  grant usage, select on sequences to authenticated, service_role;
alter default privileges in schema public
  grant execute on functions to authenticated, service_role;
