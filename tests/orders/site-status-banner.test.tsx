import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SiteStatusBanner } from "../../components/SiteStatusBanner";
import { PrepTimeNote } from "../../components/PrepTimeNote";

const later = { kind: "later", at: "2026-12-25T09:00:00.000Z", atText: "tomorrow at 10am", note: "We're resting today." } as const;
const stopped = { kind: "stopped", at: null, atText: null, note: "" } as const;

describe("what customers read when the kitchen is paused", () => {
  it("says nothing when we're open", () => {
    expect(renderToStaticMarkup(<SiteStatusBanner status={{ kind: "open" }} />)).toBe("");
    expect(renderToStaticMarkup(<PrepTimeNote status={{ kind: "open" }} />)).toContain("ready in 45–60 mins");
  });

  it("a pause that takes orders says when we start cooking, and the timing promise follows it", () => {
    const html = renderToStaticMarkup(<SiteStatusBanner status={later} />);
    expect(html).toContain("We&#x27;re resting today. Order now and we&#x27;ll start cooking tomorrow at 10am.");
    const note = renderToStaticMarkup(<PrepTimeNote status={later} />);
    expect(note).toContain("We start cooking tomorrow at 10am");
    expect(note).not.toContain("Cooked fresh after you order");
  });

  it("a full stop says so, offers the menu, and drops the timing line", () => {
    const html = renderToStaticMarkup(<SiteStatusBanner status={stopped} />);
    expect(html).toContain("not taking orders right now");
    expect(html).toContain('role="alert"');
    expect(renderToStaticMarkup(<PrepTimeNote status={stopped} />)).toBe("");
  });
});
