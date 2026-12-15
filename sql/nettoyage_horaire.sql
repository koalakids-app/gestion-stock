-- ============================================================================
-- Horaire prévu pour chaque ligne du plan de nettoyage
-- ============================================================================
-- Colonne facultative `horaire` sur nettoyage_plan : heure choisie parmi les
-- horaires du planning des pros (« 07:00 », « 07:30 »…), texte 'HH:MM'.
-- Vide = pas d'horaire imposé. Texte seulement : le statut « à faire » n'en
-- dépend pas. Sans ce script, la page fonctionne comme avant.
--
-- À exécuter dans le SQL Editor Supabase. Idempotent.
-- ============================================================================


-- ============================================================================
-- PARTIE 1 / 1 — Colonne
-- ============================================================================
alter table public.nettoyage_plan
  add column if not exists horaire text;
