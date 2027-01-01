import "server-only";
import type { RowDataPacket } from "mysql2/promise";
import { requireAdmin } from "./auth";
import { decodeEnquiryDetails, getEnquiryPool } from "@/lib/enquiries/db";
import { getLondonDateRanges } from "./date-ranges";
import type { EnquiryRow } from "./enquiries";

export async function getAdminOverview() {
  const user = await requireAdmin();
  try {
    const client = await getEnquiryPool().getConnection();
    try {
      await client.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
      await client.query("START TRANSACTION READ ONLY");
      const ranges = getLondonDateRanges();
      const [rows] = await client.execute<(RowDataPacket & { total: number; today: number; this_week: number; this_month: number })[]>(`
        SELECT COUNT(*) AS total,
          COALESCE(SUM(created_at >= ? AND created_at < ?), 0) AS today,
          COALESCE(SUM(created_at >= ? AND created_at < ?), 0) AS this_week,
          COALESCE(SUM(created_at >= ? AND created_at < ?), 0) AS this_month
        FROM enquiries
      `, [...ranges.today, ...ranges.week, ...ranges.month]);
      const [recent] = await client.query<EnquiryRow[]>(`SELECT id, type, full_name, phone, email, message, details, status, source, created_at
        FROM enquiries ORDER BY created_at DESC, id DESC LIMIT 5`);
      await client.commit();
      const row = rows[0];
      return { user, data: { total: Number(row.total), today: Number(row.today), thisWeek: Number(row.this_week), thisMonth: Number(row.this_month), recent: recent.map(entry => ({ ...entry, details: decodeEnquiryDetails(entry.details) })) } };
    } catch (error) {
      await client.rollback();
      throw error;
    } finally { client.release(); }
  } catch { return { user, data: null }; }
}
