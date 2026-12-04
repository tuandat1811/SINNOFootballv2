"use server";
import { revalidatePath } from "next/cache";
import { requireActive } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { safe } from "@/lib/safe-action";
import type { ActionResult } from "@/lib/action-result";

export async function markAllRead(): Promise<ActionResult> {
  return safe(async () => {
    const me = await requireActive();
    const supabase = await createClient();
    await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", me.id).is("read_at", null);
    revalidatePath("/", "layout");
  });
}
