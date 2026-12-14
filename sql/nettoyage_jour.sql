-- ============================================================================
-- Jour prévu pour chaque ligne du plan de nettoyage (hebdomadaire / mensuel)
-- ============================================================================
-- Colonne facultative `jour` sur nettoyage_plan :
--   'lundi' … 'vendredi'          (chaque semaine : le lundi…)
--   '1:lundi' … '4:vendredi'      (chaque mois : le 1er lundi…)
--   '5:lundi' …                   (chaque mois : le dernier lundi…)
-- Vide = pas de jour imposé. Sans ce script, la page fonctionne comme avant.
--
-- À exécuter dans le SQL Editor Supabase, UNE PARTIE À LA FOIS. Idempotent.
-- ============================================================================


-- ============================================================================
-- PARTIE 1 / 1 — Colonne
-- ============================================================================
alter table public.nettoyage_plan
  add column if not exists jour text;
