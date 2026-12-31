function read(value: string | undefined): string {
  return (value ?? '').trim();
}

function isPlaceholder(value: string): boolean {
  return (
    value.length === 0 ||
    value.startsWith('REPLACE_') ||
    value.startsWith('YOUR_') ||
    value.includes('YOUR-PROJECT')
  );
}

const env = import.meta.env;
const rawUrl = read(env.VITE_SUPABASE_URL);
const rawKey = read(env.VITE_SUPABASE_ANON_KEY);

/** Supabase project URL. Placeholder keeps createClient valid without config. */
export const supabaseUrl = isPlaceholder(rawUrl)
  ? 'https://YOUR-PROJECT.supabase.co'
  : rawUrl.replace(/\/+$/, '');

/** Public publishable/anon key. Safe to ship: access is controlled by row level security. */
export const supabaseAnonKey = isPlaceholder(rawKey) ? 'YOUR_SUPABASE_PUBLISHABLE_KEY' : rawKey;

/** True when both Supabase values are present and not placeholders. */
export const isSupabaseConfigured = !isPlaceholder(rawUrl) && !isPlaceholder(rawKey);
