-- ============================================================================
-- Pointage : une seule fonction pour les enfants et le personnel
-- (interface de pointage unique de tablette.html)
--
-- À APPLIQUER À LA MAIN, UNE PARTIE À LA FOIS. Après
-- pointage_codes_uniques_enfants_personnel.sql (un code = une personne).
-- Additif : kk_kiosk_pointer_pictos et kk_kiosk_pointer_enfant_pictos restent en
-- place pour les tablettes qui ont encore l'ancienne page en cache.
-- Réponse : type = 'enfant' | 'employe' | 'salarie' ; label = prénom (enfant :
-- prénom + initiale du nom) ; sub = fonction (personnel), vide pour un enfant.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- PARTIE 1 — Fonction unifiée
-- ----------------------------------------------------------------------------
create or replace function public.kk_kiosk_pointer_unifie(p_token uuid, p_code text[], p_appareil text default null)
returns table(
  ok boolean,
  error text,
  type text,
  label text,
  sub text,
  action text,
  horodatage timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_device        public.kiosk_devices;
  v_enfant        public.enfants;
  v_referent      public.referents;
  v_employe       public.employes;
  v_recent_fail   int;
  v_creche_id     uuid;
  v_id            uuid;
  v_type          text;
  v_label         text;
  v_sub           text;
  v_last_action   text;
  v_new_action    text;
  v_horodatage    timestamptz;
  v_matches       int;
  v_source        text;
  v_reunion       boolean;
begin
  select * into v_device from public.kiosk_devices d
    where d.token = p_token and d.active = true;

  if v_device is null then
    return query select false, 'token_invalide', null::text, null::text, null::text, null::text, null::timestamptz;
    return;
  end if;

  if v_device.appareil_id is null or p_appareil is distinct from v_device.appareil_id then
    return query select false,
      case when v_device.appareil_id is null then 'appareil_inconnu' else 'autre_appareil' end,
      null::text, null::text, null::text, null::text, null::timestamptz;
    return;
  end if;

  select count(*) into v_recent_fail
    from public.kiosk_login_attempts a
    where a.device_id = v_device.id
      and a.success = false
      and a.attempted_at > now() - interval '5 minutes';

  if v_recent_fail >= 15 then
    return query select false, 'trop_de_tentatives', null::text, null::text, null::text, null::text, null::timestamptz;
    return;
  end if;

  if p_code is null or not public.kk_valid_code_pictos(p_code) then
    insert into public.kiosk_login_attempts(device_id, success) values (v_device.id, false);
    return query select false, 'code_invalide', null::text, null::text, null::text, null::text, null::timestamptz;
    return;
  end if;

  v_reunion := (v_device.type = 'reunion');
  v_creche_id := v_device.creche_id;
  v_source := case when v_reunion then 'kiosque_reunion' else 'kiosque_code' end;

  if v_reunion then
    -- Tablette de réunion : référents seulement (jamais d'enfants), toutes crèches.
    select count(*) into v_matches from public.referents r
      where r.creche_id is not null and r.code_pictos = p_code;
    if v_matches > 1 then
      insert into public.kiosk_login_attempts(device_id, success) values (v_device.id, false);
      return query select false, 'code_ambigu', null::text, null::text, null::text, null::text, null::timestamptz;
      return;
    end if;
    select * into v_referent from public.referents r
      where r.creche_id is not null and r.code_pictos = p_code
      limit 1;
    v_creche_id := v_referent.creche_id;
  else
    select * into v_enfant from public.enfants e
      where e.creche_id = v_creche_id and e.code_pictos = p_code
        and (e.date_sortie is null or e.date_sortie >= current_date)
      limit 1;

    select * into v_referent from public.referents r
      where r.creche_id = v_creche_id and r.code_pictos = p_code
      limit 1;

    select * into v_employe from public.employes em
      where em.creche_id = v_creche_id and em.code_pictos = p_code
      limit 1;
  end if;

  -- Référent + employé lié à ce référent = une seule personne, pas une ambiguïté.
  if v_referent.id is not null and v_employe.id is not null
     and v_referent.employe_id = v_employe.id then
    v_matches := 1;
  else
    v_matches := (case when v_referent.id is not null then 1 else 0 end)
               + (case when v_employe.id  is not null then 1 else 0 end);
  end if;
  v_matches := v_matches + (case when v_enfant.id is not null then 1 else 0 end);

  if v_matches > 1 then
    insert into public.kiosk_login_attempts(device_id, success) values (v_device.id, false);
    return query select false, 'code_ambigu', null::text, null::text, null::text, null::text, null::timestamptz;
    return;
  elsif v_enfant.id is not null then
    v_type := 'enfant';
    v_id := v_enfant.id;
    v_label := v_enfant.prenom || coalesce(' ' || left(v_enfant.nom, 1) || '.', '');
    v_sub := null;
  elsif v_referent.id is not null then
    v_label := v_referent.name;
    v_sub := coalesce(v_referent.poste, case when v_referent.role = 'direction' then 'Direction' else 'Directeur/trice technique' end);
    if v_referent.employe_id is not null then
      v_type := 'employe';
      v_id := v_referent.employe_id;
    else
      v_type := 'salarie';
      v_id := v_referent.id;
    end if;
  elsif v_employe.id is not null then
    v_type := 'employe';
    v_id := v_employe.id;
    v_label := v_employe.prenom;
    v_sub := coalesce(v_employe.poste, 'Employé(e)');
  else
    insert into public.kiosk_login_attempts(device_id, success) values (v_device.id, false);
    return query select false,
      case when v_reunion then 'reunion_referents_seulement' else 'code_inconnu' end,
      null::text, null::text, null::text, null::text, null::timestamptz;
    return;
  end if;

  if v_reunion then v_sub := 'Réunion hors crèche'; end if;

  select p.action into v_last_action
    from public.pointages p
    where p.creche_id = v_creche_id
      and ((v_type = 'enfant'  and p.enfant_id  = v_id)
        or (v_type = 'salarie' and p.salarie_id = v_id)
        or (v_type = 'employe' and p.employe_id = v_id))
      and p.horodatage::date = current_date
    order by p.horodatage desc
    limit 1;

  v_new_action := case when v_last_action = 'arrivee' then 'depart' else 'arrivee' end;

  if v_type = 'enfant' then
    insert into public.pointages as pt (creche_id, enfant_id, action, effectue_par, source)
      values (v_creche_id, v_id, v_new_action, null, v_source)
      returning pt.horodatage into v_horodatage;
  elsif v_type = 'salarie' then
    insert into public.pointages as pt (creche_id, salarie_id, action, effectue_par, source)
      values (v_creche_id, v_id, v_new_action, null, v_source)
      returning pt.horodatage into v_horodatage;
  else
    insert into public.pointages as pt (creche_id, employe_id, action, effectue_par, source)
      values (v_creche_id, v_id, v_new_action, null, v_source)
      returning pt.horodatage into v_horodatage;
  end if;

  insert into public.kiosk_login_attempts(device_id, success) values (v_device.id, true);

  return query select true, null::text, v_type, v_label, v_sub, v_new_action, v_horodatage;
end;
$$;


-- ----------------------------------------------------------------------------
-- PARTIE 2 — Droits d'exécution (comme les deux fonctions d'origine)
-- ----------------------------------------------------------------------------
revoke all on function public.kk_kiosk_pointer_unifie(uuid, text[], text) from public;
grant execute on function public.kk_kiosk_pointer_unifie(uuid, text[], text) to anon, authenticated;


-- ----------------------------------------------------------------------------
-- PARTIE 3 — Vérification (lecture seule, n'écrit aucun pointage) :
-- un jeton inconnu doit répondre token_invalide.
-- ----------------------------------------------------------------------------
select * from public.kk_kiosk_pointer_unifie(
  '00000000-0000-0000-0000-000000000000'::uuid,
  array['ours','zebre','hochet','baleine'], 'test');
