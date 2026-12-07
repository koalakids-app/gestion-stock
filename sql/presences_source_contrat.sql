-- Présences : nouvelle origine 'contrat' (lignes créées par « Appliquer les contrats »).
-- Seules ces lignes peuvent être retirées / remises à zéro par une nouvelle application des
-- contrats ; une présence 'manuel' (ajoutée ou modifiée à la main) ou 'pointage' n'est jamais touchée.
-- À appliquer à la main, une partie à la fois.

-- Partie 1
alter table public.presences drop constraint if exists presences_source_check;

-- Partie 2
alter table public.presences add constraint presences_source_check
  check (source in ('manuel', 'pointage', 'contrat'));
