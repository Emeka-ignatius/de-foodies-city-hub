import React from "react";

interface SkeletonBentoCardProps {
  variant?: "hero" | "wide" | "standard";
  className?: string;
}

export const SkeletonBentoCard: React.FC<SkeletonBentoCardProps> = ({
  variant = "standard",
  className = "",
}) => {
  const isHero = variant === "hero";

  return (
    <div
      role="presentation"
      aria-hidden="true"
      className={`rounded-2xl overflow-hidden flex flex-col h-full ${className}`}
      style={{
        background: "var(--brand-surface)",
        border: "1px solid var(--glass-border)",
      }}
    >
      {/* Photo skeleton */}
      <div
        className={`
          w-full animate-pulse shrink-0
          ${isHero ? "h-64 sm:h-80" : "h-40"}
        `}
        style={{ background: "var(--brand-surface-high)" }}
      />

      {/* Content skeleton */}
      <div className="p-4 flex flex-col gap-3 flex-1">
        {/* Category label */}
        <div
          className="h-2.5 w-16 rounded animate-pulse"
          style={{ background: "var(--brand-surface-high)" }}
        />
        {/* Title */}
        <div
          className="h-4 rounded animate-pulse"
          style={{ background: "var(--brand-surface-high)", width: "70%" }}
        />
        {isHero && (
          <div
            className="h-3 rounded animate-pulse"
            style={{ background: "var(--brand-surface-high)", width: "90%" }}
          />
        )}
        {/* Price row */}
        <div className="mt-auto flex items-center justify-between pt-3" style={{ borderTop: "1px solid var(--brand-outline-variant)" }}>
          <div
            className="h-5 w-24 rounded animate-pulse"
            style={{ background: "var(--brand-surface-high)" }}
          />
          <div
            className="h-8 w-8 rounded-full animate-pulse"
            style={{ background: "var(--brand-surface-high)" }}
          />
        </div>
      </div>
    </div>
  );
};
