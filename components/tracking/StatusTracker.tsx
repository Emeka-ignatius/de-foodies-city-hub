"use client";

import React, { useEffect, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { TrackingFulfillmentType, TrackingStatusStep } from "@/lib/types";

export interface StatusTrackerProps {
  fulfillmentType: TrackingFulfillmentType;
  currentStatus: TrackingStatusStep;
  estimatedMinutesRemaining: number;
  isDelayed: boolean;
  delayMessage?: string;
  cancellationReason?: string;
  justUpdated?: boolean;
  /** What is left of the 45–60 mins, e.g. "12–27 mins" or "almost ready" */
  readyText?: string;
  /** Cook-later orders not started yet: "Saturday at 10am" */
  scheduledText?: string;
  /** Delivery: kitchen time left + estimated ride, in minutes (early end) */
  etaMinutes?: number | null;
  /** Late end of the same estimate */
  etaMaxMinutes?: number | null;
  map?: { kitchen: { lat: number; lng: number } | null; customer: { lat: number; lng: number } | null } | null;
  courier?: { label: string | null; riderName: string | null; riderPhone: string | null } | null;
}

interface StepDefinition {
  key: TrackingStatusStep;
  label: string;
  icon: string;
  title: string;
  description: string;
}

export const StatusTracker: React.FC<StatusTrackerProps> = ({
  fulfillmentType,
  currentStatus,
  estimatedMinutesRemaining,
  isDelayed,
  delayMessage,
  cancellationReason,
  justUpdated = false,
  readyText,
  scheduledText,
  etaMinutes = null,
  etaMaxMinutes = null,
  map = null,
  courier = null,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const [mapLoaded, setMapLoaded] = useState(false);

  // Define linear steps per fulfillment type
  const getSteps = (): StepDefinition[] => {
    if (fulfillmentType === "pickup") {
      return [
        {
          key: "confirmed",
          label: "Confirmed",
          icon: "✓",
          title: "Order Confirmed",
          description: "We have received your order and sent it to the kitchen.",
        },
        {
          key: "preparing",
          label: "Preparing",
          icon: "🍴",
          title: "Preparing your order",
          description: "The kitchen is assembling your items with care.",
        },
        {
          key: "ready",
          label: "Ready for Pickup",
          icon: "🛍️",
          title: "Ready for Pickup",
          description: "Your order is hot, packed, and ready at the branch counter.",
        },
        {
          key: "delivered",
          label: "Picked Up",
          icon: "✨",
          title: "Order Picked Up",
          description: "Thank you for dining with De-Foodies City Hub!",
        },
      ];
    }

    if (fulfillmentType === "dine-in") {
      return [
        {
          key: "confirmed",
          label: "Confirmed",
          icon: "✓",
          title: "Order Confirmed",
          description: "We have received your table order.",
        },
        {
          key: "preparing",
          label: "Preparing",
          icon: "🍴",
          title: "Preparing your order",
          description: "The kitchen is preparing your dishes right now.",
        },
        {
          key: "ready",
          label: "Ready",
          icon: "🍽️",
          title: "Ready to serve",
          description: "Your order is ready and on its way to your table.",
        },
        {
          key: "delivered",
          label: "Served",
          icon: "✨",
          title: "Served",
          description: "Your order has been served. Enjoy your meal!",
        },
      ];
    }

    // Default: delivery (matching exact 5 steps from reference UI)
    return [
      {
        key: "confirmed",
        label: "Confirmed",
        icon: "✓",
        title: "Order Confirmed",
        description: "We have received your order and sent it to the kitchen.",
      },
      {
        key: "preparing",
        label: "Preparing",
        icon: "🍴",
        title: "Preparing your order",
        description: "The kitchen is assembling your items with care.",
      },
      {
        key: "ready",
        label: "Ready",
        icon: "🛍️",
        title: "Order Ready",
        description: "Your meal is packaged and waiting for dispatch.",
      },
      {
        key: "out_for_delivery",
        label: "Out for Delivery",
        icon: "🛵",
        title: "Out for Delivery",
        description: "Our delivery rider is on the way to your location.",
      },
      {
        key: "delivered",
        label: "Delivered",
        icon: "🏠",
        title: "Order Delivered",
        description: "Enjoy your meal! Thank you for ordering from De-Foodies.",
      },
    ];
  };

  const steps = getSteps();
  const currentIndex = steps.findIndex((s) => s.key === currentStatus);
  const currentStepDef =
    currentIndex !== -1
      ? steps[currentIndex]
      : steps[steps.length - 1] || steps[0];

  const isCancelled = currentStatus === "cancelled";

  // Map with the real kitchen and delivery points. Drawn only when we know them: no made-up pins or routes.
  const kitchenLat = map?.kitchen?.lat;
  const kitchenLng = map?.kitchen?.lng;
  const homeLat = map?.customer?.lat;
  const homeLng = map?.customer?.lng;
  useEffect(() => {
    const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || process.env.NEXT_PUBLIC_MAPTILER_KEY;
    const pts: { lngLat: [number, number]; icon: string; bg: string; label: string }[] = [];
    if (kitchenLat != null && kitchenLng != null) pts.push({ lngLat: [kitchenLng, kitchenLat], icon: "🍲", bg: "bg-[#F29F05]", label: "Our kitchen" });
    if (homeLat != null && homeLng != null) pts.push({ lngLat: [homeLng, homeLat], icon: "📍", bg: "bg-[#CCC460]", label: "Your address" });
    if (!mapContainerRef.current || mapRef.current || !token || pts.length === 0) return;

    try {
      mapboxgl.accessToken = token;
      const m = new mapboxgl.Map({
        container: mapContainerRef.current,
        style: "mapbox://styles/mapbox/dark-v11",
        center: pts[pts.length - 1].lngLat,
        zoom: 14,
        pitch: 35,
        interactive: true,
      });

      m.on("load", () => {
        setMapLoaded(true);
        for (const p of pts) {
          const el = document.createElement("div");
          el.className = `w-9 h-9 rounded-full ${p.bg} text-[#2A0505] flex items-center justify-center font-bold text-base shadow-lg border-2 border-[#680E0E]`;
          el.textContent = p.icon;
          el.setAttribute("aria-label", p.label);
          el.title = p.label;
          new mapboxgl.Marker(el).setLngLat(p.lngLat).addTo(m);
        }
        if (pts.length === 2) {
          // A straight dashed line between the two: shows the distance, not a road route.
          m.addSource("route", {
            type: "geojson",
            data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: pts.map((p) => p.lngLat) } },
          });
          m.addLayer({
            id: "route",
            type: "line",
            source: "route",
            layout: { "line-join": "round", "line-cap": "round" },
            paint: { "line-color": "#F29F05", "line-width": 4, "line-opacity": 0.85, "line-dasharray": [1.5, 1.5] },
          });
          const bounds = new mapboxgl.LngLatBounds(pts[0].lngLat, pts[0].lngLat).extend(pts[1].lngLat);
          // Extra room at the bottom: the card's fade covers the lower part of the map.
          m.fitBounds(bounds, { padding: { top: 60, left: 50, right: 50, bottom: 110 }, maxZoom: 15, duration: 0 });
        }
      });

      mapRef.current = m;
    } catch {
      // bad token or no WebGL: the stylised fallback stays (mapLoaded never became true)
    }

    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [kitchenLat, kitchenLng, homeLat, homeLng]);

  const kitchenStage = currentStatus === "confirmed" || currentStatus === "preparing";
  const etaText = etaMinutes != null ? `ETA ~${etaMinutes}–${Math.max(etaMaxMinutes ?? 0, etaMinutes + 5)} min` : null;

  return (
    <div
      className="theme-maroon rounded-2xl border border-[var(--glass-border)] overflow-hidden shadow-xl flex flex-col"
      style={{ background: "#680E0E" }}
    >
      {/* ── Top Half: Map View with ETA Badge and Bottom Gradient Fade ── */}
      <div className="relative h-[260px] sm:h-[300px] w-full bg-[#4A0101] overflow-hidden">
        {/* Mapbox container */}
        <div ref={mapContainerRef} className="w-full h-full absolute inset-0 z-0" />

        {/* Fallback stylized dark map simulation if map isn't loaded */}
        {!mapLoaded && (
          <div className="absolute inset-0 z-0 flex flex-col items-center justify-center bg-[#4A0101] overflow-hidden">
            {/* Stylized dark vector map grid pattern */}
            <div
              className="absolute inset-0 opacity-45"
              style={{
                backgroundImage: `radial-gradient(circle at 40% 50%, rgba(242,159,5,0.22) 0%, transparent 65%),
                  linear-gradient(to right, rgba(255,255,255,0.04) 1px, transparent 1px),
                  linear-gradient(to bottom, rgba(255,255,255,0.04) 1px, transparent 1px)`,
                backgroundSize: "100% 100%, 40px 40px, 40px 40px",
              }}
            />

            {/* Simulated map route line & markers */}
            <svg
              className="absolute inset-0 w-full h-full text-[var(--glass-border)] opacity-35"
              viewBox="0 0 800 240"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M 120 180 Q 320 60, 480 140 T 720 80"
                stroke="#F29F05"
                strokeWidth="4"
                strokeDasharray="6 6"
              />
              <circle cx="120" cy="180" r="10" fill="#F29F05" />
              <circle cx="480" cy="140" r="8" fill="#CCC460" />
              <circle cx="720" cy="80" r="10" fill="#F29F05" />
            </svg>
          </div>
        )}

        {/* Top-left badge: estimated arrival (only when we know both points) */}
        {!isCancelled && etaText && currentStatus !== "delivered" && (
          <div className="absolute top-4 left-4 z-20">
            <div
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-bold shadow-lg"
              style={{
                background: "rgba(0, 0, 0, 0.75)",
                border: "1px solid rgba(255, 255, 255, 0.12)",
                color: "#FFFFFF",
                backdropFilter: "blur(8px)",
              }}
            >
              <svg
                className="w-4 h-4 text-[#F29F05] shrink-0"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              <span>{etaText}</span>
            </div>
          </div>
        )}

        {/* Status update notification pill */}
        {justUpdated && !isCancelled && (
          <div className="absolute top-4 right-4 z-20 animate-bounce">
            <span
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold shadow-lg"
              style={{
                background: "#F29F05",
                color: "#2A0505",
              }}
            >
              ⚡ Status Updated
            </span>
          </div>
        )}

        {/* Smooth dark bottom gradient overlay seamlessly blending into the card below */}
        <div className="absolute bottom-0 inset-x-0 h-28 bg-gradient-to-t from-[#680E0E] via-[#680E0E]/80 to-transparent pointer-events-none z-10" />
      </div>

      {/* ── Bottom Half: Preparation Status & Horizontal 5-Step Timeline ── */}
      <div className="p-6 sm:p-8 pt-2 sm:pt-4 bg-[#680E0E] relative z-20 text-left">
        {isCancelled ? (
          /* Cancelled State */
          <div className="rounded-xl p-5 border border-red-500/30 bg-red-500/10 text-left">
            <div className="flex items-start gap-3.5">
              <span className="text-2xl mt-0.5">⚠️</span>
              <div>
                <h3 className="font-heading font-bold text-lg text-red-300">
                  Order Cancelled
                </h3>
                <p className="text-sm mt-1 text-red-200/80 leading-relaxed">
                  {cancellationReason ||
                    "This order was cancelled. Any authorized charges have been automatically refunded to your original payment method."}
                </p>
              </div>
            </div>
          </div>
        ) : (
          /* Active status heading, subtitle & ready badge */
          <div>
            <h2
              className="font-heading font-bold text-2xl sm:text-3xl tracking-tight leading-tight"
              style={{ color: "#FFFFFF" }}
            >
              {currentStepDef.title}
            </h2>

            <p
              className="text-sm sm:text-base mt-1.5 mb-4"
              style={{ color: "var(--brand-on-surface-muted)" }}
            >
              {fulfillmentType === "delivery" && courier?.label && !kitchenStage && currentStatus !== "delivered"
                ? `Chowdeck: ${courier.label}.`
                : currentStepDef.description}
            </p>

            {/* The Chowdeck rider, once one has accepted */}
            {courier?.riderName && currentStatus !== "delivered" && (
              <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl px-4 py-3" style={{ background: "rgba(0,0,0,0.25)", border: "1px solid rgba(255,255,255,0.12)" }}>
                <span className="text-2xl" aria-hidden="true">🛵</span>
                <span className="text-sm" style={{ color: "#FFFFFF" }}>
                  <span className="font-bold">{courier.riderName}</span>
                  <span className="block text-xs" style={{ color: "var(--brand-on-surface-muted)" }}>Your Chowdeck rider</span>
                </span>
                {courier.riderPhone && (
                  <a href={`tel:${courier.riderPhone}`} className="ml-auto rounded-full px-4 py-2 text-xs font-black" style={{ background: "#F29F05", color: "#2A0505" }}>
                    Call rider
                  </a>
                )}
              </div>
            )}

            {/* Time Estimate Badge per target UI */}
            <div className="mb-8 sm:mb-10">
              <span
                className="inline-block px-3.5 py-1.5 rounded-md text-xs font-black uppercase tracking-wider shadow-sm"
                style={{
                  background: "rgba(204, 196, 96, 0.15)",
                  color: "#CCC460",
                  border: "1px solid rgba(204, 196, 96, 0.35)",
                }}
              >
                {isDelayed && delayMessage
                  ? delayMessage
                  : scheduledText && currentStatus === "confirmed"
                    ? `COOKING STARTS ${scheduledText.toUpperCase()}`
                    : kitchenStage
                    ? readyText
                      ? readyText === "almost ready" ? "ALMOST READY" : `READY IN ${readyText.toUpperCase()}`
                      : `READY IN ~${estimatedMinutesRemaining} MINS`
                    : currentStatus === "delivered"
                      ? "DELIVERED"
                      : fulfillmentType === "delivery"
                        ? currentStatus === "out_for_delivery" ? "ON THE WAY" : "PACKED · WAITING FOR RIDER"
                        : "READY"}
              </span>
            </div>

            {/* ── Horizontal Stepper / Timeline matching exact UI ── */}
            <div className="pt-4 sm:pt-6 relative">
              {/* Connecting progress track behind steps on tablet/desktop */}
              <div className="hidden sm:block absolute top-10 left-10 right-10 h-1 bg-[#7A1E1C] z-0 rounded-full" />

              <div className="grid grid-cols-1 sm:grid-cols-5 gap-6 sm:gap-3 relative z-10">
                {steps.map((step, idx) => {
                  const isCompleted = idx < currentIndex;
                  const isActive = idx === currentIndex;
                  const isFuture = idx > currentIndex;

                  return (
                    <div
                      key={step.key}
                      className="flex sm:flex-col items-center sm:items-start gap-3.5 sm:gap-3 relative group"
                    >
                      {/* Connecting vertical line on mobile */}
                      {idx < steps.length - 1 && (
                        <div className="sm:hidden absolute top-10 left-5 bottom-[-24px] w-0.5 bg-[#7A1E1C] -z-10" />
                      )}

                      {/* Circle icon marker */}
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold transition-all duration-300 shrink-0 ${
                          isActive || isCompleted
                            ? "bg-[#F29F05] text-[#2A0505] ring-4 ring-[#F29F05]/20 shadow-md"
                            : "bg-[#7A1E1C] border border-white/10 text-gray-400"
                        }`}
                      >
                        {isCompleted ? "✓" : step.icon}
                      </div>

                      {/* Step label */}
                      <div className="flex flex-col">
                        <span
                          className={`text-xs sm:text-sm tracking-tight transition-colors ${
                            isActive
                              ? "font-bold text-white"
                              : isCompleted
                              ? "font-semibold text-white/90"
                              : "font-medium text-gray-400"
                          }`}
                        >
                          {step.label}
                        </span>

                        {/* Active indicator subtext on mobile */}
                        {isActive && (
                          <span
                            className="text-[11px] sm:hidden font-semibold mt-0.5"
                            style={{ color: "#F29F05" }}
                          >
                            Current Status
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
