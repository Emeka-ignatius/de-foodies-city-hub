import React from "react";
import { getGoogleReviews, ratingLabel, type GoogleReviewsData } from "@/lib/google-reviews";

/** Below this we don't boast: just a quiet "Leave us a review" link. The number is never rounded up or hidden. */
const SHOW_FROM = 4.0;

function Stars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex gap-0.5" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((n) => (
        <svg key={n} width="16" height="16" viewBox="0 0 24 24" fill={rating >= n - 0.25 ? "#F29F05" : "none"} stroke="#F29F05" strokeWidth="1.6" strokeLinejoin="round">
          <path d="m12 2.8 2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2 6.3 20.3l1.2-6.4L2.8 9.5l6.4-.8z" />
        </svg>
      ))}
    </span>
  );
}

const linkClass = "font-bold underline underline-offset-4 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 rounded";

export function GoogleReviewsView({ data, reviewUrl }: { data: GoogleReviewsData; reviewUrl: string | null }) {
  const leave = reviewUrl ? (
    <a href={reviewUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>
      Leave a review
    </a>
  ) : null;

  if (data.rating < SHOW_FROM) {
    return leave ? (
      <section aria-label="Reviews" className="mx-auto max-w-5xl px-4 py-6 text-center text-sm" style={{ color: "var(--brand-on-surface)" }}>
        Enjoyed your meal? {leave}
      </section>
    ) : null;
  }

  return (
    <section aria-labelledby="google-reviews-title" className="mx-auto max-w-5xl px-4 py-8">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <h2 id="google-reviews-title" className="text-xl font-extrabold" style={{ color: "var(--brand-on-surface)" }}>
          Loved by Lagos
        </h2>
        <p className="flex items-center gap-2 text-sm" style={{ color: "var(--brand-on-surface)" }}>
          <Stars rating={data.rating} />
          <span>
            <strong>{ratingLabel(data.rating)}</strong> from {data.count.toLocaleString("en-NG")} Google {data.count === 1 ? "review" : "reviews"}
          </span>
        </p>
      </div>

      {data.reviews.length > 0 && (
        <ul className="mt-4 grid gap-3 sm:grid-cols-3">
          {data.reviews.map((r, i) => (
            <li key={i} className="rounded-2xl border p-4 text-sm" style={{ borderColor: "rgba(89,2,2,0.15)", background: "rgba(255,255,255,0.6)", color: "#2a0505" }}>
              <Stars rating={r.rating} />
              <span className="sr-only">{r.rating} out of 5 stars</span>
              <p className="mt-2 leading-relaxed">&ldquo;{r.text}&rdquo;</p>
              <p className="mt-2 text-xs opacity-70">
                {r.author}
                {r.when ? ` · ${r.when}` : ""}
              </p>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs" style={{ color: "var(--brand-on-surface)" }}>
        <span className="opacity-70">Reviews from Google</span>
        {data.mapsUrl && (
          <a href={data.mapsUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>
            See all on Google Maps
          </a>
        )}
        {leave}
      </p>
    </section>
  );
}

/** Server component. Renders nothing at all unless Google gave us real data. */
export async function GoogleReviews() {
  const data = await getGoogleReviews();
  if (!data) return null;
  return <GoogleReviewsView data={data} reviewUrl={process.env.NEXT_PUBLIC_GOOGLE_REVIEW_URL || null} />;
}
