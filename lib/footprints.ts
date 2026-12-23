/**
 * Footprints in the browser: remembers this visit, collects the steps the visitor takes, and sends them in small
 * batches to our own server (app/api/fp). Anonymous: two random ids on the device, nothing personal.
 *
 * Never throws and never waits: tracking must not slow down or break ordering.
 */
import type { EventType, FootprintEvent } from "./footprints-events";
import { currentVisit } from "./visit-store";

const VISITOR_KEY = "dfch-vid";
const VISIT_KEY = "dfch-visit";
/** Away this long and the next page starts a new visit */
const VISIT_GAP_MS = 30 * 60 * 1000;
const ENDPOINT = "/api/fp";

let off = false;
let queue: FootprintEvent[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let signedIn = false;
let returning: boolean | null = null;

const randomId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

function store(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** This device's visitor id, and the current visit's id (a new one after 30 minutes away). */
export function visitIds(now = Date.now()): { visitId: string; visitorId: string } | null {
  if (typeof window === "undefined") return null;
  const s = store();
  if (!s) return null;
  let visitorId = s.getItem(VISITOR_KEY);
  if (!visitorId) {
    visitorId = randomId();
    s.setItem(VISITOR_KEY, visitorId);
    returning ??= false;
  } else {
    returning ??= true;
  }
  let visit: { id: string; at: number } | null = null;
  try {
    visit = JSON.parse(s.getItem(VISIT_KEY) ?? "null");
  } catch {
    visit = null;
  }
  if (!visit || typeof visit.id !== "string" || now - visit.at > VISIT_GAP_MS) visit = { id: randomId(), at: now };
  visit.at = now;
  s.setItem(VISIT_KEY, JSON.stringify(visit));
  return { visitId: visit.id, visitorId };
}

/** Staff browsing the site would muddle the numbers, so their visits aren't recorded. */
export function setFootprints(opts: { off: boolean; signedIn: boolean }) {
  off = opts.off;
  signedIn = opts.signedIn;
  if (off) queue = [];
}

function send(useBeacon: boolean) {
  if (timer) clearTimeout(timer);
  timer = null;
  if (off || queue.length === 0) return;
  const ids = visitIds();
  if (!ids) return;
  const visit = currentVisit();
  const body = JSON.stringify({
    s: ids.visitId,
    v: ids.visitorId,
    c: {
      screen: `${window.screen?.width ?? 0}x${window.screen?.height ?? 0}`,
      returning: returning ?? false,
      signedIn,
      source: visit?.source,
      medium: visit?.medium,
      campaign: visit?.campaign,
      landing: visit?.landing,
    },
    e: queue.splice(0, 40),
  });
  try {
    if (useBeacon && navigator.sendBeacon) navigator.sendBeacon(ENDPOINT, new Blob([body], { type: "application/json" }));
    else void fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
  } catch {
    // ignore
  }
  if (queue.length) schedule();
}

function schedule() {
  if (!timer) timer = setTimeout(() => send(false), 2000);
}

/** Records one step. Sent with the next batch (within ~2 seconds, or as the page is left). */
export function footprint(type: EventType, data: { path?: string; menuItemId?: string; label?: string; value?: number } = {}) {
  if (off || typeof window === "undefined") return;
  queue.push({ t: type, p: data.path, m: data.menuItemId, l: data.label, n: data.value === undefined ? undefined : Math.max(0, Math.round(data.value)) });
  // A purchase is the step that matters most: send it now rather than risk losing it.
  if (type === "purchase" || queue.length >= 20) send(false);
  else schedule();
}

/** Sends whatever is waiting, e.g. when the tab is hidden or closed. */
export const flushFootprints = () => send(true);
