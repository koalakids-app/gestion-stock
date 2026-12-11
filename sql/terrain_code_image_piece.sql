-- ============================================================================
-- Accès terrain par code image depuis l'affichette QR d'une pièce (n'importe quel téléphone)
-- ============================================================================
-- Le QR (terrain.html?piece=<id>) n'a pas de jeton de tablette : la crèche est
-- retrouvée par la pièce. Si la crèche a activé le code image (creches.terrain_code_image),
-- la page affiche les 4 images. À appliquer à la main APRÈS terrain_code_image.sql
-- et nettoyage_pieces.sql, UNE PARTIE À LA FOIS. Puis redéployer terrain-code-image.
-- ============================================================================

-- ---------- PARTIE 1 : compteur d'essais par crèche (aucune policy) ----------
create table if not exists public.terrain_piece_essais (
  id           bigint generated always as identity primary key,
  creche_id    uuid not null references public.creches(id) on delete cascade,
  success      boolean not null,
  attempted_at timestamptz not null default now()
);
create index if not exists terrain_piece_essais_idx on public.terrain_piece_essais (creche_id, attempted_at desc);
alter table public.terrain_piece_essais enable row level security;

-- ---------- PARTIE 2 : mode de la crèche d'une pièce (lisible sans compte) ----------
create or replace function public.kk_terrain_mode_piece(p_piece uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select c.terrain_code_image
       from public.nettoyage_pieces p
       join public.creches c on public.kk_stock_couches_nom_court(c.name) = p.creche
      where p.id = p_piece and p.actif = true
      order by c.created_at nulls last
      limit 1),
    false);
$$;
revoke all on function public.kk_terrain_mode_piece(uuid) from public;
grant execute on function public.kk_terrain_mode_piece(uuid) to anon, authenticated;

-- ---------- PARTIE 3 : identification (service seulement, 5 échecs / 10 min / crèche) ----------
create or replace function public.kk_terrain_identifier_piece(p_piece uuid, p_code text[])
returns table(ok boolean, error text, user_id uuid, label text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_creche uuid;
  v_actif  boolean;
  v_fails  int;
  v_ids    uuid[];
  v_ref    public.referents;
begin
  select c.id, c.terrain_code_image into v_creche, v_actif
    from public.nettoyage_pieces p
    join public.creches c on public.kk_stock_couches_nom_court(c.name) = p.creche
   where p.id = p_piece and p.actif = true
   order by c.created_at nulls last
   limit 1;
  if v_creche is null then
    return query select false, 'token_invalide', null::uuid, null::text; return;
  end if;
  if not coalesce(v_actif, false) then
    return query select false, 'mode_desactive', null::uuid, null::text; return;
  end if;

  select count(*) into v_fails from public.terrain_piece_essais
   where creche_id = v_creche and success = false and attempted_at > now() - interval '10 minutes';
  if v_fails >= 5 then
    return query select false, 'trop_de_tentatives', null::uuid, null::text; return;
  end if;

  if p_code is null or not public.kk_valid_code_pictos(p_code) then
    insert into public.terrain_piece_essais(creche_id, success) values (v_creche, false);
    return query select false, 'code_invalide', null::uuid, null::text; return;
  end if;

  select array_agg(distinct r.id) into v_ids
    from public.referents r
   where r.creche_id = v_creche
     and (r.code_pictos = p_code
          or r.employe_id in (select e.id from public.employes e
                               where e.creche_id = v_creche and e.code_pictos = p_code));
  if v_ids is null then
    insert into public.terrain_piece_essais(creche_id, success) values (v_creche, false);
    return query select false, 'code_inconnu', null::uuid, null::text; return;
  end if;
  if array_length(v_ids, 1) > 1 then
    insert into public.terrain_piece_essais(creche_id, success) values (v_creche, false);
    return query select false, 'code_ambigu', null::uuid, null::text; return;
  end if;

  select * into v_ref from public.referents where id = v_ids[1];
  if v_ref.role = 'direction' then
    return query select false, 'code_direction', null::uuid, null::text; return;
  end if;
  if v_ref.user_id is null then
    return query select false, 'sans_compte', null::uuid, null::text; return;
  end if;

  insert into public.terrain_piece_essais(creche_id, success) values (v_creche, true);
  return query select true, null::text, v_ref.user_id, v_ref.name;
end;
$$;
revoke all on function public.kk_terrain_identifier_piece(uuid, text[]) from public, anon, authenticated;
grant execute on function public.kk_terrain_identifier_piece(uuid, text[]) to service_role;
