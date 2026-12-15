-- ============================================================================
-- Horaire prévu pour chaque ligne du plan de nettoyage
-- ============================================================================
-- Colonne facultative `horaire` sur nettoyage_plan : horaire du planning des
-- pros qui désigne la personne à prévenir, texte 'HH:MM-HH:MM' (« 07:30-15:30 » ;
-- un ancien 'HH:MM' seul = la pro qui commence à cette heure). La pro qui a cet
-- horaire au planning ce jour-là reçoit un push le matin (edge function
-- rappel-nettoyages-horaire). Vide = personne désignée. Le statut « à faire »
-- n'en dépend pas. Sans ce script, la page fonctionne comme avant.
--
-- À exécuter dans le SQL Editor Supabase. Idempotent.
-- ============================================================================


-- ============================================================================
-- PARTIE 1 / 1 — Colonne
-- ============================================================================
alter table public.nettoyage_plan
  add column if not exists horaire text;
