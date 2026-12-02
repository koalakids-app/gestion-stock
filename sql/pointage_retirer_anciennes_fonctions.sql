-- ============================================================================
-- Pointage : retrait des deux anciennes fonctions (remplacées par
-- kk_kiosk_pointer_unifie, sql/pointage_unifie.sql).
--
-- À APPLIQUER À LA MAIN, UNE PARTIE À LA FOIS, une fois que toutes les tablettes
-- ont rechargé la page de pointage (plus aucune page ne les appelle dans le dépôt).
-- Pour les recréer : sql/kiosque_appareil_lie.sql.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- PARTIE 1 — Contrôle (lecture seule) : la fonction unifiée existe bien.
-- Doit renvoyer 1.
-- ----------------------------------------------------------------------------
select count(*) as fonction_unifiee_presente
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'kk_kiosk_pointer_unifie';


-- ----------------------------------------------------------------------------
-- PARTIE 2 — Suppression des deux anciennes fonctions
-- ----------------------------------------------------------------------------
drop function if exists public.kk_kiosk_pointer_pictos(uuid, text[], text);
drop function if exists public.kk_kiosk_pointer_enfant_pictos(uuid, text[], text);


-- ----------------------------------------------------------------------------
-- PARTIE 3 — Vérification (lecture seule) : doit renvoyer uniquement
-- kk_kiosk_pointer_unifie.
-- ----------------------------------------------------------------------------
select p.proname
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname like 'kk_kiosk_pointer%'
order by 1;
