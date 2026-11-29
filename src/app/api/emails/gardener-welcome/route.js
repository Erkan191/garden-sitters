import { sendGardenerWelcomeEmail } from "@/lib/gardenerWelcomeEmail";
import { createSupabaseAdminClient } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const WAIT_MILLISECONDS = 30 * 60 * 1000;
const MAX_EMAILS_PER_RUN = 25;

async function listAllUsers(supabase) {
  const users = [];
  let page = 1;

  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(error.message);
    const batch = data?.users || [];
    users.push(...batch);
    if (batch.length < 1000) return users;
    page += 1;
  }
}
export async function GET(request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return Response.json({ error: "Server is missing CRON_SECRET" }, { status: 503 });
  }
  if (request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const supabase = createSupabaseAdminClient();
    if (!supabase) {
      return Response.json(
        { error: "Server is missing Supabase admin environment variables" },
        { status: 500 }
      );
    }

    const { data: profiles, error: profileError } = await supabase
      .from("profiles")
      .select(
        "id, role, full_name, display_name, location, postcode, bio, avatar_url, skills, experience_level, price_per_visit, skill_watering, skill_harvesting, skill_greenhouse, skill_veg_beds, skill_pots, skill_seedlings, stripe_direct_charges_ready"
      )
      .in("role", ["gardener", "both"]);
    if (profileError) throw new Error(profileError.message);

    const profileById = new Map((profiles || []).map((profile) => [profile.id, profile]));
    const users = await listAllUsers(supabase);
    const cutoff = Date.now() - WAIT_MILLISECONDS;
    const due = users
      .filter(
        (user) =>
          user.email &&
          profileById.has(user.id) &&
          new Date(user.created_at).getTime() <= cutoff
      )
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));

    if (!due.length) return Response.json({ ok: true, due: 0, sent: 0, failed: 0 });

    const { data: existing, error: deliveryError } = await supabase
      .from("email_deliveries")
      .select("user_id")
      .eq("category", "gardener_welcome")
      .in(
        "user_id",
        due.map((user) => user.id)
      );
    if (deliveryError) throw new Error(deliveryError.message);

    const alreadyHandled = new Set((existing || []).map((row) => row.user_id));
    const pending = due
      .filter((user) => !alreadyHandled.has(user.id))
      .slice(0, MAX_EMAILS_PER_RUN);
    const failures = [];
    let sent = 0;

    for (const user of pending) {
      try {
        const result = await sendGardenerWelcomeEmail({
          user,
          profile: profileById.get(user.id),
        });
        if (!result.skipped) sent += 1;
      } catch (error) {
        console.error("Gardener welcome email failed", { userId: user.id, error });
        failures.push({ userId: user.id, error: error?.message || "Email failed" });
      }
    }

    return Response.json({
      ok: failures.length === 0,
      due: due.length,
      pending: pending.length,
      sent,
      failed: failures.length,
      failures,
    });
  } catch (error) {
    console.error("Gardener welcome cron failed", error);
    return Response.json({ error: error?.message || "Server error" }, { status: 500 });
  }
}
