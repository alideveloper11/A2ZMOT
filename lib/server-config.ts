import "server-only";
import settings from "@/config/server-settings.json";

// Application code uses this boundary to prevent imports into client components.
// Node setup scripts read the same JSON directly outside the Next.js runtime.
export const serverConfig = {
  ...settings,
  databaseUrl: process.env.DATABASE_URL || settings.databaseUrl,
};
