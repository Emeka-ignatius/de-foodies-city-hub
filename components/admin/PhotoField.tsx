"use client";

import React, { useState } from "react";

const ghost = "px-3 py-1.5 rounded-lg bg-neutral-800 text-neutral-200 text-xs font-bold hover:bg-neutral-700 disabled:opacity-50";
const danger = "text-xs font-bold text-red-400 hover:underline disabled:opacity-50";

/** Upload a photo (admins only, JPG/PNG/WebP under 4MB) and get back its public link. */
export const PhotoField: React.FC<{ value: string; onChange: (url: string) => void; onError: (m: string) => void }> = ({ value, onChange, onError }) => {
  const [uploading, setUploading] = useState(false);

  const upload = async (file: File) => {
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/admin/upload", { method: "POST", body });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Upload failed. Please try again.");
      onChange(json.url);
    } catch (e) {
      onError(e instanceof Error ? e.message : "Upload failed. Please try again.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex items-center gap-3">
      {value ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={value} alt="" className="h-16 w-16 rounded-lg object-cover border border-neutral-700" />
      ) : (
        <div className="h-16 w-16 rounded-lg border border-dashed border-neutral-700 text-[10px] text-neutral-500 flex items-center justify-center text-center">No photo</div>
      )}
      <div className="space-y-1">
        <label className={`${ghost} relative inline-block cursor-pointer`}>
          {uploading ? "Uploading…" : value ? "Change photo" : "Upload photo"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            disabled={uploading}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) upload(f);
            }}
          />
        </label>
        {value && (
          <button type="button" className={`${danger} block`} onClick={() => onChange("")}>
            Remove photo
          </button>
        )}
      </div>
    </div>
  );
};

