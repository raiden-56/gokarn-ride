import { z } from "zod";
import { isDemoMode } from "@/lib/demo/accounts";

// Public variables are inlined at build time, so they must be referenced
// explicitly (not via dynamic process.env[key] lookups).
// With no Supabase project configured the app runs as a self-contained demo
// (see src/lib/demo), so the Supabase variables are only required otherwise.
const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: isDemoMode ? z.string().optional().default("") : z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: isDemoMode ? z.string().optional().default("") : z.string().min(20),
  NEXT_PUBLIC_SITE_URL: z.url().default("http://localhost:3000"),
});

const vercelUrl = process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL;

export const publicEnv = publicSchema.parse({
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL || (vercelUrl ? `https://${vercelUrl}` : undefined),
});

export const siteUrl = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
export { isDemoMode };
