-- ============================================================================
-- PMS adapté à l'activité de la crèche : questionnaire + versions
-- ============================================================================
-- Documents › Plan de maîtrise sanitaire (js/pages/documents/08-pms-questionnaire.js).
--   - pms_activites : les réponses de la crèche au questionnaire d'activités
--     (repas livrés, biberons, PAI, jardin, linge…) ; elles décident des parties
--     du PMS (une ligne par crèche, nom court comme nettoyage_plan.creche).
--   - pms_versions  : les versions publiées du PMS (numéro, date, signataires,
--     réponses, pièces et contenu figés). Jamais modifiées ; seule la direction
--     peut en supprimer une.
-- Droits : lecture = kk_acces_creche_nom ; écriture = kk_nettoyage_gestion
-- (direction et référent·e·s de la crèche), comme le plan de nettoyage.
-- Complète sql/nettoyages_jeux_espaces.sql (à appliquer avant).
--
-- À exécuter dans le SQL Editor Supabase (projet juyrceadazrovlitxceb), UNE
-- PARTIE À LA FOIS (l'éditeur s'arrête à la première erreur sans la mettre en
-- évidence). Chaque partie est idempotente. Annulation en fin de fichier.
-- ============================================================================


-- ============================================================================
-- PARTIE 1 / 4 — Table des réponses au questionnaire
-- ============================================================================
create table if not exists public.pms_activites (
  id          uuid primary key default gen_random_uuid(),
  creche      text not null unique,
  reponses    jsonb not null default '{}'::jsonb,
  maj_par     uuid references auth.users(id) on delete set null default auth.uid(),
  updated_at  timestamptz not null default now()
);

alter table public.pms_activites enable row level security;


-- ============================================================================
-- PARTIE 2 / 4 — Table des versions publiées
-- ============================================================================
create table if not exists public.pms_versions (
  id              uuid primary key default gen_random_uuid(),
  creche          text not null,
  numero          integer not null,
  publiee_le      timestamptz not null default now(),
  publiee_par     uuid references auth.users(id) on delete set null default auth.uid(),
  publiee_par_nom text,
  signataires     text,
  reponses        jsonb not null default '{}'::jsonb,
  pieces          jsonb not null default '[]'::jsonb,
  changements     jsonb not null default '[]'::jsonb,
  contenu         jsonb not null default '{}'::jsonb,
  unique (creche, numero)
);

create index if not exists pms_versions_creche_idx on public.pms_versions (creche, numero desc);

alter table public.pms_versions enable row level security;


-- ============================================================================
-- PARTIE 3 / 4 — Droits
-- ============================================================================
drop policy if exists pms_activites_select on public.pms_activites;
create policy pms_activites_select on public.pms_activites
  for select to authenticated
  using (public.kk_acces_creche_nom(creche));

drop policy if exists pms_activites_insert on public.pms_activites;
create policy pms_activites_insert on public.pms_activites
  for insert to authenticated
  with check (public.kk_nettoyage_gestion(creche));

drop policy if exists pms_activites_update on public.pms_activites;
create policy pms_activites_update on public.pms_activites
  for update to authenticated
  using (public.kk_nettoyage_gestion(creche))
  with check (public.kk_nettoyage_gestion(creche));

drop policy if exists pms_versions_select on public.pms_versions;
create policy pms_versions_select on public.pms_versions
  for select to authenticated
  using (public.kk_acces_creche_nom(creche));

drop policy if exists pms_versions_insert on public.pms_versions;
create policy pms_versions_insert on public.pms_versions
  for insert to authenticated
  with check (public.kk_nettoyage_gestion(creche));

-- Aucune policy UPDATE sur pms_versions : une version publiée ne se modifie pas.
drop policy if exists pms_versions_delete on public.pms_versions;
create policy pms_versions_delete on public.pms_versions
  for delete to authenticated
  using (public.kk_est_direction());


-- ============================================================================
-- PARTIE 4 / 4 — Vérification (lecture seule)
-- ============================================================================
-- Doit renvoyer 2 tables avec rowsecurity = true, puis 6 policies
-- (pms_activites : select, insert, update ; pms_versions : select, insert, delete).
select tablename, rowsecurity from pg_tables
 where schemaname = 'public' and tablename in ('pms_activites', 'pms_versions');

select tablename, policyname, cmd from pg_policies
 where schemaname = 'public' and tablename in ('pms_activites', 'pms_versions')
 order by tablename, cmd;


-- ============================================================================
-- Annulation complète (à ne lancer que pour tout retirer, versions comprises)
-- ============================================================================
-- drop table if exists public.pms_versions;
-- drop table if exists public.pms_activites;
