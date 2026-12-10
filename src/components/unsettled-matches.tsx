import Link from "next/link";
import { ChevronRight, Coins } from "lucide-react";
import { Badge, Card, SectionTitle } from "@/components/ui";
import { formatTime, formatWeekdayDate, isPast } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

/**
 * Buổi đá đã xong (trong 30 ngày) mà chưa chốt tiền cho người đi đá – cho admin/đội trưởng.
 * Lối vào thứ hai ngoài thông báo sáng hôm sau. Không có buổi nào (hoặc chưa chạy migration 0013) → không hiện.
 */
async function getUnsettledMatches() {
  const supabase = await createClient();
  const now = Date.now();
  const { data, error } = await supabase
    .from("matches")
    .select("id, starts_at, duration_minutes, location")
    .eq("status", "scheduled")
    .is("member_fee", null)
    .lt("starts_at", new Date(now).toISOString())
    .gte("starts_at", new Date(now - 30 * 86400_000).toISOString())
    .order("starts_at", { ascending: false });
  if (error) return [];
  return (data ?? []).filter((m) => isPast(m.starts_at, m.duration_minutes));
}

export async function UnsettledMatches() {
  const list = await getUnsettledMatches();
  if (list.length === 0) return null;

  return (
    <>
      <SectionTitle action={<Badge tone="red">{list.length}</Badge>}>Cần chốt tiền buổi đá</SectionTitle>
      <Card className="divide-y divide-line p-0">
        {list.map((m) => {
          const day = formatWeekdayDate(m.starts_at);
          return (
            <Link key={m.id} href={`/matches/${m.id}#chot-tien`} className="flex items-center gap-3 px-4 py-3 hover:bg-canvas">
              <Coins className="size-5 shrink-0 text-brand-red" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">
                  {day.charAt(0).toUpperCase() + day.slice(1)} · {formatTime(m.starts_at)}
                </p>
                {m.location && <p className="truncate text-xs text-muted">{m.location}</p>}
              </div>
              <span className="shrink-0 text-xs font-medium text-brand-red">Chốt tiền</span>
              <ChevronRight className="size-4 shrink-0 text-muted" />
            </Link>
          );
        })}
      </Card>
    </>
  );
}
