import { Capacitor } from "@capacitor/core";
import { nativeSessionStorage } from "./nativeBiometric";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error("VITE_SUPABASE_URL e VITE_SUPABASE_KEY são obrigatórias para executar o app.");
}

if(Capacitor.isNativePlatform()) { try { localStorage.removeItem("sb-"+new URL(supabaseUrl).hostname.split(".")[0]+"-auth-token"); } catch {} }
export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: { persistSession: true, ...(Capacitor.isNativePlatform()?{storage:nativeSessionStorage}:{}), autoRefreshToken: true, experimental: { passkey: true } },
});
