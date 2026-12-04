import 'expo-sqlite/localStorage/install';
import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

// Public project settings. The publishable key is designed to ship inside the app;
// Row Level Security on every table is what protects members' data.
// A .env file can override these (e.g. to point at a staging project).
const DEFAULT_URL = 'https://gmqvntmhabvxouijcpby.supabase.co';
const DEFAULT_PUBLISHABLE_KEY = 'sb_publishable_XAQldlaew7ZS9Pv3CmAN6g_mrx79p3Y';

export const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || DEFAULT_URL;
const supabasePublishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || DEFAULT_PUBLISHABLE_KEY;

export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    storage: localStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Keep the session fresh only while the app is in the foreground.
AppState.addEventListener('change', (state) => {
  if (state === 'active') {
    supabase.auth.startAutoRefresh();
  } else {
    supabase.auth.stopAutoRefresh();
  }
});
