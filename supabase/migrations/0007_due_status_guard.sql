-- =====================================================================
-- 0007 – Chặn 2 người thu cùng cập nhật một khoản thu
-- Chạy trong Supabase → SQL Editor sau 0001–0006, TRƯỚC KHI deploy bản code đi kèm
-- (bản code mới gọi hàm với tham số p_from, chưa chạy file này thì nút xác nhận sẽ lỗi).
-- Bản code cũ vẫn chạy bình thường sau khi chạy file này (tham số mới có mặc định).
--
-- Trước đây set_due_paid() cập nhật bất kể trạng thái hiện tại. Admin bấm "Xác nhận" đúng lúc
-- đội trưởng bấm "Chưa nhận được tiền" thì người bấm sau ghi đè người bấm trước: khoản đã thu
-- có thể bị trả về "chưa đóng", hoặc bị xác nhận 2 lần (thành viên nhận 2 thông báo).
-- Giờ:
--   - p_from (tuỳ chọn): chỉ cập nhật khi khoản đang ở đúng trạng thái này
--     ('unpaid' | 'pending' | 'paid').
--   - Khoản đã ở sẵn trạng thái đích thì không cập nhật lại.
--   - Không cập nhật được → báo lỗi để người bấm tải lại trang.
-- =====================================================================

drop function if exists public.set_due_paid(uuid, boolean);

create function public.set_due_paid(p_due_id uuid, p_paid boolean, p_from text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare
  target text := case when p_paid then 'paid' else 'unpaid' end;
begin
  if not public.is_mod() then raise exception 'Chỉ admin hoặc đội trưởng'; end if;
  if p_from is not null and p_from not in ('unpaid', 'pending', 'paid') then
    raise exception 'Trạng thái không hợp lệ';
  end if;

  if p_paid then
    update dues set status = 'paid', paid_at = now(), confirmed_by = auth.uid()
    where id = p_due_id and status <> target and status = coalesce(p_from, status);
  else
    update dues set status = 'unpaid', paid_at = null, confirmed_by = null, reported_at = null
    where id = p_due_id and status <> target and status = coalesce(p_from, status);
  end if;

  if not found then
    if not exists (select 1 from dues where id = p_due_id) then
      raise exception 'Không tìm thấy khoản thu';
    end if;
    raise exception 'Khoản thu này vừa được người khác cập nhật. Tải lại trang để xem trạng thái mới.';
  end if;
end;
$$;

revoke execute on function public.set_due_paid(uuid, boolean, text) from public, anon;
grant execute on function public.set_due_paid(uuid, boolean, text) to authenticated, service_role;
