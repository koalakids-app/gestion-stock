-- ============================================================================
-- Stagiaires : autres documents remis à la crèche (hors pièces demandées)
-- ============================================================================
-- Documents que la personne nous donne et qui ne sont pas dans le catalogue de
-- pièces demandées (ex. attestation de stage, convention retournée, courrier de
-- l'école). USAGE INTERNE : la personne ne les voit jamais (aucune policy anon,
-- l'edge function dossier-stagiaire n'y touche pas).
-- Fichiers dans le bucket privé `stagiaires`, sous <id fiche>/autres/ : le
-- premier dossier reste l'id de la fiche, donc les policies de
-- sql/storage_filtrage_par_creche.sql s'appliquent sans changement.
--
-- À APPLIQUER À LA MAIN SUR SUPABASE, EN 3 PARTIES, UNE À LA FOIS.
-- ============================================================================

-- ---------- PARTIE 1 : table ------------------------------------------------
create table if not exists public.stagiaires_autres_documents (
  id            uuid primary key default gen_random_uuid(),
  stagiaire_id  uuid not null references public.stagiaires(id) on delete cascade,
  libelle       text not null,
  note          text,
  bucket        text not null default 'stagiaires',
  path          text not null,
  filename      text,
  mime          text,
  taille        integer,
  ajoute_par    text,
  created_at    timestamptz not null default now()
);

-- ---------- PARTIE 2 : index et activation de la RLS ------------------------
create index if not exists stagiaires_autres_documents_stagiaire_idx
  on public.stagiaires_autres_documents(stagiaire_id);
alter table public.stagiaires_autres_documents enable row level security;

-- ---------- PARTIE 3 : policy (même portée que stagiaires_envois) -----------
drop policy if exists stagiaires_autres_documents_all on public.stagiaires_autres_documents;
create policy stagiaires_autres_documents_all on public.stagiaires_autres_documents
  for all to authenticated
  using (
    est_direction() or exists (
      select 1 from public.stagiaires st
      join public.referents r on r.user_id = (select auth.uid())
      where st.id = stagiaires_autres_documents.stagiaire_id
        and r.role = 'referent' and st.creche_id is not null
        and r.creche_id::text = st.creche_id
    )
  )
  with check (
    est_direction() or exists (
      select 1 from public.stagiaires st
      join public.referents r on r.user_id = (select auth.uid())
      where st.id = stagiaires_autres_documents.stagiaire_id
        and r.role = 'referent' and st.creche_id is not null
        and r.creche_id::text = st.creche_id
    )
  );
