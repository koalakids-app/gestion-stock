-- ============================================================================
-- Fiches techniques des produits d'entretien (PDF joint à chaque produit)
-- ============================================================================
-- Complète sql/produits_entretien.sql (à appliquer avant). Stock › Produits
-- d'entretien : bouton « Fiche technique » sur chaque produit. Le fichier vit
-- dans le bucket PRIVÉ `produits-fiches` (chemin `<org_id>/<id du produit>.<ext>`),
-- ouvert par lien signé de 2 minutes. Lecture : toute l'organisation.
-- Écriture : direction seule. Ce sont des documents de fournisseurs : ils ne
-- vont jamais dans le dépôt (public).
--
-- À exécuter dans le SQL Editor Supabase, UNE PARTIE À LA FOIS. Idempotent.
-- ============================================================================


-- ============================================================================
-- PARTIE 1 / 3 — Colonnes de la fiche sur le produit
-- ============================================================================
alter table public.produits_entretien
  add column if not exists fiche_path text,
  add column if not exists fiche_nom  text;


-- ============================================================================
-- PARTIE 2 / 3 — Bucket privé
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit)
values ('produits-fiches', 'produits-fiches', false, 15728640)
on conflict (id) do update set public = false, file_size_limit = 15728640;


-- ============================================================================
-- PARTIE 3 / 3 — Droits sur les fichiers
-- ============================================================================
drop policy if exists produits_fiches_select on storage.objects;
create policy produits_fiches_select on storage.objects
  for select to authenticated
  using (bucket_id = 'produits-fiches'
         and (storage.foldername(name))[1] = ((select public.kk_mon_org())::text));

drop policy if exists produits_fiches_insert on storage.objects;
create policy produits_fiches_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'produits-fiches' and public.kk_est_direction()
              and (storage.foldername(name))[1] = ((select public.kk_mon_org())::text));

drop policy if exists produits_fiches_update on storage.objects;
create policy produits_fiches_update on storage.objects
  for update to authenticated
  using (bucket_id = 'produits-fiches' and public.kk_est_direction()
         and (storage.foldername(name))[1] = ((select public.kk_mon_org())::text))
  with check (bucket_id = 'produits-fiches' and public.kk_est_direction()
              and (storage.foldername(name))[1] = ((select public.kk_mon_org())::text));

drop policy if exists produits_fiches_delete on storage.objects;
create policy produits_fiches_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'produits-fiches' and public.kk_est_direction()
         and (storage.foldername(name))[1] = ((select public.kk_mon_org())::text));

-- Annulation :
--   drop policy if exists produits_fiches_select on storage.objects; (idem insert, update, delete)
--   delete from storage.buckets where id = 'produits-fiches';   -- après avoir vidé le bucket
--   alter table public.produits_entretien drop column if exists fiche_path, drop column if exists fiche_nom;
