/**
 * Builds a CSV file that opens cleanly in Excel and Google Sheets. A cell that starts with = + - @ is prefixed with
 * an apostrophe, so text that came from a visitor's link can never run as a spreadsheet formula.
 */
export type Cell = string | number | null | undefined;

export function csvCell(value: Cell): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  let v = value;
  if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`;
  return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export function toCsv(rows: Cell[][]): string {
  // The BOM makes Excel read ₦ and other non-English characters correctly.
  return "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
