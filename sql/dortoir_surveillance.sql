-- ============================================================================
-- Surveillance du dortoir : contrôle toutes les 15 minutes (Accès terrain)
-- ============================================================================
-- Règle : tant qu'au moins un enfant est dans le dortoir, l'équipe contrôle le
-- dortoir toutes les 15 minutes et le note. Un seul contrôle couvre tous les
-- enfants présents. Un seul dortoir par crèche.
--
-- Deux tables :
--   dortoir_presence  une ligne par séjour d'un enfant (couché -> réveillé).
--   dortoir_controle  une ligne par contrôle (heure réelle, visa, enfants
--                     présents à cet instant, observation éventuelle).
--
-- Registre de traçabilité : un contrôle ne se modifie pas. Une présence ne se
-- complète qu'une fois (heure de réveil), figée par un déclencheur.
-- Suppression : direction, ou auteur dans les 15 minutes (erreur de clic).
-- Droits : direction (toutes les crèches) ; employé·e et référent·e : leur
-- crèche (kk_ma_creche()). Conservation : 3 ans, la table n'est jamais purgée.
--
-- À exécuter dans le SQL Editor Supabase, UNE PARTIE À LA FOIS. Idempotent.
-- ============================================================================


-- ============================================================================
-- PARTIE 1 / 5 — Table des présences (qui est dans le dortoir)
-- ============================================================================
create table if not exists public.dortoir_presence (
  id             uuid primary key default gen_random_uuid(),
  creche_id      uuid not null references public.creches(id) on delete cascade,
  enfant_id      uuid not null references public.enfants(id) on delete cascade,
  entre_a        timestamptz not null default now(),
  entre_par      text,
  entre_par_user uuid default auth.uid(),
  sort_a         timestamptz,
  sort_par       text,
  sort_par_user  uuid,
  created_at     timestamptz not null default now()
);

create index if not exists dortoir_presence_creche_idx
  on public.dortoir_presence (creche_id, entre_a desc);

-- Un enfant ne peut pas être « couché » deux fois en même temps.
create unique index if not exists dortoir_presence_ouverte_uq
  on public.dortoir_presence (enfant_id) where sort_a is null;

alter table public.dortoir_presence enable row level security;


-- ============================================================================
-- PARTIE 2 / 5 — Table des contrôles
-- ============================================================================
create table if not exists public.dortoir_controle (
  id             uuid primary key default gen_random_uuid(),
  creche_id      uuid not null references public.creches(id) on delete cascade,
  fait_a         timestamptz not null default now(),
  du_a           timestamptz,
  retard_min     integer not null default 0 check (retard_min >= 0),
  nb_enfants     integer not null default 0 check (nb_enfants >= 0),
  enfants_ids    uuid[] not null default '{}',
  anomalie       boolean not null default false,
  observation    text,
  cloture        boolean not null default false,
  fait_par       text,
  fait_par_user  uuid default auth.uid(),
  created_at     timestamptz not null default now(),
  -- une anomalie sans explication ne s'enregistre pas
  constraint dortoir_controle_anomalie_obs
    check (not anomalie or length(btrim(coalesce(observation, ''))) > 0)
);

create index if not exists dortoir_controle_creche_idx
  on public.dortoir_controle (creche_id, fait_a desc);

alter table public.dortoir_controle enable row level security;


-- ============================================================================
-- PARTIE 3 / 5 — Droits des présences
-- ============================================================================
drop policy if exists dortoir_presence_select on public.dortoir_presence;
create policy dortoir_presence_select on public.dortoir_presence
  for select to authenticated
  using (
    public.kk_est_direction()
    or (public.kk_mon_role() in ('employe','referent') and creche_id = public.kk_ma_creche())
  );

drop policy if exists dortoir_presence_insert on public.dortoir_presence;
create policy dortoir_presence_insert on public.dortoir_presence
  for insert to authenticated
  with check (
    entre_par_user = auth.uid()
    and sort_a is null
    and (
      public.kk_est_direction()
      or (public.kk_mon_role() in ('employe','referent') and creche_id = public.kk_ma_creche())
    )
  );

-- UPDATE : sert uniquement à noter le réveil (heure de sortie).
drop policy if exists dortoir_presence_update on public.dortoir_presence;
create policy dortoir_presence_update on public.dortoir_presence
  for update to authenticated
  using (
    sort_a is null
    and (
      public.kk_est_direction()
      or (public.kk_mon_role() in ('employe','referent') and creche_id = public.kk_ma_creche())
    )
  )
  with check (sort_par_user = auth.uid());

drop policy if exists dortoir_presence_delete on public.dortoir_presence;
create policy dortoir_presence_delete on public.dortoir_presence
  for delete to authenticated
  using (
    public.kk_est_direction()
    or (entre_par_user = auth.uid() and sort_a is null and created_at > now() - interval '15 minutes')
  );

-- Seule la sortie peut être renseignée, une fois ; tout le reste est figé.
create or replace function public.dortoir_presence_fige()
returns trigger language plpgsql as $$
begin
  if old.sort_a is not null then
    raise exception 'Cette présence est déjà clôturée.';
  end if;
  if new.creche_id <> old.creche_id or new.enfant_id <> old.enfant_id
     or new.entre_a <> old.entre_a or new.entre_par_user is distinct from old.entre_par_user
     or new.entre_par is distinct from old.entre_par then
    raise exception 'Seule l''heure de réveil peut être renseignée.';
  end if;
  if new.sort_a is null then
    new.sort_a := now();
  end if;
  return new;
end;
$$;

drop trigger if exists dortoir_presence_fige on public.dortoir_presence;
create trigger dortoir_presence_fige
  before update on public.dortoir_presence
  for each row execute function public.dortoir_presence_fige();


-- ============================================================================
-- PARTIE 4 / 5 — Droits des contrôles (pas de modification)
-- ============================================================================
drop policy if exists dortoir_controle_select on public.dortoir_controle;
create policy dortoir_controle_select on public.dortoir_controle
  for select to authenticated
  using (
    public.kk_est_direction()
    or (public.kk_mon_role() in ('employe','referent') and creche_id = public.kk_ma_creche())
  );

drop policy if exists dortoir_controle_insert on public.dortoir_controle;
create policy dortoir_controle_insert on public.dortoir_controle
  for insert to authenticated
  with check (
    fait_par_user = auth.uid()
    and (
      public.kk_est_direction()
      or (public.kk_mon_role() in ('employe','referent') and creche_id = public.kk_ma_creche())
    )
  );

-- Aucune policy UPDATE : un contrôle ne se modifie pas.
drop policy if exists dortoir_controle_delete on public.dortoir_controle;
create policy dortoir_controle_delete on public.dortoir_controle
  for delete to authenticated
  using (
    public.kk_est_direction()
    or (fait_par_user = auth.uid() and created_at > now() - interval '15 minutes')
  );


-- ============================================================================
-- PARTIE 5 / 5 — Vérification (lecture seule)
-- ============================================================================
-- Doit renvoyer rowsecurity = true pour les deux tables, puis 4 policies pour
-- dortoir_presence (select, insert, update, delete) et 3 pour dortoir_controle.
select tablename, rowsecurity from pg_tables
 where schemaname = 'public' and tablename in ('dortoir_presence','dortoir_controle')
 order by tablename;

select tablename, policyname, cmd from pg_policies
 where schemaname = 'public' and tablename in ('dortoir_presence','dortoir_controle')
 order by tablename, cmd;

-- Annulation complète (historique compris) :
-- drop table if exists public.dortoir_controle;
-- drop table if exists public.dortoir_presence;
-- drop function if exists public.dortoir_presence_fige();
