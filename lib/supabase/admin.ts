import { createClient as createSupabaseClient } from "@supabase/supabase-js"

// Client con la service role: bypassa le RLS. Usalo SOLO in server actions,
// dopo aver verificato l'utente, e solo per scritture che gli utenti non
// possono fare direttamente (es. la cache condivisa `anime`).
// La chiave non deve mai avere il prefisso NEXT_PUBLIC_.
export function createAdminClient() {
  if (typeof window !== "undefined") {
    throw new Error("The admin client can only be used on the server")
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url || !serviceRoleKey) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured")
  }

  return createSupabaseClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  })
}
