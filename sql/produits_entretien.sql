-- ============================================================================
-- Nomenclature des produits d'entretien (commune à toutes les crèches)
-- ============================================================================
-- Stock › Produits d'entretien (js/pages/stock/13-produits-entretien.js).
-- Une liste unique pour le réseau : chaque crèche utilise les mêmes produits,
-- avec le même nom, le même usage et la même dilution. Cette liste est reprise
-- dans le plan de maîtrise sanitaire (PMS, Documents) et proposée dans le
-- registre des nettoyages. Aucune gestion de stock ici (quantités, commandes).
--
-- Lecture : toute l'organisation. Écriture : direction seule (kk_est_direction()).
-- Le plan et le registre de nettoyage gardent le NOM du produit en texte
-- (historique lisible si la nomenclature change) + un lien facultatif produit_id.
--
-- À exécuter dans le SQL Editor Supabase (projet juyrceadazrovlitxceb), UNE
-- PARTIE À LA FOIS (l'éditeur s'arrête à la première erreur sans la mettre en
-- évidence). Chaque partie est idempotente. Annulation complète en fin de fichier.
-- ============================================================================


-- ============================================================================
-- PARTIE 1 / 4 — Table de la nomenclature
-- ============================================================================
create table if not exists public.produits_entretien (
  id                 uuid primary key default gen_random_uuid(),
  org_id             uuid not null default public.kk_mon_org(),
  code               text not null,
  nom                text not null,
  categorie          text not null default 'autre'
                       check (categorie in ('detergent','detergent_desinfectant','desinfectant_alimentaire',
                                            'vaisselle','lessive','sols','vitres','sanitaires','mains','autre')),
  usage              text,
  dilution           text,
  rincage            boolean not null default true,
  contact_alimentaire boolean not null default false,
  precautions        text,
  fournisseur        text,
  ordre              integer not null default 0,
  actif              boolean not null default true,
  created_at         timestamptz not null default now(),
  unique (org_id, code)
);

create index if not exists produits_entretien_org_idx
  on public.produits_entretien (org_id, actif, categorie, ordre);

alter table public.produits_entretien enable row level security;


-- ============================================================================
-- PARTIE 2 / 4 — Droits : lecture pour l'organisation, écriture pour la direction
-- ============================================================================
drop policy if exists produits_entretien_lecture on public.produits_entretien;
create policy produits_entretien_lecture on public.produits_entretien
  for select to authenticated
  using (org_id = (select public.kk_mon_org()));

drop policy if exists produits_entretien_ecriture on public.produits_entretien;
create policy produits_entretien_ecriture on public.produits_entretien
  for all to authenticated
  using (org_id = (select public.kk_mon_org()) and public.kk_est_direction())
  with check (org_id = (select public.kk_mon_org()) and public.kk_est_direction());


-- ============================================================================
-- PARTIE 3 / 4 — Lien du plan de nettoyage avec la nomenclature
-- ============================================================================
-- produit_id = produit prévu pour la ligne du plan (facultatif).
alter table public.nettoyage_plan
  add column if not exists produit_id uuid references public.produits_entretien(id) on delete set null;


-- ============================================================================
-- PARTIE 4 / 4 — Lien du registre de nettoyage avec la nomenclature
-- ============================================================================
-- produit_id = produit de la nomenclature utilisé (facultatif) ; la colonne
-- texte `produit` reste la trace lisible, même si la nomenclature change.
alter table public.nettoyage_journal
  add column if not exists produit_id uuid references public.produits_entretien(id) on delete set null;


-- ============================================================================
-- Annulation (à lancer instruction par instruction)
-- ============================================================================
-- alter table public.nettoyage_journal drop column if exists produit_id;
-- alter table public.nettoyage_plan    drop column if exists produit_id;
-- drop table if exists public.produits_entretien;
