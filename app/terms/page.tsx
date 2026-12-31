import type { Metadata } from "next";
import Link from "next/link";
import { Bullets, LegalPage, type LegalSection } from "@/components/legal/LegalPage";
import { PREP_RANGE } from "@/lib/prep-time";
import { BRAND, businessFacts } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Terms and Conditions",
  description: `The terms for ordering food from ${BRAND.name}: how ordering, payment, cooking times, delivery, cancellations, refunds, promo codes and made-to-order requests work.`,
  alternates: { canonical: "/terms" },
};

// The contact details come from env vars, so render on request rather than at build time.
export const dynamic = "force-dynamic";

const UPDATED = "30 December 2026";

export default function TermsPage() {
  const f = businessFacts();
  const contact = (
    <>
      {f.whatsappUrl && (
        <>
          WhatsApp <a href={f.whatsappUrl} className="underline underline-offset-4">{f.phone}</a>
        </>
      )}
      {f.whatsappUrl && f.email && " or "}
      {f.email && <a href={`mailto:${f.email}`} className="underline underline-offset-4">{f.email}</a>}
      {!f.whatsappUrl && !f.email && <Link href="/contact" className="underline underline-offset-4">our Contact page</Link>}
    </>
  );

  const sections: LegalSection[] = [
    {
      id: "about",
      title: "About these terms",
      body: <p>These terms apply when you order from {BRAND.name} through our website. By placing an order you agree to them. If you do not agree, please do not order. Our <Link href="/privacy-policy" className="underline underline-offset-4">Privacy Policy</Link> explains how we handle your data.</p>,
    },
    {
      id: "ordering",
      title: "Ordering and prices",
      body: (
        <>
          <p>An order is accepted once your payment is confirmed. Prices are in naira and are shown on the menu. VAT (7.5%), takeaway packs and delivery are added at checkout, and you see the full total before you pay.</p>
          <p>We may change prices and the menu at any time, but the price you saw at checkout is the price you pay for that order. Dishes can sell out during the day; if something in your order is unavailable we will contact you to replace it or refund that item.</p>
          <p>Please give us a correct phone number and address. We are not responsible for a failed delivery caused by wrong or unreachable details.</p>
        </>
      ),
    },
    {
      id: "payment",
      title: "Payment",
      body: <p>Payments are taken online by Paystack. We never see or store your card details. Your bank or Paystack may apply their own checks or fees.</p>,
    },
    {
      id: "cooking",
      title: "Cooked to order: timing",
      body: <p>Our food is cooked fresh after you order. We estimate it will be ready in about {PREP_RANGE.replace(" mins", "")} minutes. This is an estimate, not a guarantee: busy periods, large orders and weather can make it longer. Delivery time is added on top of cooking time and depends on distance and traffic. You can follow your order on the tracking page.</p>,
    },
    {
      id: "delivery",
      title: "Delivery and pickup",
      body: (
        <>
          <p>We deliver within {f.city}. The delivery fee is calculated for your address at checkout. Someone must be available to receive the order at the address and phone number you give. If we cannot reach you after reasonable attempts, the order may be cancelled without a refund of food already cooked.</p>
          <p>For pickup, collect your order from the branch you chose. Food is best eaten soon after cooking, and we cannot be responsible for its condition after you collect or receive it.</p>
        </>
      ),
    },
    {
      id: "later",
      title: "Orders for later and made-to-order requests",
      body: (
        <>
          <p>If a kitchen is closed or resting, you may still be able to order and we will cook when it reopens. Checkout shows when that will be.</p>
          <p>Soups, stews, chicken and similar dishes on our <Link href="/soups" className="underline underline-offset-4">made-to-order page</Link> need shopping and longer cooking. We send you a costed list first and you pay only after you have agreed to it. Because we buy ingredients for you specifically, we may not be able to refund once shopping has started. Please give us as much notice as you can and confirm the date on WhatsApp.</p>
          <p>Catering requests are quoted separately and the quote sets out the terms for that event.</p>
        </>
      ),
    },
    {
      id: "cancel",
      title: "Cancellations and refunds",
      body: (
        <>
          <p>You can cancel an order until we start cooking it. Contact us as soon as possible on {contact}. Once cooking has started, we cannot cancel it.</p>
          <p>If we cannot fulfil your order, for example because an item is unavailable, we cancel it and refund you in full to the account you paid with through Paystack. If something is wrong with your order (missing, incorrect or not as it should be), tell us within a few hours of delivery and we will look into it and, where appropriate, replace or refund the affected items.</p>
          <p>Refunds usually reach you within a few working days, depending on your bank.</p>
        </>
      ),
    },
    {
      id: "allergies",
      title: "Allergies",
      body: <p>Our kitchen handles ingredients such as fish, shellfish, eggs, nuts, wheat and soy. We cannot guarantee any dish is free of an allergen. If you have an allergy, please contact us before you order.</p>,
    },
    {
      id: "promos",
      title: "Promo codes and offers",
      body: <p>Promo codes and offers are for the people and the period stated, cannot be exchanged for cash, and may be limited to one use per customer or to certain dishes. Unless the offer says otherwise, only one code can be used per order. We may withdraw a code that is misused or was issued by mistake.</p>,
    },
    {
      id: "accounts",
      title: "Accounts",
      body: <p>An account is optional. Keep your password private and tell us if you think someone else has used your account. You are responsible for activity on it.</p>,
    },
    {
      id: "use",
      title: "Acceptable use",
      body: (
        <>
          <p>Please do not:</p>
          <Bullets
            items={[
              "place false or prank orders, or use someone else's payment details without permission;",
              "abuse, threaten or harass our staff or riders;",
              "misuse promo codes or referrals, or create fake accounts to get offers;",
              "try to break, scrape or interfere with the website or its security.",
            ]}
          />
          <p>We may cancel orders and block access for anyone who does.</p>
        </>
      ),
    },
    {
      id: "liability",
      title: "Our responsibility",
      body: <p>We take care to prepare and deliver your food safely and on time. Nothing in these terms limits any right you have under Nigerian consumer protection law. Subject to that, we are not liable for indirect losses, or for delays caused by things outside our control such as traffic, weather, power cuts, strikes or problems with payment or network providers.</p>,
    },
    {
      id: "law",
      title: "Governing law and changes",
      body: <p>These terms are governed by the laws of the Federal Republic of Nigeria. We may update them from time to time; the version on this page when you order applies to that order.</p>,
    },
    {
      id: "contact",
      title: "Contact",
      body: <p>Questions about these terms or an order? Reach us on {contact}, or see our <Link href="/contact" className="underline underline-offset-4">Contact page</Link>.</p>,
    },
  ];

  return (
    <LegalPage
      title="Terms and Conditions"
      updated={UPDATED}
      intro={<p>The rules for ordering from {BRAND.name}. We have tried to keep them plain and short.</p>}
      sections={sections}
    />
  );
}
