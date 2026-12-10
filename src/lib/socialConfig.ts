// Public OAuth client IDs for Sign in with Google (Google Cloud project "Allbody Plus").
// These are not secrets: they ship inside the app. Supabase checks Google ID tokens against the web client.
// Google sign-in is Android-only for now: on iPhone the Google SDK adds a nonce the free library can't
// hand to Supabase, so iPhone users get Apple and email. The iOS client is ready for when that changes.
export const GOOGLE_WEB_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '836101295745-mp473hs2sibam5p03d0u2jlgv9h20d3t.apps.googleusercontent.com';
export const GOOGLE_IOS_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || '836101295745-9h2bo9bkd854n7e5unt1cmgqt11t3185.apps.googleusercontent.com';

export type SocialProvider = 'apple' | 'google';
export type SocialMode = 'link' | 'signin';

/** What a finished Apple or Google sign-in hands back to the screen. */
export type SocialResult = { cancelled: true } | { cancelled: false; name: string | null };
