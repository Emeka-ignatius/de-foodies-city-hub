/**
 * Sets the kitchen's address and its map point (the Chowdeck pickup point, and the 🍲 pin on tracking).
 *
 *   pnpm db:kitchen "49 Olugbede St, Idimu, Lagos"            → shows where Google puts it (changes nothing)
 *   pnpm db:kitchen "49 Olugbede St, Idimu, Lagos" --save     → saves it on the active branch
 *   pnpm db:kitchen "49 Olugbede St, Idimu, Lagos" --save 2   → saves Google's 2nd match instead
 *
 * For a pin you've checked by hand, KITCHEN_LOCATION=lat,lng in the environment overrides all of this.
 */
import "dotenv/config";
import { db } from "../lib/db";
import { geocodeAddress } from "../lib/delivery-pricing";

async function main() {
  const args = process.argv.slice(2);
  const save = args.includes("--save");
  const address = args.find((a) => !a.startsWith("--") && !/^\d+$/.test(a));
  const pick = Number(args.find((a) => /^\d+$/.test(a)) ?? 1) - 1;
  if (!address) throw new Error('Usage: pnpm db:kitchen "<full kitchen address>" [--save] [match number]');

  const branches = await db.branch.findMany({ orderBy: { createdAt: "asc" } });
  console.log("Branches now:");
  for (const b of branches) console.log(`  ${b.isActive ? "●" : "○"} ${b.name} | ${b.address} | ${b.latitude ?? "?"}, ${b.longitude ?? "?"}`);

  const found = await geocodeAddress(address);
  console.log(`\nGoogle's matches for "${address}":`);
  found.forEach((p, i) => console.log(`  ${i + 1}. ${p.label}  →  ${p.lat}, ${p.lng}  https://maps.google.com/?q=${p.lat},${p.lng}`));

  const chosen = found[pick];
  if (!chosen) throw new Error(`There is no match number ${pick + 1}.`);
  const branch = branches.find((b) => b.isActive) ?? branches[0];
  if (!branch) throw new Error("No branch exists yet. Run pnpm db:bootstrap first.");

  if (!save) {
    console.log(`\nNothing saved. Open the link above to check match ${pick + 1}, then run again with --save.`);
    return;
  }
  await db.branch.update({ where: { id: branch.id }, data: { address, latitude: chosen.lat, longitude: chosen.lng } });
  console.log(`\nSaved on "${branch.name}": ${address} (${chosen.lat}, ${chosen.lng}).`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
