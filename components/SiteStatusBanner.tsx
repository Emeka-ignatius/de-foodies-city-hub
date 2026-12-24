import { statusCopy, type SiteStatus } from "@/lib/branch-pause";

/**
 * Tells the customer the kitchen isn't cooking right now, in the same words on the menu, cart and checkout.
 * "later": they can still order and we cook it when we're back (amber). "stopped": no orders (red). Open: nothing.
 */
export function SiteStatusBanner({ status, className = "" }: { status: SiteStatus | null | undefined; className?: string }) {
  if (!status) return null;
  const copy = statusCopy(status);
  if (!copy) return null;
  const stopped = status.kind === "stopped";
  return (
    <div
      data-testid="site-status"
      role={stopped ? "alert" : "status"}
      className={`rounded-2xl px-5 py-4 flex items-start gap-4 border ${className}`}
      style={{
        background: stopped ? "rgba(248,113,113,0.1)" : "rgba(242,159,5,0.12)",
        borderColor: stopped ? "rgba(248,113,113,0.35)" : "rgba(242,159,5,0.4)",
      }}>
      <span
        className="h-10 w-10 shrink-0 rounded-full flex items-center justify-center text-lg font-black"
        style={{ background: stopped ? "rgba(248,113,113,0.2)" : "rgba(242,159,5,0.2)", color: stopped ? "var(--brand-error)" : "var(--brand-primary)" }}
        aria-hidden="true">
        {stopped ? "!" : "☾"}
      </span>
      <div>
        <p className="font-heading font-bold text-base" style={{ color: "var(--brand-on-surface)" }}>
          {copy.title}
        </p>
        <p className="text-xs sm:text-sm mt-0.5" style={{ color: "var(--brand-secondary-text)" }}>
          {copy.body}
        </p>
      </div>
    </div>
  );
}
