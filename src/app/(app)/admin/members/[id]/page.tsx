import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Avatar, Card, Field, Narrow, PageTitle, Select, StarInput } from "@/components/ui";
import { isAdmin, requireActive } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getSkills } from "@/lib/skills";
import { DEFAULT_SKILL, PROFILE_COLUMNS, type Profile } from "@/lib/types";
import { updateMember } from "../../actions";

export default async function AdminMemberPage({ params }: PageProps<"/admin/members/[id]">) {
  const { id } = await params;
  const me = await requireActive();
  if (!isAdmin(me)) notFound();
  const supabase = await createClient();
  const [{ data }, skills] = await Promise.all([
    supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", id).maybeSingle(),
    getSkills(),
  ]);
  if (!data) notFound();
  const m = data as Profile;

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
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="is_core" defaultChecked={m.is_core} className="size-4 accent-brand-red" />
            Thành viên chính thức (mặc định được chọn khi báo đóng quỹ)
          </label>
          <SubmitButton className="w-full">Lưu</SubmitButton>
        </ActionForm>
      </Card>
    </Narrow>
  );
}
