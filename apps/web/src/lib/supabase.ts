import { createClient } from '@supabase/supabase-js';
import { supabaseAnonKey, supabaseUrl } from './config';

// Capture the URL before Supabase Auth processes it: during a password reset
// the SDK exchanges the token, fires PASSWORD_RECOVERY and then clears the
// hash. Remembering the original parameters keeps the reset form visible even
// if the hash is gone before React mounts.
export const initialUrlAuthParams: { hash: string; search: string } = {
  hash: window.location.hash,
  search: window.location.search,
};

// The app only calls Supabase when isSupabaseConfigured is true. Creating the
// client with placeholder values does not hit the network.
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
