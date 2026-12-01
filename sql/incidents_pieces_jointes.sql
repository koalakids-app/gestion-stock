-- Pièces jointes des incidents (Demandes › Incidents et MCM › Incidents).
-- À appliquer à la main dans le SQL Editor, UNE PARTIE À LA FOIS (3 parties) :
-- l'éditeur s'arrête à la première erreur sans la mettre en évidence.
-- Fichiers dans le bucket PRIVÉ `incidents`, chemin `<creche_id>/<fichier>`.
-- Lecture / dépôt : direction, ou personne ayant accès à la crèche du dossier.

-- ============================================================================
-- PARTIE 1 / 3 — Colonne
-- ============================================================================
alter table public.incidents
  add column if not exists pieces_jointes jsonb not null default '[]'::jsonb;

-- ============================================================================
-- PARTIE 2 / 3 — Bucket privé et fonction de droit
-- ============================================================================
insert into storage.buckets (id, name, public)
values ('incidents', 'incidents', false)
on conflict (id) do update set public = false;

create or replace function public.kk_acces_incident_pj(p_dossier text)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select public.kk_est_direction()
    or (p_dossier ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and public.kk_acces_creche(p_dossier::uuid));
$$;

-- ============================================================================
-- PARTIE 3 / 3 — Politiques Storage
-- ============================================================================
drop policy if exists incidents_pj_select on storage.objects;
drop policy if exists incidents_pj_insert on storage.objects;
drop policy if exists incidents_pj_delete on storage.objects;

create policy incidents_pj_select on storage.objects
  for select to authenticated
  using (bucket_id = 'incidents' and public.kk_acces_incident_pj((storage.foldername(storage.objects.name))[1]));
create policy incidents_pj_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'incidents' and public.kk_acces_incident_pj((storage.foldername(storage.objects.name))[1]));
create policy incidents_pj_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'incidents' and public.kk_acces_incident_pj((storage.foldername(storage.objects.name))[1]));

-- Annulation :
--   drop policy if exists incidents_pj_select on storage.objects;
--   drop policy if exists incidents_pj_insert on storage.objects;
--   drop policy if exists incidents_pj_delete on storage.objects;
--   drop function if exists public.kk_acces_incident_pj(text);
--   alter table public.incidents drop column if exists pieces_jointes;
