"use client";

/**
 * FulfillmentSelector
 * Delivery / Pickup / Dine-in segmented control with conditional fields.
 * Calls back with the current fulfillment data whenever it changes.
 */

import React, { useState } from "react";
import { AddressSearch, type LocatedAddress } from "@/components/delivery/AddressSearch";
import { PREP_RANGE } from "@/lib/prep-time";

export type FulfillmentType = "DELIVERY" | "PICKUP" | "DINE_IN";

export interface FulfillmentData {
  type: FulfillmentType;
  // Delivery
  address?: string;
  /** Set once the address has been searched: signed map point, the courier picked and its fee */
  location?: LocatedAddress | null;
  aptFloor?: string;
  // Pickup
  branchId?: string;
  // Dine-in: the table is picked from the admin's list, never typed
  tableId?: string;
}

export interface BranchOption {
  id: string;
  name: string;
  address?: string;
  /** "Sat & Sun, 10am–8pm" */
  hoursText?: string;
  /** Cooking right now */
  open?: boolean;
  /** "Open now" / "Opens Saturday at 10am" */
  statusText?: string;
  /** When a closed branch starts cooking, e.g. "Saturday at 10am" */
  nextText?: string | null;
}

export interface TableOption {
  id: string;
  label: string;
  seats: number;
  /** available = free, occupied = in use by someone else, yours = in use by this customer (still selectable) */
  state: "available" | "occupied" | "yours";
}

interface Props {
  value: FulfillmentData;
  onChange: (data: FulfillmentData) => void;
  errors: Partial<Record<keyof FulfillmentData, string>>;
  /** Real, active branches (loaded on the server) */
  branches: BranchOption[];
  /** Tables at the chosen branch; null while loading */
  tables: TableOption[] | null;
  /** Which ways of ordering are switched on; with only one, the picker is hidden */
  allowedTypes: FulfillmentType[];
  /** The dishes in the cart: delivery goes to the nearest kitchen that can cook them all */
  menuItemIds?: string[];
}

const TABS: { id: FulfillmentType; label: string }[] = [
  { id: "DELIVERY", label: "Delivery" },
  { id: "PICKUP", label: "Pickup" },
  { id: "DINE_IN", label: "Dine-in" },
];

export function FieldWrapper({
  label,
  error,
  field,
  htmlFor,
  children,
}: {
  label: string;
  error?: string;
  /** Lets checkout scroll to (and focus) this field when it's the first thing missing */
  field?: string;
  htmlFor?: string;
  children: React.ReactNode;
}) {
  return (
    <div data-field={field}>
      <label
        htmlFor={htmlFor}
        className="block text-xs font-bold uppercase tracking-wider mb-1.5"
        style={{ color: "var(--brand-secondary-text)" }}
      >
        {label}
      </label>
      {children}
      {error && (
        <p
          className="mt-1 text-xs font-medium"
          style={{ color: "var(--brand-error)" }}
          role="alert"
        >
          {error}
        </p>
      )}
    </div>
  );
}

export function InputField({
  placeholder,
  value,
  onChange,
  hasError,
  type = "text",
  icon,
  id,
  autoComplete,
  disabled,
  maxLength,
}: {
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  hasError?: boolean;
  type?: string;
  icon?: React.ReactNode;
  id?: string;
  autoComplete?: string;
  disabled?: boolean;
  maxLength?: number;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <div
      className="flex items-center gap-3 px-4 py-3 rounded-xl transition-colors"
      style={{
        background: "var(--brand-surface-high)",
        border: `1px solid ${
          hasError
            ? "var(--brand-error)"
            : focused
              ? "var(--brand-primary)"
              : "var(--brand-outline-variant)"
        }`,
      }}
    >
      {icon && (
        <span style={{ color: "var(--brand-secondary-text)" }}>{icon}</span>
      )}
      <input
        id={id}
        type={type}
        placeholder={placeholder}
        value={value}
        autoComplete={autoComplete}
        disabled={disabled}
        maxLength={maxLength}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--brand-secondary-text)] disabled:opacity-70"
        style={{ color: "var(--brand-on-surface)" }}
      />
    </div>
  );
}

export const FulfillmentSelector: React.FC<Props> = ({
  value,
  onChange,
  errors,
  branches,
  tables,
  allowedTypes,
  menuItemIds,
}) => {
  const pickedBranch = branches.find((b) => b.id === value.branchId);
  // Dine-in needs a kitchen that's open now; pickup can be from a closed one, ready when it opens.
  const dineInBranches = branches.filter((b) => b.open !== false);
  const setType = (type: FulfillmentType) =>
    onChange({ ...value, type });

  const set = (key: keyof FulfillmentData, v: string) =>
    onChange({ ...value, [key]: v });

  return (
    <div
      className="rounded-2xl p-5"
      style={{
        background: "var(--brand-surface)",
        border: "1px solid var(--glass-border)",
      }}
    >
      <h3
        className="font-heading font-bold text-sm mb-4"
        style={{ color: "var(--brand-on-surface)" }}
      >
        How would you like your order?
      </h3>

      {/* Segmented tabs (hidden when delivery is the only option) */}
      {allowedTypes.length > 1 && <div
        className="flex rounded-xl p-1 mb-5"
        style={{ background: "var(--brand-surface-high)" }}
        role="tablist"
        aria-label="Fulfillment type"
      >
        {TABS.filter((t) => allowedTypes.includes(t.id)).map((tab) => {
          const isActive = value.type === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setType(tab.id)}
              className="flex-1 py-2 text-sm font-bold rounded-lg transition-all duration-200"
              style={{
                background: isActive ? "var(--brand-primary)" : "transparent",
                color: isActive
                  ? "var(--brand-on-primary)"
                  : "var(--brand-secondary-text)",
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>}

      {/* ── Delivery fields ── */}
      {value.type === "DELIVERY" && (
        <div className="space-y-4">
          <FieldWrapper label="Delivery Address" error={errors.address} field="address">
            <AddressSearch
              menuItemIds={menuItemIds}
              value={value.address ?? ""}
              onChange={(v) => set("address", v)}
              located={value.location ?? null}
              onLocated={(l) => onChange({ ...value, location: l })}
              placeholder="14 Adeola Odeku St, Victoria Island"
              inputClassName="h-12 rounded-xl px-4 text-sm outline-none focus:ring-2 focus:ring-[var(--brand-primary)] placeholder:text-[var(--brand-secondary-text)]"
              inputStyle={{
                background: "var(--brand-surface-high)",
                color: "var(--brand-on-surface)",
                border: `1px solid ${errors.address ? "var(--brand-error)" : "var(--brand-outline-variant)"}`,
              }}
              buttonStyle={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}
              tone={{ muted: "var(--brand-secondary-text)", error: "var(--brand-error)", accent: "var(--brand-on-surface)" }}
            />
          </FieldWrapper>

          <FieldWrapper label="Apt / Floor / Landmark" htmlFor="checkout-apt">
            <InputField
              id="checkout-apt"
              placeholder="Optional, e.g. Flat 4, opposite the pharmacy"
              value={value.aptFloor ?? ""}
              onChange={(v) => set("aptFloor", v)}
              maxLength={80}
            />
          </FieldWrapper>
        </div>
      )}

      {/* ── Pickup: every branch, with whether it's cooking now. A closed one gets the order ready when it opens. ── */}
      {value.type === "PICKUP" && (
        <FieldWrapper label="Pick up from" error={errors.branchId} field="branchId">
          <div className="grid gap-2" role="radiogroup" aria-label="Pick-up branch">
            {branches.map((b) => {
              const on = value.branchId === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => set("branchId", b.id)}
                  className="w-full text-left rounded-xl px-4 py-3 transition-colors"
                  style={{
                    background: on ? "var(--brand-surface-high)" : "transparent",
                    border: `${on ? 2 : 1}px solid ${on ? "var(--brand-primary)" : errors.branchId ? "var(--brand-error)" : "var(--brand-outline-variant)"}`,
                  }}
                >
                  <span className="flex items-start justify-between gap-3">
                    <span className="text-sm font-bold" style={{ color: "var(--brand-on-surface)" }}>
                      {b.name}
                    </span>
                    {b.statusText && (
                      <span className="shrink-0 text-[11px] font-bold" style={{ color: b.open ? "#22c55e" : "var(--brand-secondary-text)" }}>
                        {b.statusText}
                      </span>
                    )}
                  </span>
                  {b.address && (
                    <span className="mt-0.5 block text-xs" style={{ color: "var(--brand-secondary-text)" }}>
                      {b.address}
                    </span>
                  )}
                  {b.hoursText && b.hoursText !== "Every day" && (
                    <span className="mt-0.5 block text-xs" style={{ color: "var(--brand-secondary-text)" }}>
                      Cooks {b.hoursText}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {pickedBranch && pickedBranch.open === false && pickedBranch.nextText && (
            <p className="mt-2 text-xs font-bold" style={{ color: "var(--brand-primary)" }}>
              This kitchen is closed right now. Pay now and we&apos;ll start cooking {pickedBranch.nextText}, so it&apos;s ready about {PREP_RANGE} later.
            </p>
          )}
        </FieldWrapper>
      )}

      {/* ── Dine-in: open branches only ── */}
      {value.type === "DINE_IN" && (
        <div>
          <FieldWrapper label="Branch" error={errors.branchId} field="branchId">
            <div
              className="relative rounded-xl"
              style={{
                background: "var(--brand-surface-high)",
                border: `1px solid ${errors.branchId ? "var(--brand-error)" : "var(--brand-outline-variant)"}`,
              }}
            >
              <select
                value={value.branchId ?? ""}
                onChange={(e) => set("branchId", e.target.value)}
                className="w-full bg-transparent text-sm px-4 py-3 outline-none appearance-none pr-10"
                style={{ color: value.branchId ? "var(--brand-on-surface)" : "var(--brand-secondary-text)" }}
              >
                <option value="" disabled>
                  Select a branch…
                </option>
                {dineInBranches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              {/* chevron */}
              <svg
                className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                style={{ color: "var(--brand-secondary-text)" }}
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </div>
          </FieldWrapper>
        </div>
      )}

      {/* ── Dine-in: pick from the tables this branch has set up ── */}
      {value.type === "DINE_IN" && (
        <div className="mt-4">
          <FieldWrapper label="Choose your table" error={errors.tableId} field="tableId">
            {tables === null ? (
              <p className="text-sm" style={{ color: "var(--brand-secondary-text)" }}>
                Loading tables…
              </p>
            ) : tables.length === 0 ? (
              <p className="text-sm" style={{ color: "var(--brand-secondary-text)" }}>
                Dine-in isn&apos;t set up at this branch yet. Try pickup or delivery instead.
              </p>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2" role="radiogroup" aria-label="Tables">
                {tables.map((t) => {
                  const selected = value.tableId === t.id;
                  const taken = t.state === "occupied";
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={taken}
                      onClick={() => onChange({ ...value, tableId: t.id })}
                      className="rounded-xl px-2 py-3 text-center transition-all disabled:cursor-not-allowed"
                      style={{
                        background: selected ? "var(--brand-primary)" : "var(--brand-surface-high)",
                        color: selected ? "var(--brand-on-primary)" : "var(--brand-on-surface)",
                        border: `1px solid ${selected ? "var(--brand-primary)" : "var(--brand-outline-variant)"}`,
                        opacity: taken ? 0.4 : 1,
                      }}
                    >
                      <span className="block text-sm font-bold">{t.label}</span>
                      <span className="block text-[10px] font-semibold" style={{ opacity: 0.8 }}>
                        {taken ? "In use" : t.state === "yours" ? "Your table" : `${t.seats} seat${t.seats === 1 ? "" : "s"}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </FieldWrapper>
        </div>
      )}
    </div>
  );
};
