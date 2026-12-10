import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Avatar, Badge, Card, Columns, Empty, Field, Input, Main, PageTitle, SectionTitle, Side, StarInput, Stars } from "@/components/ui";
import { isAdmin, requireActive } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { getSkills } from "@/lib/skills";
import { DEFAULT_SKILL, PROFILE_COLUMNS, ROLE_LABEL, type Profile, type Settings } from "@/lib/types";
import { notFound } from "next/navigation";
import { reviewMember, updateSettings } from "./actions";
import { PaymentQrFields } from "./payment-qr-fields";

export const metadata: Metadata = { title: "Quản trị" };

const STATUS_LABEL = { pending: "Chờ duyệt", active: "Hoạt động", rejected: "Từ chối", inactive: "Tạm khoá" } as const;

export default async function AdminPage() {
  const me = await requireActive();
  if (!isAdmin(me)) notFound();
  const supabase = await createClient();
  const [{ data: profiles }, { data: settings }, skills] = await Promise.all([
    supabase.from("profiles").select(PROFILE_COLUMNS).order("created_at", { ascending: false }),
    supabase.from("settings").select("*").eq("id", 1).single(),
    getSkills(),
  ]);
  const all = (profiles ?? []) as Profile[];
  const pending = all.filter((p) => p.status === "pending");
  const others = all.filter((p) => p.status !== "pending").sort((a, b) => a.full_name.localeCompare(b.full_name, "vi"));
  const s = settings as Settings;

  return (
    <>
      <PageTitle>Quản trị</PageTitle>

      <Columns>
      <Main>
      <SectionTitle action={pending.length > 0 && <Badge tone="red">{pending.length}</Badge>}>Chờ duyệt</SectionTitle>
      {pending.length === 0 ? (
        <Empty>Không có ai đang chờ duyệt.</Empty>
      ) : (
        <div className="space-y-3">
          {pending.map((p) => (
            <Card key={p.id}>
              <div className="flex items-center gap-3">
                <Avatar name={p.full_name} url={p.avatar_url} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{p.full_name}</p>
                  <p className="text-xs text-muted">
                    {p.phone ?? "Chưa có SĐT"} · đăng ký {formatDate(p.created_at)}
                  </p>
                </div>
              </div>
              <ActionForm action={reviewMember} className="mt-3 flex flex-wrap items-end gap-2">
                <input type="hidden" name="id" value={p.id} />
                <StarInput name="skill" defaultValue={DEFAULT_SKILL} />
                <label className="flex h-11 items-center gap-2 text-sm">
                  <input type="checkbox" name="is_core" defaultChecked className="size-4 accent-brand-red" /> Thành viên chính thức (mặc định đóng quỹ)
                </label>
                <div className="ml-auto flex gap-2">
                  <SubmitButton name="decision" value="reject" variant="danger" size="sm">Từ chối</SubmitButton>
                  <SubmitButton name="decision" value="approve" size="sm">Duyệt</SubmitButton>
                </div>
              </ActionForm>
            </Card>
          ))}
        </div>
      )}

      <SectionTitle>Thành viên · {others.length}</SectionTitle>
      <Card className="divide-y divide-line p-0">
        {others.map((p) => (
          <Link key={p.id} href={`/members/${p.id}#quan-ly`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-canvas">
            <Avatar name={p.full_name} url={p.avatar_url} size={34} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{p.full_name}</p>
              <div className="flex gap-1">
                {p.role !== "member" && <Badge tone="red">{ROLE_LABEL[p.role]}</Badge>}
                {p.status !== "active" && <Badge>{STATUS_LABEL[p.status]}</Badge>}
                {!p.is_core && <Badge>Không đóng quỹ</Badge>}
                {p.is_dormant && <Badge>Ngừng hoạt động</Badge>}
              </div>
            </div>
            {skills.has(p.id) && <Stars value={skills.get(p.id)!} />}
            <ChevronRight className="size-4 text-muted" />
          </Link>
        ))}
      </Card>

      </Main>

      <Side>
      <SectionTitle>Cài đặt quỹ &amp; chuyển khoản</SectionTitle>
      <Card>
        <ActionForm action={updateSettings} className="space-y-3">
          <Field label="Mức đóng quỹ gợi ý (đ)" hint="Điền sẵn vào số tiền khi tạo khoản thu ở trang Quỹ (sửa được). Tiền buổi đá chốt riêng cho từng buổi sau khi đá xong.">
            <Input name="monthly_fee" type="number" min={0} step={1000} defaultValue={s.monthly_fee} />
          </Field>
          <PaymentQrFields userId={me.id} initial={s} />
          <SubmitButton className="w-full">Lưu cài đặt</SubmitButton>
        </ActionForm>
      </Card>
      </Side>
      </Columns>
    </>
  );
}
