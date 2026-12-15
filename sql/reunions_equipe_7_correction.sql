-- ============================================================================
-- Correction d'un compte rendu validé par le/la référent·e (reunions_equipe)
-- ============================================================================
-- Le compte rendu reste « validé » (la validation d'origine n'est pas effacée),
-- mais le/la référent·e de la crèche peut corriger le texte. Chaque correction
-- est tracée (corrige_le posé par la base, corrige_par par l'application).
-- La réouverture (valide -> brouillon) reste réservée à la direction.
--
-- À appliquer à la main sur Supabase, UNE PARTIE À LA FOIS (3 parties).
-- ============================================================================

-- ── PARTIE 1 : colonnes de trace ────────────────────────────────────────────
alter table public.reunions_equipe add column if not exists corrige_le timestamptz;
alter table public.reunions_equipe add column if not exists corrige_par uuid references public.referents(id);

-- ── PARTIE 2 : le verrou laisse passer la correction ────────────────────────
create or replace function public.kk_reunions_equipe_verrou()
returns trigger
language plpgsql
as $$
declare
  v_direction boolean;
begin
  if old.statut = 'valide' then
    select exists (
      select 1 from public.referents r
      where r.user_id = auth.uid() and r.creche_id is null
    ) into v_direction;

    -- Seule la direction rouvre un compte rendu validé.
    if new.statut <> 'valide' and not v_direction then
      raise exception 'Seule la direction peut rouvrir un compte rendu validé.';
    end if;

    -- Correction : la validation d'origine et le rattachement restent intacts.
    if new.statut = 'valide' then
      new.valide_le   := old.valide_le;
      new.valide_par  := old.valide_par;
      new.creche_id   := old.creche_id;
      new.type        := old.type;
      new.auteur_id   := old.auteur_id;
      new.corrige_le  := now();
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- ── PARTIE 3 : la policy du/de la référent·e accepte aussi un CR validé ─────
alter policy reunions_equipe_update_referent on public.reunions_equipe
  using (
    exists (
      select 1 from public.referents r
      where r.user_id = auth.uid()
        and r.creche_id is not null
        and (
          r.creche_id = reunions_equipe.creche_id
          or (reunions_equipe.type = 'directeurs' and reunions_equipe.auteur_id = r.id)
        )
    )
  );
