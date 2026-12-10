-- =====================================================================
-- 0017 – Khung giờ phải thuộc một đợt vote đang mở
-- Chạy trong Supabase → SQL Editor sau 0016 (bản code hiện tại đã không tạo đề xuất lẻ nữa). Chạy lại cũng an toàn.
-- Trước đây ai cũng gọi thẳng API tạo được đề xuất lẻ (round_id null), lách qua giao diện.
-- Đề xuất lẻ cũ vẫn giữ để vote nốt.
-- =====================================================================
drop policy if exists "proposals: thêm" on public.proposals;
create policy "proposals: thêm" on public.proposals for insert
  with check (
    public.is_active() and created_by = auth.uid()
    and round_id is not null
    and exists (select 1 from vote_rounds r where r.id = round_id and r.deadline > now())
  );
