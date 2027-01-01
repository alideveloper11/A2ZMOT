import "server-only";
import settings from "@/config/server-settings.json";

// Application code uses this boundary to prevent imports into client components.
// Node setup scripts read the same JSON directly outside the Next.js runtime.
// Database environment overrides are resolved by lib/database/config.mjs.
export const serverConfig = settings;
