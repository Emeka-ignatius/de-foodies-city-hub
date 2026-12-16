import { classifyVisit, type Visit } from "./attribution";
import { normalizeCode } from "./promo-terms";

/**
 * Remembers, on the customer's own device, where they came from and any promo code in the link they opened.
 * Nothing is sent anywhere until they place an order. Every function survives private windows (no storage).
 */
const VISIT_KEY = "dfch-visit";
const CODE_KEY = "dfch-code";
const KEEP_MS = 30 * 24 * 60 * 60 * 1000;

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const v = JSON.parse(raw) as T & { at?: number };
    if (!v.at || Date.now() - v.at > KEEP_MS) {
      localStorage.removeItem(key);
      return null;
    }
    return v;
  } catch {
    return null;
  }
}

function write(key: string, value: object) {
  try {
    localStorage.setItem(key, JSON.stringify({ ...value, at: Date.now() }));
  } catch {
    /* private window: we just won't know the source */
  }
}

/** Call once per page load. The latest KNOWN source wins; a later direct visit doesn't erase "came from Instagram". */
export function rememberVisit(): { newCode: string | null } {
  const visit = classifyVisit({
    search: window.location.search,
    referrer: document.referrer,
    userAgent: navigator.userAgent,
    host: window.location.host,
    path: window.location.pathname,
  });
  if (visit) write(VISIT_KEY, visit);

  const code = normalizeCode(new URLSearchParams(window.location.search).get("code"));
  if (!code) return { newCode: null };
  const isNew = savedCode() !== code;
  write(CODE_KEY, { code });
  return { newCode: isNew ? code : null };
}

export function currentVisit(): Visit | undefined {
  const v = read<Visit>(VISIT_KEY);
  return v ? { source: v.source, medium: v.medium, campaign: v.campaign, landing: v.landing } : undefined;
}

/** The code from the link they opened (or typed earlier), waiting to be used at checkout. */
export const savedCode = () => read<{ code: string }>(CODE_KEY)?.code ?? null;
export const saveCode = (code: string) => write(CODE_KEY, { code });
export function forgetCode() {
  try {
    localStorage.removeItem(CODE_KEY);
  } catch {
    /* nothing to forget */
  }
}
