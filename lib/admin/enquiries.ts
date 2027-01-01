import "server-only";
import type { RowDataPacket } from "mysql2/promise";
import { notFound, redirect } from "next/navigation";
import { getAdminUser } from "./auth";
import { decodeEnquiryDetails, getEnquiryPool } from "@/lib/enquiries/db";
import { normalizeEnquirySearch } from "./enquiry-search";

export const ENQUIRIES_PAGE_SIZE = 10;
export type EnquiryRow = RowDataPacket & {
  id: string; type: "contact" | "fleet"; full_name: string; phone: string; email: string; message: string;
  details: Record<string, unknown>; status: "NEW" | "IN_PROGRESS" | "CLOSED";
  source: "api" | "website"; created_at: Date;
};

export async function getAdminEnquiryPage(value: string | string[] | undefined, searchValue?: string | string[]) {
  // Authorize before opening a connection; request data is never cached.
  const user = await getAdminUser();
  if (!user) return { user: null, data: null };
  const requestedPage = typeof value === "string" && /^[1-9]\d{0,8}$/.test(value) ? Number(value) : 1;
  const search = normalizeEnquirySearch(searchValue);
  // Literal substring matching: SQL wildcards in user input have no special meaning.
  const compact = search.toLowerCase().replace(/[^a-z0-9]/g, "");
  const digits = search.replace(/\D/g, "");
  const phoneSearch = /^[+\d\s().-]+$/.test(search) ? digits : "";
  const values = search ? [search, search, search, compact, compact, phoneSearch, phoneSearch] : [];
  const where = search ? `WHERE (
    LOCATE(LOWER(?), LOWER(full_name)) > 0 OR LOCATE(LOWER(?), LOWER(email)) > 0
    OR LOCATE(LOWER(?), LOWER(phone)) > 0
    OR (? <> '' AND LOCATE(?, REGEXP_REPLACE(LOWER(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(details, '$.registration')), '')), '[^a-z0-9]', '')) > 0)
    OR (? <> '' AND LOCATE(?, REGEXP_REPLACE(phone, '[^0-9]', '')) > 0)
  )` : "";
  try {
    const client = await getEnquiryPool().getConnection();
    try {
      await client.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
      await client.query("START TRANSACTION READ ONLY");
      const [count] = await client.execute<(RowDataPacket & { count: number })[]>(`SELECT COUNT(*) AS count FROM enquiries ${where}`, values);
      const total = Number(count[0].count);
      const pageCount = Math.max(1, Math.ceil(total / ENQUIRIES_PAGE_SIZE));
      const page = Math.min(requestedPage, pageCount);
      const [rows] = await client.execute<EnquiryRow[]>(
        `SELECT id, type, full_name, phone, email, message, details, status, source, created_at
         FROM enquiries ${where} ORDER BY created_at DESC, id DESC LIMIT ${ENQUIRIES_PAGE_SIZE} OFFSET ${(page - 1) * ENQUIRIES_PAGE_SIZE}`,
        values,
      );
      await client.query("COMMIT");
      return { user, data: { entries: rows.map(row => ({ ...row, details: decodeEnquiryDetails(row.details) })), total, pageCount, page } };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally { client.release(); }
  } catch {
    // An unavailable database must not look like an empty inbox.
    return { user, data: null };
  }
}

export async function getAdminEnquiries(value: string | string[] | undefined, search?: string | string[]) {
  const result = await getAdminEnquiryPage(value, search);
  if (!result.user) redirect("/admin/login");
  return { user: result.user, data: result.data };
}

export async function getAdminEnquiry(id: string) {
  const user = await getAdminUser();
  if (!user) redirect("/admin/login");
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)) notFound();
  let entry: EnquiryRow | undefined;
  try {
    const [rows] = await getEnquiryPool().execute<EnquiryRow[]>(
      `SELECT id, type, full_name, phone, email, message, details, status, source, created_at
       FROM enquiries WHERE id = ?`, [id],
    );
    entry = rows[0] ? { ...rows[0], details: decodeEnquiryDetails(rows[0].details) } : undefined;
  } catch {
    return { user, entry: null };
  }
  if (!entry) notFound();
  return { user, entry };
}
