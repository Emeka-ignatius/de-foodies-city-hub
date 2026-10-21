"use client";

import React, { useState } from "react";
import { setBranchActiveAction } from "@/actions/kitchen";

export interface BranchStatusControllerProps {
  branchId: string;
  initialIsActive: boolean;
  branchName: string;
}

export const BranchStatusController: React.FC<BranchStatusControllerProps> = ({
  branchId,
  initialIsActive,
  branchName,
}) => {
  const [isActive, setIsActive] = useState<boolean>(initialIsActive);
  const [isUpdating, setIsUpdating] = useState<boolean>(false);

  const toggleBranchStatus = async () => {
    setIsUpdating(true);
    try {
      const res = await setBranchActiveAction(branchId, !isActive);
      setIsActive(res.isActive);
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-6 shadow-xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-bold text-white">Branch Operational State</h3>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                isActive
                  ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
                  : "bg-red-500/10 text-red-400 border border-red-500/30"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  isActive ? "bg-emerald-400 animate-pulse" : "bg-red-500"
                }`}
              />
              {isActive ? "OPEN & ACCEPTING ORDERS" : "CLOSED FOR INSTANT ORDERS"}
            </span>
          </div>
          <p className="mt-1 text-sm text-neutral-400">
            Target Location: <span className="text-white font-semibold">{branchName}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={toggleBranchStatus}
          disabled={isUpdating}
          className={`px-6 py-3 rounded-xl font-extrabold text-sm transition-all shadow-md ${
            isActive
              ? "bg-red-500/10 border border-red-500/40 text-red-400 hover:bg-red-500/20"
              : "bg-emerald-500 text-neutral-950 hover:bg-emerald-400"
          }`}
        >
          {isUpdating
            ? "Updating..."
            : isActive
            ? "🛑 Pause Branch Orders (Close)"
            : "▶️ Resume Branch Orders (Open)"}
        </button>
      </div>
    </div>
  );
};
