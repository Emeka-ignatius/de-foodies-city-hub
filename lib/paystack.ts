"use client";

interface PaystackOptions {
  key: string;
  email: string;
  amount: number; // Amount in Kobo (e.g. N1000 = 100000 kobo)
  currency?: string;
  ref: string;
  metadata?: Record<string, any>;
  onSuccess: (reference: string) => void;
  onClose: () => void;
}

/**
 * Loads Paystack Inline JS script dynamically and triggers
 * an in-page popup modal overlay without redirecting the browser.
 */
export function openPaystackModal(options: PaystackOptions): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined") {
      reject(new Error("Paystack modal can only be opened in browser environment."));
      return;
    }

    const scriptId = "paystack-inline-js-v2";

    const triggerPopup = () => {
      const PaystackPop = (window as any).PaystackPop;
      if (!PaystackPop) {
        reject(new Error("Paystack script failed to initialize properly."));
        return;
      }

      try {
        // 1. Paystack v2 API (new PaystackPop().newTransaction)
        if (typeof PaystackPop === "function" || typeof PaystackPop.prototype?.newTransaction === "function") {
          const popup = new PaystackPop();
          popup.newTransaction({
            key: options.key,
            email: options.email,
            amount: options.amount,
            currency: options.currency || "NGN",
            reference: options.ref,
            metadata: options.metadata || {},
            onSuccess: (transaction: { reference: string }) => {
              options.onSuccess(transaction?.reference || options.ref);
              resolve();
            },
            onCancel: () => {
              options.onClose();
              resolve();
            },
            onClose: () => {
              options.onClose();
              resolve();
            },
          });
          return;
        }

        // 2. Paystack v1 API Fallback (PaystackPop.setup)
        if (typeof PaystackPop.setup === "function") {
          const handler = PaystackPop.setup({
            key: options.key,
            email: options.email,
            amount: options.amount,
            currency: options.currency || "NGN",
            ref: options.ref,
            metadata: options.metadata || {},
            callback: (response: { reference: string }) => {
              options.onSuccess(response?.reference || options.ref);
              resolve();
            },
            onClose: () => {
              options.onClose();
              resolve();
            },
          });
          handler.openIframe();
          return;
        }

        reject(new Error("No supported Paystack popup method found."));
      } catch (err) {
        console.error("Paystack popup error:", err);
        reject(err);
      }
    };

    const existingScript = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (existingScript && (window as any).PaystackPop) {
      triggerPopup();
      return;
    }

    const script = document.createElement("script");
    script.id = scriptId;
    script.src = "https://js.paystack.co/v2/inline.js";
    script.async = true;
    script.onload = () => triggerPopup();
    script.onerror = () => {
      // Fallback to v1 if v2 fails
      const fallbackScript = document.createElement("script");
      fallbackScript.src = "https://js.paystack.co/v1/inline.js";
      fallbackScript.async = true;
      fallbackScript.onload = () => triggerPopup();
      fallbackScript.onerror = () => reject(new Error("Failed to load Paystack checkout script."));
      document.body.appendChild(fallbackScript);
    };
    document.body.appendChild(script);
  });
}
