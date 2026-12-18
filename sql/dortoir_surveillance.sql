-- ============================================================================
-- Surveillance du dortoir : registre des passages (toutes les 10 à 15 minutes)
-- ============================================================================
-- Une pièce de nettoyage_pieces peut être marquée « dortoir ». Son affichette QR
-- (terrain.html?piece=<id>) enregistre alors un passage dès que la personne s'est
-- identifiée (4 images ou compte) : l'heure vient du SERVEUR, jamais de l'appareil.
-- À appliquer à la main APRÈS nettoyage_pieces.sql, UNE PARTIE À LA FOIS (3 parties).
-- ============================================================================

-- ---------- PARTIE 1 : colonne « dortoir » + registre ----------
alter table public.nettoyage_pieces
  add column if not exists dortoir boolean not null default false;

create table if not exists public.dortoir_surveillance (
  id          uuid primary key default gen_random_uuid(),
  piece_id    uuid not null references public.nettoyage_pieces(id) on delete cascade,
  creche      text not null,
  type        text not null default 'controle' check (type in ('controle', 'fin')),
  controle_le timestamptz not null default now(),
  user_id     uuid references auth.users(id) on delete set null,
  nom         text,
  created_at  timestamptz not null default now()
);
create index if not exists dortoir_surveillance_piece_idx
  on public.dortoir_surveillance (piece_id, controle_le desc);
create index if not exists dortoir_surveillance_creche_idx
  on public.dortoir_surveillance (creche, controle_le desc);

alter table public.dortoir_surveillance enable row level security;

-- lecture : toute personne de la crèche ; écriture : uniquement par la fonction de la partie 2 ;
-- suppression (erreur de scan) : direction seule
drop policy if exists dortoir_surveillance_select on public.dortoir_surveillance;
create policy dortoir_surveillance_select on public.dortoir_surveillance
  for select to authenticated
  using (public.kk_acces_creche_nom(creche));

drop policy if exists dortoir_surveillance_delete on public.dortoir_surveillance;
create policy dortoir_surveillance_delete on public.dortoir_surveillance
  for delete to authenticated
  using (public.kk_est_direction() and public.kk_acces_creche_nom(creche));

revoke all on public.dortoir_surveillance from anon, authenticated;
grant select, delete on public.dortoir_surveillance to authenticated;

select column_name from information_schema.columns
 where table_schema = 'public' and table_name = 'nettoyage_pieces' and column_name = 'dortoir';
select tablename, rowsecurity from pg_tables
 where schemaname = 'public' and tablename = 'dortoir_surveillance';

-- ---------- PARTIE 2 : enregistrement d'un passage (heure serveur) ----------
create or replace function public.kk_dortoir_pointer(p_piece uuid, p_type text default 'controle')
returns table(ok boolean, error text, controle_le timestamptz, nom text, deja boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_piece  public.nettoyage_pieces;
  v_nom    text;
  v_der    public.dortoir_surveillance;
  v_type   text := coalesce(nullif(p_type, ''), 'controle');
begin
  if auth.uid() is null then
    return query select false, 'non_connecte', null::timestamptz, null::text, false; return;
  end if;
  if v_type not in ('controle', 'fin') then
    return query select false, 'type_invalide', null::timestamptz, null::text, false; return;
  end if;

  select * into v_piece from public.nettoyage_pieces
   where id = p_piece and actif = true and dortoir = true;
  if v_piece.id is null then
    return query select false, 'dortoir_introuvable', null::timestamptz, null::text, false; return;
  end if;
  if not public.kk_acces_creche_nom(v_piece.creche) then
    return query select false, 'acces_refuse', null::timestamptz, null::text, false; return;
  end if;

  select r.name into v_nom from public.referents r where r.user_id = auth.uid() limit 1;

  -- double scan (rechargement de page, deux passages d'affilée) : même personne, même type, moins de 2 min
  select * into v_der from public.dortoir_surveillance d
   where d.piece_id = v_piece.id and d.user_id = auth.uid() and d.type = v_type
     and d.controle_le > now() - interval '2 minutes'
   order by d.controle_le desc limit 1;
  if v_der.id is not null then
    return query select true, null::text, v_der.controle_le, v_der.nom, true; return;
  end if;

  insert into public.dortoir_surveillance(piece_id, creche, type, user_id, nom)
  values (v_piece.id, v_piece.creche, v_type, auth.uid(), v_nom)
  returning dortoir_surveillance.controle_le, dortoir_surveillance.nom
  into controle_le, nom;
  return query select true, null::text, controle_le, nom, false;
end;
$$;
revoke all on function public.kk_dortoir_pointer(uuid, text) from public, anon;
grant execute on function public.kk_dortoir_pointer(uuid, text) to authenticated;

select proname, prosecdef from pg_proc
 where proname = 'kk_dortoir_pointer' and pronamespace = 'public'::regnamespace;

-- ---------- PARTIE 3 : vérification ----------
-- Marquer un dortoir (ou le faire depuis Stock › Nettoyages › Paramétrer les pièces) :
--   update public.nettoyage_pieces set dortoir = true where nom ilike '%dortoir%';
select id, creche, nom, dortoir from public.nettoyage_pieces order by creche, ordre;
-- Après un scan fait depuis l'appli :
select creche, type, controle_le, nom from public.dortoir_surveillance order by controle_le desc limit 10;
