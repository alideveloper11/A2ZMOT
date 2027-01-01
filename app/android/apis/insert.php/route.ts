import { createHash, timingSafeEqual } from "node:crypto";
import { getEnquiryPool } from "@/lib/enquiries/db";
import { serverConfig } from "@/lib/server-config";

// The mobile app expects plain text with PHP's JSON content type and HTTP 200.
function legacyResponse(message: string) {
  return new Response(message, {
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return legacyResponse("Access Denied");
  }

  const password = form.get("password");
  if (password === null) return legacyResponse("Access Denied");

  const expected = serverConfig.androidEnquiriesApiPassword;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  if (!expected || typeof password !== "string" || !timingSafeEqual(digest(password), digest(expected))) {
    return legacyResponse("Access Denied #@#$%");
  }

  // Preserve the PHP validation order and allow empty strings, as it did.
  const fields = [
    ["email", "Email Not Set"],
    ["name", "name Not Set"],
    ["phone", "phone Not Set"],
    ["vehicle_identification", "vehicle_identification Not Set"],
  ] as const;
  for (const [field, message] of fields) {
    if (typeof form.get(field) !== "string") return legacyResponse(message);
  }
  const instructions = form.get("instructions") ?? "";
  if (typeof instructions !== "string") return legacyResponse("Unable to Insert. Please try again.");

  try {
    await getEnquiryPool().execute(
      `INSERT INTO app_data (name, email, phone, vehicle_identification, instructions)
       VALUES (?, ?, ?, ?, ?)`,
      [form.get("name"), form.get("email"), form.get("phone"), form.get("vehicle_identification"), instructions],
    );
    return legacyResponse("success");
  } catch {
    return legacyResponse("Unable to Insert. Please try again.");
  }
}
