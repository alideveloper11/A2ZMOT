import "server-only";
import settings from "@/config/server-settings.json";

// Application code uses this boundary to prevent imports into client components.
// Node setup scripts read the same JSON directly outside the Next.js runtime.
// Database credentials also come from this JSON in lib/database/config.mjs.
export const serverConfig = settings;
