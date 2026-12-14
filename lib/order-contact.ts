import { normalizePhone } from "./whatsapp";

export interface ContactInput {
  name?: string;
  email?: string;
  phone?: string;
}

/** What we already know about a signed-in customer */
export interface AccountContact {
  name: string | null;
  email: string;
  phone: string | null;
}

export type ContactResult =
  | { ok: true; name: string; email: string; phone: string | null }
  | { ok: false; message: string };

/**
 * Decides who the order is for, and refuses an order we couldn't follow up.
 *
 * A guest must give name, phone and email (that is the price of skipping the account). A signed-in customer's name and
 * email come from the account: whatever the browser sent is ignored, so an order can't be filed under someone else's
 * email. Delivery always needs a phone number for the rider.
 */
export function resolveOrderContact(input: ContactInput, account: AccountContact | null, opts: { delivery: boolean }): ContactResult {
  const typedPhone = input.phone?.trim() ? normalizePhone(input.phone) : null;
  if (input.phone?.trim() && !typedPhone) {
    return { ok: false, message: "That phone number doesn't look right. Use a number we can call or WhatsApp, e.g. 0803 123 4567." };
  }

  if (account) {
    const phone = typedPhone ?? (account.phone ? normalizePhone(account.phone) : null);
    if (opts.delivery && !phone) return { ok: false, message: "Please add a phone number so the rider can reach you." };
    return { ok: true, name: input.name?.trim() || account.name?.trim() || "", email: account.email.toLowerCase(), phone };
  }

  const name = input.name?.trim() ?? "";
  const email = input.email?.trim().toLowerCase() ?? "";
  const missing = [name.length < 2 && "name", !typedPhone && "phone number", !email && "email"].filter(Boolean);
  if (missing.length > 0) {
    return { ok: false, message: `Please add your ${missing.join(", ").replace(/, ([^,]*)$/, " and $1")} so we can reach you about your order.` };
  }
  return { ok: true, name, email, phone: typedPhone };
}
