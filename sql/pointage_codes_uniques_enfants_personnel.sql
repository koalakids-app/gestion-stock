-- ============================================================================
-- Pointage : un code image désigne une seule personne dans la crèche
-- (préparation de l'interface de pointage unique, enfants + personnel)
--
-- À APPLIQUER À LA MAIN, UNE PARTIE À LA FOIS (l'éditeur SQL de Supabase
-- s'arrête à la première erreur sans la signaler : exécuter chaque partie
-- séparément, puis lancer la partie 4 de vérification).
-- Prérequis : claude_37-kiosque-code-images.sql et
-- kiosque_code_pictos_lien_employe.sql (déjà appliqués).
-- Diagnostic préalable (2026-12-02) : aucun code partagé entre enfants et
-- personnel, aucun doublon dans une même catégorie.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- PARTIE 1 — Fonction d'aide : le code est-il déjà pris dans la crèche ?
-- (enfants, employés, référents ; non appelable depuis l'API)
-- ----------------------------------------------------------------------------
create or replace function public.kk_code_pictos_pris(p_creche_id uuid, p_code text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists(select 1 from public.enfants   where creche_id = p_creche_id and code_pictos = p_code)
      or exists(select 1 from public.employes  where creche_id = p_creche_id and code_pictos = p_code)
      or exists(select 1 from public.referents where creche_id = p_creche_id and code_pictos = p_code);
$$;

revoke all on function public.kk_code_pictos_pris(uuid, text[]) from public, anon, authenticated;


-- ----------------------------------------------------------------------------
-- PARTIE 2 — Les trois générateurs tirent un code libre dans les trois tables
-- ----------------------------------------------------------------------------
create or replace function public.generer_code_pictos(p_creche_id uuid)
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pool     text[] := public.kk_pictos_pool();
  v_code     text[];
  v_attempts int := 0;
begin
  loop
    v_attempts := v_attempts + 1;
    if v_attempts > 200 then
      raise exception 'Impossible de générer un code_pictos unique pour la crèche %', p_creche_id;
    end if;
    select array_agg(picto) into v_code
      from (select picto from unnest(v_pool) as picto order by random() limit 4) s;
    exit when not public.kk_code_pictos_pris(p_creche_id, v_code);
  end loop;
  return v_code;
end;
$$;

create or replace function public.generer_code_pictos_referent(p_creche_id uuid)
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pool     text[] := public.kk_pictos_pool();
  v_code     text[];
  v_attempts int := 0;
begin
  loop
    v_attempts := v_attempts + 1;
    if v_attempts > 200 then
      raise exception 'Impossible de générer un code_pictos unique pour la crèche %', p_creche_id;
    end if;
    select array_agg(picto) into v_code
      from (select picto from unnest(v_pool) as picto order by random() limit 4) s;
    exit when not public.kk_code_pictos_pris(p_creche_id, v_code);
  end loop;
  return v_code;
end;
$$;

create or replace function public.generer_code_pictos_employe(p_creche_id uuid)
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pool     text[] := public.kk_pictos_pool();
  v_code     text[];
  v_attempts int := 0;
begin
  loop
    v_attempts := v_attempts + 1;
    if v_attempts > 200 then
      raise exception 'Impossible de générer un code_pictos unique pour la crèche %', p_creche_id;
    end if;
    select array_agg(picto) into v_code
      from (select picto from unnest(v_pool) as picto order by random() limit 4) s;
    exit when not public.kk_code_pictos_pris(p_creche_id, v_code);
  end loop;
  return v_code;
end;
$$;


-- ----------------------------------------------------------------------------
-- PARTIE 3 — Garde-fous : refuser un code déjà porté par un enfant (côté
-- personnel) ou par un membre du personnel (côté enfants), dans la même crèche.
-- Ne change rien à la règle interne du personnel (référent lié à sa fiche
-- employé = même code, voulu).
-- ----------------------------------------------------------------------------
create or replace function public.kk_garde_code_enfant()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.code_pictos is null or new.creche_id is null then return new; end if;
  if new.date_sortie is not null and new.date_sortie < current_date then return new; end if;
  if exists(select 1 from public.employes  where creche_id = new.creche_id and code_pictos = new.code_pictos)
     or exists(select 1 from public.referents where creche_id = new.creche_id and code_pictos = new.code_pictos) then
    raise exception 'code_pictos_deja_utilise' using errcode = '23505';
  end if;
  return new;
end;
$$;

create or replace function public.kk_garde_code_personnel()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.code_pictos is null or new.creche_id is null then return new; end if;
  if exists(select 1 from public.enfants
             where creche_id = new.creche_id and code_pictos = new.code_pictos
               and (date_sortie is null or date_sortie >= current_date)) then
    raise exception 'code_pictos_deja_utilise' using errcode = '23505';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_kk_garde_code_enfant on public.enfants;
create trigger trg_kk_garde_code_enfant
  before insert or update of code_pictos, creche_id, date_sortie on public.enfants
  for each row execute function public.kk_garde_code_enfant();

drop trigger if exists trg_kk_garde_code_employe on public.employes;
create trigger trg_kk_garde_code_employe
  before insert or update of code_pictos, creche_id on public.employes
  for each row execute function public.kk_garde_code_personnel();

drop trigger if exists trg_kk_garde_code_referent on public.referents;
create trigger trg_kk_garde_code_referent
  before insert or update of code_pictos, creche_id on public.referents
  for each row execute function public.kk_garde_code_personnel();


-- ----------------------------------------------------------------------------
-- PARTIE 4 — Vérification (lecture seule) : doit renvoyer 0, 0, 3
-- ----------------------------------------------------------------------------
select
  (select count(*) from public.enfants e
     join public.employes p on p.creche_id = e.creche_id and p.code_pictos = e.code_pictos
    where e.code_pictos is not null) as enfants_vs_employes,
  (select count(*) from public.enfants e
     join public.referents r on r.creche_id = e.creche_id and r.code_pictos = e.code_pictos
    where e.code_pictos is not null) as enfants_vs_referents,
  (select count(*) from pg_trigger
    where tgname in ('trg_kk_garde_code_enfant','trg_kk_garde_code_employe','trg_kk_garde_code_referent')) as gardes_en_place;
