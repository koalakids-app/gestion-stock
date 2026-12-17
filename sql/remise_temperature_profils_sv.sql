-- ============================================================================
-- Remise en température : plat « sans viande » seulement s'il y a des enfants SV présents
-- ============================================================================
-- Ajoute à kk_remise_temp_profils(date) les effectifs présents au régime « sans viande »
-- (enfants.regime_repas = 'SV', ou code repas se terminant par SV) : bb6_sv, bb18_sv, grand_sv.
-- Le reste est inchangé (voir remise_temperature_profils_presents.sql). L'application masque
-- alors le poisson / l'omelette proposé en alternative à une viande quand aucun enfant SV du
-- profil n'est présent. Sans cette mise à jour, rien n'est masqué (comme avant).
--
-- À exécuter dans le SQL Editor Supabase, UNE PARTIE À LA FOIS. Idempotent.
-- ============================================================================


-- ============================================================================
-- PARTIE 1 / 3 — Fonction
-- ============================================================================
create or replace function public.kk_remise_temp_profils(p_date date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_creche uuid := public.kk_ma_creche();
  v_lundi  date := date_trunc('week', p_date)::date;
  v_dow    int  := extract(isodow from p_date)::int;
  v_lignes int;
  r record;
  m int;
  base text;
  bb6 int := 0; bb18 int := 0; grand int := 0;
  sv6 int := 0; sv18 int := 0; svg int := 0; est_sv boolean;
  v_pres uuid[]; v_pai_json jsonb;
begin
  if v_creche is null or public.kk_mon_role() not in ('employe','referent','direction') then
    return jsonb_build_object('connu', false);
  end if;

  select count(*) into v_lignes
    from public.presences p
    join public.enfants e on e.id = p.enfant_id
   where e.creche_id = v_creche
     and p.presence_date = p_date
     and p.status in ('present','partial');

  if v_lignes = 0 then
    return jsonb_build_object('connu', false);
  end if;

  select coalesce(array_agg(e.id), '{}') into v_pres
      from public.enfants e
     where e.creche_id = v_creche
       and e.archive_le is null
       and (
         exists (select 1 from public.presences p
                  where p.enfant_id = e.id and p.presence_date = p_date
                    and p.status in ('present','partial'))
         or (
           not exists (select 1 from public.presences p
                        where p.enfant_id = e.id
                          and p.presence_date between v_lundi and v_lundi + 4)
           and exists (select 1 from public.enfants_contrats c
                        where c.enfant_id = e.id
                          and (c.date_debut is null or c.date_debut <= p_date)
                          and (c.date_fin is null or c.date_fin >= p_date)
                          and c.date_debut >= v_lundi - 28
                          and v_dow::text = any (string_to_array(regexp_replace(c.jours::text, '[^0-9,]', '', 'g'), ','))
                      )
         )
       )
       and not exists (select 1 from public.enfants_absences a
                        where a.enfant_id = e.id and a.date_debut <= p_date and a.date_fin >= p_date
                          and not exists (select 1 from public.presences p
                                           where p.enfant_id = e.id and p.presence_date = p_date
                                             and p.source = 'pointage'));

  select coalesce(jsonb_agg(x.enfant_id), '[]'::jsonb) into v_pai_json
    from public.pai x
   where x.actif and x.panier_repas and x.enfant_id = any (v_pres);

  for r in
    select e.id, e.dob, e.repas_base, e.groupe, e.regime_repas
      from public.enfants e
     where e.id = any (v_pres)
       and not exists (select 1 from public.pai x
                        where x.enfant_id = e.id and x.actif and x.panier_repas)
  loop
    base := nullif(r.repas_base, '');
    if base is null then
      if r.dob is null then
        base := case when coalesce(r.groupe,'') like '%Bébé%' then 'BB'
                     when coalesce(r.groupe,'') like '%Moyen%' then 'M'
                     when coalesce(r.groupe,'') like '%Grand%' then 'G'
                     else null end;
      else
        m := (extract(year from p_date) - extract(year from r.dob))::int * 12
           + (extract(month from p_date) - extract(month from r.dob))::int;
        if extract(day from p_date) < extract(day from r.dob) then m := m - 1; end if;
        base := case when m < 6 then 'BIB' when m < 12 then 'BB' when m < 18 then 'M' else 'G' end;
      end if;
    end if;
    est_sv := coalesce(r.regime_repas,'') = 'SV' or coalesce(base,'') ~ 'SV$';
    base := regexp_replace(coalesce(base,''), '(SV|SPV|SPA)$', '');
    if base = 'BB' then bb6 := bb6 + 1; if est_sv then sv6 := sv6 + 1; end if;
    elsif base = 'M' then bb18 := bb18 + 1; if est_sv then sv18 := sv18 + 1; end if;
    elsif base = 'G' then grand := grand + 1; if est_sv then svg := svg + 1; end if;
    end if;
  end loop;

  return jsonb_build_object('connu', true, 'bb6', bb6, 'bb18', bb18, 'grand', grand,
    'bb6_sv', sv6, 'bb18_sv', sv18, 'grand_sv', svg, 'pai', v_pai_json);
end;
$$;


-- ============================================================================
-- PARTIE 2 / 3 — Droits (comptes connectés seulement)
-- ============================================================================
revoke all on function public.kk_remise_temp_profils(date) from public, anon;
grant execute on function public.kk_remise_temp_profils(date) to authenticated;


-- ============================================================================
-- PARTIE 3 / 3 — Vérification (lecture seule)
-- ============================================================================
select p.proname,
       has_function_privilege('anon', p.oid, 'execute') as anon_peut,
       has_function_privilege('authenticated', p.oid, 'execute') as connecte_peut,
       pg_get_functiondef(p.oid) like '%bb18_sv%' as version_sv
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname = 'kk_remise_temp_profils';
