import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Card, cn, Empty, Narrow, PageTitle } from "@/components/ui";
import { requireActive } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { AppNotification } from "@/lib/types";
import { markAllRead } from "./actions";

export const metadata: Metadata = { title: "Thông báo" };

export default async function NotificationsPage() {
  const me = await requireActive();
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("*")
    .eq("user_id", me.id)
    .order("created_at", { ascending: false })
    .limit(50);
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
                {n.body && <p className="text-sm text-muted">{n.body}</p>}
                <p className="mt-0.5 text-xs text-muted">{formatDateTime(n.created_at)}</p>
              </div>
            </a>
          ))}
        </Card>
      )}
    </Narrow>
  );
}
