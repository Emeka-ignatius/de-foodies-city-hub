"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  createCategoryAction,
  createDishAction,
  createGroupAction,
  createOptionAction,
  deleteCategoryAction,
  deleteDishAction,
  deleteGroupAction,
  deleteOptionAction,
  setDishAvailableAction,
  updateCategoryAction,
  updateDishAction,
  updateGroupAction,
  updateOptionAction,
} from "@/actions/catalog-admin";
import { unwrap, type ActionResult } from "@/lib/action-result";
import type { CatalogCategory, CatalogDish, CatalogGroup } from "@/lib/catalog-service";

const field = "h-10 px-3 rounded-lg bg-neutral-950 border border-neutral-700 text-white text-sm focus:outline-none focus:border-[#F29F05]";
const card = "rounded-2xl border border-neutral-800 bg-neutral-900/60 p-6";
const btn = "px-4 py-2 rounded-lg bg-[#F29F05] text-[#2A0505] text-xs font-extrabold hover:bg-[#D98C00] disabled:opacity-50";
const ghost = "px-3 py-1.5 rounded-lg bg-neutral-800 text-neutral-200 text-xs font-bold hover:bg-neutral-700 disabled:opacity-50";
const danger = "text-xs font-bold text-red-400 hover:underline disabled:opacity-50";
const naira = (n: number) => `₦${n.toLocaleString("en-NG", { maximumFractionDigits: 2 })}`;

type Run = <T>(call: () => Promise<ActionResult<T>>, okText?: string | ((r: T) => string)) => Promise<boolean>;

// ───────────────────────── photo picker ─────────────────────────

const PhotoField: React.FC<{ value: string; onChange: (url: string) => void; onError: (m: string) => void }> = ({ value, onChange, onError }) => {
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
        <label className={`${ghost} inline-block cursor-pointer`}>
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

// ───────────────────────── dish form (add + edit) ─────────────────────────

interface DishDraft {
  title: string;
  description: string;
  basePrice: string;
  categoryId: string;
  imageUrl: string;
  prepTimeMinutes: string;
  /** Empty = automatic */
  packFee: string;
  isBentoCombo: boolean;
}

const draftOf = (d: CatalogDish | null, categoryId: string): DishDraft => ({
  title: d?.title ?? "",
  description: d?.description ?? "",
  basePrice: d ? String(d.basePrice) : "",
  categoryId: d?.categoryId ?? categoryId,
  imageUrl: d?.imageUrl ?? "",
  prepTimeMinutes: String(d?.prepTimeMinutes ?? 20),
  packFee: d?.packFee != null ? String(d.packFee) : "",
  isBentoCombo: d?.isBentoCombo ?? false,
});

const DishForm: React.FC<{
  dish: CatalogDish | null;
  categories: CatalogCategory[];
  busy: boolean;
  run: Run;
  onDone: () => void;
  onError: (m: string) => void;
}> = ({ dish, categories, busy, run, onDone, onError }) => {
  const [f, setF] = useState<DishDraft>(() => draftOf(dish, categories[0]?.id ?? ""));
  const set = <K extends keyof DishDraft>(k: K, v: DishDraft[K]) => setF((p) => ({ ...p, [k]: v }));

  const submit = async () => {
    const input = {
      title: f.title,
      description: f.description,
      basePrice: Number(f.basePrice.replace(/,/g, "")),
      categoryId: f.categoryId,
      imageUrl: f.imageUrl || null,
      prepTimeMinutes: Number(f.prepTimeMinutes),
      packFee: f.packFee.trim() === "" ? null : Number(f.packFee.replace(/,/g, "")),
      isBentoCombo: f.isBentoCombo,
    };
    const ok = await run(() => (dish ? updateDishAction(dish.id, input) : createDishAction(input)), dish ? "Dish saved" : `Added ${f.title.trim()}`);
    if (ok) onDone();
  };

  return (
    <div className="space-y-4">
      <PhotoField value={f.imageUrl} onChange={(u) => set("imageUrl", u)} onError={onError} />
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="text-xs text-neutral-400">
          Name
          <input className={`${field} block w-full mt-1`} value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Jollof Rice & Chicken" />
        </label>
        <label className="text-xs text-neutral-400">
          Category
          <select className={`${field} block w-full mt-1`} value={f.categoryId} onChange={(e) => set("categoryId", e.target.value)}>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-neutral-400">
          Price (₦)
          <input inputMode="decimal" className={`${field} block w-full mt-1`} value={f.basePrice} onChange={(e) => set("basePrice", e.target.value)} placeholder="4500" />
        </label>
        <label className="text-xs text-neutral-400">
          Prep time (minutes)
          <input inputMode="numeric" className={`${field} block w-full mt-1`} value={f.prepTimeMinutes} onChange={(e) => set("prepTimeMinutes", e.target.value)} />
        </label>
        <label className="text-xs text-neutral-400 sm:col-span-2">
          Takeaway pack charge per portion (₦)
          <input inputMode="numeric" className={`${field} block w-full mt-1`} value={f.packFee} onChange={(e) => set("packFee", e.target.value)} placeholder="Automatic" />
          <span className="mt-1 block text-[11px] text-neutral-500">
            Leave empty for automatic: combos and spaghetti plates ₦400, Turkey Rice Feast ₦600, salad ₦200, and loose items (rice scoops, proteins, extras) share one ₦400 pack per order. Type 0 if this dish needs no pack. Dine-in never pays for packs.
          </span>
        </label>
      </div>
      <label className="text-xs text-neutral-400 block">
        Description
        <textarea
          rows={2}
          maxLength={600}
          className="block w-full mt-1 px-3 py-2 rounded-lg bg-neutral-950 border border-neutral-700 text-white text-sm focus:outline-none focus:border-[#F29F05]"
          value={f.description}
          onChange={(e) => set("description", e.target.value)}
          placeholder="What's in it, how it's served…"
        />
      </label>
      <label className="flex items-center gap-2 text-xs text-neutral-300">
        <input type="checkbox" checked={f.isBentoCombo} onChange={(e) => set("isBentoCombo", e.target.checked)} />
        This is a combo (shown as a large card on the menu)
      </label>
      <div className="flex gap-2">
        <button type="button" className={btn} disabled={busy} onClick={submit}>
          {dish ? "Save dish" : "Add dish"}
        </button>
        <button type="button" className={ghost} onClick={onDone}>
          Cancel
        </button>
      </div>
    </div>
  );
};

// ───────────────────────── options editor ─────────────────────────

const GroupEditor: React.FC<{ group: CatalogGroup; busy: boolean; run: Run }> = ({ group, busy, run }) => {
  const [name, setName] = useState(group.name);
  const [required, setRequired] = useState(group.isRequired);
  const [min, setMin] = useState(String(group.minSelect));
  const [max, setMax] = useState(String(group.maxSelect));
  const [optName, setOptName] = useState("");
  const [optPrice, setOptPrice] = useState("0");

  useEffect(() => {
    setName(group.name);
    setRequired(group.isRequired);
    setMin(String(group.minSelect));
    setMax(String(group.maxSelect));
  }, [group]);

  const saveGroup = () => run(() => updateGroupAction(group.id, { name, isRequired: required, minSelect: Number(min), maxSelect: Number(max) }), "Saved");

  return (
    <div className="rounded-xl border border-neutral-800 bg-neutral-950/50 p-4 space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs text-neutral-400">
          Group name
          <input className={`${field} block w-40 mt-1`} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="flex items-center gap-2 text-xs text-neutral-300 h-10">
          <input type="checkbox" checked={required} onChange={(e) => setRequired(e.target.checked)} />
          Customer must choose
        </label>
        <label className="text-xs text-neutral-400">
          Fewest
          <input inputMode="numeric" className={`${field} block w-16 mt-1`} value={min} onChange={(e) => setMin(e.target.value)} />
        </label>
        <label className="text-xs text-neutral-400">
          Most
          <input inputMode="numeric" className={`${field} block w-16 mt-1`} value={max} onChange={(e) => setMax(e.target.value)} />
        </label>
        <button type="button" className={ghost} disabled={busy} onClick={saveGroup}>
          Save group
        </button>
        <button
          type="button"
          className={danger}
          disabled={busy}
          onClick={() => window.confirm(`Delete the “${group.name}” group and its options? Past orders are not affected.`) && run(() => deleteGroupAction(group.id), "Group deleted")}
        >
          Delete group
        </button>
      </div>

      <ul className="divide-y divide-neutral-800">
        {group.options.map((o) => (
          <OptionRow key={o.id} option={o} busy={busy} run={run} />
        ))}
        {group.options.length === 0 && <li className="py-2 text-xs text-neutral-500">No options yet.</li>}
      </ul>

      <div className="flex flex-wrap items-end gap-2">
        <input className={`${field} w-44`} value={optName} onChange={(e) => setOptName(e.target.value)} placeholder="Option, e.g. Extra chicken" aria-label="New option name" />
        <input inputMode="decimal" className={`${field} w-24`} value={optPrice} onChange={(e) => setOptPrice(e.target.value)} aria-label="Extra price" />
        <span className="text-xs text-neutral-500 pb-3">₦ extra</span>
        <button
          type="button"
          className={ghost}
          disabled={busy}
          onClick={async () => {
            if (await run(() => createOptionAction(group.id, optName, Number(optPrice.replace(/,/g, ""))))) {
              setOptName("");
              setOptPrice("0");
            }
          }}
        >
          Add option
        </button>
      </div>
    </div>
  );
};

const OptionRow: React.FC<{ option: CatalogGroup["options"][number]; busy: boolean; run: Run }> = ({ option, busy, run }) => {
  const [name, setName] = useState(option.name);
  const [price, setPrice] = useState(String(option.priceDelta));
  useEffect(() => {
    setName(option.name);
    setPrice(String(option.priceDelta));
  }, [option]);

  return (
    <li className="py-2 flex flex-wrap items-center gap-3">
      <input
        className={`${field} w-44`}
        value={name}
        aria-label="Option name"
        onChange={(e) => setName(e.target.value)}
        onBlur={() => name !== option.name && run(() => updateOptionAction(option.id, { name }), "Saved")}
      />
      <input
        inputMode="decimal"
        className={`${field} w-24`}
        value={price}
        aria-label="Extra price"
        onChange={(e) => setPrice(e.target.value)}
        onBlur={() => Number(price) !== option.priceDelta && run(() => updateOptionAction(option.id, { priceDelta: Number(price.replace(/,/g, "")) }), "Saved")}
      />
      <span className="text-xs text-neutral-500">₦ extra</span>
      <label className="flex items-center gap-2 text-xs text-neutral-300">
        <input type="checkbox" checked={option.isAvailable} disabled={busy} onChange={(e) => run(() => updateOptionAction(option.id, { isAvailable: e.target.checked }))} />
        Available
      </label>
      <button type="button" className={`${danger} ml-auto`} disabled={busy} onClick={() => run(() => deleteOptionAction(option.id), "Option deleted")}>
        Remove
      </button>
    </li>
  );
};

// ───────────────────────── dish row ─────────────────────────

const DishRow: React.FC<{
  dish: CatalogDish;
  categoryTitle: string;
  categories: CatalogCategory[];
  busy: boolean;
  run: Run;
  onError: (m: string) => void;
}> = ({ dish, categoryTitle, categories, busy, run, onError }) => {
  const [open, setOpen] = useState(false);
  const [groupName, setGroupName] = useState("");

  return (
    <li className="py-4">
      <div className="flex flex-wrap items-center gap-4">
        {dish.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={dish.imageUrl} alt="" className="h-12 w-12 rounded-lg object-cover" />
        ) : (
          <div className="h-12 w-12 rounded-lg bg-neutral-800" />
        )}
        <div className="min-w-0 flex-1">
          <p className="font-bold text-white truncate">
            {dish.title}
            {!dish.isAvailable && <span className="ml-2 text-[10px] font-bold text-[#CCC460]">HIDDEN</span>}
          </p>
          <p className="text-xs text-neutral-500">
            {categoryTitle} · {naira(dish.basePrice)}
            {dish.groups.length > 0 && ` · ${dish.groups.length} option group${dish.groups.length === 1 ? "" : "s"}`}
          </p>
        </div>
        <label className="flex items-center gap-2 text-xs text-neutral-300">
          <input type="checkbox" checked={dish.isAvailable} disabled={busy} onChange={(e) => run(() => setDishAvailableAction(dish.id, e.target.checked), e.target.checked ? "On the menu" : "Hidden from the menu")} />
          On the menu
        </label>
        <button type="button" className={ghost} onClick={() => setOpen((o) => !o)}>
          {open ? "Close" : "Edit"}
        </button>
      </div>

      {open && (
        <div className="mt-4 grid lg:grid-cols-2 gap-6 border-t border-neutral-800 pt-4">
          <div>
            <h3 className="text-sm font-extrabold text-white mb-3">Details</h3>
            <DishForm dish={dish} categories={categories} busy={busy} run={run} onDone={() => setOpen(false)} onError={onError} />
            <button
              type="button"
              className={`${danger} mt-4`}
              disabled={busy}
              onClick={() => {
                if (window.confirm(`Delete “${dish.title}”? If it has ever been ordered it is hidden instead, so past orders stay intact.`)) {
                  run(() => deleteDishAction(dish.id), (r) => (r.deactivatedOnly ? `${dish.title} has been ordered before, so it was hidden instead of deleted` : `Deleted ${dish.title}`));
                }
              }}
            >
              Delete dish
            </button>
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-white mb-1">Options &amp; extras</h3>
            <p className="text-xs text-neutral-500 mb-3">e.g. a “Protein” group with Chicken / Beef, or “Extras” with Plantain +₦500.</p>
            <div className="space-y-3">
              {dish.groups.map((g) => (
                <GroupEditor key={g.id} group={g} busy={busy} run={run} />
              ))}
              <div className="flex gap-2">
                <input className={`${field} w-48`} value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="New group, e.g. Extras" aria-label="New option group name" />
                <button
                  type="button"
                  className={ghost}
                  disabled={busy}
                  onClick={async () => {
                    if (await run(() => createGroupAction(dish.id, { name: groupName, isRequired: false, minSelect: 0, maxSelect: 5 }))) setGroupName("");
                  }}
                >
                  Add group
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </li>
  );
};

// ───────────────────────── page ─────────────────────────

export const CatalogAdmin: React.FC<{ categories: CatalogCategory[]; dishes: CatalogDish[] }> = ({ categories, dishes }) => {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState("");
  const [newCategory, setNewCategory] = useState("");

  const run: Run = async (call, okText) => {
    setBusy(true);
    setMsg(null);
    try {
      const r = unwrap(await call());
      if (okText) setMsg({ ok: true, text: typeof okText === "function" ? okText(r) : okText });
      router.refresh();
      return true;
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Something went wrong" });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const titleOf = useMemo(() => new Map(categories.map((c) => [c.id, c.title])), [categories]);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dishes.filter((d) => !q || d.title.toLowerCase().includes(q) || (titleOf.get(d.categoryId) ?? "").toLowerCase().includes(q));
  }, [dishes, query, titleOf]);

  return (
    <div className="space-y-6">
      {msg && <p className={`text-sm font-semibold ${msg.ok ? "text-[#F29F05]" : "text-red-400"}`}>{msg.text}</p>}

      <section className={card}>
        <h2 className="text-lg font-extrabold text-white mb-1">Categories</h2>
        <p className="text-xs text-neutral-500 mb-4">The sections customers browse by. Lower numbers show first.</p>
        <ul className="divide-y divide-neutral-800">
          {categories.map((c) => (
            <CategoryRow key={c.id} category={c} busy={busy} run={run} />
          ))}
          {categories.length === 0 && <li className="py-2 text-sm text-neutral-500">No categories yet. Add one before adding dishes.</li>}
        </ul>
        <div className="mt-4 flex gap-2">
          <input className={`${field} w-56`} value={newCategory} onChange={(e) => setNewCategory(e.target.value)} placeholder="e.g. Rice Dishes" aria-label="New category" />
          <button
            type="button"
            className={btn}
            disabled={busy}
            onClick={async () => {
              if (await run(() => createCategoryAction(newCategory), `Added ${newCategory.trim()}`)) setNewCategory("");
            }}
          >
            Add category
          </button>
        </div>
      </section>

      <section className={card}>
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <h2 className="text-lg font-extrabold text-white">Dishes ({dishes.length})</h2>
          <input className={`${field} w-56 ml-auto`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search dishes" aria-label="Search dishes" />
          <button type="button" className={btn} disabled={categories.length === 0 || adding} onClick={() => setAdding(true)}>
            + Add dish
          </button>
        </div>

        {adding && (
          <div className="mb-4 rounded-xl border border-[#F29F05]/40 p-4">
            <h3 className="text-sm font-extrabold text-white mb-3">New dish</h3>
            <DishForm dish={null} categories={categories} busy={busy} run={run} onDone={() => setAdding(false)} onError={(m) => setMsg({ ok: false, text: m })} />
          </div>
        )}

        <ul className="divide-y divide-neutral-800">
          {visible.map((d) => (
            <DishRow key={d.id} dish={d} categoryTitle={titleOf.get(d.categoryId) ?? ""} categories={categories} busy={busy} run={run} onError={(m) => setMsg({ ok: false, text: m })} />
          ))}
          {visible.length === 0 && <li className="py-6 text-sm text-neutral-500 text-center">{dishes.length === 0 ? "No dishes yet." : "No dishes match."}</li>}
        </ul>
        <p className="mt-4 text-xs text-neutral-500">
          New dishes appear on the menu at every branch straight away. Set branch prices and sold-out status in Menu &amp; Pricing.
        </p>
      </section>
    </div>
  );
};

const CategoryRow: React.FC<{ category: CatalogCategory; busy: boolean; run: Run }> = ({ category, busy, run }) => {
  const [title, setTitle] = useState(category.title);
  const [order, setOrder] = useState(String(category.displayOrder));
  useEffect(() => {
    setTitle(category.title);
    setOrder(String(category.displayOrder));
  }, [category]);

  return (
    <li className="py-3 flex flex-wrap items-center gap-3">
      <input
        className={`${field} w-48`}
        value={title}
        aria-label="Category name"
        onChange={(e) => setTitle(e.target.value)}
        onBlur={() => title !== category.title && run(() => updateCategoryAction(category.id, { title }), "Renamed")}
      />
      <input
        inputMode="numeric"
        className={`${field} w-16`}
        value={order}
        aria-label="Display order"
        onChange={(e) => setOrder(e.target.value)}
        onBlur={() => Number(order) !== category.displayOrder && run(() => updateCategoryAction(category.id, { displayOrder: Number(order) }), "Order saved")}
      />
      <label className="flex items-center gap-2 text-xs text-neutral-300">
        <input type="checkbox" checked={category.isFeatured} disabled={busy} onChange={(e) => run(() => updateCategoryAction(category.id, { isFeatured: e.target.checked }))} />
        Featured
      </label>
      <span className="text-xs text-neutral-500">
        {category.dishCount} dish{category.dishCount === 1 ? "" : "es"}
      </span>
      <button
        type="button"
        className={`${danger} ml-auto`}
        disabled={busy}
        onClick={() => window.confirm(`Delete the “${category.title}” category?`) && run(() => deleteCategoryAction(category.id), "Category deleted")}
      >
        Delete
      </button>
    </li>
  );
};
