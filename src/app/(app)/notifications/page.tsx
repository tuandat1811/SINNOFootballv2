import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Send } from "lucide-react";
import { Card, cn, Empty, Field, Input, Narrow, PageTitle, Select, Textarea } from "@/components/ui";
import { isMod, requireActive } from "@/lib/auth";
import { MemberChecklist } from "../fund/member-checklist";
import { formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { AppNotification } from "@/lib/types";
import { markAllRead, sendCustomNotification } from "./actions";
import { CUSTOM_LINKS } from "./links";

export const metadata: Metadata = { title: "Thông báo" };

export default async function NotificationsPage() {
  const me = await requireActive();
  const supabase = await createClient();
  const mod = isMod(me);
  const [{ data }, { data: peopleData }] = await Promise.all([
    supabase.from("notifications").select("*").eq("user_id", me.id).order("created_at", { ascending: false }).limit(50),
    mod
      ? supabase.from("profiles").select("id, full_name, is_core, is_dormant").eq("status", "active").order("full_name")
      : Promise.resolve({ data: [] }),
  ]);
  const people = (peopleData ?? []) as { id: string; full_name: string; is_core: boolean; is_dormant: boolean }[];
  const list = (data ?? []) as AppNotification[];
  const hasUnread = list.some((n) => !n.read_at);

  return (
    <Narrow>
      <PageTitle
        action={
          hasUnread && (
            <ActionForm action={markAllRead}>
              <SubmitButton size="sm" variant="ghost">Đánh dấu đã đọc</SubmitButton>
            </ActionForm>
          )
        }
      >
        Thông báo
      </PageTitle>

      {/* GỬI THÔNG BÁO (admin / đội trưởng) */}
      {mod && (
        <Card className="mb-4">
          <details>
            <summary className="flex cursor-pointer items-center gap-2 font-semibold">
              <Send className="size-4" /> Gửi thông báo cho thành viên
            </summary>
            <ActionForm action={sendCustomNotification} resetOnSuccess className="mt-3 space-y-3">
              <Field label="Tiêu đề">
                <Input name="title" required maxLength={80} placeholder="VD: Nhớ mang áo trắng tối nay" />
              </Field>
              <Field label="Nội dung" hint="Không bắt buộc.">
                <Textarea name="body" maxLength={500} placeholder="Chi tiết thêm…" />
              </Field>
              <Field label="Bấm vào thông báo thì mở">
                <Select name="link" defaultValue="">
                  {Object.entries(CUSTOM_LINKS).map(([v, label]) => (
                    <option key={v} value={v}>
                      {label}
                    </option>
                  ))}
                </Select>
              </Field>
              <MemberChecklist people={people} legend="Người nhận" hint="Chọn những người sẽ nhận thông báo (chuông trong app + điện thoại)." />
              <SubmitButton className="w-full">
                <Send className="size-4" /> Gửi thông báo
              </SubmitButton>
            </ActionForm>
          </details>
        </Card>
      )}
      {list.length === 0 ? (
        <Empty>Chưa có thông báo nào.</Empty>
      ) : (
        <Card className="divide-y divide-line p-0">
          {list.map((n) => (
            // <a> thường (không phải <Link>): đi qua route đánh dấu đã đọc rồi chuyển trang, không prefetch
            <a key={n.id} href={`/notifications/${n.id}/open`} className={cn("flex gap-3 px-4 py-3 hover:bg-canvas", !n.read_at && "bg-brand-yellow/10")}>
              <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-brand-red")} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{n.title}</p>
                {n.body && <p className="whitespace-pre-line text-sm text-muted">{n.body}</p>}
                <p className="mt-0.5 text-xs text-muted">{formatDateTime(n.created_at)}</p>
              </div>
            </a>
          ))}
        </Card>
      )}
    </Narrow>
  );
}
