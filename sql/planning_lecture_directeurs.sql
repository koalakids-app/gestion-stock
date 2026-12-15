-- ============================================================================
-- Planning individuel : un/une directeur/trice technique (referents.role = 'referent')
-- peut CONSULTER le planning des autres directeurs/trices de son organisation
-- (lecture seule ; l'écriture reste limitée à son propre planning).
-- Jusqu'ici planning_select ne laissait passer que sa crèche (kk_acces_creche).
--
-- À appliquer à la main, 2 parties, UNE À LA FOIS (l'éditeur SQL de Supabase
-- s'arrête à la première erreur sans la signaler).
--
-- Annulation : drop policy if exists planning_lecture_directeurs on public.planning;
-- ============================================================================

-- PARTIE 1
drop policy if exists planning_lecture_directeurs on public.planning;

-- PARTIE 2
create policy planning_lecture_directeurs
  on public.planning for select
  using (
    exists (
      select 1
      from public.referents moi
      join public.referents cible on cible.id = planning.referent_id
      where moi.user_id = (select auth.uid())
        and moi.role in ('referent', 'direction')
        and cible.role = 'referent'
        and cible.org_id = moi.org_id
    )
  );
