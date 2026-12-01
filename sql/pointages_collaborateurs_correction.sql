-- ============================================================================
-- Correction d'un oubli de pointage d'un collaborateur (Demandes › Planning
-- équipe › « Pointé / prévu », clic sur une case)
-- ============================================================================
-- À APPLIQUER À LA MAIN DANS L'ÉDITEUR SQL, UNE PARTIE À LA FOIS (l'éditeur
-- s'arrête à la première erreur sans la mettre en évidence) : 5 parties.
--
-- Règles :
--  * Seul(s) le(s) compte(s) listé(s) dans `pointages_correcteurs` peuvent
--    ajouter ou supprimer une correction sur un collaborateur (employes) ou
--    une référente (referents). Ni la personne concernée, ni le reste de la
--    direction, ni les référentes.
--  * Un mois déjà validé par signature (heures_validations_mensuelles) est
--    verrouillé pour la personne qui l'a signé : aucun ajout, aucune
--    suppression, par aucune voie (RPC ou requête directe, déclencheur).
--  * Une correction est un pointage `source = 'correction'` (même valeur que
--    la correction de départ des enfants, Présences › Correction), au nom du
--    compte (effectue_par) ; chaque ajout / suppression est inscrit dans
--    `pointages_corrections_journal` (jamais modifié).
--  * L'alternance arrivée / départ est tenue : on ne peut pas poser deux
--    arrivées de suite, ni un départ sans arrivée avant.
--  * L'adresse e-mail du compte autorisé n'est PAS dans ce fichier (le dépôt
--    peut être public) : voir la partie 5.
-- ============================================================================


-- ============================================================================
-- PARTIE 1 — Tables
-- ============================================================================

create table if not exists public.pointages_correcteurs (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.pointages_correcteurs enable row level security;
-- Aucune policy : table lue et écrite uniquement par les fonctions ci-dessous
-- (security definer) et par le SQL Editor.

create table if not exists public.pointages_corrections_journal (
  id          uuid primary key default gen_random_uuid(),
  operation   text not null check (operation in ('ajout', 'suppression')),
  pointage_id uuid,
  creche_id   uuid,
  employe_id  uuid,
  referent_id uuid,
  action      text,
  horodatage  timestamptz,
  motif       text not null,
  par         uuid,
  le          timestamptz not null default now()
);
alter table public.pointages_corrections_journal enable row level security;


-- ============================================================================
-- PARTIE 2 — Fonctions d'aide (droit de corriger, mois verrouillé)
-- ============================================================================

create or replace function public.kk_peut_corriger_pointages()
returns boolean
language sql
stable
security definer
set search_path = public
as $fn_peut_corriger$
  select exists (select 1 from public.pointages_correcteurs c where c.user_id = auth.uid());
$fn_peut_corriger$;

revoke all on function public.kk_peut_corriger_pointages() from public, anon;
grant execute on function public.kk_peut_corriger_pointages() to authenticated;

-- Le mois du pointage (heure de Paris ET UTC, comme le calcul des heures
-- signées qui compare des dates côté serveur) est-il déjà validé par
-- signature pour cette personne ?
create or replace function public.kk_pointage_mois_valide(p_employe uuid, p_referent uuid, p_ts timestamptz)
returns boolean
language sql
stable
security definer
set search_path = public
as $fn_mois_valide$
  select exists (
    select 1 from public.heures_validations_mensuelles h
    where ((p_employe is not null and h.employe_id = p_employe)
        or (p_referent is not null and h.referent_id = p_referent))
      and (
        (h.annee = extract(year  from (p_ts at time zone 'Europe/Paris'))::int
         and h.mois = extract(month from (p_ts at time zone 'Europe/Paris'))::int)
        or
        (h.annee = extract(year  from (p_ts at time zone 'UTC'))::int
         and h.mois = extract(month from (p_ts at time zone 'UTC'))::int)
      )
  );
$fn_mois_valide$;

revoke all on function public.kk_pointage_mois_valide(uuid, uuid, timestamptz) from public, anon;
grant execute on function public.kk_pointage_mois_valide(uuid, uuid, timestamptz) to authenticated;

-- Lecture du journal : le compte autorisé et la direction (lecture seule).
drop policy if exists pointages_corrections_journal_select on public.pointages_corrections_journal;
create policy pointages_corrections_journal_select on public.pointages_corrections_journal
  for select to authenticated
  using (public.kk_peut_corriger_pointages() or public.kk_est_direction());


-- ============================================================================
-- PARTIE 3 — Ajouter / supprimer une correction (seule voie d'écriture)
-- ============================================================================

create or replace function public.kk_pointage_collab_ajouter(
  p_employe uuid, p_referent uuid, p_action text, p_horodatage timestamptz, p_motif text)
returns uuid
language plpgsql
security definer
set search_path = public
as $fn_collab_ajouter$
declare
  v_creche  uuid;
  v_prev    text;
  v_next    text;
  v_id      uuid;
begin
  if not public.kk_peut_corriger_pointages() then
    raise exception 'Correction réservée au compte autorisé.';
  end if;
  if (p_employe is null) = (p_referent is null) then
    raise exception 'Indiquez une seule personne (collaborateur ou référente).';
  end if;
  if p_action not in ('arrivee', 'depart') then
    raise exception 'Action inconnue.';
  end if;
  if p_horodatage is null or p_horodatage > now() + interval '1 minute' then
    raise exception 'L''heure ne peut pas être dans le futur.';
  end if;
  if coalesce(length(trim(p_motif)), 0) < 3 then
    raise exception 'Le motif de la correction est obligatoire.';
  end if;

  if p_employe is not null then
    select creche_id into v_creche from public.employes where id = p_employe;
  else
    select creche_id into v_creche from public.referents where id = p_referent;
  end if;
  if v_creche is null then
    raise exception 'Personne introuvable ou sans crèche.';
  end if;

  if public.kk_pointage_mois_valide(p_employe, p_referent, p_horodatage) then
    raise exception 'Ce mois est déjà validé par signature : il est verrouillé.';
  end if;

  -- Alternance arrivée / départ : pointage juste avant et juste après.
  select action into v_prev from public.pointages
    where ((p_employe is not null and employe_id = p_employe) or (p_referent is not null and salarie_id = p_referent))
      and horodatage < p_horodatage
    order by horodatage desc limit 1;
  select action into v_next from public.pointages
    where ((p_employe is not null and employe_id = p_employe) or (p_referent is not null and salarie_id = p_referent))
      and horodatage > p_horodatage
    order by horodatage asc limit 1;
  if p_action = 'arrivee' and (v_prev = 'arrivee' or v_next = 'arrivee') then
    raise exception 'Une arrivée est déjà pointée juste avant ou après cette heure.';
  end if;
  if p_action = 'depart' and (v_prev is distinct from 'arrivee' or v_next = 'depart') then
    raise exception 'Pas d''arrivée pointée avant cette heure (ou un départ suit déjà).';
  end if;

  perform set_config('kk.correction_pointage', 'on', true);
  insert into public.pointages (creche_id, employe_id, salarie_id, action, horodatage, effectue_par, source)
  values (v_creche, p_employe, p_referent, p_action, p_horodatage, auth.uid(), 'correction')
  returning id into v_id;

  insert into public.pointages_corrections_journal
    (operation, pointage_id, creche_id, employe_id, referent_id, action, horodatage, motif, par)
  values ('ajout', v_id, v_creche, p_employe, p_referent, p_action, p_horodatage, trim(p_motif), auth.uid());

  return v_id;
end;
$fn_collab_ajouter$;

revoke all on function public.kk_pointage_collab_ajouter(uuid, uuid, text, timestamptz, text) from public, anon;
grant execute on function public.kk_pointage_collab_ajouter(uuid, uuid, text, timestamptz, text) to authenticated;

create or replace function public.kk_pointage_collab_supprimer(p_id uuid, p_motif text)
returns void
language plpgsql
security definer
set search_path = public
as $fn_collab_supprimer$
declare
  v_p public.pointages;
begin
  if not public.kk_peut_corriger_pointages() then
    raise exception 'Correction réservée au compte autorisé.';
  end if;
  if coalesce(length(trim(p_motif)), 0) < 3 then
    raise exception 'Le motif est obligatoire.';
  end if;

  select * into v_p from public.pointages where id = p_id;
  if v_p.id is null or v_p.source <> 'correction' or (v_p.employe_id is null and v_p.salarie_id is null) then
    raise exception 'Seule une correction posée sur un collaborateur peut être supprimée ici (jamais un vrai pointage de tablette).';
  end if;
  if public.kk_pointage_mois_valide(v_p.employe_id, v_p.salarie_id, v_p.horodatage) then
    raise exception 'Ce mois est déjà validé par signature : il est verrouillé.';
  end if;

  perform set_config('kk.correction_pointage', 'on', true);
  delete from public.pointages where id = p_id;

  insert into public.pointages_corrections_journal
    (operation, pointage_id, creche_id, employe_id, referent_id, action, horodatage, motif, par)
  values ('suppression', p_id, v_p.creche_id, v_p.employe_id, v_p.salarie_id, v_p.action, v_p.horodatage, trim(p_motif), auth.uid());
end;
$fn_collab_supprimer$;

revoke all on function public.kk_pointage_collab_supprimer(uuid, text) from public, anon;
grant execute on function public.kk_pointage_collab_supprimer(uuid, text) to authenticated;


-- ============================================================================
-- PARTIE 4 — Garde sur la table `pointages` (toute autre voie est refusée)
-- ============================================================================
-- Pour une ligne qui concerne un collaborateur (employe_id) ou une référente
-- (salarie_id), hors fonctions ci-dessus :
--   * poser une ligne `source = 'correction'` est refusé ;
--   * modifier une ligne est refusé ;
--   * supprimer une correction est refusé ;
--   * toucher à un mois validé par signature est refusé.
-- Les pointages normaux de la tablette (insertion, annulation sous 2 minutes
-- d'un `kiosque_code`) ne sont pas touchés. Une suppression en cascade (fiche
-- supprimée) passe : pg_trigger_depth() > 1.

create or replace function public.kk_pointages_garde_collab()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn_garde_collab$
declare
  v public.pointages;
begin
  if tg_op = 'DELETE' then v := old; else v := new; end if;

  if (v.employe_id is null and v.salarie_id is null)
     or pg_trigger_depth() > 1
     or coalesce(current_setting('kk.correction_pointage', true), '') = 'on' then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  if public.kk_pointage_mois_valide(v.employe_id, v.salarie_id, v.horodatage) then
    raise exception 'Ce mois est déjà validé par signature : les pointages sont verrouillés.';
  end if;
  if tg_op = 'INSERT' and v.source = 'correction' then
    raise exception 'Correction réservée au compte autorisé (passer par « Pointé / prévu »).';
  end if;
  if tg_op = 'UPDATE' then
    raise exception 'Un pointage de collaborateur ne se modifie pas : seule une correction autorisée peut être ajoutée.';
  end if;
  if tg_op = 'DELETE' and old.source = 'correction' then
    raise exception 'Suppression d''une correction réservée au compte autorisé.';
  end if;

  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$fn_garde_collab$;

drop trigger if exists kk_pointages_garde_collab on public.pointages;
create trigger kk_pointages_garde_collab
  before insert or update or delete on public.pointages
  for each row execute function public.kk_pointages_garde_collab();


-- ============================================================================
-- PARTIE 5 — Désigner le compte autorisé (à lancer avec VOTRE adresse de
-- connexion ; ne pas la recopier dans le dépôt)
-- ============================================================================
-- Remplacer l'adresse entre guillemets, puis lancer :
--
--   insert into public.pointages_correcteurs (user_id)
--   select id from auth.users where lower(email) = lower('ADRESSE_DE_CONNEXION')
--   on conflict do nothing;
--
-- Vérifier qu'une ligne a bien été ajoutée (« INSERT 0 1 ») :
--
--   select count(*) from public.pointages_correcteurs;
--
-- Pour retirer ou changer de compte : delete from public.pointages_correcteurs ...
