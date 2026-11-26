import React from "react";
import { CatalogAdmin } from "../../../components/admin/CatalogAdmin";
import { getCatalog } from "../../../lib/catalog-service";

export const dynamic = "force-dynamic";

export default async function CatalogPage() {
  const { categories, dishes } = await getCatalog();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black text-white">Dishes &amp; Categories</h1>
        <p className="mt-1 text-sm text-neutral-400">
          Everything you sell: add dishes, photos, and options like extras or sizes. Changes show to customers immediately.
        </p>
      </div>
      <CatalogAdmin categories={categories} dishes={dishes} />
    </div>
  );
}
