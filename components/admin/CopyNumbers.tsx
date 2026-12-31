"use client";

import React, { useState } from "react";

/** Copies the listed phone numbers (one per line) so they can be pasted into a WhatsApp broadcast list. */
export function CopyNumbers({ numbers }: { numbers: string[] }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      disabled={!numbers.length}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(numbers.join("\n"));
          setDone(true);
          setTimeout(() => setDone(false), 2000);
        } catch {
          window.prompt("Copy these numbers:", numbers.join(", "));
        }
      }}
      className="px-3 py-2 rounded-lg bg-neutral-800 text-neutral-200 text-xs font-bold hover:bg-neutral-700 disabled:opacity-50">
      {done ? "Copied ✓" : `Copy ${numbers.length} number${numbers.length === 1 ? "" : "s"}`}
    </button>
  );
}
