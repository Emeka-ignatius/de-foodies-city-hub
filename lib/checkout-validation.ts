import { normalizePhone } from "./whatsapp";

export type CustomerField = "name" | "phone" | "email";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * Field-by-field checks for the "Your details" box, in the order they appear on the page.
 * The server applies the same rules (lib/order-contact.ts) because a form can always be skipped.
 * A guest must give name, phone and email; a signed-in customer's come from the account, so only a phone for the rider
 * is asked for (delivery) and any phone typed must be real.
 */
export function validateCustomer(
  c: { name: string; phone: string; email: string },
  opts: { signedIn: boolean; delivery: boolean }
): Partial<Record<CustomerField, string>> {
  const errors: Partial<Record<CustomerField, string>> = {};

  if (!opts.signedIn && c.name.trim().length < 2) errors.name = "Please enter your full name";

  if (!c.phone.trim()) {
    if (!opts.signedIn || opts.delivery) errors.phone = opts.delivery ? "Please add a phone number so the rider can reach you" : "Please add a phone number";
  } else if (!normalizePhone(c.phone)) {
    errors.phone = "That phone number doesn't look right";
  }

  if (!opts.signedIn) {
    if (!c.email.trim()) errors.email = "Please enter your email";
    else if (!EMAIL.test(c.email.trim()) || c.email.trim().length > 254) errors.email = "That email doesn't look right";
  }

  return errors;
}
