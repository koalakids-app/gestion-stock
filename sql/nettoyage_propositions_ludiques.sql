-- ============================================================================
-- Nettoyage du matériel lié aux propositions ludiques (PMS ↔ Planning ludique)
-- ============================================================================
-- Principe : une proposition placée au planning (planning_propositions) dont le
-- jour est passé compte pour UN USAGE. Le matériel de la proposition est à
-- nettoyer quand le nombre d'usages depuis le dernier nettoyage atteint un
-- seuil, ou quand un délai maximum est dépassé. En période d'épidémie, des
-- seuils plus stricts s'appliquent et les lignes à fréquence fixe du plan de
-- nettoyage (jeux ET espaces) montent d'un cran.
--
--   - nettoyage_regles_ludiques : seuils par catégorie de proposition (cat),
--     ou dérogation pour UNE proposition (proposition_id), par crèche.
--     Case « bouche » : matériel porté à la bouche = nettoyé après chaque usage.
--   - nettoyage_epidemies       : périodes d'épidémie déclarées par crèche.
--   - nettoyage_journal.proposition_id : le nettoyage noté remet le compteur
--     d'usages de la proposition à zéro.
--
-- Droits (mêmes fonctions que le plan de nettoyage) : lecture = équipe de la
-- crèche (kk_acces_creche_nom) ; écriture des règles et des épidémies =
-- direction et référent·e·s (kk_nettoyage_gestion). Le registre garde ses
-- règles (insertion par l'équipe, aucune modification).
--
-- Prérequis : sql/nettoyages_jeux_espaces.sql et sql/planning_propositions_ludiques.sql.
--
-- À exécuter dans le SQL Editor Supabase, UNE PARTIE À LA FOIS (l'éditeur
-- s'arrête à la première erreur sans la mettre en évidence). Chaque partie est
-- idempotente. Annulation complète à la fin du fichier.
-- ============================================================================


-- ============================================================================
-- PARTIE 1 / 6 — Table des règles d'usage
-- ============================================================================
-- Une ligne = soit une règle de catégorie (cat renseignée), soit une
-- dérogation pour une proposition (proposition_id renseigné), jamais les deux.
-- Une valeur vide hérite de la règle de catégorie, puis de la valeur par
-- défaut de l'application.
create table if not exists public.nettoyage_regles_ludiques (
  id                   uuid primary key default gen_random_uuid(),
  creche               text not null,
  cat                  text,
  proposition_id       uuid references public.univers(id) on delete cascade,
  usages               smallint check (usages is null or usages between 1 and 50),
  jours_max            smallint check (jours_max is null or jours_max between 1 and 90),
  usages_epidemie      smallint check (usages_epidemie is null or usages_epidemie between 1 and 50),
  jours_max_epidemie   smallint check (jours_max_epidemie is null or jours_max_epidemie between 1 and 90),
  bouche               boolean not null default false,
  created_at           timestamptz not null default now(),
  constraint nettoyage_regles_ludiques_cible check ((cat is not null) <> (proposition_id is not null))
);

create unique index if not exists nettoyage_regles_ludiques_cat_uniq
  on public.nettoyage_regles_ludiques (creche, cat) where cat is not null;
create unique index if not exists nettoyage_regles_ludiques_prop_uniq
  on public.nettoyage_regles_ludiques (creche, proposition_id) where proposition_id is not null;

alter table public.nettoyage_regles_ludiques enable row level security;


-- ============================================================================
-- PARTIE 2 / 6 — Droits sur les règles
-- ============================================================================
drop policy if exists nettoyage_regles_ludiques_select on public.nettoyage_regles_ludiques;
create policy nettoyage_regles_ludiques_select on public.nettoyage_regles_ludiques
  for select to authenticated
  using (public.kk_acces_creche_nom(creche));

drop policy if exists nettoyage_regles_ludiques_insert on public.nettoyage_regles_ludiques;
create policy nettoyage_regles_ludiques_insert on public.nettoyage_regles_ludiques
  for insert to authenticated
  with check (public.kk_nettoyage_gestion(creche));

drop policy if exists nettoyage_regles_ludiques_update on public.nettoyage_regles_ludiques;
create policy nettoyage_regles_ludiques_update on public.nettoyage_regles_ludiques
  for update to authenticated
  using (public.kk_nettoyage_gestion(creche))
  with check (public.kk_nettoyage_gestion(creche));

drop policy if exists nettoyage_regles_ludiques_delete on public.nettoyage_regles_ludiques;
create policy nettoyage_regles_ludiques_delete on public.nettoyage_regles_ludiques
  for delete to authenticated
  using (public.kk_nettoyage_gestion(creche));


-- ============================================================================
-- PARTIE 3 / 6 — Table des périodes d'épidémie
-- ============================================================================
-- fin vide = épidémie en cours. Les trois mesures se cochent à la déclaration :
--   mesure_usages   : seuils « épidémie » des règles d'usage ;
--   mesure_plan     : lignes à fréquence fixe du plan (jeux et espaces) renforcées d'un cran ;
--   mesure_peluches : peluches et jouets en tissu retirés pendant la période (information).
create table if not exists public.nettoyage_epidemies (
  id               uuid primary key default gen_random_uuid(),
  creche           text not null,
  motif            text not null,
  debut            date not null default current_date,
  fin              date,
  mesure_usages    boolean not null default true,
  mesure_plan      boolean not null default true,
  mesure_peluches  boolean not null default false,
  note             text,
  declare_par      uuid default auth.uid(),
  declare_nom      text,
  created_at       timestamptz not null default now(),
  constraint nettoyage_epidemies_dates check (fin is null or fin >= debut)
);

create index if not exists nettoyage_epidemies_creche_idx
  on public.nettoyage_epidemies (creche, debut desc);

alter table public.nettoyage_epidemies enable row level security;


-- ============================================================================
-- PARTIE 4 / 6 — Droits sur les épidémies
-- ============================================================================
drop policy if exists nettoyage_epidemies_select on public.nettoyage_epidemies;
create policy nettoyage_epidemies_select on public.nettoyage_epidemies
  for select to authenticated
  using (public.kk_acces_creche_nom(creche));

drop policy if exists nettoyage_epidemies_insert on public.nettoyage_epidemies;
create policy nettoyage_epidemies_insert on public.nettoyage_epidemies
  for insert to authenticated
  with check (public.kk_nettoyage_gestion(creche));

drop policy if exists nettoyage_epidemies_update on public.nettoyage_epidemies;
create policy nettoyage_epidemies_update on public.nettoyage_epidemies
  for update to authenticated
  using (public.kk_nettoyage_gestion(creche))
  with check (public.kk_nettoyage_gestion(creche));

drop policy if exists nettoyage_epidemies_delete on public.nettoyage_epidemies;
create policy nettoyage_epidemies_delete on public.nettoyage_epidemies
  for delete to authenticated
  using (public.kk_nettoyage_gestion(creche));


-- ============================================================================
-- PARTIE 5 / 6 — Lien registre ↔ proposition
-- ============================================================================
-- Un nettoyage noté pour une proposition porte son identifiant : c'est lui qui
-- remet le compteur d'usages à zéro. Supprimer la proposition ne supprime pas
-- le registre (la colonne passe à null, le libellé reste lisible).
alter table public.nettoyage_journal
  add column if not exists proposition_id uuid references public.univers(id) on delete set null;

create index if not exists nettoyage_journal_proposition_idx
  on public.nettoyage_journal (proposition_id, fait_le desc)
  where proposition_id is not null;


-- ============================================================================
-- PARTIE 6 / 6 — Vérification (lecture seule)
-- ============================================================================
-- Doit renvoyer : 2 tables avec rowsecurity = true, la colonne proposition_id,
-- puis 8 policies (4 par table : select, insert, update, delete).
select tablename, rowsecurity from pg_tables
 where schemaname = 'public' and tablename in ('nettoyage_regles_ludiques', 'nettoyage_epidemies');

select column_name from information_schema.columns
 where table_schema = 'public' and table_name = 'nettoyage_journal' and column_name = 'proposition_id';

select tablename, policyname, cmd from pg_policies
 where schemaname = 'public' and tablename in ('nettoyage_regles_ludiques', 'nettoyage_epidemies')
 order by tablename, cmd;


-- ============================================================================
-- Annulation complète (à ne lancer que pour tout retirer)
-- ============================================================================
-- alter table public.nettoyage_journal drop column if exists proposition_id;
-- drop table if exists public.nettoyage_epidemies;
-- drop table if exists public.nettoyage_regles_ludiques;
