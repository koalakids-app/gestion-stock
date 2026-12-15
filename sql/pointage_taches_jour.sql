-- ============================================================================
-- Pointage : tâches de nettoyage du jour de la pro qui vient de pointer
-- (tableau de bord affiché sur tablette.html à l'arrivée)
--
-- À APPLIQUER À LA MAIN, UNE PARTIE À LA FOIS. Après nettoyage_horaire.sql et
-- pointage_unifie.sql. Additif : sans cette fonction, le pointage s'affiche
-- comme avant (la page ignore l'erreur).
--
-- La fonction retrouve la personne d'après le code (comme kk_kiosk_pointer_unifie,
-- sans enregistrer de pointage), puis renvoie les lignes du plan de nettoyage
-- de sa crèche dont l'horaire désigné (nettoyage_plan.horaire, 'HH:MM-HH:MM' ou
-- 'HH:MM') est celui qu'elle a au planning aujourd'hui, et qui sont à faire
-- aujourd'hui : « chaque jour », « chaque semaine » avec le jour prévu
-- d'aujourd'hui, « chaque mois » dont le jour prévu tombe aujourd'hui.
-- `fait` = déjà noté au registre aujourd'hui. Rien n'est renvoyé pour un enfant,
-- une tablette de réunion, un code inconnu ou un week-end. Un code qui ne
-- désigne aucun personnel compte comme un échec (même limite de tentatives que
-- le pointage, kiosk_login_attempts).
-- ============================================================================


-- ----------------------------------------------------------------------------
-- PARTIE 1 — Fonction
-- ----------------------------------------------------------------------------
create or replace function public.kk_kiosk_taches_jour(p_token uuid, p_code text[], p_appareil text default null)
returns table(
  libelle text,
  methode text,
  produit text,
  piece text,
  frequence text,
  jour text,
  horaire text,
  fait boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_device     public.kiosk_devices;
  v_referent   public.referents;
  v_employe    public.employes;
  v_creche     text;
  v_prenoms    text[] := '{}';
  v_shifts     text[];
  v_starts     text[];
  v_d          date := (now() at time zone 'Europe/Paris')::date;
  v_idx        int;
  v_noms       text[] := array['lundi','mardi','mercredi','jeudi','vendredi'];
begin
  select * into v_device from public.kiosk_devices d where d.token = p_token and d.active = true;
  if v_device is null or v_device.type = 'reunion' then return; end if;
  if v_device.appareil_id is null or p_appareil is distinct from v_device.appareil_id then return; end if;

  if (select count(*) from public.kiosk_login_attempts a
        where a.device_id = v_device.id and a.success = false
          and a.attempted_at > now() - interval '5 minutes') >= 15 then
    return;
  end if;
  if p_code is null or not public.kk_valid_code_pictos(p_code) then return; end if;

  v_idx := extract(isodow from v_d)::int - 1;      -- 0 = lundi
  if v_idx > 4 then return; end if;

  select * into v_referent from public.referents r
    where r.creche_id = v_device.creche_id and r.code_pictos = p_code limit 1;
  select * into v_employe from public.employes em
    where em.creche_id = v_device.creche_id and em.code_pictos = p_code limit 1;

  if v_referent.id is null and v_employe.id is null then
    -- Pas du personnel (enfant ou code inconnu) : rien à montrer ; compté comme essai raté.
    if not exists (select 1 from public.enfants e where e.creche_id = v_device.creche_id and e.code_pictos = p_code) then
      insert into public.kiosk_login_attempts(device_id, success) values (v_device.id, false);
    end if;
    return;
  end if;

  if v_referent.id is not null then
    v_prenoms := v_prenoms || lower(split_part(btrim(v_referent.name), ' ', 1));
  end if;
  if v_employe.id is not null then
    v_prenoms := v_prenoms || lower(btrim(v_employe.prenom));
    if v_employe.planning_nom is not null then v_prenoms := v_prenoms || lower(btrim(v_employe.planning_nom)); end if;
  end if;

  select regexp_replace(regexp_replace(c.name, '^Koalakids\s+', '', 'i'), '^Toulon\s+', '', 'i')
    into v_creche from public.creches c where c.id = v_device.creche_id;
  v_creche := btrim(v_creche);

  -- Journées de la personne au planning aujourd'hui : 'HH:MM-HH:MM' et heures d'arrivée.
  select array_agg(distinct lpad(left(pe.hdebut, 5), 5, '0') || '-' || lpad(left(pe.hfin, 5), 5, '0')),
         array_agg(distinct lpad(left(pe.hdebut, 5), 5, '0'))
    into v_shifts, v_starts
    from public.planning_equipe pe
    where pe.creche_id = v_device.creche_id
      and pe.semaine = date_trunc('week', v_d)::date
      and pe.jour = v_idx
      and (pe.type is null or pe.type = 'presence')
      and pe.hdebut is not null and pe.hfin is not null
      and lower(btrim(pe.prenom)) = any (v_prenoms);
  if v_shifts is null then return; end if;

  return query
    select p.libelle, p.methode, pr.nom, np.nom, p.frequence, p.jour, p.horaire,
           exists (select 1 from public.nettoyage_journal j where j.plan_id = p.id and j.fait_le = v_d)
      from public.nettoyage_plan p
      left join public.produits_entretien pr on pr.id = p.produit_id
      left join public.nettoyage_pieces np on np.id = p.piece_id
      where p.creche = v_creche
        and p.actif
        and p.horaire is not null
        and (p.horaire = any (v_shifts) or (position('-' in p.horaire) = 0 and p.horaire = any (v_starts)))
        and (
          p.frequence = 'quotidien'
          or (p.frequence = 'hebdomadaire' and p.jour = v_noms[v_idx + 1])
          or (p.frequence = 'mensuel' and case
                when p.jour ~ '^[1-5]:' and split_part(p.jour, ':', 2) = v_noms[v_idx + 1] then
                  case when split_part(p.jour, ':', 1) = '5'
                       then date_trunc('month', v_d + 7) <> date_trunc('month', v_d)
                       else ceil(extract(day from v_d) / 7.0) = split_part(p.jour, ':', 1)::int end
                else false end)
        )
      order by np.ordre nulls last, p.type, p.ordre, p.libelle;
end;
$$;


-- ----------------------------------------------------------------------------
-- PARTIE 2 — Droits d'exécution (comme les fonctions de pointage)
-- ----------------------------------------------------------------------------
revoke all on function public.kk_kiosk_taches_jour(uuid, text[], text) from public;
grant execute on function public.kk_kiosk_taches_jour(uuid, text[], text) to anon, authenticated;


-- ----------------------------------------------------------------------------
-- PARTIE 3 — Vérification (lecture seule) : un jeton inconnu ne renvoie rien.
-- ----------------------------------------------------------------------------
select count(*) as lignes from public.kk_kiosk_taches_jour(
  '00000000-0000-0000-0000-000000000000'::uuid,
  array['ours','zebre','hochet','baleine'], 'test');
