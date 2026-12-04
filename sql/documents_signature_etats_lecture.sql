-- ============================================================================
-- Documents « à signer à distance » : état des signatures lisible par toute la
-- crèche (et non seulement par la personne qui a créé la demande).
-- ============================================================================
-- Problème : la politique `sigpend_select` de signatures_pending ne laisse lire
-- que le créateur de la demande (ou la direction, pour les créateurs de
-- l'organisation). Un·e référent·e d'une autre crèche voyait donc « À faire
-- signer » sur un protocole pourtant signé.
-- Solution : deux fonctions SECURITY DEFINER, sans toucher à la politique.
--   1) kk_sig_etats_documents : états (jamais le jeton ni le tracé) ;
--   2) kk_sig_signature_lue   : tracé d'une demande SIGNÉE seulement.
-- Droits : compte connecté ayant une fiche `referents`, hors rôle `employe`,
-- et seulement pour les documents de son organisation (même règle que
-- `docs_read` sur documents_koala).
--
-- À appliquer à la main, UNE PARTIE À LA FOIS (3 parties).
-- ============================================================================


-- ===== PARTIE 1 / 3 : états des signatures =================================
create or replace function public.kk_sig_etats_documents(p_ids uuid[])
returns table(id uuid, document_id uuid, signataire text, signed_at timestamptz,
              expire_at timestamptz, created_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, s.document_id, s.signataire, s.signed_at, s.expire_at, s.created_at
    from public.signatures_pending s
    join public.documents_koala d on d.id = s.document_id
   where s.document_id = any(p_ids)
     and s.role_sign = 'document_distance'
     and coalesce(public.kk_mon_role(), '') not in ('', 'employe')
     and (
          (d.creche_id is not null and d.creche_id in
             (select c.id from public.creches c where c.org_id = public.kk_mon_org()))
       or (d.creche_id is null and d.org_id = public.kk_mon_org())
     )
   order by s.created_at desc;
$$;


-- ===== PARTIE 2 / 3 : tracé d'une signature déjà reçue =====================
create or replace function public.kk_sig_signature_lue(p_id uuid)
returns table(signature_data text, signed_at timestamptz, signataire text)
language sql
stable
security definer
set search_path = public
as $$
  select s.signature_data, s.signed_at, s.signataire
    from public.signatures_pending s
    join public.documents_koala d on d.id = s.document_id
   where s.id = p_id
     and s.role_sign = 'document_distance'
     and s.signed_at is not null
     and coalesce(public.kk_mon_role(), '') not in ('', 'employe')
     and (
          (d.creche_id is not null and d.creche_id in
             (select c.id from public.creches c where c.org_id = public.kk_mon_org()))
       or (d.creche_id is null and d.org_id = public.kk_mon_org())
     );
$$;


-- ===== PARTIE 3 / 3 : droits d'appel (connectés seulement) =================
revoke all on function public.kk_sig_etats_documents(uuid[]) from public, anon;
revoke all on function public.kk_sig_signature_lue(uuid)     from public, anon;
grant execute on function public.kk_sig_etats_documents(uuid[]) to authenticated;
grant execute on function public.kk_sig_signature_lue(uuid)     to authenticated;
