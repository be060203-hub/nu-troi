import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function sanitizeEnvValue(raw: string | undefined, keyName: string): string {
  let val = (raw || "").trim();
  // Strip accidental surrounding quotes
  val = val.replace(/^["']|["']$/g, "").trim();
  // Strip accidental `KEY_NAME=` prefix if the whole .env line was pasted
  const prefixRe = new RegExp(`^${keyName}\\s*=\\s*`, "i");
  val = val.replace(prefixRe, "").trim();
  // Strip stray leading `=` if copied starting from `=value`
  val = val.replace(/^=+/, "").trim();
  val = val.replace(/^["']|["']$/g, "").trim();
  return val;
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

const supabaseUrl = sanitizeEnvValue(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  "NEXT_PUBLIC_SUPABASE_URL"
);
const supabaseAnonKey = sanitizeEnvValue(
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  "NEXT_PUBLIC_SUPABASE_ANON_KEY"
);

export function isSupabaseConfigured(): boolean {
  return Boolean(isValidHttpUrl(supabaseUrl) && supabaseAnonKey);
}

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!cachedClient) {
    try {
      cachedClient = createClient(supabaseUrl, supabaseAnonKey);
    } catch {
      return null;
    }
  }
  return cachedClient;
}
