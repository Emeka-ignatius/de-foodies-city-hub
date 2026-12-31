import React from "react";
import Link from "next/link";
import { getFirstOrderOffer, hasPaidOrder, offerLink, type FirstOrderOffer as Offer } from "@/lib/first-order-offer";
import { auth } from "@/auth";

export function FirstOrderOfferView({ offer }: { offer: Offer }) {
  return (
    <section aria-label="First order offer" className="max-w-7xl mx-auto px-5 lg:px-8 pt-4">
      <div
        className="flex flex-col gap-3 rounded-2xl px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
        style={{ background: "linear-gradient(135deg, #f7b52a 0%, #f29f05 60%, #e08e00 100%)", color: "#2a0505" }}>
        <div className="min-w-0">
          <p className="text-xs font-extrabold tracking-wide uppercase">First order offer</p>
          <p className="mt-0.5 text-base font-bold leading-snug sm:text-lg">
            {offer.description}
            {offer.endsLabel ? <span className="font-semibold opacity-80"> · ends {offer.endsLabel}</span> : null}
          </p>
          <p className="mt-1 text-sm">
            Use code{" "}
            <span className="rounded-md border-2 border-dashed px-2 py-0.5 font-mono font-extrabold tracking-wider" style={{ borderColor: "#590202" }}>
              {offer.code}
            </span>
          </p>
        </div>
        <Link
          href={offerLink(offer.code)}
          className="inline-flex h-11 shrink-0 items-center justify-center rounded-full px-6 text-sm font-extrabold whitespace-nowrap transition-transform hover:scale-[1.03] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
          style={{ background: "#590202", color: "#fff" }}>
          Claim my offer
        </Link>
      </div>
    </section>
  );
}

/** Server component. Renders nothing when no first-order code is live, or when this customer has already ordered. */
export async function FirstOrderOffer() {
  const offer = await getFirstOrderOffer();
  if (!offer) return null;
  const user = (await auth())?.user;
  if (user && (await hasPaidOrder({ userId: user.id, email: user.email }))) return null;
  return <FirstOrderOfferView offer={offer} />;
}
