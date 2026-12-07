-- ============================================================================
-- Événements : « Présence coordinateur » (faire apparaître un événement créé
-- par quelqu'un d'autre dans son propre planning de coordinateur)
-- ============================================================================
-- Fiche événement (demandes.html, case « Présence coordinateur », js/pages/demandes/09-ui-ouverture-modale.js,
-- préfixe `pc`). Une ligne = « cet événement figure dans le planning de ce/cette coordinateur·trice »
-- (ligne « Mes événements »). L'événement lui-même n'est jamais modifié.
-- Lecture : toute l'organisation ; écriture : la direction, pour sa propre fiche `referents` seulement.
-- À appliquer à la main sur Supabase (projet juyrceadazrovlitxceb), UNE PARTIE À LA FOIS. Idempotent.
-- ============================================================================

-- PARTIE 1 : la table
create table if not exists public.evenements_presence_coord (
  evenement_id uuid not null references public.evenements(id) on delete cascade,
  referent_id  uuid not null references public.referents(id) on delete cascade,
  org_id       uuid not null default public.kk_mon_org(),
  created_at   timestamptz not null default now(),
  primary key (evenement_id, referent_id)
);

-- PARTIE 2 : verrouillage par ligne (RLS)
alter table public.evenements_presence_coord enable row level security;

-- PARTIE 3 : lecture pour toute l'organisation
drop policy if exists evt_presence_coord_lecture on public.evenements_presence_coord;
create policy evt_presence_coord_lecture on public.evenements_presence_coord
  for select to authenticated
  using (org_id = (select public.kk_mon_org()));

-- PARTIE 4 : écriture réservée à la direction, sur sa propre fiche
drop policy if exists evt_presence_coord_ecriture on public.evenements_presence_coord;
create policy evt_presence_coord_ecriture on public.evenements_presence_coord
  for all to authenticated
  using (
    org_id = (select public.kk_mon_org())
    and public.kk_est_direction()
    and referent_id in (select id from public.referents where user_id = (select auth.uid()))
  )
  with check (
    org_id = (select public.kk_mon_org())
    and public.kk_est_direction()
    and referent_id in (select id from public.referents where user_id = (select auth.uid()))
  );

-- Annulation : drop table if exists public.evenements_presence_coord;
