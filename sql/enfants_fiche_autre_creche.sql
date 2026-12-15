-- ============================================================================
-- Enfant accueilli dans DEUX crèches (ex. 4 jours + 1 jour) : fiche liée
-- ============================================================================
-- Une fiche enfant n'a qu'une crèche (enfants.creche_id) : présences, contrats,
-- commande repas et pointage sont comptés par crèche. Un enfant accueilli dans
-- deux crèches a donc UNE FICHE PAR CRÈCHE, chacune avec son contrat et ses
-- horaires. Ce script ajoute :
--   * enfants.fiche_liee_id : lien entre les deux fiches (dans les deux sens) ;
--   * kk_enfant_creer_dans_creche(enfant, crèche) : crée la 2e fiche (identité,
--     allergies, régime, taille de couche, parents) sans rien copier de la santé
--     (PAI, vaccins, documents) ni des contrats ;
--   * kk_fiche_liee_info(enfant) : crèche de la fiche liée, lisible même quand
--     la RLS interdit de lire la fiche elle-même (référent·e de l'autre crèche).
-- Supprimer l'une des deux fiches remet le lien à vide sur l'autre.
--
-- À APPLIQUER À LA MAIN dans le SQL Editor, PARTIE PAR PARTIE (une à la fois,
-- l'éditeur s'arrête à la première erreur sans la montrer). Après la partie 3,
-- vérifier avec la requête de contrôle en bas du fichier.
-- ============================================================================


-- ===================== PARTIE 1 : colonne du lien =====================
alter table public.enfants
  add column if not exists fiche_liee_id uuid
    references public.enfants(id) on delete set null;

create index if not exists enfants_fiche_liee_idx
  on public.enfants (fiche_liee_id) where fiche_liee_id is not null;

comment on column public.enfants.fiche_liee_id is
  'Autre fiche du même enfant dans une autre crèche (accueil partagé). Lien posé dans les deux sens par kk_enfant_creer_dans_creche().';


-- ===================== PARTIE 2 : création de la 2e fiche =====================
create or replace function public.kk_enfant_creer_dans_creche(p_enfant uuid, p_creche uuid)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  s public.enfants%rowtype;
  nouveau uuid;
begin
  select * into s from public.enfants where id = p_enfant;
  if not found then raise exception 'enfant_introuvable'; end if;

  -- Droits : direction, ou référent·e de la crèche d'origine (jamais un compte employé).
  if auth.uid() is null or s.creche_id is null
     or not public.kk_acces_creche_gestion(s.creche_id) then
    raise exception 'acces_refuse';
  end if;

  if p_creche is null or p_creche = s.creche_id then raise exception 'meme_creche'; end if;

  -- La crèche d'accueil doit appartenir à la même organisation.
  if not exists (
    select 1 from public.creches a, public.creches b
    where a.id = s.creche_id and b.id = p_creche and a.org_id = b.org_id
  ) then
    raise exception 'creche_autre_organisation';
  end if;

  if s.fiche_liee_id is not null then raise exception 'deja_liee'; end if;
  if s.archive_le is not null then raise exception 'archive'; end if;

  -- Une fiche identique existe déjà dans cette crèche : ne pas en créer une seconde.
  if exists (
    select 1 from public.enfants e
    where e.creche_id = p_creche and e.archive_le is null
      and lower(coalesce(e.prenom, '')) = lower(coalesce(s.prenom, ''))
      and lower(coalesce(e.nom, '')) = lower(coalesce(s.nom, ''))
      and e.dob is not distinct from s.dob
  ) then
    raise exception 'doublon';
  end if;

  -- Identité seulement. Non copiés : date d'entrée / de sortie, codes de pointage
  -- et code image (propres à chaque crèche), choix de repas et de goûter forcés,
  -- contrats, PAI, vaccins et documents (données de santé : chaque crèche garde les siens).
  insert into public.enfants
    (prenom, nom, dob, groupe, naissance_provisoire, creche_id,
     allergies, regime_repas, taille_couche, type_couche, fiche_liee_id)
  values
    (s.prenom, s.nom, s.dob, s.groupe, coalesce(s.naissance_provisoire, false), p_creche,
     s.allergies, s.regime_repas, s.taille_couche, coalesce(s.type_couche, 'couche'), s.id)
  returning id into nouveau;

  insert into public.enfants_parents (enfant_id, lien, prenom, nom, telephone, email, destinataire)
  select nouveau, lien, prenom, nom, telephone, email, destinataire
  from public.enfants_parents where enfant_id = s.id;

  update public.enfants set fiche_liee_id = nouveau where id = s.id;

  return nouveau;
end;
$$;


-- ===================== PARTIE 3 : lecture du lien + droits =====================
create or replace function public.kk_fiche_liee_info(p_enfant uuid)
returns table (id uuid, creche_id uuid, archive boolean)
language sql
stable
security definer
set search_path to 'public'
as $$
  select l.id, l.creche_id, (l.archive_le is not null)
  from public.enfants s
  join public.enfants l on l.id = s.fiche_liee_id
  where s.id = p_enfant
    and s.creche_id is not null
    and public.kk_acces_creche_gestion(s.creche_id);
$$;

revoke all on function public.kk_enfant_creer_dans_creche(uuid, uuid) from public, anon;
grant execute on function public.kk_enfant_creer_dans_creche(uuid, uuid) to authenticated;
revoke all on function public.kk_fiche_liee_info(uuid) from public, anon;
grant execute on function public.kk_fiche_liee_info(uuid) to authenticated;


-- ===================== CONTRÔLE (lecture seule) =====================
-- select proname from pg_proc
--  where proname in ('kk_enfant_creer_dans_creche', 'kk_fiche_liee_info');   -- 2 lignes
-- select column_name from information_schema.columns
--  where table_name = 'enfants' and column_name = 'fiche_liee_id';            -- 1 ligne
