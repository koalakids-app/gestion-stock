-- ============================================================================
-- Accompagnement de l'enfant et de sa famille : journal de notes de l'équipe
-- ============================================================================
-- Onglet « Accompagnement » de la fiche enfant (js/enfants/07-accompagnement.js).
-- Une ligne = une note d'un·e référent·e ou de la direction sur l'accompagnement de
-- l'enfant ou de sa famille (échange avec les parents, point d'attention, rendez-vous,
-- familiarisation…), avec un « à suivre » facultatif et une date de relance.
-- INTERNE : jamais lue par la famille (l'edge function `espace-famille` n'y touche pas),
-- jamais visible des comptes `employe`. Données personnelles sensibles : à ne pas y mettre
-- de données de santé détaillées (le PAI et le registre de soins existent pour cela).
-- À appliquer à la main sur Supabase (projet juyrceadazrovlitxceb), 3 PARTIES, UNE À LA FOIS.
-- Idempotent.
-- ============================================================================

-- ===== PARTIE 1 : table et index =====
create table if not exists public.enfants_accompagnement (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid default public.kk_mon_org(),
  creche_id   uuid not null references public.creches(id),
  enfant_id   uuid not null references public.enfants(id) on delete cascade,
  categorie   text not null default 'famille'
              check (categorie in ('famille', 'enfant', 'rendez_vous', 'attention', 'familiarisation')),
  note        text not null check (length(btrim(note)) > 0 and length(note) <= 4000),
  avec        text check (avec is null or length(avec) <= 200),   -- parent concerné, ou « Aucun échange »
  a_suivre    boolean not null default false,
  relance_le  date,
  fait_le     timestamptz,                    -- « à suivre » traité
  auteur_id   uuid references public.referents(id) on delete set null,
  auteur_nom  text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists enfants_accompagnement_enfant_idx
  on public.enfants_accompagnement (enfant_id, created_at desc);
create index if not exists enfants_accompagnement_suivre_idx
  on public.enfants_accompagnement (creche_id, relance_le) where a_suivre and fait_le is null;
alter table public.enfants_accompagnement enable row level security;


-- ===== PARTIE 2 : droits par crèche (direction et référent·e, jamais `employe`) =====
drop policy if exists enfants_accompagnement_select on public.enfants_accompagnement;
create policy enfants_accompagnement_select on public.enfants_accompagnement
  for select to authenticated using (public.kk_acces_creche_gestion(creche_id));

drop policy if exists enfants_accompagnement_insert on public.enfants_accompagnement;
create policy enfants_accompagnement_insert on public.enfants_accompagnement
  for insert to authenticated
  with check (
    public.kk_acces_creche_gestion(creche_id)
    and exists (select 1 from public.enfants e where e.id = enfant_id and e.creche_id = enfants_accompagnement.creche_id)
  );

drop policy if exists enfants_accompagnement_update on public.enfants_accompagnement;
create policy enfants_accompagnement_update on public.enfants_accompagnement
  for update to authenticated
  using (public.kk_acces_creche_gestion(creche_id))
  with check (public.kk_acces_creche_gestion(creche_id));

drop policy if exists enfants_accompagnement_delete on public.enfants_accompagnement;
create policy enfants_accompagnement_delete on public.enfants_accompagnement
  for delete to authenticated using (public.kk_acces_creche_gestion(creche_id));


-- ===== PARTIE 3 : privilèges et vérification =====
revoke all on public.enfants_accompagnement from anon;
grant select, insert, update, delete on public.enfants_accompagnement to authenticated;
-- Supabase accorde par défaut TRUNCATE (qui contourne la RLS), REFERENCES et TRIGGER : on les retire.
revoke truncate, references, trigger on public.enfants_accompagnement from authenticated, anon;

select
  (select count(*) from public.enfants_accompagnement) as nb_notes,
  (select count(*) from pg_policies where schemaname='public' and tablename='enfants_accompagnement') as nb_policies;
