import { serverConfig } from "@/lib/server-config";
// Set siteUrl in config/server-settings.json to the public website origin.
export const siteUrl = new URL(
  serverConfig.siteUrl || "http://localhost:3000",
).origin;
