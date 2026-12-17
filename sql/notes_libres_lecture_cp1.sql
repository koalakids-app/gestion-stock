-- ============================================================================
-- Notes libres : lecture des notes des autres référent·e·s par UN compte
-- (cp1.koalakids@outlook.fr), en lecture seule.
-- À appliquer à la main, 1 partie à la fois.
-- Les politiques SELECT s'additionnent : la politique d'origine
-- (notes_libres_select, chacun ses notes) reste en place. Aucune écriture
-- n'est ouverte : insert / update / delete restent réservés à l'auteur.
-- ============================================================================

-- PARTIE 1
create policy notes_libres_select_cp1 on public.notes_libres
  for select to authenticated
  using (lower((select auth.jwt() ->> 'email')) = 'cp1.koalakids@outlook.fr');

-- PARTIE 2 (vérification : doit renvoyer 1 ligne)
select policyname from pg_policies
where tablename = 'notes_libres' and policyname = 'notes_libres_select_cp1';
