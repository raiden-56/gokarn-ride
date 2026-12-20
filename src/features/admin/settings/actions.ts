"use server";

import { revalidatePath } from "next/cache";
import { assertRole } from "@/lib/auth";
import { check, runAction, type ActionResult } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";
import { settingsSchema, type SettingsInput } from "./schema";

export async function saveBusinessSettings(input: SettingsInput): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await assertRole("super_admin");
    const v = settingsSchema.parse(input);
    const supabase = await createClient();
    check(await supabase.from("business_settings").update({ ...v, updated_by: user.id }).eq("id", 1));
    revalidatePath("/admin/settings");
    revalidatePath("/admin", "layout");
    revalidatePath("/", "layout");
    return null;
  }, "Settings saved. The website now uses the new values.");
}
