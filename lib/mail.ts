import { Resend } from "resend";

const FROM = process.env.MAIL_FROM || "De-Foodies City Hub <onboarding@resend.dev>";

export function appUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:1004").replace(/\/$/, "");
}

/**
 * Sends the password reset email through Resend.
 * Returns false (never throws) so callers can respond identically whether or not it worked.
 */
export async function sendPasswordResetEmail(to: string, resetUrl: string): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn("[mail] RESEND_API_KEY is not set — password reset email not sent.");
    if (process.env.NODE_ENV !== "production") console.info(`[mail] DEV reset link for ${to}: ${resetUrl}`);
    return false;
  }

  try {
    const { error } = await new Resend(apiKey).emails.send({
      from: FROM,
      to,
      ...(REPLY_TO ? { replyTo: REPLY_TO } : {}),
      subject: "Reset your De-Foodies password",
      html: `
        <div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#121212">
          <h2 style="margin:0 0 12px">Reset your password</h2>
          <p>We received a request to reset the password for your De-Foodies City Hub account.</p>
          <p style="margin:24px 0">
            <a href="${resetUrl}" style="background:#F29F05;color:#121212;padding:12px 24px;border-radius:12px;text-decoration:none;font-weight:700">Choose a new password</a>
          </p>
          <p style="color:#7A767B;font-size:13px">This link expires in 1 hour and can only be used once. If you didn't ask for this, you can safely ignore this email.</p>
        </div>`,
      text: `Reset your De-Foodies password: ${resetUrl}\n\nThis link expires in 1 hour. If you didn't request it, ignore this email.`,
    });
    if (error) {
      console.error("[mail] Resend rejected the email:", error);
      return false;
    }
    return true;
  } catch (err) {
    console.error("[mail] Failed to send reset email:", err);
    return false;
  }
}

/** Where customer replies go (e.g. your Zoho inbox). Resend only sends; it doesn't receive. */
const REPLY_TO = (process.env.MAIL_REPLY_TO || "").trim() || undefined;

/**
 * Sends one email through Resend. Never throws: returns false when it couldn't be sent, so an email problem
 * never breaks a payment, a status change or a sign-up.
 *
 * `idempotencyKey`: Resend drops a second send with the same key within 24 hours, so a retried webhook or a
 * double click can't email the customer twice.
 */
export async function sendEmail(
  to: string | string[],
  subject: string,
  html: string,
  text: string,
  opts: { idempotencyKey?: string; tag?: string } = {}
): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn(`[mail] RESEND_API_KEY is not set — "${subject}" not sent to ${to}.`);
    return false;
  }
  try {
    const { error } = await new Resend(apiKey).emails.send(
      {
        from: FROM,
        to,
        subject,
        html,
        text,
        ...(REPLY_TO ? { replyTo: REPLY_TO } : {}),
        ...(opts.tag ? { tags: [{ name: "type", value: opts.tag.replace(/[^a-zA-Z0-9_-]/g, "_") }] } : {}),
      },
      opts.idempotencyKey ? { idempotencyKey: opts.idempotencyKey } : undefined
    );
    if (error) {
      console.error("[mail] Resend rejected the email:", error);
      return false;
    }
    return true;
  } catch (err) {
    console.error("[mail] Failed to send email:", err);
    return false;
  }
}

const wrap = (body: string) =>
  `<div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#121212">${body}</div>`;

const button = (href: string, label: string) =>
  `<p style="margin:24px 0"><a href="${href}" style="background:#F29F05;color:#121212;padding:12px 24px;border-radius:12px;text-decoration:none;font-weight:700">${label}</a></p>`;

export function sendSubscriptionConfirmedEmail(to: string, deliveryDate: Date) {
  const day = deliveryDate.toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "long" });
  const url = `${appUrl()}/subscriptions/manage`;
  return sendEmail(
    to,
    "Your De-Foodies meal plan is confirmed",
    wrap(`<h2 style="margin:0 0 12px">You're subscribed.</h2><p>Your first delivery is on <strong>${day}</strong>.</p><p>You can pause, skip or cancel anytime.</p>${button(url, "Manage my plan")}`),
    `You're subscribed. Your first delivery is on ${day}. Manage your plan: ${url}`
  );
}

export function sendSubscriptionChargeFailedEmail(to: string, deliveryDate: Date, final: boolean) {
  const day = deliveryDate.toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "long" });
  const url = `${appUrl()}/subscriptions/manage`;
  const lead = final
    ? `We couldn't take payment for your ${day} delivery, so it has been skipped.`
    : `We couldn't take payment for your ${day} delivery. We'll try again shortly.`;
  return sendEmail(
    to,
    final ? "Your meal-plan delivery was skipped" : "Payment problem with your meal plan",
    wrap(`<h2 style="margin:0 0 12px">Payment didn't go through</h2><p>${lead}</p><p>Check that your card is valid, or pause your plan while you sort it out.</p>${button(url, "Manage my plan")}`),
    `${lead} Manage your plan: ${url}`
  );
}

export function sendStaffInviteEmail(to: string, name: string | null, roleLabel: string, setupUrl: string) {
  const hello = name ? `Hi ${name.replace(/[<>&"]/g, "")},` : "Hi,";
  return sendEmail(
    to,
    "You've been added to the De-Foodies team",
    wrap(`<h2 style="margin:0 0 12px">Welcome to the team</h2><p>${hello} you've been added to De-Foodies City Hub as <strong>${roleLabel}</strong>.</p><p>Choose a password to activate your account. This link works for 3 days.</p>${button(setupUrl, "Set my password")}`),
    `${hello} you've been added to De-Foodies City Hub as ${roleLabel}. Set your password (link works for 3 days): ${setupUrl}`
  );
}

/** Tells the owner a pre-order was just paid (sent to PREORDER_ALERT_EMAIL; WhatsApp is the main channel). */
export function sendPreorderAlertEmail(to: string, o: { orderNumber: string; foundingNumber: number | null; name: string; phone: string; total: string; summary: string }) {
  const safe = (s: string) => s.replace(/[<>&"]/g, "");
  const label = o.foundingNumber ? `Founding order #${o.foundingNumber}` : "New pre-order";
  const url = `${appUrl()}/admin/preorders`;
  return sendEmail(
    to,
    `${label}: ${o.total} paid`,
    wrap(`<h2 style="margin:0 0 12px">${label} is paid</h2><p><strong>${safe(o.name)}</strong> (WhatsApp ${safe(o.phone)}) paid <strong>${safe(o.total)}</strong>.</p><p>${safe(o.summary)}</p><p style="color:#7A767B;font-size:13px">Ref ${safe(o.orderNumber)}</p>${button(url, "Open pre-orders")}`),
    `${label}: ${o.name} (WhatsApp ${o.phone}) paid ${o.total}. ${o.summary}. Ref ${o.orderNumber}. ${url}`
  );
}
