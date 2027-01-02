import type { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { authJson, isSameOrigin } from "@/lib/admin/http";
import { SESSION_COOKIE } from "@/lib/admin/auth";

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return authJson({ error: "Request origin is not allowed." }, 403);
  (await cookies()).set(SESSION_COOKIE, "", {
    httpOnly: true, secure: process.env.NODE_ENV === "production",
    sameSite: "strict", path: "/", maxAge: 0,
  });
  return authJson({ success: true });
}
