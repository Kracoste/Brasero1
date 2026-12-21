import { createClient as createSupabaseJsClient, type SupabaseClient } from '@supabase/supabase-js';

let publicClient: SupabaseClient | null = null;

/**
 * Client Supabase public (clé anon, sans cookies ni session).
 *
 * À utiliser pour les lectures publiques (produits, articles publiés…) dans les pages
 * qui doivent rester statiques / ISR : contrairement à `@/lib/supabase/server`, il ne lit
 * pas les cookies, donc Next.js peut pré-générer la page et la resservir depuis le cache
 * (HTML complet dès la première réponse, meilleur pour le SEO et la vitesse).
 */
export function getPublicSupabaseClient(): SupabaseClient {
  if (publicClient) return publicClient;
  publicClient = createSupabaseJsClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  return publicClient;
}
