import type { AndroidEnquiriesTable } from "./types";

export const ANDROID_ENQUIRIES_PAGE_SIZE = 20;

export function paginateAndroidEnquiries(table: AndroidEnquiriesTable, values: string[]) {
  const total = table.rows.length;
  const pageCount = Math.max(1, Math.ceil(total / ANDROID_ENQUIRIES_PAGE_SIZE));
  const requested = values.length === 1 && /^[1-9]\d{0,8}$/.test(values[0]) ? Number(values[0]) : 1;
  const page = Math.min(requested, pageCount);
  return { headers: table.headers, rows: table.rows.slice((page - 1) * ANDROID_ENQUIRIES_PAGE_SIZE, page * ANDROID_ENQUIRIES_PAGE_SIZE), total, page, pageCount };
}
