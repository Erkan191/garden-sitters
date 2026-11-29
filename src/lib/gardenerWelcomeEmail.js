import { sendWatchMyPlotEmail } from "@/lib/gmailEmail";

function clean(value) {
  return typeof value === "string" ? value.trim() : "";
}
function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function hasSkills(profile) {
  return Boolean(
    profile?.skills?.length ||
      profile?.skill_watering ||
      profile?.skill_harvesting ||
      profile?.skill_greenhouse ||
      profile?.skill_veg_beds ||
      profile?.skill_pots ||
      profile?.skill_seedlings
  );
}

export function gardenerWelcomeDetails(profile) {
  const name = clean(profile?.full_name) || clean(profile?.display_name);
  const location = clean(profile?.location) || clean(profile?.postcode);
  const required = [];
  const improvements = [];

  if (!name) required.push("Add your name");
  if (!location) required.push("Add the town, neighbourhood or broad area you cover");
  if (!clean(profile?.bio)) improvements.push("Write a short, friendly bio about your gardening experience");
  if (!clean(profile?.avatar_url)) improvements.push("Add a clear profile photo so owners can put a face to your name");
  if (!hasSkills(profile)) improvements.push("Select the garden-care skills you can offer");
  if (!clean(profile?.experience_level)) improvements.push("Choose your experience level");
  if (profile?.price_per_visit === null || profile?.price_per_visit === undefined) {
    improvements.push("Add your typical price per visit");
  }
  if (!profile?.stripe_direct_charges_ready) {
    improvements.push("Complete Stripe payout setup — you need this before an owner can pay you");
  }

  return { name, location, required, improvements };
}

export function buildGardenerWelcomeEmail(profile, siteUrl) {
  const { name, location, required, improvements } = gardenerWelcomeDetails(profile);
  const firstName = name ? name.split(/\s+/)[0] : "there";
  const profileUrl = `${siteUrl.replace(/\/$/, "")}/profile?welcome=gardener`;
  const isVisible = required.length === 0;
  const subject = isVisible
    ? `${firstName}, welcome to the Watch My Plot gardener collective 🌱`
    : "Make your Watch My Plot gardener profile visible 🌱";
  const intro = isVisible
    ? `Good news: your name and ${location} location mean your profile can appear in the public gardener list.`
    : "Your profile needs both a name and a location before it can appear in the public gardener list.";
  const steps = [...required, ...improvements];
  const stepLines = steps.length
    ? steps.map((step) => `- ${step}`)
    : ["- Your gardener profile is complete — you are ready to be discovered by local owners."];

  const text = [
    `Hi ${firstName},`,
    "",
    "Welcome to Watch My Plot. We are building a friendly collective of growers and gardeners who can help one another keep much-loved plots thriving, and it is lovely to have you with us.",
    "",
    intro,
    "",
    steps.length ? "Your next steps:" : "You are all set:",
    ...stepLines,
    "",
    `Finish your profile: ${profileUrl}`,
    "",
    "If you need a hand, just reply to this email and it will come straight to us.",
    "",
    "Happy growing,",
    "Erkan",
    "Watch My Plot",
  ].join("\n");

  const htmlSteps = steps.length
    ? `<ul style="padding-left:22px;margin:12px 0">${steps
        .map((step) => `<li style="margin:7px 0">${escapeHtml(step)}</li>`)
        .join("")}</ul>`
    : '<p style="margin:12px 0">Your gardener profile is complete — you are ready to be discovered by local owners.</p>';

  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#27272a;max-width:640px">
      <p>Hi ${escapeHtml(firstName)},</p>
      <p>Welcome to Watch My Plot. We are building a friendly collective of growers and gardeners who can help one another keep much-loved plots thriving, and it is lovely to have you with us.</p>
      <p><strong>${escapeHtml(intro)}</strong></p>
      <p style="margin-bottom:0"><strong>${steps.length ? "Your next steps:" : "You are all set:"}</strong></p>
      ${htmlSteps}
      <p style="margin:22px 0"><a href="${escapeHtml(profileUrl)}" style="background:#166534;color:#fff;text-decoration:none;padding:12px 18px;border-radius:8px;font-weight:bold">Finish your gardener profile</a></p>
      <p>If you need a hand, just reply to this email and it will come straight to us.</p>
      <p>Happy growing,<br>Erkan<br>Watch My Plot</p>
    </div>`;

  return { subject, text, html };
}

export async function sendGardenerWelcomeEmail({ user, profile }) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://watchmyplot.com";
  const email = buildGardenerWelcomeEmail(profile, siteUrl);
  return sendWatchMyPlotEmail({
    ...email,
    to: user.email,
    idempotencyKey: `gardener-welcome/${user.id}`,
    category: "gardener_welcome",
    userId: user.id,
    metadata: {
      registered_at: user.created_at,
      role_at_send: profile.role,
    },
  });
}
