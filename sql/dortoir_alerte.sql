-- ============================================================================
-- Alerte « passage de surveillance du dortoir manquant » sur la tablette de la crèche
-- ============================================================================
-- Le scan d'un dortoir dit « des enfants dorment, personne n'est dans la pièce ».
-- Si plus aucun passage n'est enregistré 16 minutes après le dernier (et sans « fin de
-- surveillance »), une notification part sur la ou les TABLETTES de la crèche qui ont
-- activé les alertes (jamais sur les téléphones personnels). Une seule alerte par retard.
-- À appliquer à la main APRÈS dortoir_surveillance.sql, UNE PARTIE À LA FOIS (4 parties).
-- La partie 4 (planificateur) n'est à lancer qu'après le déploiement de l'edge function
-- alerte-dortoir (JWT activé, déployée par deploy-functions.yml).
-- ============================================================================

-- ---------- PARTIE 1 : tablettes abonnées + mémoire des alertes envoyées ----------
create table if not exists public.dortoir_alerte_appareils (
  id         uuid primary key default gen_random_uuid(),
  device_id  uuid not null references public.kiosk_devices(id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth_key   text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index if not exists dortoir_alerte_appareils_device_idx on public.dortoir_alerte_appareils (device_id);
alter table public.dortoir_alerte_appareils enable row level security;
revoke all on public.dortoir_alerte_appareils from anon, authenticated;

create table if not exists public.dortoir_alertes (
  id              bigint generated always as identity primary key,
  piece_id        uuid not null references public.nettoyage_pieces(id) on delete cascade,
  dernier_passage timestamptz not null,
  envoye_le       timestamptz not null default now(),
  unique (piece_id, dernier_passage)
);
alter table public.dortoir_alertes enable row level security;
revoke all on public.dortoir_alertes from anon, authenticated;

select tablename, rowsecurity from pg_tables
 where schemaname = 'public' and tablename in ('dortoir_alerte_appareils', 'dortoir_alertes');

-- ---------- PARTIE 2 : abonnement d'une tablette (jeton du lien Accès terrain, sans compte) ----------
create or replace function public.kk_dortoir_alerte_abonner(
  p_token uuid, p_appareil text, p_endpoint text, p_p256dh text, p_auth text, p_ua text default null)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare v_dev uuid;
begin
  if p_endpoint is null or p_endpoint !~ '^https://' or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then
    return false;
  end if;
  if not public.kk_kiosk_appareil_ok(p_token, p_appareil) then return false; end if;
  select id into v_dev from public.kiosk_devices where token = p_token and active = true;
  if v_dev is null then return false; end if;

  insert into public.dortoir_alerte_appareils(device_id, endpoint, p256dh, auth_key, user_agent)
  values (v_dev, p_endpoint, p_p256dh, p_auth, left(p_ua, 300))
  on conflict (endpoint) do update
    set device_id = excluded.device_id, p256dh = excluded.p256dh, auth_key = excluded.auth_key;

  -- 3 abonnements au plus par tablette (le plus récent est gardé)
  delete from public.dortoir_alerte_appareils d
   where d.device_id = v_dev
     and d.id not in (select id from public.dortoir_alerte_appareils
                       where device_id = v_dev order by created_at desc limit 3);
  return true;
end;
$$;
revoke all on function public.kk_dortoir_alerte_abonner(uuid, text, text, text, text, text) from public;
grant execute on function public.kk_dortoir_alerte_abonner(uuid, text, text, text, text, text) to anon, authenticated;

create or replace function public.kk_dortoir_alerte_desabonner(p_token uuid, p_appareil text, p_endpoint text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.kk_kiosk_appareil_ok(p_token, p_appareil) then return false; end if;
  delete from public.dortoir_alerte_appareils a
   using public.kiosk_devices d
   where a.device_id = d.id and d.token = p_token and a.endpoint = p_endpoint;
  return true;
end;
$$;
revoke all on function public.kk_dortoir_alerte_desabonner(uuid, text, text) from public;
grant execute on function public.kk_dortoir_alerte_desabonner(uuid, text, text) to anon, authenticated;

select proname from pg_proc
 where pronamespace = 'public'::regnamespace and proname like 'kk_dortoir_alerte_%';

-- ---------- PARTIE 3 : détection des retards (service seulement) ----------
-- Un retard = dernier passage de type « controle » (pas de « fin ») vieux de 16 min ou plus,
-- mais de moins de 90 min (au-delà, la sieste est considérée comme terminée), dans un
-- dortoir actif dont la crèche a au moins une tablette abonnée, et pas déjà signalé.
create or replace function public.kk_dortoir_retards_dus(p_minutes int default 16)
returns table(piece_id uuid, creche text, nom text, dernier_le timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.creche, p.nom, d.controle_le
    from public.nettoyage_pieces p
    join lateral (select s.controle_le, s.type from public.dortoir_surveillance s
                   where s.piece_id = p.id order by s.controle_le desc limit 1) d on true
   where p.actif = true and p.dortoir = true
     and d.type = 'controle'
     and d.controle_le <= now() - make_interval(mins => p_minutes)
     and d.controle_le >  now() - interval '90 minutes'
     and not exists (select 1 from public.dortoir_alertes a
                      where a.piece_id = p.id and a.dernier_passage = d.controle_le)
     and exists (select 1 from public.creches c
                   join public.kiosk_devices k on k.creche_id = c.id and k.active = true
                   join public.dortoir_alerte_appareils ap on ap.device_id = k.id
                  where public.kk_stock_couches_nom_court(c.name) = p.creche);
$$;
revoke all on function public.kk_dortoir_retards_dus(int) from public, anon, authenticated;
grant execute on function public.kk_dortoir_retards_dus(int) to service_role;

-- Prend les retards à signaler (une seule fois : l'alerte est mémorisée) et renvoie les tablettes à prévenir.
create or replace function public.kk_dortoir_retards_prendre(p_minutes int default 16)
returns table(piece_id uuid, creche text, nom text, dernier_le timestamptz,
              appareil_id uuid, endpoint text, p256dh text, auth_key text)
language sql
volatile
security definer
set search_path = public
as $$
  with dus as (select * from public.kk_dortoir_retards_dus(p_minutes)),
  pris as (
    insert into public.dortoir_alertes(piece_id, dernier_passage)
    select dus.piece_id, dus.dernier_le from dus
    on conflict (piece_id, dernier_passage) do nothing
    returning dortoir_alertes.piece_id, dortoir_alertes.dernier_passage
  )
  select dus.piece_id, dus.creche, dus.nom, dus.dernier_le, ap.id, ap.endpoint, ap.p256dh, ap.auth_key
    from dus
    join pris on pris.piece_id = dus.piece_id and pris.dernier_passage = dus.dernier_le
    join public.creches c on public.kk_stock_couches_nom_court(c.name) = dus.creche
    join public.kiosk_devices k on k.creche_id = c.id and k.active = true
    join public.dortoir_alerte_appareils ap on ap.device_id = k.id;
$$;
revoke all on function public.kk_dortoir_retards_prendre(int) from public, anon, authenticated;
grant execute on function public.kk_dortoir_retards_prendre(int) to service_role;

-- Si l'envoi échoue partout, l'edge function rend l'alerte (nouvel essai à la minute suivante).
create or replace function public.kk_dortoir_alerte_rendre(p_piece uuid, p_dernier timestamptz)
returns void
language sql
security definer
set search_path = public
as $$ delete from public.dortoir_alertes where piece_id = p_piece and dernier_passage = p_dernier; $$;
revoke all on function public.kk_dortoir_alerte_rendre(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.kk_dortoir_alerte_rendre(uuid, timestamptz) to service_role;

select proname from pg_proc
 where pronamespace = 'public'::regnamespace and proname in ('kk_dortoir_retards_dus', 'kk_dortoir_retards_prendre', 'kk_dortoir_alerte_rendre');

-- ---------- PARTIE 4 : planificateur, toutes les minutes (à lancer après le déploiement de la fonction) ----------
-- L'appel HTTP ne part que s'il y a un retard à signaler. Remplacer <CLE_ANON> par la clé
-- « anon » (publique) du projet : la fonction vérifie le JWT et ne fait rien d'autre que
-- signaler des retards déjà dus, une seule fois.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

select cron.schedule(
  'alerte-dortoir',
  '* * * * *',
  $cron$
  select net.http_post(
    url := 'https://juyrceadazrovlitxceb.supabase.co/functions/v1/alerte-dortoir',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer <CLE_ANON>'),
    body := '{}'::jsonb
  )
  where exists (select 1 from public.kk_dortoir_retards_dus(16));
  $cron$
);

select jobname, schedule, active from cron.job where jobname = 'alerte-dortoir';
-- Pour arrêter : select cron.unschedule('alerte-dortoir');
