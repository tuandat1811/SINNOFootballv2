"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, Lock, Save, Shuffle } from "lucide-react";
import { Alert, Button, Card, cn, Empty, PositionBadge } from "@/components/ui";
import { autoSplit, secondaryOf, slotKey, TEAM_META, type Player } from "@/lib/teams";
import type { Teams } from "@/lib/types";
import { saveTeams } from "../actions";

type Side = "a" | "b" | "pool";

export function TeamEditor({
  matchId,
  players,
  initial,
  locked,
}: {
  matchId: string;
  players: Player[];
  initial: Teams | null;
  locked: boolean;
}) {
  const router = useRouter();
  const byKey = useMemo(() => new Map(players.map((p) => [slotKey(p), p])), [players]);

  // Giữ đội hình cũ, bỏ người đã rút, người mới vào "chưa xếp"
  const [sides, setSides] = useState<Record<string, Side>>(() => {
    const s: Record<string, Side> = {};
    for (const p of players) s[slotKey(p)] = "pool";
    initial?.a.forEach((x) => byKey.has(slotKey(x)) && (s[slotKey(x)] = "a"));
    initial?.b.forEach((x) => byKey.has(slotKey(x)) && (s[slotKey(x)] = "b"));
    return s;
  });
  const [selected, setSelected] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ tone: "red" | "green"; text: string } | null>(null);

  // Người mới xác nhận sau khi trang đã mở (router.refresh) chưa có trong `sides` → coi là "chưa xếp",
  // nếu không họ sẽ không hiện ở đâu và vẫn chốt được đội hình thiếu người.
  const sideOf = (key: string): Side => sides[key] ?? "pool";
  const list = (side: Side) =>
    players
      .filter((p) => sideOf(slotKey(p)) === side)
      .sort((x, y) => (x.position === "GK" ? -1 : 0) - (y.position === "GK" ? -1 : 0) || y.skill - x.skill);
  const total = (side: Side) => list(side).reduce((s, p) => s + p.skill, 0);

  function onTap(key: string) {
    setMsg(null);
    if (!selected) return setSelected(key);
    if (selected === key) return setSelected(null);
    const s1 = sideOf(selected);
    const s2 = sideOf(key);
    if (s1 !== s2) {
      // hoán đổi 2 người ở 2 bên
      setSides({ ...sides, [selected]: s2, [key]: s1 });
      setSelected(null);
    } else {
      setSelected(key);
    }
  }

  function moveSelected(to: Side) {
    if (!selected) return;
    setSides({ ...sides, [selected]: to });
    setSelected(null);
  }

  function shuffle() {
    const t = autoSplit(players);
    const s: Record<string, Side> = {};
    t.a.forEach((x) => (s[slotKey(x)] = "a"));
    t.b.forEach((x) => (s[slotKey(x)] = "b"));
    setSides(s);
    setSelected(null);
    setMsg(null);
  }

  function save(lock: boolean) {
    const teams: Teams = {
      a: list("a").map((p) => ({ kind: p.kind, id: p.id })),
      b: list("b").map((p) => ({ kind: p.kind, id: p.id })),
    };
    if (lock && list("pool").length > 0) {
      setMsg({ tone: "red", text: "Còn người chưa được xếp đội." });
      return;
    }
    start(async () => {
      const res = await saveTeams(matchId, teams, lock);
      if (res?.error) setMsg({ tone: "red", text: res.error });
      else {
        setMsg({ tone: "green", text: lock ? "Đã chốt đội hình và gửi thông báo!" : "Đã lưu bản nháp." });
        if (lock) router.push(`/matches/${matchId}`);
      }
    });
  }

  if (players.length < 2) return <Empty>Cần ít nhất 2 người xác nhận tham gia để chia đội.</Empty>;

  const diff = Math.abs(total("a") - total("b"));
  const pool = list("pool");

  return (
    <div className="space-y-4">
      <Card className="flex items-center gap-3 bg-brand-navy text-white ring-0">
        <div className="flex-1 text-sm">
          <p>
            <b>{players.length}</b> người · chênh lệch điểm:{" "}
            <b className={cn(diff <= 2 ? "text-brand-yellow" : "text-brand-red")}>{diff}</b>
          </p>
          <p className="text-xs opacity-75">Chạm 1 người rồi chạm người bên kia để đổi chỗ.</p>
        </div>
        <Button onClick={shuffle} size="sm" className="shrink-0">
          <Shuffle className="size-4" /> Chia tự động
        </Button>
      </Card>

      {locked && <Alert tone="yellow">Đội hình đã được chốt. Lưu lại sẽ cập nhật đội hình chính thức.</Alert>}

      {/* 2 đội xếp trên dưới: đủ chỗ cho tên thật đầy đủ trên điện thoại */}
      <div className="space-y-3">
        {(["a", "b"] as const).map((t) => (
          <div key={t}>
            <button
              type="button"
              onClick={() => moveSelected(t)}
              disabled={!selected || sideOf(selected) === t}
              className={cn(
                "flex w-full items-center justify-between rounded-t-2xl px-3 py-2 text-left disabled:cursor-default",
                TEAM_META[t].color,
                t === "a" ? "text-white" : "text-brand-ink",
              )}
            >
              <span className="font-display font-bold">{TEAM_META[t].name}</span>
              <span className="text-xs">
                {list(t).length} · {total(t)}đ
              </span>
            </button>
            {selected && sideOf(selected) !== t && (
              <p className="bg-surface px-3 py-1 text-[11px] text-muted ring-1 ring-line">↑ Chạm tên đội để chuyển sang</p>
            )}
            <ul className="min-h-24 space-y-1 rounded-b-2xl bg-surface p-1.5 ring-1 ring-line">
              {list(t).map((p) => (
                <PlayerChip key={slotKey(p)} p={p} selected={selected === slotKey(p)} onTap={() => onTap(slotKey(p))} />
              ))}
            </ul>
          </div>
        ))}
      </div>

      {pool.length > 0 && (
        <div>
          <p className="mb-1 text-sm font-semibold">Chưa xếp đội ({pool.length})</p>
          <ul className="grid grid-cols-1 gap-1 rounded-2xl bg-surface p-1.5 ring-1 ring-line sm:grid-cols-2">
            {pool.map((p) => (
              <PlayerChip key={slotKey(p)} p={p} selected={selected === slotKey(p)} onTap={() => onTap(slotKey(p))} />
            ))}
          </ul>
        </div>
      )}

      {selected && sideOf(selected) !== "pool" && (
        <Button variant="ghost" size="sm" onClick={() => moveSelected("pool")} className="w-full">
          <ArrowLeftRight className="size-4" /> Bỏ ra khỏi đội
        </Button>
      )}

      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}

      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={() => save(false)} disabled={pending}>
          <Save className="size-4" /> Lưu nháp
        </Button>
        <Button onClick={() => save(true)} disabled={pending}>
          <Lock className="size-4" /> Chốt đội hình
        </Button>
      </div>
    </div>
  );
}

function PlayerChip({ p, selected, onTap }: { p: Player; selected: boolean; onTap: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onTap}
        className={cn(
          "flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-sm transition",
          selected ? "bg-brand-navy text-white" : "hover:bg-canvas",
        )}
      >
        <PositionBadge position={p.position ?? "–"} />
        {secondaryOf(p).map((x) => (
          <PositionBadge key={x} position={x} secondary />
        ))}
        <span className="min-w-0 flex-1 truncate">
          {p.name}
          {p.kind === "g" && <span className={cn("text-[10px]", selected ? "text-white/70" : "text-muted")}> (K)</span>}
        </span>
        <span className={cn("text-xs font-semibold", selected ? "text-brand-yellow" : "text-muted")}>{p.skill}★</span>
      </button>
    </li>
  );
}
