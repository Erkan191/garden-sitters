import { sendWatchMyPlotEmail } from "@/lib/gmailEmail";

const DEFAULT_ALERT_EMAIL = "erkan.said22@gmail.com";

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function configuredRecipients() {
  return (process.env.ADMIN_ALERT_EMAIL || DEFAULT_ALERT_EMAIL)
    .split(",")
    .map((email) => email.trim())
    .filter(Boolean);
}

export async function sendAdminAlert({ subject, heading, fields, idempotencyKey }) {
  const recipients = configuredRecipients();
  const rows = fields.filter((field) => field.value !== null && field.value !== undefined);
  const text = [
    heading,
    "",
    ...rows.map((field) => `${field.label}: ${field.value || "—"}`),
  ].join("\n");
  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.5;color:#18181b">
      <h1 style="font-size:22px;margin:0 0 20px">${escapeHtml(heading)}</h1>
      <table style="border-collapse:collapse;width:100%;max-width:680px">
        ${rows
          .map(
            (field) => `
              <tr>
                <th style="padding:8px 12px;text-align:left;vertical-align:top;border-bottom:1px solid #e7e5e4;color:#3f6212;width:150px">${escapeHtml(field.label)}</th>
                <td style="padding:8px 12px;vertical-align:top;border-bottom:1px solid #e7e5e4">${escapeHtml(field.value || "—")}</td>
              </tr>`
          )
          .join("")}
      </table>
    </div>`;

  return sendWatchMyPlotEmail({
    to: recipients,
    subject,
    text,
    html,
    idempotencyKey: `admin-alert/${idempotencyKey}`,
    category: "admin_alert",
  });
}
