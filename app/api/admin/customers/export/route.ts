import { NextRequest, NextResponse } from "next/server";
import { auth } from "../../../../../auth";
import { toCsv } from "../../../../../lib/csv";
import { filterSegment, parseSegment } from "../../../../../lib/win-back";
import { listWinBackCustomers } from "../../../../../lib/win-back-service";

export const dynamic = "force-dynamic";

/** Consenting past customers as a spreadsheet (ADMIN / SYSTEM_ADMIN): ?seg=all | lapsed14 | lapsed30 | oneTime | bigSpenders. */
export async function GET(req: NextRequest) {
  const role = (await auth())?.user?.role;
  if (role !== "ADMIN" && role !== "SYSTEM_ADMIN") {
    return NextResponse.json({ error: "Only admins can export customers." }, { status: 403 });
  }
  const seg = parseSegment(req.nextUrl.searchParams.get("seg"));
  const rows = filterSegment(await listWinBackCustomers(), seg);
  const stamp = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
  const csv = toCsv([
    ["Name", "Phone", "Email", "Paid orders", "Total spent (₦)", "Last order (Lagos)", "Days since", "Favourite dish"],
    ...rows.map((c) => [
      c.name,
      c.phone ? `+${c.phone}` : "",
      c.email,
      c.paidOrders,
      Math.round(c.totalSpent),
      new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(c.lastOrderAt),
      c.daysSince,
      c.favouriteItem,
    ]),
  ]);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="defoodies-customers-${seg}-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
