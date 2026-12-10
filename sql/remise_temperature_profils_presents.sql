-- ============================================================================
-- Remise en température : plats à contrôler selon les enfants présents
-- ============================================================================
-- La fonction kk_remise_temp_profils(date) dit, pour la crèche du compte,
-- combien d'enfants présents ce jour-là mangent chaque profil de repas :
--   bb6   = code repas BB   (« Bébés − de 6 mois » du bon traiteur)
--   bb18  = code repas M    (« Bébés 6-18 mois »)
--   grand = code repas G    (grands et périscolaire)
-- Mêmes règles que le bon traiteur : repas forcé (repas_base) sinon âge à la date,
-- biberon (BIB) et PAI avec panier repas exclus, absence déclarée exclue sauf si
-- l'enfant a été pointé. Présent = ligne de présence 'present' / 'partial' ce jour ;
-- à défaut de toute ligne de la semaine, contrat récent couvrant ce jour de semaine.
-- `connu` = faux quand aucune présence n'est enregistrée ce jour-là : l'application
-- ne filtre alors rien (tous les plats du menu restent à contrôler).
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
    select e.id, e.dob, e.repas_base, e.groupe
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
    base := regexp_replace(coalesce(base,''), '(SV|SPV|SPA)$', '');
    if base = 'BB' then bb6 := bb6 + 1;
    elsif base = 'M' then bb18 := bb18 + 1;
    elsif base = 'G' then grand := grand + 1;
    end if;
  end loop;

  return jsonb_build_object('connu', true, 'bb6', bb6, 'bb18', bb18, 'grand', grand, 'pai', v_pai_json);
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
-- Doit renvoyer la fonction et ses droits (authenticated, pas anon) :
select p.proname, p.prosecdef as security_definer,
       has_function_privilege('anon', p.oid, 'execute') as anon_peut,
       has_function_privilege('authenticated', p.oid, 'execute') as connecte_peut
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname = 'kk_remise_temp_profils';

-- Annulation : drop function if exists public.kk_remise_temp_profils(date);
