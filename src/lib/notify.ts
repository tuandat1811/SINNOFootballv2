import "server-only";
import { sendNotification, setVapidDetails } from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";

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
    const admin = createAdminClient();

    let userIds: string[];
    if (Array.isArray(target)) {
      userIds = target;
    } else {
      let q = admin.from("profiles").select("id").eq("status", "active");
      if (target === "mods") q = q.in("role", ["admin", "captain"]);
      if (target === "admins") q = q.eq("role", "admin");
      const { data } = await q;
      userIds = (data ?? []).map((r) => r.id as string);
    }
    userIds = [...new Set(userIds)].filter((id) => id && id !== opts.excludeUserId);
    if (userIds.length === 0) return;

    await admin.from("notifications").insert(
      userIds.map((user_id) => ({ user_id, title: payload.title, body: payload.body ?? null, url: payload.url ?? null })),
    );

    if (!setupVapid()) return;
    const { data: subs } = await admin
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .in("user_id", userIds);

    const message = JSON.stringify({ title: payload.title, body: payload.body ?? "", url: payload.url ?? "/" });
    const expired: string[] = [];
    await Promise.all(
      (subs ?? []).map(async (s) => {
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
    );
    if (expired.length) await admin.from("push_subscriptions").delete().in("id", expired);
  } catch (e) {
    console.error("notify failed", e);
  }
}
