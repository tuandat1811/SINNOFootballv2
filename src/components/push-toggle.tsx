"use client";
import { useEffect, useState } from "react";
import { BellOff, BellRing, Smartphone } from "lucide-react";
import { Alert, Button } from "@/components/ui";
import { removePushSubscription, savePushSubscription } from "@/app/(app)/profile/actions";

type State = "loading" | "unsupported" | "ios-needs-install" | "denied" | "off" | "on";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

function isIOS() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}
function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

export function PushToggle({ compact = false }: { compact?: boolean }) {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        setState(isIOS() && !isStandalone() ? "ios-needs-install" : "unsupported");
        return;
      }
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        // Gắn lại đăng ký của máy này với tài khoản đang đăng nhập (phòng khi đổi tài khoản trên cùng máy)
        const res = await savePushSubscription(sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } });
        if (res?.error) return setState("off");
      }
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, []);

  async function enable() {
    setBusy(true);
    setError(null);
    try {
      const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!key) throw new Error("Server chưa cấu hình VAPID key");
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setState(perm === "denied" ? "denied" : "off");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(key),
      });
      const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      const res = await savePushSubscription(json);
      if (res?.error) throw new Error(res.error);
      setState("on");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không bật được thông báo");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await removePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
    } finally {
      setBusy(false);
    }
  }

  if (state === "loading") return null;
  if (compact && (state === "on" || state === "unsupported" || state === "denied")) return null;

  return (
    <div className="space-y-2">
      {state === "ios-needs-install" && (
        <Alert tone="yellow">
          <span className="flex items-start gap-2">
            <Smartphone className="mt-0.5 size-4 shrink-0" />
            <span>
              Trên iPhone, để nhận thông báo: bấm nút <b>Chia sẻ</b> trong Safari → <b>Thêm vào MH chính</b>, rồi mở
              SINNOFootball từ màn hình chính và bật thông báo.
            </span>
          </span>
        </Alert>
      )}
      {state === "unsupported" && <Alert tone="yellow">Trình duyệt này không hỗ trợ thông báo đẩy.</Alert>}
      {state === "denied" && (
        <Alert tone="yellow">Bạn đã chặn thông báo. Hãy cho phép lại trong cài đặt trình duyệt của điện thoại.</Alert>
      )}
      {state === "off" && (
        <div className={compact ? "flex items-center justify-between gap-3 rounded-2xl bg-brand-navy p-3 text-white" : ""}>
          {compact && <p className="text-sm">Bật thông báo để không lỡ lịch đá và nhắc đóng quỹ.</p>}
          <Button onClick={enable} disabled={busy} variant={compact ? "primary" : "navy"} size={compact ? "sm" : "md"} className={compact ? "shrink-0" : "w-full"}>
            <BellRing className="size-4" /> Bật thông báo
          </Button>
        </div>
      )}
      {state === "on" && (
        <Button onClick={disable} disabled={busy} variant="secondary" className="w-full">
          <BellOff className="size-4" /> Tắt thông báo trên máy này
        </Button>
      )}
      {error && <Alert>{error}</Alert>}
    </div>
  );
}
