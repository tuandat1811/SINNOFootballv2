import "server-only";
import { sendNotification, setVapidDetails } from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * "all-active": mọi thành viên đang hoạt động, TRỪ người "ngừng hoạt động" (thông báo chung).
 * "mods" / "admins": việc của admin/đội trưởng – gửi cả khi họ đang ngừng hoạt động.
 * string[]: đúng những người được chỉ định (nơi gọi tự lọc nếu cần).
 */
type Target = "all-active" | "mods" | "admins" | string[];

interface Payload {
  title: string;
  body?: string;
  url?: string;
}

let vapidReady = false;
function setupVapid() {
  if (vapidReady) return true;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  setVapidDetails(process.env.VAPID_SUBJECT || "mailto:admin@example.com", pub, priv);
  vapidReady = true;
  return true;
}

/**
 * Gửi thông báo: lưu vào bảng notifications (chuông trong web) + push đến điện thoại.
 * Không bao giờ throw – lỗi thông báo không được làm hỏng thao tác chính.
 */
export async function notify(target: Target, payload: Payload, opts: { excludeUserId?: string } = {}) {
  try {
    if (!process.env.SUPABASE_SECRET_KEY) return;
    let userIds: string[];
    if (Array.isArray(target)) {
      userIds = target;
    } else {
      let q = createAdminClient().from("profiles").select("id").eq("status", "active");
      if (target === "all-active") q = q.eq("is_dormant", false);
      if (target === "mods") q = q.in("role", ["admin", "captain"]);
      if (target === "admins") q = q.eq("role", "admin");
      const { data } = await q;
      userIds = (data ?? []).map((r) => r.id as string);
    }
    await deliver(
      [...new Set(userIds)].filter((id) => id && id !== opts.excludeUserId).map((userId) => ({ userId, payload })),
    );
  } catch (e) {
    console.error("notify failed", e);
  }
}

/**
 * Gửi mỗi người một thông báo riêng (vd. link thẳng tới trang thanh toán khoản của chính họ).
 * Không bao giờ throw.
 */
export async function notifyEach(entries: { userId: string; payload: Payload }[]) {
  try {
    if (!process.env.SUPABASE_SECRET_KEY) return;
    await deliver(entries.filter((e) => e.userId));
  } catch (e) {
    console.error("notify failed", e);
  }
}

async function deliver(entries: { userId: string; payload: Payload }[]) {
  if (entries.length === 0) return;
  const admin = createAdminClient();
  const { data: inserted } = await admin
    .from("notifications")
    .insert(
      entries.map(({ userId, payload }) => ({
        user_id: userId,
        title: payload.title,
        body: payload.body ?? null,
        url: payload.url ?? null,
      })),
    )
    .select("id");

  if (!setupVapid()) return;
  const { data: subs } = await admin
    .from("push_subscriptions")
    .select("id, user_id, endpoint, p256dh, auth")
    .in("user_id", [...new Set(entries.map((e) => e.userId))]);

  const messages = new Map<string, string[]>();
  for (const [i, { userId, payload }] of entries.entries()) {
    // Bấm thông báo đẩy → đi qua route đánh dấu đã đọc (cùng thứ tự với lúc insert)
    const id = inserted?.[i]?.id as string | undefined;
    const url = id ? `/notifications/${id}/open` : payload.url ?? "/";
    const msg = JSON.stringify({ title: payload.title, body: payload.body ?? "", url });
    messages.set(userId, [...(messages.get(userId) ?? []), msg]);
  }
  const expired: string[] = [];
  await Promise.all(
    (subs ?? []).flatMap((s) =>
      (messages.get(s.user_id) ?? []).map(async (message) => {
        try {
          await sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            message,
            { TTL: 60 * 60 * 24 },
          );
        } catch (err: unknown) {
          const code = (err as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) expired.push(s.id);
        }
      }),
    ),
  );
  if (expired.length) await admin.from("push_subscriptions").delete().in("id", [...new Set(expired)]);
}
