-- Délai de surveillance réglable par dortoir (5 à 15 min ; vide = 15 min, le maximum réglementaire).
-- À appliquer à la main, 3 parties, une à la fois (après dortoir_surveillance.sql et dortoir_alerte.sql).

-- ---------- PARTIE 1 : colonne ----------
alter table public.nettoyage_pieces add column if not exists dortoir_delai_min int;
alter table public.nettoyage_pieces drop constraint if exists nettoyage_pieces_dortoir_delai_check;
alter table public.nettoyage_pieces add constraint nettoyage_pieces_dortoir_delai_check
  check (dortoir_delai_min is null or dortoir_delai_min between 5 and 15);

select column_name from information_schema.columns
 where table_schema = 'public' and table_name = 'nettoyage_pieces' and column_name = 'dortoir_delai_min';

-- ---------- PARTIE 2 : l'alerte suit le délai du dortoir (délai + 1 min) ----------
-- Même signature qu'avant (le planificateur et la fonction alerte-dortoir ne changent pas) :
-- p_minutes est conservé pour compatibilité, il n'est plus utilisé.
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
     and d.controle_le <= now() - make_interval(mins => coalesce(p.dortoir_delai_min, 15) + 1)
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

-- ---------- PARTIE 3 : vérification ----------
select pg_get_functiondef('public.kk_dortoir_retards_dus(int)'::regprocedure) like '%dortoir_delai_min%' as alerte_suit_le_delai;
