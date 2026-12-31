import { NextResponse, type NextRequest } from "next/server";

const WEBSITE_HOSTS = new Set(["a2zmottesting.co.uk", "www.a2zmottesting.co.uk"]);

export function proxy(request: NextRequest) {
  const hostname = request.headers.get("host")?.split(":")[0].toLowerCase()
    || request.nextUrl.hostname;
  if (!WEBSITE_HOSTS.has(hostname)) return NextResponse.next();

  // The hosting proxy terminates TLS before forwarding to the Node server.
  const protocol = request.headers.get("x-forwarded-proto")?.split(",")[0].trim().toLowerCase()
    || request.nextUrl.protocol.replace(":", "");
  if (protocol !== "http" && hostname === "a2zmottesting.co.uk") return NextResponse.next();

  const destination = request.nextUrl.clone();
  destination.protocol = "https:";
  destination.hostname = "a2zmottesting.co.uk";
  destination.port = "";
  return NextResponse.redirect(destination, 308);
}
