import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import type { NextRequest } from "next/server";
import { authJson, isSameOrigin } from "@/lib/admin/http";
import { getEnquiryPool } from "@/lib/enquiries/db";
import { getAdminUser } from "@/lib/admin/auth";
import { reportServerError } from "@/lib/server-errors";

const columns = ["id", "name", "email", "phone", "vehicle_identification", "instructions", "date_time"] as const;
type Inquiry = RowDataPacket & Record<typeof columns[number], string | number | Date>;

export async function DELETE(request: NextRequest) {
  if (!isSameOrigin(request)) return authJson({ error: "Request origin is not allowed." }, 403);
  try {
    if (!await getAdminUser()) return authJson({ error: "Please sign in to clear enquiries." }, 401);
    const [result] = await getEnquiryPool().execute<ResultSetHeader>("DELETE FROM app_data");
    return authJson({ success: true, deletedCount: result.affectedRows });
  } catch (error) {
    reportServerError("android-portal-clear-enquiries", error);
    return authJson({ error: "Unable to clear enquiries. Please try again later." }, 503);
  }
}

export async function GET() {
  try {
    if (!await getAdminUser()) return authJson({ error: "Please sign in to view enquiries." }, 401);
    const [rows] = await getEnquiryPool().query<Inquiry[]>(
      `SELECT id, name, email, phone, vehicle_identification, instructions, date_time
       FROM app_data ORDER BY date_time DESC, id DESC`,
    );
    return authJson({
      success: true,
      data: {
        headers: columns,
        rows: rows.map(row => columns.map(column => row[column] instanceof Date
          ? row[column].toISOString().slice(0, 19).replace("T", " ") : String(row[column] ?? ""))),
      },
    });
  } catch (error) {
    reportServerError("android-portal-enquiries", error);
    return authJson({ error: "Unable to load enquiries. Please try again later." }, 503);
  }
}
