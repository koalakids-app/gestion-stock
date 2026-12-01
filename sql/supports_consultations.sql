-- ============================================================================
-- Supports pédagogiques : nombre de consultations (anonyme)
-- ============================================================================
-- Un simple compteur par support et par jour : on ne sait JAMAIS qui a ouvert
-- un support (aucun user_id), seulement combien de fois il l'a été.
--  * supports_consultations : (support_id, jour) -> nb. Lecture : direction.
--  * kk_support_consulte(p_support) : incrémente le compteur du jour ; appelée
--    par la page à l'ouverture d'un support (comptes référent·e / collaborateur).
-- À appliquer à la main sur Supabase (projet juyrceadazrovlitxceb), APRÈS
-- supports_pedagogiques.sql, UNE PARTIE À LA FOIS. Idempotent.
-- ============================================================================

-- PARTIE 1 : table
create table if not exists public.supports_consultations (
  support_id uuid not null references public.supports_pedagogiques(id) on delete cascade,
  jour       date not null default current_date,
  nb         integer not null default 0,
  primary key (support_id, jour)
);
alter table public.supports_consultations enable row level security;

-- PARTIE 2 : lecture réservée à la direction (aucune écriture directe)
drop policy if exists supports_consultations_lecture on public.supports_consultations;
create policy supports_consultations_lecture on public.supports_consultations
  for select to authenticated
  using (public.kk_est_direction()
         and exists (select 1 from public.supports_pedagogiques s
                     where s.id = support_id and s.org_id = public.kk_mon_org()));

-- PARTIE 3 : fonction de comptage (sans identité)
create or replace function public.kk_support_consulte(p_support uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if not public.kk_support_membre() then return; end if;
  if not exists (select 1 from public.supports_pedagogiques
                 where id = p_support and org_id = public.kk_mon_org()) then return; end if;
  insert into public.supports_consultations (support_id, jour, nb)
  values (p_support, current_date, 1)
  on conflict (support_id, jour) do update set nb = public.supports_consultations.nb + 1;
end;
$$;
revoke all on function public.kk_support_consulte(uuid) from public, anon;
grant execute on function public.kk_support_consulte(uuid) to authenticated;
