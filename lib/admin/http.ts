import { serverConfig } from "@/lib/server-config";
import "server-only";
import type { NextRequest } from "next/server";
import { matchesRequestOrigin } from "./request-origin.mjs";

export function isSameOrigin(request: NextRequest) {
  return matchesRequestOrigin(
    request.headers.get("origin"), request.nextUrl.origin, serverConfig.adminOrigin,
    process.env.NODE_ENV === "development",
  );
}

export function authJson(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

// Bound actual bytes read, including requests without a Content-Length header.
export async function readLoginBody(request: Request) {
  if (!request.body) throw new Error("Missing body");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 4096) {
        await reader.cancel();
        throw new Error("Request too large");
      }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
  } finally {
    reader.releaseLock();
  }
}
