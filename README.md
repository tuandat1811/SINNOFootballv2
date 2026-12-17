# SINNOFootball

Web quản lý đội bóng CLB **SINNO – SoICT Innovation Club**. Giao diện responsive (điện thoại, tablet, máy tính), có chế độ sáng/tối, và cài được lên màn hình chính như một app (PWA).

**Tính năng**

| Mục | Nội dung |
|---|---|
| Đăng nhập / đăng ký | Email + mật khẩu, quên mật khẩu. Người mới phải chờ **admin duyệt**. Tài khoản đăng ký đầu tiên tự động là **Admin**. |
| Phân quyền | **Admin** có toàn quyền. **Đội trưởng** do admin chỉ định, được chốt lịch, thêm khách, chia đội, tạo khoản thu và xác nhận đã thu. **Thành viên** dùng các tính năng cơ bản. |
| Profile | Ảnh đại diện, biệt danh, SĐT, vị trí (GK/DF/MF/FW), số áo. Điểm trình độ 1–10 do admin chấm và chỉ admin/đội trưởng thấy. |
| Lịch đá | Admin/đội trưởng mở **đợt vote có hạn chót**; hết hạn thì khoá vote. Ai cũng đề xuất được khung giờ, mọi người vote. Admin/đội trưởng chốt một khung để tạo buổi đá, người đã vote khung đó mặc định là "tham gia". Thành viên xác nhận Tham gia / Vắng. |
| Khách vãng lai (đá lẻ) | Admin/đội trưởng thêm tên khách vào buổi đá. Phí khách **không cố định**: chốt riêng cho từng buổi sau khi đá xong (có gợi ý = chi phí buổi ÷ số người). Phí tính cho người mời, hoặc khách tự trả. |
| Chia đội | Sân 7, 2 đội (Đỏ / Vàng). Hệ thống tự chia cân bằng theo điểm trình độ và chia đều thủ môn, sau đó chạm để đổi người, rồi chốt và gửi thông báo. |
| Quỹ | Quỹ **không thu theo tháng**: admin/đội trưởng **tạo khoản thu** khi cần (nội dung, số tiền – điền sẵn mức quỹ, hạn đóng không bắt buộc, chọn người phải đóng – mặc định là thành viên chính thức). Tiền buổi đá chốt sau mỗi trận (phí khách gộp vào người mời), có ghi khoản chi. Admin chỉ cần **dán ảnh mã QR ngân hàng** vào trang cài đặt, web tự đọc ra ngân hàng và số tài khoản. Thanh toán bằng **mã VietQR** điền sẵn số tiền và nội dung, sau đó thành viên bấm "Đã chuyển" và admin/đội trưởng xác nhận. Ai cũng xem được số dư và lịch sử thu chi. |
| Thông báo | Chuông thông báo trong web và **push notification** đến điện thoại. Cron chạy mỗi ngày lúc 8h: **nhắc người chưa vote 2 ngày và 1 ngày trước hạn chót**, **nhắc người chưa đóng quỹ 1 ngày trước hạn và khi quá hạn**, nhắc người chưa xác nhận trước buổi đá. |

**Công nghệ:** Next.js 16 (App Router, Server Actions), Supabase (Postgres, Auth, Storage, RLS), Tailwind CSS 4, Web Push, triển khai trên Vercel.

---

## Cài đặt

### 1. Tạo project Supabase (miễn phí)

1. Vào https://supabase.com, đăng nhập rồi bấm **New project**. Region nên chọn **Southeast Asia (Singapore)**.
2. Mở **SQL Editor → New query**, dán toàn bộ nội dung file [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql) rồi bấm **Run**. Sau đó làm tương tự, lần lượt với [`0002_grants.sql`](supabase/migrations/0002_grants.sql) (cấp quyền cho API), [`0003_guest_fee_after_match_and_qr.sql`](supabase/migrations/0003_guest_fee_after_match_and_qr.sql), [`0004_vote_rounds.sql`](supabase/migrations/0004_vote_rounds.sql), [`0005_fund_collections.sql`](supabase/migrations/0005_fund_collections.sql), [`0006_hide_skill.sql`](supabase/migrations/0006_hide_skill.sql) (ẩn điểm trình độ khỏi thành viên thường), [`0007_due_status_guard.sql`](supabase/migrations/0007_due_status_guard.sql) (chặn 2 người thu cùng xác nhận / trả về một khoản), [`0008_security_hardening.sql`](supabase/migrations/0008_security_hardening.sql) (người chưa đăng nhập không gọi được hàm nào, chỉ thành viên đã duyệt mới tải được ảnh, chỉ admin/đội trưởng sửa được đề xuất lịch), [`0009_vote_round_skips.sql`](supabase/migrations/0009_vote_round_skips.sql) (lựa chọn "Không đá được" trong đợt vote – chạy **trước** khi deploy bản code đi kèm), [`0010_skill_five_stars.sql`](supabase/migrations/0010_skill_five_stars.sql) (điểm trình độ đổi sang 1–5 sao – chạy **ngay trước** khi deploy bản code đi kèm), [`0011_secondary_positions.sql`](supabase/migrations/0011_secondary_positions.sql) (vị trí phụ do admin đặt – chạy **trước** khi deploy bản code đi kèm), [`0012_hide_secondary_positions.sql`](supabase/migrations/0012_hide_secondary_positions.sql) (ẩn vị trí phụ, chỉ admin/đội trưởng thấy để chia đội – chạy **sau** khi bản code đi kèm đã deploy xong), [`0013_match_fees.sql`](supabase/migrations/0013_match_fees.sql) (chốt tiền buổi đá cho người đi đá + nhắc admin/đội trưởng sáng hôm sau – chạy **trước** khi deploy bản code đi kèm), [`0014_dormant_members.sql`](supabase/migrations/0014_dormant_members.sql) (trạng thái "Ngừng hoạt động": vẫn dùng app, không nhận nhắc nhở – chạy **trước** khi deploy bản code đi kèm), [`0015_merged_match_fees.sql`](supabase/migrations/0015_merged_match_fees.sql) (chốt tiền buổi đá gộp: quỹ trả, phí người đá, phí khách gộp vào người mời – chạy **trước** khi deploy bản code đi kèm), [`0016_merge_duplicates.sql`](supabase/migrations/0016_merge_duplicates.sql) (gộp "Báo đóng quỹ" và "Thêm khoản thu khác" thành "Tạo khoản thu", chốt tiền buổi đá không trừ quỹ 2 lần, dọn hàm cũ – chạy **trước** khi deploy bản code đi kèm), [`0017_proposals_need_round.sql`](supabase/migrations/0017_proposals_need_round.sql) (khung giờ bắt buộc thuộc một đợt vote đang mở), [`0018_drop_absent_from_teams.sql`](supabase/migrations/0018_drop_absent_from_teams.sql) (báo vắng thì tự bỏ khỏi đội hình – chạy **trước** khi deploy bản code đi kèm), [`0019_absence_reason.sql`](supabase/migrations/0019_absence_reason.sql) (lý do báo vắng khi đội hình đã chốt – chạy **trước** khi deploy bản code đi kèm), [`0020_fix_settle_safeupdate.sql`](supabase/migrations/0020_fix_settle_safeupdate.sql) (sửa lỗi "UPDATE requires a WHERE clause" khi chốt tiền buổi đá) và [`0021_cancel_vote_round.sql`](supabase/migrations/0021_cancel_vote_round.sql) (huỷ lịch đá của đợt vote kèm lý do – chạy **trước** khi deploy bản code đi kèm).
   > **Đang chạy bản cũ?** Chạy `0006_hide_skill.sql` ngay trước khi deploy bản code mới: bản code cũ đọc `profiles` bằng `select *` sẽ lỗi sau khi chạy file này.
   > Tương tự, chạy `0007_due_status_guard.sql` **trước** khi deploy bản code đi kèm, nếu không các nút xác nhận khoản thu sẽ báo lỗi. Bản code cũ vẫn chạy bình thường sau khi chạy file này.
3. Vào **Authentication → Sign In / Providers → Email**:
   - Nên **tắt "Confirm email"**, vì admin đã phải duyệt từng người. Gói miễn phí của Supabase chỉ gửi được vài email mỗi giờ.
   - Nếu vẫn bật, hãy cấu hình SMTP riêng ở *Authentication → Emails → SMTP Settings*.
4. Vào **Authentication → URL Configuration**:
   - **Site URL**: `http://localhost:3000` khi chạy thử, hoặc domain Vercel khi đã deploy.
   - **Redirect URLs**: thêm `http://localhost:3000/**` và `https://<domain-vercel>/**`.
5. Vào **Project Settings → API Keys** và lấy 3 giá trị: Project URL, *Publishable key* và *Secret key*.

### 2. Chạy trên máy

Mở file `.env.local` (đã có sẵn VAPID key và CRON_SECRET) rồi điền 3 giá trị Supabase vừa lấy:

```
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SECRET_KEY=sb_secret_...
```

```powershell
npm install
```

```powershell
npm run dev
```

Mở http://localhost:3000 và **đăng ký tài khoản đầu tiên**: tài khoản này sẽ là Admin.

### 3. Cài đặt ban đầu trong web (Admin)

Bấm biểu tượng 🛡️ trên header để vào trang **Quản trị**, rồi:

- Nhập **mức đóng quỹ gợi ý** (điền sẵn khi tạo khoản thu).
- **Dán ảnh mã QR ngân hàng** (Ctrl+V, kéo thả hoặc Chọn ảnh): ngân hàng và số tài khoản được tự điền. Nhập thêm **tên chủ tài khoản** rồi Lưu.
- Duyệt thành viên mới, chấm điểm trình độ, chỉ định đội trưởng.

### 4. Deploy lên Vercel

1. Đẩy code lên GitHub, rồi trên Vercel chọn **Add New → Project** và import repo.
2. Ở **Environment Variables**, thêm toàn bộ biến trong `.env.local`. Riêng `NEXT_PUBLIC_SITE_URL` đổi thành domain Vercel, ví dụ `https://sinnofootball.vercel.app`.
3. Bấm Deploy. Cron hằng ngày đã khai báo sẵn trong `vercel.json` (8h sáng giờ VN) và Vercel tự gửi `CRON_SECRET`.
4. Cập nhật **Site URL** và **Redirect URLs** trong Supabase sang domain Vercel.

> **Thông báo trên iPhone:** iOS chỉ cho nhận push khi web đã được thêm vào màn hình chính (Safari → Chia sẻ → *Thêm vào MH chính*, iOS 16.4 trở lên). Trong web đã có hướng dẫn cho người dùng iPhone. Android/Chrome nhận được ngay.

---

## Cấu trúc

```
supabase/migrations/0001_init.sql   Schema, RLS, hàm nghiệp vụ
src/proxy.ts                        Làm mới session, chặn trang khi chưa đăng nhập
src/lib/                            Supabase client, auth, notify (push), chia đội, định dạng
src/app/(auth)/                     Đăng nhập, đăng ký, quên mật khẩu, chờ duyệt
src/app/(app)/                      Trang chủ, lịch đá, buổi đá, chia đội, quỹ, thành viên, hồ sơ, quản trị
src/app/api/cron/daily/             Cron hằng ngày
public/sw.js                        Service worker nhận push
```
