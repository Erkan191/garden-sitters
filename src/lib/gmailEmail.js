import nodemailer from "nodemailer";
import { createSupabaseAdminClient } from "@/lib/supabaseAdmin";

const SUPPORT_EMAIL = "support@watchmyplot.com";
const DEFAULT_GMAIL_USER = "erkan.said22@gmail.com";

let transporter;

function gmailTransporter() {
  const user = process.env.GMAIL_SMTP_USER || DEFAULT_GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;

  if (!pass) {
    throw new Error("Server is missing GMAIL_APP_PASSWORD");
  }

  if (!transporter) {
    transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user, pass: pass.replaceAll(" ", "") },
    });
  }

  return transporter;
}
function recipientSummary(to) {
  return (Array.isArray(to) ? to : [to]).filter(Boolean).join(", ");
}

export async function sendWatchMyPlotEmail({
  to,
  subject,
  text,
  html,
  idempotencyKey,
  category,
  userId = null,
  metadata = {},
}) {
  if (!idempotencyKey || !category) {
    throw new Error("Email delivery requires an idempotency key and category");
  }

  const mailer = gmailTransporter();
  const supabase = createSupabaseAdminClient();
  if (!supabase) {
    throw new Error("Server is missing Supabase admin environment variables");
  }

  const recipient = recipientSummary(to);
  const { error: claimError } = await supabase.from("email_deliveries").insert({
    idempotency_key: idempotencyKey,
    category,
    recipient,
    user_id: userId,
    status: "sending",
    metadata,
  });

  if (claimError?.code === "23505") {
    return { skipped: true, reason: "already_claimed" };
  }
  if (claimError) throw new Error(claimError.message);

  try {
    const info = await mailer.sendMail({
      from: `"Watch My Plot" <${SUPPORT_EMAIL}>`,
      replyTo: SUPPORT_EMAIL,
      to,
      subject,
      text,
      html,
      messageId: `<${idempotencyKey.replaceAll("/", ".")}@watchmyplot.com>`,
    });

    const { error: updateError } = await supabase
      .from("email_deliveries")
      .update({
        status: "sent",
        sent_at: new Date().toISOString(),
        provider_message_id: info.messageId || null,
        last_error: null,
      })
      .eq("idempotency_key", idempotencyKey);

    if (updateError) {
      console.error("Email sent but delivery log update failed", updateError);
    }

    return { skipped: false, messageId: info.messageId || null };
  } catch (error) {
    await supabase
      .from("email_deliveries")
      .update({
        status: "failed",
        last_error: String(error?.message || error).slice(0, 1000),
      })
      .eq("idempotency_key", idempotencyKey);
    throw error;
  }
}
