-- ============================================================================
-- Nettoyage des locaux PIÈCE PAR PIÈCE, avec le plan cliquable de la crèche
-- ============================================================================
-- Complète sql/nettoyages_jeux_espaces.sql (à appliquer avant) et
-- sql/produits_entretien.sql. Stock › Nettoyages › « Par pièce »
-- (js/pages/stock/14-nettoyages-pieces.js).
--
--   - nettoyage_pieces        : les pièces d'une crèche (nom, icône, ordre) et
--     leur zone dessinée sur le plan (polygone en coordonnées relatives 0-1 de
--     l'image). Écriture : direction et référent(e)s de la crèche.
--   - nettoyage_plan / nettoyage_journal : colonne piece_id (facultative). Une
--     ligne sans pièce reste affichée sous « Non classé » : rien n'est perdu.
--   - nettoyage_plans_images  : le plan de la crèche (image) ; fichier dans le
--     bucket PRIVÉ `nettoyage-plans` (<org_id>/<fichier>), lien signé à
--     l'affichage. Le plan d'un bâtiment ne va jamais dans le dépôt (public).
--     Écriture : direction seule.
--
-- À exécuter dans le SQL Editor Supabase (projet juyrceadazrovlitxceb), UNE
-- PARTIE À LA FOIS (l'éditeur s'arrête à la première erreur sans la mettre en
-- évidence). Chaque partie est idempotente. Annulation en fin de fichier.
-- ============================================================================


-- ============================================================================
-- PARTIE 1 / 5 — Table des pièces + colonne piece_id sur le plan et le registre
-- ============================================================================
create table if not exists public.nettoyage_pieces (
  id          uuid primary key default gen_random_uuid(),
  creche      text not null,
  nom         text not null,
  icone       text not null default '🏠',
  ordre       integer not null default 0,
  zone        jsonb,
  actif       boolean not null default true,
  created_at  timestamptz not null default now()
);

create index if not exists nettoyage_pieces_creche_idx
  on public.nettoyage_pieces (creche, actif, ordre);

alter table public.nettoyage_pieces enable row level security;

alter table public.nettoyage_plan
  add column if not exists piece_id uuid references public.nettoyage_pieces(id) on delete set null;
alter table public.nettoyage_journal
  add column if not exists piece_id uuid references public.nettoyage_pieces(id) on delete set null;

create index if not exists nettoyage_plan_piece_idx on public.nettoyage_plan (piece_id);
create index if not exists nettoyage_journal_piece_idx on public.nettoyage_journal (piece_id, fait_le desc);


-- ============================================================================
-- PARTIE 2 / 5 — Droits sur les pièces
-- ============================================================================
drop policy if exists nettoyage_pieces_select on public.nettoyage_pieces;
create policy nettoyage_pieces_select on public.nettoyage_pieces
  for select to authenticated
  using (public.kk_acces_creche_nom(creche));

drop policy if exists nettoyage_pieces_insert on public.nettoyage_pieces;
create policy nettoyage_pieces_insert on public.nettoyage_pieces
  for insert to authenticated
  with check (public.kk_nettoyage_gestion(creche));

drop policy if exists nettoyage_pieces_update on public.nettoyage_pieces;
create policy nettoyage_pieces_update on public.nettoyage_pieces
  for update to authenticated
  using (public.kk_nettoyage_gestion(creche))
  with check (public.kk_nettoyage_gestion(creche));

drop policy if exists nettoyage_pieces_delete on public.nettoyage_pieces;
create policy nettoyage_pieces_delete on public.nettoyage_pieces
  for delete to authenticated
  using (public.kk_nettoyage_gestion(creche));


-- ============================================================================
-- PARTIE 3 / 5 — Plan (image) de la crèche
-- ============================================================================
create table if not exists public.nettoyage_plans_images (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null default public.kk_mon_org(),
  creche      text not null unique,
  image_path  text not null,
  largeur     integer,
  hauteur     integer,
  created_at  timestamptz not null default now()
);

alter table public.nettoyage_plans_images enable row level security;

drop policy if exists nettoyage_plans_images_select on public.nettoyage_plans_images;
create policy nettoyage_plans_images_select on public.nettoyage_plans_images
  for select to authenticated
  using (public.kk_acces_creche_nom(creche));

drop policy if exists nettoyage_plans_images_insert on public.nettoyage_plans_images;
create policy nettoyage_plans_images_insert on public.nettoyage_plans_images
  for insert to authenticated
  with check (public.kk_est_direction() and org_id = public.kk_mon_org());

drop policy if exists nettoyage_plans_images_update on public.nettoyage_plans_images;
create policy nettoyage_plans_images_update on public.nettoyage_plans_images
  for update to authenticated
  using (public.kk_est_direction() and org_id = public.kk_mon_org())
  with check (public.kk_est_direction() and org_id = public.kk_mon_org());

drop policy if exists nettoyage_plans_images_delete on public.nettoyage_plans_images;
create policy nettoyage_plans_images_delete on public.nettoyage_plans_images
  for delete to authenticated
  using (public.kk_est_direction() and org_id = public.kk_mon_org());


-- ============================================================================
-- PARTIE 4 / 5 — Bucket privé des plans
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit)
values ('nettoyage-plans', 'nettoyage-plans', false, 10485760)
on conflict (id) do update set public = false, file_size_limit = 10485760;

drop policy if exists nettoyage_plans_select on storage.objects;
create policy nettoyage_plans_select on storage.objects
  for select to authenticated
  using (bucket_id = 'nettoyage-plans'
         and (storage.foldername(name))[1] = ((select public.kk_mon_org())::text));

drop policy if exists nettoyage_plans_insert on storage.objects;
create policy nettoyage_plans_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'nettoyage-plans' and public.kk_est_direction()
              and (storage.foldername(name))[1] = ((select public.kk_mon_org())::text));

drop policy if exists nettoyage_plans_update on storage.objects;
create policy nettoyage_plans_update on storage.objects
  for update to authenticated
  using (bucket_id = 'nettoyage-plans' and public.kk_est_direction()
         and (storage.foldername(name))[1] = ((select public.kk_mon_org())::text))
  with check (bucket_id = 'nettoyage-plans' and public.kk_est_direction()
              and (storage.foldername(name))[1] = ((select public.kk_mon_org())::text));

drop policy if exists nettoyage_plans_delete on storage.objects;
create policy nettoyage_plans_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'nettoyage-plans' and public.kk_est_direction()
         and (storage.foldername(name))[1] = ((select public.kk_mon_org())::text));


-- ============================================================================
-- PARTIE 5 / 5 — Vérification (lecture seule)
-- ============================================================================
-- Doit renvoyer 2 tables avec rowsecurity = true, le bucket en public = false,
-- puis 8 policies sur les deux tables (4 chacune).
select tablename, rowsecurity from pg_tables
 where schemaname = 'public' and tablename in ('nettoyage_pieces', 'nettoyage_plans_images');

select id, public from storage.buckets where id = 'nettoyage-plans';

select tablename, policyname, cmd from pg_policies
 where schemaname = 'public' and tablename in ('nettoyage_pieces', 'nettoyage_plans_images')
 order by tablename, cmd;


-- ============================================================================
-- Annulation complète (à ne lancer que pour tout retirer)
-- ============================================================================
-- alter table public.nettoyage_plan drop column if exists piece_id;
-- alter table public.nettoyage_journal drop column if exists piece_id;
-- drop table if exists public.nettoyage_plans_images;
-- drop table if exists public.nettoyage_pieces;
-- delete from storage.objects where bucket_id = 'nettoyage-plans';
-- delete from storage.buckets where id = 'nettoyage-plans';
