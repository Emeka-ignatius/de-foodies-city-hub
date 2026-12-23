import { NextRequest, NextResponse } from "next/server";
import { db } from "../../../lib/db";
import { hit, ipFrom } from "../../../lib/rate-limit";
import { cleanLabel, cleanSource } from "../../../lib/attribution";
import { FootprintBatchSchema, isBot, parseUserAgent } from "../../../lib/footprints-events";

export const dynamic = "force-dynamic";

const KEEP_DAYS = 180;
const MAX_BODY = 16 * 1024;

const none = () => new NextResponse(null, { status: 204 });

/** Vercel's location headers (city names arrive URL-encoded). Never the IP address itself. */
function place(h: Headers) {
  const read = (k: string) => {
    const v = h.get(k);
    if (!v) return null;
    try {
      return decodeURIComponent(v).slice(0, 60);
    } catch {
      return v.slice(0, 60);
    }
  };
  return { city: read("x-vercel-ip-city"), region: read("x-vercel-ip-country-region"), country: read("x-vercel-ip-country") };
}

/**
 * Saves a batch of footprints (lib/footprints.ts). Always answers 204 with no body, so a broken or blocked batch
 * never shows an error to a customer; problems go to the logs.
 */
export async function POST(req: NextRequest) {
  const ua = req.headers.get("user-agent") ?? "";
  if (isBot(ua)) return none();
  if (!hit(`fp:${ipFrom(req.headers)}`, { max: 120, windowMs: 60_000 })) return none();

  const raw = await req.text().catch(() => "");
  if (!raw || raw.length > MAX_BODY) return none();
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return none();
  }
  const parsed = FootprintBatchSchema.safeParse(json);
  if (!parsed.success) return none();
  const { s: visitId, v: visitorId, c, e: events } = parsed.data;

  try {
    const now = new Date();
    const views = events.filter((x) => x.t === "page_view").length;
    const { device, os, browser } = parseUserAgent(ua);
    await db.siteVisit.upsert({
      where: { id: visitId },
      create: {
        id: visitId,
        visitorId,
        isReturning: c?.returning === true,
        startedAt: now,
        lastSeenAt: now,
        device,
        os,
        browser,
        screen: c?.screen && /^\d{2,5}x\d{2,5}$/.test(c.screen) ? c.screen : null,
        ...place(req.headers),
        source: cleanSource(c?.source) ?? "direct",
        medium: cleanLabel(c?.medium) ?? null,
        campaign: cleanLabel(c?.campaign) ?? null,
        landingPage: c?.landing ?? events.find((x) => x.p)?.p ?? null,
        pageViews: views,
        signedIn: c?.signedIn === true,
      },
      update: { lastSeenAt: now, pageViews: { increment: views }, ...(c?.signedIn ? { signedIn: true } : {}) },
    });
    await db.siteVisitEvent.createMany({
      data: events.map((x) => ({ visitId, type: x.t, path: x.p ?? null, menuItemId: x.m ?? null, label: x.l ?? null, value: x.n ?? null })),
    });

    // Now and then, forget visits older than 180 days (their steps go with them).
    if (Math.random() < 0.01) {
      await db.siteVisit.deleteMany({ where: { lastSeenAt: { lt: new Date(now.getTime() - KEEP_DAYS * 24 * 60 * 60 * 1000) } } });
    }
  } catch (err) {
    console.error("[footprints] couldn't save a batch:", err);
  }
  return none();
}
