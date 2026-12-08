import type { Metadata } from "next";
import Link from "next/link";
import { Avatar, Badge, Card, PageTitle, PositionBadge } from "@/components/ui";
import { isMod, requireActive } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getSkills } from "@/lib/skills";
import { POSITIONS, PROFILE_COLUMNS, ROLE_LABEL, type Profile } from "@/lib/types";

export const metadata: Metadata = { title: "Thành viên" };

export default async function MembersPage() {
  const me = await requireActive();
  const mod = isMod(me);
  const supabase = await createClient();
  const [{ data }, skills] = await Promise.all([
    supabase.from("profiles").select(PROFILE_COLUMNS).eq("status", "active").order("full_name"),
    mod ? getSkills() : Promise.resolve(new Map<string, number>()),
  ]);
  const members = (data ?? []) as Profile[];

  const groups = [...POSITIONS.map((p) => ({ key: p.value as string | null, label: p.label })), { key: null, label: "Chưa chọn vị trí" }]
    .map((g) => ({ ...g, list: members.filter((m) => m.position === g.key) }))
    .filter((g) => g.list.length);

  return (
    <>
      <PageTitle action={<Badge tone="navy">{members.length} người</Badge>}>Thành viên</PageTitle>
      <div className="grid items-start gap-5 md:grid-cols-2">
        {groups.map((g) => (
          <section key={g.label}>
            <h2 className="mb-2 font-display text-sm font-bold uppercase tracking-wider text-muted">
              {g.label} · {g.list.length}
            </h2>
            <Card className="divide-y divide-line p-0">
              {g.list.map((m) => (
                <Link key={m.id} href={`/members/${m.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-canvas">
                  <Avatar name={m.full_name} url={m.avatar_url} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">
                      {m.full_name}
                      {m.nickname && <span className="font-normal text-muted"> · {m.nickname}</span>}
                    </p>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <PositionBadge position={m.position} />
                      {m.role !== "member" && <Badge tone="red">{ROLE_LABEL[m.role]}</Badge>}
                      {!m.is_core && <Badge>Vãng lai</Badge>}
                    </div>
                  </div>
                  {m.shirt_number != null && (
                    <span className="font-display text-2xl font-bold text-accent/30">#{m.shirt_number}</span>
                  )}
                  {mod && skills.has(m.id) && <Badge tone="yellow">{skills.get(m.id)}</Badge>}
                </Link>
              ))}
            </Card>
          </section>
        ))}
      </div>
    </>
  );
}
