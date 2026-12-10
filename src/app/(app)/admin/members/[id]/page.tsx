import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Avatar, Card, cn, Field, Narrow, PageTitle, Select, StarInput } from "@/components/ui";
import { isAdmin, requireActive } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getSecondaryPositions, getSkills } from "@/lib/skills";
import { DEFAULT_SKILL, POSITIONS, PROFILE_COLUMNS, type Profile } from "@/lib/types";
import { updateMember } from "../../actions";

export default async function AdminMemberPage({ params }: PageProps<"/admin/members/[id]">) {
  const { id } = await params;
  const me = await requireActive();
  if (!isAdmin(me)) notFound();
  const supabase = await createClient();
  const [{ data }, skills, secondaryMap] = await Promise.all([
    supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", id).maybeSingle(),
    getSkills(),
    getSecondaryPositions(),
  ]);
  if (!data) notFound();
  const m = data as Profile;
  const secondary = secondaryMap.get(m.id) ?? [];

  return (
    <Narrow>
      <Link href="/admin" className="mb-3 inline-block text-sm text-muted">← Quản trị</Link>
      <PageTitle>Quản lý thành viên</PageTitle>
      <Card>
        <div className="mb-4 flex items-center gap-3">
          <Avatar name={m.full_name} url={m.avatar_url} size={48} />
          <div>
            <p className="font-semibold">{m.full_name}</p>
            <p className="text-sm text-muted">{m.phone}</p>
          </div>
        </div>
        <ActionForm action={updateMember} className="space-y-3">
          <input type="hidden" name="id" value={m.id} />
          <Field label="Vai trò" hint="Đội trưởng được chốt lịch, thêm khách, chia đội, báo đóng quỹ và xác nhận đã thu.">
            <Select name="role" defaultValue={m.role}>
              <option value="member">Thành viên</option>
              <option value="captain">Đội trưởng</option>
              <option value="admin">Admin</option>
            </Select>
          </Field>
          <Field label="Trạng thái">
            <Select name="status" defaultValue={m.status}>
              <option value="active">Hoạt động</option>
              <option value="inactive">Tạm khoá</option>
              <option value="pending">Chờ duyệt</option>
              <option value="rejected">Từ chối</option>
            </Select>
          </Field>
          <StarInput
            name="skill"
            defaultValue={skills.get(m.id) ?? DEFAULT_SKILL}
            hint="Dùng để chia đội cân bằng. Chỉ admin và đội trưởng xem được."
          />
          {/* key: sau khi lưu, React tự reset form – remount để ô tích theo giá trị mới */}
          <fieldset key={secondary.join()}>
            <legend className="mb-1.5 text-sm font-medium">Vị trí phụ</legend>
            <div className="flex flex-wrap gap-2">
              {POSITIONS.map((p) => {
                const primary = p.value === m.position;
                return (
                  <label
                    key={p.value}
                    className={cn(
                      "inline-flex h-9 cursor-pointer select-none items-center gap-1.5 rounded-full px-3 text-sm ring-1 ring-line",
                      "has-[:checked]:bg-accent/10 has-[:checked]:font-semibold has-[:checked]:text-accent has-[:checked]:ring-accent/50",
                      "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent",
                      primary && "cursor-not-allowed opacity-50",
                    )}
                  >
                    <input
                      type="checkbox"
                      name="secondary_positions"
                      value={p.value}
                      defaultChecked={!primary && secondary.includes(p.value)}
                      disabled={primary}
                      className="sr-only"
                    />
                    <span className="font-display text-xs font-bold">{p.value}</span> {p.label}
                    {primary && <span className="text-xs">(chính)</span>}
                  </label>
                );
              })}
            </div>
            <p className="mt-1 text-xs text-muted">
              {m.position ? "Vị trí chính do thành viên tự chọn trong hồ sơ." : "Thành viên này chưa chọn vị trí chính."} Vị trí phụ chỉ dùng khi chia đội, thành viên không nhìn thấy. Không chọn thì chia đội theo vị trí chính.
            </p>
          </fieldset>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="is_core" defaultChecked={m.is_core} className="size-4 accent-brand-red" />
            Thành viên chính thức (mặc định được chọn khi báo đóng quỹ)
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="is_dormant" defaultChecked={m.is_dormant} className="mt-0.5 size-4 shrink-0 accent-brand-red" />
            <span>
              Ngừng hoạt động
              <span className="block text-xs text-muted">Vẫn dùng app bình thường nhưng không nhận nhắc nhở và thông báo chung. Khác &quot;Tạm khoá&quot; (không vào được app).</span>
            </span>
          </label>
          <SubmitButton className="w-full">Lưu</SubmitButton>
        </ActionForm>
      </Card>
    </Narrow>
  );
}
