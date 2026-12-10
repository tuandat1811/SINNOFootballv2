import Link from "next/link";
import { notFound } from "next/navigation";
import { Phone } from "lucide-react";
import { Avatar, Badge, buttonClass, Card, Narrow, PositionBadges, Stars } from "@/components/ui";
import { isAdmin, isMod, requireActive } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/format";
import { getSkills } from "@/lib/skills";
import { POSITIONS, PROFILE_COLUMNS, ROLE_LABEL, type Profile } from "@/lib/types";

export default async function MemberPage({ params }: PageProps<"/members/[id]">) {
  const { id } = await params;
  const me = await requireActive();
  const supabase = await createClient();
  const mod = isMod(me);
  const [{ data }, skills] = await Promise.all([
    supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", id).maybeSingle(),
    mod ? getSkills() : Promise.resolve(new Map<string, number>()),
  ]);
  if (!data) notFound();
  const m = data as Profile;
  const skill = skills.get(m.id);
  const secondary = (m.secondary_positions ?? []).filter((p) => p !== m.position);

  const { count: played } = await supabase
    .from("match_attendance")
    .select("match_id", { count: "exact", head: true })
    .eq("user_id", id)
    .eq("status", "yes");

  return (
    <Narrow>
      <Link href="/members" className="mb-3 inline-block text-sm text-muted">← Thành viên</Link>
      <Card className="relative overflow-hidden pb-5 pt-8 text-center">
        <div aria-hidden className="absolute inset-x-0 top-0 h-16 bg-brand-navy" />
        <div aria-hidden className="absolute right-0 top-0 h-16 w-24 bg-brand-yellow" style={{ clipPath: "polygon(100% 0, 100% 100%, 0 0)" }} />
        <div className="relative flex flex-col items-center gap-2">
          <Avatar name={m.full_name} url={m.avatar_url} size={96} />
          <p className="font-display text-2xl font-bold">{m.full_name}</p>
          {m.nickname && <p className="-mt-2 text-muted">“{m.nickname}”</p>}
          <div className="flex flex-wrap justify-center gap-1.5">
            <PositionBadges position={m.position} secondary={m.secondary_positions} />
            {m.role !== "member" && <Badge tone="red">{ROLE_LABEL[m.role]}</Badge>}
            {m.shirt_number != null && <Badge tone="navy">Áo số {m.shirt_number}</Badge>}
          </div>
        </div>
        <dl className="mt-5 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-canvas py-2">
            <dt className="text-xs text-muted">Vị trí</dt>
            <dd className="font-semibold">{POSITIONS.find((p) => p.value === m.position)?.label ?? "—"}</dd>
            {secondary.length > 0 && <dd className="text-xs text-muted">Phụ: {secondary.join(", ")}</dd>}
          </div>
          <div className="rounded-xl bg-canvas py-2">
            <dt className="text-xs text-muted">Số buổi đá</dt>
            <dd className="font-semibold">{played ?? 0}</dd>
          </div>
          <div className="rounded-xl bg-canvas py-2">
            <dt className="text-xs text-muted">{mod ? "Trình độ" : "Tham gia"}</dt>
            <dd className="font-semibold">{mod ? (skill != null ? <Stars value={skill} /> : "—") : formatDate(m.created_at)}</dd>
          </div>
        </dl>
        {m.phone && (
          <a href={`tel:${m.phone}`} className={buttonClass("secondary") + " mt-4 w-full"}>
            <Phone className="size-4" /> {m.phone}
          </a>
        )}
        {isAdmin(me) && (
          <Link href={`/admin/members/${m.id}`} className={buttonClass("navy") + " mt-2 w-full"}>
            Quản lý thành viên này
          </Link>
        )}
      </Card>
    </Narrow>
  );
}
