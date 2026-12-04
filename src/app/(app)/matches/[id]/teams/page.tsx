import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/ui";
import { isMod, requireActive } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { getMatchData } from "../data";
import { TeamEditor } from "./team-editor";

export default async function TeamsPage({ params }: PageProps<"/matches/[id]/teams">) {
  const { id } = await params;
  const me = await requireActive();
  if (!isMod(me)) notFound();
  const data = await getMatchData(id);
  if (!data) notFound();
  return (
    <div className="mx-auto max-w-3xl">
      <Link href={`/matches/${id}`} className="mb-3 inline-block text-sm text-muted">← Buổi đá</Link>
      <PageTitle>Chia đội</PageTitle>
      <p className="-mt-3 mb-4 text-sm capitalize text-muted">{formatDateTime(data.match.starts_at)}</p>
      <TeamEditor matchId={id} players={data.players} initial={data.match.teams} locked={data.match.teams_locked} />
    </div>
  );
}
