-- =============================================================================
-- VERROUILLAGE SÉCURITÉ — audit du 22/12/2026
-- À exécuter UNE FOIS dans Supabase → SQL Editor, APRÈS le déploiement du code
-- (la validation des codes promo lit désormais la table coupons côté serveur).
--
-- Principe : le site lit/écrit les données sensibles uniquement côté serveur
-- (clé service_role). La clé publique « anon » visible dans le navigateur ne doit
-- donner accès qu'aux contenus publics (produits, articles, recettes).
--
-- Le script est idempotent : il peut être relancé sans risque.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. CODES PROMO : plus lisibles publiquement
--    Avant : n'importe qui pouvait lister tous les codes promo actifs et leur valeur.
-- -----------------------------------------------------------------------------
DO $$
DECLARE p record;
BEGIN
  FOR p IN SELECT policyname, tablename FROM pg_policies
           WHERE schemaname = 'public' AND tablename IN ('coupons', 'coupon_uses')
  LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, p.tablename);
  END LOOP;
END $$;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_uses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.coupons, public.coupon_uses FROM anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. STATISTIQUES : vues réservées au serveur (dashboard admin)
--    Avant : visites, taux de conversion et nombre d'achats lisibles par tous.
-- -----------------------------------------------------------------------------
DO $$
DECLARE v record;
BEGIN
  FOR v IN SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = 'public' AND c.relkind IN ('v', 'm')
             AND c.relname IN ('analytics_overview', 'conversion_funnel', 'top_products_viewed',
                               'top_products_carted', 'visit_stats')
  LOOP
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', v.relname);
    EXECUTE format('GRANT SELECT ON public.%I TO service_role', v.relname);
  END LOOP;
END $$;

-- -----------------------------------------------------------------------------
-- 3. FONCTIONS (RPC) : appelables uniquement par le serveur
--    Avant : n'importe qui pouvait remettre à zéro ou épuiser le compteur d'un
--    code promo (increment_coupon_uses / cancel_coupon_reservation…) ou jouer
--    avec les réservations de stock.
-- -----------------------------------------------------------------------------
DO $$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS sig, p.prosecdef
           FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
           WHERE n.nspname = 'public'
             AND p.proname IN ('increment_coupon_uses', 'try_reserve_coupon', 'update_coupon_use_session',
                               'cancel_coupon_reservation', 'reserve_stock', 'release_reserved_stock',
                               'decrement_stock', 'cleanup_old_analytics')
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.sig);
    IF f.prosecdef THEN
      -- Bonne pratique pour les fonctions SECURITY DEFINER
      EXECUTE format('ALTER FUNCTION %s SET search_path = public', f.sig);
    END IF;
  END LOOP;
END $$;

-- -----------------------------------------------------------------------------
-- 4. NEWSLETTER : inscription uniquement via le serveur (/api/newsletter)
--    Avant : insertion directe possible avec la clé publique (spam de la liste).
-- -----------------------------------------------------------------------------
DO $$
DECLARE p record;
BEGIN
  FOR p IN SELECT policyname FROM pg_policies
           WHERE schemaname = 'public' AND tablename = 'newsletter_subscribers'
  LOOP
    EXECUTE format('DROP POLICY %I ON public.newsletter_subscribers', p.policyname);
  END LOOP;
END $$;
ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.newsletter_subscribers FROM anon, authenticated;

-- -----------------------------------------------------------------------------
-- 5. PROFILS : corrige l'erreur « infinite recursion detected in policy for
--    relation profiles » (qui cassait aussi settings, products, visits…)
--    Chaque client ne voit et ne modifie que SON profil. L'admin passe par le serveur.
-- -----------------------------------------------------------------------------
DO $$
DECLARE p record;
BEGIN
  FOR p IN SELECT policyname FROM pg_policies
           WHERE schemaname = 'public' AND tablename = 'profiles'
  LOOP
    EXECUTE format('DROP POLICY %I ON public.profiles', p.policyname);
  END LOOP;
END $$;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT TO authenticated USING (auth.uid() = id);
CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- Un client ne peut pas se donner lui-même le rôle admin
CREATE OR REPLACE FUNCTION public.prevent_profile_role_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF TG_OP = 'INSERT' AND NEW.role = 'admin' THEN
      RAISE EXCEPTION 'Modification du rôle interdite';
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Modification du rôle interdite';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prevent_profile_role_change ON public.profiles;
CREATE TRIGGER prevent_profile_role_change
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_profile_role_change();

COMMIT;

-- -----------------------------------------------------------------------------
-- 6. STOCKAGE : plus d'envoi de fichiers avec la clé publique
--    Avant : n'importe qui pouvait déposer des fichiers dans le bucket « products ».
--    Tous les envois légitimes passent par le serveur (clé service_role).
--    Les images restent visibles publiquement (buckets publics).
--    Bloc séparé : si Supabase refuse la modification, le reste est déjà appliqué.
-- -----------------------------------------------------------------------------
DO $$
DECLARE p record;
BEGIN
  FOR p IN SELECT policyname FROM pg_policies
           WHERE schemaname = 'storage' AND tablename = 'objects'
             AND cmd IN ('INSERT', 'UPDATE', 'DELETE', 'ALL')
             AND NOT (roles = ARRAY['service_role']::name[])
  LOOP
    BEGIN
      EXECUTE format('DROP POLICY %I ON storage.objects', p.policyname);
      RAISE NOTICE 'Policy stockage supprimée : %', p.policyname;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'Impossible de supprimer « % » : à retirer dans Storage → Policies', p.policyname;
    END;
  END LOOP;
END $$;

-- -----------------------------------------------------------------------------
-- VÉRIFICATION : liste des règles restantes sur les tables concernées
-- -----------------------------------------------------------------------------
SELECT schemaname, tablename, policyname, cmd, roles
FROM pg_policies
WHERE (schemaname = 'public' AND tablename IN ('coupons', 'coupon_uses', 'newsletter_subscribers', 'profiles'))
   OR (schemaname = 'storage' AND tablename = 'objects')
ORDER BY schemaname, tablename, policyname;
