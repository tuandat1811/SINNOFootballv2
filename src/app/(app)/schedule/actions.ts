"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { isMod, requireActive, requireMod } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { notify, notifyEach } from "@/lib/notify";
import { must, safe } from "@/lib/safe-action";
import { formatDateTime, vnLocalToISO } from "@/lib/format";
import type { ActionResult } from "@/lib/action-result";
import type { Proposal } from "@/lib/types";

export async function createProposal(_: ActionResult, fd: FormData): Promise<ActionResult> {
  let createdMatchId: string | null = null;
  const res = await safe(async () => {
    const me = await requireActive();
    const local = String(fd.get("starts_at") ?? "");
    if (!local) return { error: "Vui lòng chọn ngày giờ" };
    const starts_at = vnLocalToISO(local);
    if (new Date(starts_at).getTime() < Date.now()) return { error: "Thời gian phải ở tương lai" };
    const row = {
      starts_at,
      location: String(fd.get("location") ?? "").trim() || null,
      note: String(fd.get("note") ?? "").trim() || null,
      created_by: me.id,
    };
    const roundId = String(fd.get("round_id") ?? "") || null;
    const supabase = await createClient();
    const when = formatDateTime(starts_at);

    if (fd.get("direct") === "1") {
      if (!isMod(me)) return { error: "Chỉ admin hoặc đội trưởng được tạo buổi đá trực tiếp" };
      const { data } = must(
        await supabase.from("matches").insert(row).select("id").single(),
      );
      createdMatchId = data!.id;
      after(() =>
        notify("all-active", { title: "⚽ Lịch đá mới", body: `${when}${row.location ? " · " + row.location : ""}. Xác nhận tham gia nhé!`, url: `/matches/${createdMatchId}` }),
      );
    } else {
      // Khung giờ luôn thuộc một đợt vote (thêm bằng "+ Thêm lựa chọn" trong poll)
      if (!roundId) return { error: "Khung giờ phải thuộc một đợt vote đang mở" };
      const { data: r } = await supabase.from("vote_rounds").select("title, deadline").eq("id", roundId).maybeSingle();
      if (!r) return { error: "Không tìm thấy đợt vote" };
      if (new Date(r.deadline).getTime() <= Date.now()) return { error: "Đợt vote này đã hết hạn" };
      must(await supabase.from("proposals").insert({ ...row, round_id: roundId }));
      after(() =>
        notify(
          "all-active",
          { title: `🗳️ ${r.title}: thêm khung giờ`, body: `${me.full_name} thêm ${when}. Vào vote nhé!`, url: "/schedule" },
          { excludeUserId: me.id },
        ),
      );
    }
    revalidatePath("/schedule");
    revalidatePath("/");
    return { ok: true };
  });
  if (createdMatchId) redirect(`/matches/${createdMatchId}`);
  return res;
}

export async function toggleVote(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const me = await requireActive();
    const proposal_id = String(fd.get("proposal_id"));
    const supabase = await createClient();
    // Kiểm tra trước để báo lỗi dễ hiểu (RLS vẫn chặn ở database)
    const { data: p } = await supabase
      .from("proposals")
      .select("status, round_id, vote_rounds(deadline)")
      .eq("id", proposal_id)
      .maybeSingle();
    if (!p || p.status !== "open") return { error: "Khung giờ này không còn mở để vote" };
    const round = p.vote_rounds as unknown as { deadline: string } | null;
    if (round && new Date(round.deadline).getTime() <= Date.now()) {
      revalidatePath("/schedule");
      return { error: "Đợt vote đã hết hạn" };
    }
    // Đọc trạng thái thật từ database thay vì tin cờ "voted" của form: trang cũ / 2 tab / bấm 2 lần
    // sẽ gửi cờ lỗi thời → insert trùng khoá chính hoặc xoá nhầm vote.
    const { data: existing } = await supabase
      .from("proposal_votes")
      .select("proposal_id")
      .eq("proposal_id", proposal_id)
      .eq("user_id", me.id)
      .maybeSingle();
    const wantVoted = fd.get("voted") !== "1";
    if (!wantVoted && existing) {
      must(await supabase.from("proposal_votes").delete().eq("proposal_id", proposal_id).eq("user_id", me.id));
    } else if (wantVoted && !existing) {
      must(await supabase.from("proposal_votes").insert({ proposal_id, user_id: me.id }));
    }
    // Vote một khung giờ nghĩa là đá được → bỏ "Không đá được" của đợt đó (nếu có)
    if (wantVoted && p.round_id) {
      must(await supabase.from("vote_round_skips").delete().eq("round_id", p.round_id).eq("user_id", me.id));
    }
    revalidatePath("/schedule");
    revalidatePath("/");
  });
}

/** Bật / tắt "Không đá được" cho một đợt vote. Bật thì bỏ hết vote khung giờ của mình trong đợt. */
export async function toggleSkip(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const me = await requireActive();
    const round_id = String(fd.get("round_id"));
    const supabase = await createClient();
    const { data: r } = await supabase.from("vote_rounds").select("deadline").eq("id", round_id).maybeSingle();
    if (!r) return { error: "Không tìm thấy đợt vote" };
    if (new Date(r.deadline).getTime() <= Date.now()) {
      revalidatePath("/schedule");
      return { error: "Đợt vote đã hết hạn" };
    }
    // Đọc trạng thái thật thay vì tin form (trang cũ / bấm 2 lần)
    const { data: existing } = await supabase
      .from("vote_round_skips")
      .select("round_id")
      .eq("round_id", round_id)
      .eq("user_id", me.id)
      .maybeSingle();
    const wantSkip = fd.get("skipped") !== "1";
    if (!wantSkip && existing) {
      must(await supabase.from("vote_round_skips").delete().eq("round_id", round_id).eq("user_id", me.id));
    } else if (wantSkip) {
      if (!existing) must(await supabase.from("vote_round_skips").insert({ round_id, user_id: me.id }));
      const { data: props } = await supabase.from("proposals").select("id").eq("round_id", round_id);
      const ids = (props ?? []).map((x) => x.id as string);
      if (ids.length) must(await supabase.from("proposal_votes").delete().eq("user_id", me.id).in("proposal_id", ids));
    }
    revalidatePath("/schedule");
    revalidatePath("/");
  });
}

export async function deleteProposal(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    await requireActive();
    const supabase = await createClient();
    const { error, count } = await supabase
      .from("proposals")
      .delete({ count: "exact" })
      .eq("id", String(fd.get("proposal_id")));
    if (error) throw error;
    if (!count) return { error: "Bạn không có quyền xoá đề xuất này" };
    revalidatePath("/schedule");
  });
}

export async function chooseProposal(_: ActionResult, fd: FormData): Promise<ActionResult> {
  let matchId: string | null = null;
  const res = await safe(async () => {
    const me = await requireMod();
    const supabase = await createClient();
    const proposal_id = String(fd.get("proposal_id"));
    const { data: p } = await supabase.from("proposals").select("*").eq("id", proposal_id).single();
    const proposal = p as Proposal | null;
    if (!proposal || proposal.status !== "open") return { error: "Đề xuất không còn mở" };
    if (proposal.round_id) {
      const { data: r } = await supabase.from("vote_rounds").select("cancelled_at").eq("id", proposal.round_id).maybeSingle();
      if (r?.cancelled_at) return { error: "Đợt vote này đã huỷ lịch đá" };
    }

    // "Giữ chỗ" đề xuất trước (chỉ thành công nếu còn open) để 2 người bấm chốt cùng lúc
    // không tạo ra 2 buổi đá trùng nhau.
    const { data: claimed } = must(
      await supabase.from("proposals").update({ status: "chosen" }).eq("id", proposal_id).eq("status", "open").select("id"),
    );
    if (!claimed?.length) return { error: "Đề xuất này vừa được chốt bởi người khác" };

    const created = await supabase
      .from("matches")
      .insert({
        starts_at: proposal.starts_at,
        duration_minutes: proposal.duration_minutes,
        location: proposal.location,
        note: proposal.note,
        proposal_id,
        created_by: me.id,
      })
      .select("id")
      .single();
    if (created.error) {
      // Trả đề xuất về trạng thái mở để có thể chốt lại
      await supabase.from("proposals").update({ status: "open" }).eq("id", proposal_id);
      throw new Error(created.error.message);
    }
    matchId = created.data.id;

    // Người đã vote khung giờ này mặc định là "tham gia"
    const { data: votes } = await supabase.from("proposal_votes").select("user_id").eq("proposal_id", proposal_id);
    if (votes?.length) {
      await supabase
        .from("match_attendance")
        .insert(votes.map((v) => ({ match_id: matchId, user_id: v.user_id, status: "yes" })));
    }
    // Mỗi nhóm một lời nhắn: đã vote khung này / báo "Không đá được" trong đợt / còn lại
    const [{ data: active }, { data: skips }] = await Promise.all([
      supabase.from("profiles").select("id, is_dormant").eq("status", "active"),
      proposal.round_id
        ? supabase.from("vote_round_skips").select("user_id").eq("round_id", proposal.round_id)
        : Promise.resolve({ data: [] as { user_id: string }[] }),
    ]);
    const voterIds = new Set((votes ?? []).map((v) => v.user_id as string));
    const skipIds = new Set((skips ?? []).map((s) => s.user_id as string));
    const title = `✅ ${formatDateTime(proposal.starts_at)}${proposal.location ? " · " + proposal.location : ""}`;
    const url = `/matches/${matchId}`;
    after(() =>
      notifyEach(
        // Người ngừng hoạt động chỉ được báo nếu chính họ đã vote khung này
        (active ?? []).filter((p) => !p.is_dormant || voterIds.has(p.id)).map(({ id }) => ({
          userId: id as string,
          payload: {
            title,
            url,
            body: voterIds.has(id)
              ? "Đã chốt lịch đá! Nếu bận, vào báo vắng nhé."
              : skipIds.has(id)
                ? "Đã chốt lịch đá! Hẹn lần sau nhé."
                : "Đã chốt lịch đá! Nếu rảnh hãy xác nhận tham gia nhé!",
          },
        })),
      ),
    );
    revalidatePath("/schedule");
    revalidatePath("/");
  });
  if (matchId) redirect(`/matches/${matchId}`);
  return res;
}

/** Huỷ lịch đá của một đợt vote đã hết hạn chót, kèm lý do, rồi báo cho mọi người */
export async function cancelRound(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    await requireMod();
    const id = String(fd.get("round_id") ?? "");
    const reason = String(fd.get("reason") ?? "").trim();
    if (!reason) return { error: "Nhập lý do huỷ" };
    if (reason.length > 300) return { error: "Lý do tối đa 300 ký tự" };
    const supabase = await createClient();
    const { data: r } = await supabase.from("vote_rounds").select("title, deadline, cancelled_at").eq("id", id).maybeSingle();
    if (!r) return { error: "Không tìm thấy đợt vote" };
    if (r.cancelled_at) return { error: "Đợt vote này đã huỷ lịch rồi" };
    if (new Date(r.deadline).getTime() > Date.now()) return { error: "Chỉ huỷ được sau hạn chót" };
    const { data: chosen } = await supabase.from("proposals").select("id").eq("round_id", id).eq("status", "chosen").limit(1);
    if (chosen?.length) return { error: "Đợt này đã chốt lịch – hãy huỷ trong trang buổi đá" };
    const { data: updated } = must(
      await supabase
        .from("vote_rounds")
        .update({ cancelled_at: new Date().toISOString(), cancel_reason: reason })
        .eq("id", id)
        .is("cancelled_at", null)
        .select("id"),
    );
    if (!updated?.length) return { error: "Đợt vote này vừa được xử lý bởi người khác" };
    after(() =>
      notify("all-active", {
        title: `❌ Huỷ lịch đá: ${r.title}`,
        body: `Lý do: ${reason}`,
        url: "/schedule",
      }),
    );
    revalidatePath("/schedule");
    revalidatePath("/");
    return { ok: "Đã huỷ lịch đá và báo cho mọi người" };
  });
}

export async function createRound(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const me = await requireMod();
    const title = String(fd.get("title") ?? "").trim();
    const local = String(fd.get("deadline") ?? "");
    if (!title) return { error: "Nhập tên đợt vote" };
    if (!local) return { error: "Chọn hạn chót" };
    const deadline = vnLocalToISO(local);
    if (new Date(deadline).getTime() <= Date.now()) return { error: "Hạn chót phải ở tương lai" };
    // Các khung giờ nhập sẵn khi mở đợt (bỏ ô trống, bỏ trùng)
    const slots = [...new Set(fd.getAll("slots").map(String).filter(Boolean))].map(vnLocalToISO).sort();
    if (slots.some((s) => new Date(s).getTime() < Date.now())) return { error: "Khung giờ phải ở tương lai" };
    const location = String(fd.get("location") ?? "").trim() || null;
    const supabase = await createClient();
    const { data: round } = must(
      await supabase.from("vote_rounds").insert({ title, deadline, created_by: me.id }).select("id").single(),
    );
    if (slots.length) {
      const res = await supabase
        .from("proposals")
        .insert(slots.map((starts_at) => ({ starts_at, location, created_by: me.id, round_id: round!.id })));
      if (res.error) {
        // Không để lại đợt vote rỗng khi thêm khung giờ lỗi
        await supabase.from("vote_rounds").delete().eq("id", round!.id);
        throw new Error(res.error.message);
      }
    }
    after(() =>
      notify("all-active", {
        title: `🗳️ Mở vote: ${title}`,
        body: `${slots.length ? `${slots.length} khung giờ · ` : ""}Hạn chót ${formatDateTime(deadline)}. Vào chọn khung giờ bạn đá được nhé!`,
        url: "/schedule",
      }),
    );
    revalidatePath("/schedule");
    revalidatePath("/");
    return { ok: slots.length ? `Đã mở đợt vote với ${slots.length} khung giờ` : "Đã mở đợt vote" };
  });
}

export async function updateRound(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    await requireMod();
    const id = String(fd.get("round_id"));
    const local = String(fd.get("deadline") ?? "");
    if (!local) return { error: "Chọn hạn chót" };
    const deadline = vnLocalToISO(local);
    const supabase = await createClient();
    // Đổi hạn chót → cho phép gửi lại nhắc nhở theo hạn mới
    must(
      await supabase
        .from("vote_rounds")
        .update({ deadline, reminded_2d: false, reminded_1d: false, title: String(fd.get("title") ?? "").trim() || undefined })
        .eq("id", id),
    );
    revalidatePath("/schedule");
    return { ok: "Đã cập nhật đợt vote" };
  });
}

export async function deleteRound(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    await requireMod();
    const supabase = await createClient();
    must(await supabase.from("vote_rounds").delete().eq("id", String(fd.get("round_id"))));
    revalidatePath("/schedule");
    revalidatePath("/");
  });
}
