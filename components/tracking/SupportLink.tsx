"use client";

import React, { useState } from "react";

export interface SupportLinkProps {
  orderNumber: string;
}

export const SupportLink: React.FC<SupportLinkProps> = ({ orderNumber }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [message, setMessage] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setTimeout(() => {
      setSubmitted(false);
      setIsOpen(false);
      setMessage("");
    }, 2000);
  };

  return (
    <>
      <div
        className="theme-maroon rounded-2xl p-5 sm:p-6 border border-[var(--glass-border)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl text-left"
        style={{ background: "#680E0E" }}
      >
        <div className="flex items-center gap-4">
          <div
            className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center shrink-0 border border-white/10"
            style={{ background: "rgba(255, 255, 255, 0.04)" }}
          >
            <span className="text-xl">🎧</span>
          </div>
          <div>
            <h4
              className="font-bold text-sm sm:text-base leading-snug"
              style={{ color: "#FFFFFF" }}
            >
              Need help with your order?
            </h4>
            <p className="text-xs sm:text-sm text-[var(--brand-on-surface-muted)] mt-0.5">
              Our support team is available 24/7.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="w-full sm:w-auto px-6 py-3 rounded-xl font-bold text-sm transition-all duration-200 border border-[var(--glass-border)] hover:bg-white/5 active:scale-95 text-center shrink-0"
          style={{
            background: "transparent",
            color: "#FFFFFF",
          }}
        >
          Contact Support
        </button>
      </div>

      {/* Support Modal */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm text-left">
          <div
            className="theme-maroon rounded-2xl p-6 sm:p-8 max-w-md w-full border border-[var(--glass-border)] shadow-2xl relative"
            style={{ background: "#680E0E" }}
          >
            <div className="flex items-center justify-between pb-4 border-b border-[var(--glass-border)]">
              <h3 className="font-heading font-bold text-lg text-white">
                Order Support #{orderNumber}
              </h3>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="text-gray-400 hover:text-white p-1 rounded-lg text-lg"
              >
                ✕
              </button>
            </div>

            {submitted ? (
              <div className="py-8 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-[#F29F05]/20 text-[#F29F05] flex items-center justify-center mx-auto text-xl font-bold">
                  ✓
                </div>
                <h4 className="font-heading font-bold text-base text-white">
                  Ticket Submitted
                </h4>
                <p className="text-sm text-gray-400">
                  Our dispatch & kitchen supervisor will contact you shortly.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-1.5">
                    Issue Topic
                  </label>
                  <select
                    className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-black/50 border border-[var(--glass-border)] text-white focus:outline-none focus:border-[#F29F05]"
                    defaultValue="delay"
                  >
                    <option value="delay">Order is running late</option>
                    <option value="address">Change delivery address / contact</option>
                    <option value="items">Question about items / allergies</option>
                    <option value="cancel">Request order cancellation</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-1.5">
                    Message
                  </label>
                  <textarea
                    rows={3}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Tell us how we can help with your order..."
                    required
                    className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-black/50 border border-[var(--glass-border)] text-white placeholder-gray-500 focus:outline-none focus:border-[#F29F05] resize-none"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    className="px-4 py-2 text-sm text-gray-400 hover:text-white font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl font-heading font-bold text-sm bg-[#F29F05] text-[#2A0505] hover:bg-[#FFB733] transition-colors"
                  >
                    Send to Support
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
};
