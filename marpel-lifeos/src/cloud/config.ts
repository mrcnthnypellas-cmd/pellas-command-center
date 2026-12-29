/** The app runs against a real server when these are set at build time, and as the browser-only prototype when they are not. */
export const CLOUD_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
export const CLOUD_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
export const CLOUD = !!(CLOUD_URL && CLOUD_KEY);
