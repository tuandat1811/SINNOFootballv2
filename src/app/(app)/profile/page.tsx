import type { Metadata } from "next";
import { LogOut } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { PushToggle } from "@/components/push-toggle";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { SubmitButton } from "@/components/submit-button";
import { Badge, Button, Card, Columns, Field, Input, Main, PageTitle, SectionTitle, Select, Side, Stars } from "@/components/ui";
import { requireActive } from "@/lib/auth";
import { getSkills } from "@/lib/skills";
import { POSITIONS, ROLE_LABEL } from "@/lib/types";
import { logout } from "@/app/(auth)/actions";
import { updateProfile } from "./actions";
import { AvatarUpload } from "./avatar-upload";

export const metadata: Metadata = { title: "Hồ sơ của tôi" };

export default async function ProfilePage() {
  const me = await requireActive();
  const mySkill = (await getSkills()).get(me.id);
  return (
    <>
      <PageTitle>Hồ sơ của tôi</PageTitle>
      <Columns>
      <Main>
      <Card className="flex flex-col items-center gap-2 pb-5">
        <AvatarUpload userId={me.id} name={me.full_name} url={me.avatar_url} />
        <p className="font-display text-xl font-bold">{me.full_name}</p>
        <div className="flex flex-wrap justify-center gap-1.5">
          <Badge tone={me.role === "member" ? "gray" : "red"}>{ROLE_LABEL[me.role]}</Badge>
          <Badge tone={me.is_core ? "navy" : "gray"}>{me.is_core ? "Thành viên chính thức" : "Thành viên vãng lai"}</Badge>
          {mySkill != null && <Stars value={mySkill} />}
        </div>
      </Card>

      <SectionTitle>Thông tin</SectionTitle>
      <Card>
        <ActionForm action={updateProfile} className="space-y-3">
          <Field label="Họ và tên">
            <Input name="full_name" defaultValue={me.full_name} required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Biệt danh">
              <Input name="nickname" defaultValue={me.nickname ?? ""} />
            </Field>
            <Field label="Số áo">
              <Input name="shirt_number" type="number" min={0} max={99} defaultValue={me.shirt_number ?? ""} />
            </Field>
          </div>
          <Field label="Số điện thoại">
            <Input name="phone" type="tel" defaultValue={me.phone ?? ""} />
          </Field>
          <Field
            label="Vị trí sở trường"
            hint={
              me.secondary_positions?.length
                ? `Vị trí phụ (admin đặt): ${me.secondary_positions.filter((p) => p !== me.position).join(", ") || "—"}`
                : undefined
            }
          >
            <Select name="position" defaultValue={me.position ?? ""}>
              <option value="">— Chưa chọn —</option>
              {POSITIONS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.value} – {p.label}
                </option>
              ))}
            </Select>
          </Field>
          <SubmitButton className="w-full">Lưu thay đổi</SubmitButton>
        </ActionForm>
        <p className="mt-3 text-xs text-muted">Điểm trình độ do admin đánh giá, dùng để chia đội cân bằng.</p>
      </Card>

      </Main>

      <Side>
      <SectionTitle>Giao diện</SectionTitle>
      <Card>
        <ThemeSwitcher />
      </Card>

      <SectionTitle>Thông báo đẩy</SectionTitle>
      <Card>
        <PushToggle />
      </Card>

      <form action={logout} className="mt-6">
        <Button variant="danger" className="w-full">
          <LogOut className="size-4" /> Đăng xuất
        </Button>
      </form>
      </Side>
      </Columns>
    </>
  );
}
