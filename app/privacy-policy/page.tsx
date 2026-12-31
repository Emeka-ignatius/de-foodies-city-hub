import type { Metadata } from "next";
import { Bullets, LegalPage, type LegalSection } from "@/components/legal/LegalPage";
import { BRAND, businessFacts } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `How ${BRAND.name} collects, uses and protects your personal data when you order food online in Lagos, and the rights you have under the Nigeria Data Protection Act 2023.`,
  alternates: { canonical: "/privacy-policy" },
};

// The contact details come from env vars, so render on request rather than at build time.
export const dynamic = "force-dynamic";

const UPDATED = "30 December 2026";

export default function PrivacyPolicyPage() {
  const f = businessFacts();
  const contact = (
    <>
      {f.email && (
        <>
          email <a href={`mailto:${f.email}`} className="underline underline-offset-4">{f.email}</a>
        </>
      )}
      {f.email && f.whatsappUrl && " or "}
      {f.whatsappUrl && (
        <>
          message us on WhatsApp at <a href={f.whatsappUrl} className="underline underline-offset-4">{f.phone}</a>
        </>
      )}
      {!f.email && !f.whatsappUrl && "use the details on our Contact page"}
    </>
  );

  const sections: LegalSection[] = [
    {
      id: "who",
      title: "Who we are",
      body: (
        <p>
          {BRAND.name} (&quot;we&quot;, &quot;us&quot;) is an online food ordering business in {f.city}, Nigeria, at {f.url.replace(/^https?:\/\//, "")}. We decide how and why your personal data is used when you order from us, which makes us the data controller.
        </p>
      ),
    },
    {
      id: "collect",
      title: "What we collect",
      body: (
        <>
          <p>When you order or use the site we collect:</p>
          <Bullets
            items={[
              "Order details: your name, phone number, email address, delivery address or pickup branch, the dishes you ordered and any notes you add.",
              "Account details, if you create an account: your email, name and a password (stored only in scrambled form, never in plain text).",
              "Payment status: whether a payment succeeded, the amount and a reference. Card and bank details are entered in Paystack's secure window and are never seen or stored by us.",
              "Messages you send us, for example on WhatsApp or through a request form (such as catering or made-to-order requests).",
              "Visit information: the device type (phone, tablet or computer), the pages you view, how you reached the site (for example an advert or a link), and your approximate city. We do not store your IP address.",
              "Marketing preferences: whether you agreed to receive offers from us.",
            ]}
          />
          <p>You can check out as a guest, so creating an account is optional.</p>
        </>
      ),
    },
    {
      id: "use",
      title: "How we use it",
      body: (
        <Bullets
          items={[
            "To take, cook, deliver and track your order, and to contact you about it (for example if we are running late or cannot reach your address).",
            "To process payments and refunds.",
            "To send order confirmations and status emails.",
            "To keep the site secure and prevent fraud and abuse.",
            "To understand how the site is used and whether our adverts work, so we can improve the menu and the site.",
            "To send you offers and promotions, only if you agreed to marketing messages. You can opt out at any time.",
            "To meet legal, tax and accounting obligations.",
          ]}
        />
      ),
    },
    {
      id: "basis",
      title: "Why we are allowed to use it",
      body: (
        <p>
          Under the Nigeria Data Protection Act 2023 (NDPA) we rely on: performing our contract with you (your order); our legitimate interests (running a secure site and measuring how it is used); legal obligations (records we must keep); and your consent (marketing messages and, where it applies, advertising cookies).
        </p>
      ),
    },
    {
      id: "cookies",
      title: "Cookies and analytics",
      body: (
        <>
          <p>We use cookies and similar storage to keep you signed in, remember your cart, and measure visits. We also use the Meta Pixel to measure the results of our Facebook and Instagram adverts and to show our adverts to people who may be interested. Meta may receive information about the pages you view on our site and the actions you take.</p>
          <p>You can clear cookies or block them in your browser settings. Some parts of the site, such as staying signed in, may not work if you do.</p>
        </>
      ),
    },
    {
      id: "share",
      title: "Who we share it with",
      body: (
        <>
          <p>We do not sell your personal data. We share it only with the services that help us run the business, who may process it in countries outside Nigeria:</p>
          <Bullets
            items={[
              "Paystack: payment processing.",
              "Resend: sending order and account emails.",
              "Vercel: hosting the website.",
              "Neon: storing our database.",
              "Meta (Facebook and Instagram): advertising and ad measurement.",
              "Delivery partners and our own riders: your name, phone number and address, only to deliver your order.",
            ]}
          />
          <p>We may also disclose data where the law requires it, for example to a court or a regulator.</p>
        </>
      ),
    },
    {
      id: "keep",
      title: "How long we keep it",
      body: (
        <>
          <p>We keep order and payment records for as long as the law requires for tax and accounting, normally up to six years. Account details are kept while your account is open. Visit information is kept only as long as it is useful for understanding how the site is used. Marketing details are kept until you opt out.</p>
          <p>When we no longer need data, we delete it or remove anything that identifies you.</p>
        </>
      ),
    },
    {
      id: "rights",
      title: "Your rights",
      body: (
        <>
          <p>Under the NDPA you have the right to:</p>
          <Bullets
            items={[
              "ask whether we hold data about you and get a copy of it;",
              "ask us to correct data that is wrong or incomplete;",
              "ask us to delete your data, where we have no legal reason to keep it;",
              "object to or ask us to restrict how we use your data, including for direct marketing;",
              "withdraw your consent at any time (this does not affect what we did before you withdrew it);",
              "receive your data in a common format to move to another provider; and",
              "complain to the Nigeria Data Protection Commission if you think we have handled your data wrongly.",
            ]}
          />
          <p>To use any of these rights, {contact}. We may need to confirm who you are first, and we aim to reply within 30 days.</p>
        </>
      ),
    },
    {
      id: "security",
      title: "Keeping it safe",
      body: <p>We use encrypted connections, restrict staff access to the data they need, and rely on Paystack for card payments. No system is completely secure, so please use a strong, unique password if you create an account.</p>,
    },
    {
      id: "children",
      title: "Children",
      body: <p>Our site is not meant for children under 13, and we do not knowingly collect their data.</p>,
    },
    {
      id: "changes",
      title: "Changes to this policy",
      body: <p>If we change this policy we will update the date at the top of this page. Please check it from time to time.</p>,
    },
    {
      id: "contact",
      title: "Contact us about your data",
      body: <p>For any question about this policy or your data, {contact}.</p>,
    },
  ];

  return (
    <LegalPage
      title="Privacy Policy"
      updated={UPDATED}
      intro={<p>This policy explains what personal data {BRAND.name} collects when you use our website and order food, what we do with it, and the choices you have.</p>}
      sections={sections}
    />
  );
}
