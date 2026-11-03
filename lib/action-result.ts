/**
 * How server actions report problems a person can act on.
 *
 * Why this exists: in a production build Next.js hides the message of any error thrown from a server action
 * (the browser just gets a generic "An error occurred…"). So "Choose exactly 8 meals" or "That price must be
 * above zero" would only ever show in development. Expected problems are therefore thrown as UserFacingError
 * inside the action and turned into `{ ok: false, error }` by guard(), which survives the network intact.
 * Anything else (a real bug, a database error) is NOT converted: it still throws, gets logged, and the person
 * sees a generic message instead of internals.
 */

export class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserFacingError";
  }
}

export type ActionResult<T = void> = { ok: true; data: T } | { ok: false; error: string };

export async function guard<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (err) {
    if (err instanceof UserFacingError) return { ok: false, error: err.message };
    throw err;
  }
}

/** Client-side convenience: returns the data, or throws an Error carrying the readable message. */
export function unwrap<T>(result: ActionResult<T>): T {
  if (!result.ok) throw new Error(result.error);
  return result.data;
}
