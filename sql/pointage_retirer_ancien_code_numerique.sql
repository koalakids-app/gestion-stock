-- ============================================================================
-- Pointage : retrait de l'ancienne fonction par code numérique à 4 chiffres
-- kk_kiosk_pointer(uuid, text). Plus appelable par l'API (anon) depuis
-- securite_priorite2_codes_et_kiosques.sql et plus utilisée par aucune page.
--
-- À APPLIQUER À LA MAIN, UNE PARTIE À LA FOIS.
-- ============================================================================

-- PARTIE 1 — Suppression
drop function if exists public.kk_kiosk_pointer(uuid, text);

-- PARTIE 2 — Vérification (lecture seule) : doit renvoyer uniquement
-- kk_kiosk_pointer_unifie.
select p.proname
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname like 'kk_kiosk_pointer%'
order by 1;
