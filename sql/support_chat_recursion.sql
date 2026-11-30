-- Chat assistance : « infinite recursion detected in policy for relation support_messages ».
-- La politique INSERT `support_messages_insert_support` interrogeait support_messages dans son
-- propre contrôle : Postgres refuse (erreur 500) tout envoi de message. On déplace ce test dans
-- une fonction SECURITY DEFINER (qui ne repasse pas par la RLS).
-- À appliquer à la main, UNE PARTIE À LA FOIS (SQL Editor de Supabase).

-- ───────── PARTIE 1 : la fonction ─────────
create or replace function public.kk_support_conv_dans_mon_org(p_conv uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.support_messages m
     where m.conversation_user_id = p_conv
       and m.org_id = public.kk_mon_org()
  );
$$;

revoke all on function public.kk_support_conv_dans_mon_org(uuid) from public, anon;
grant execute on function public.kk_support_conv_dans_mon_org(uuid) to authenticated;

-- ───────── PARTIE 2 : la politique ─────────
drop policy if exists support_messages_insert_support on public.support_messages;
create policy support_messages_insert_support on public.support_messages
  for insert to authenticated
  with check (
    public.kk_est_support()
    and auteur_id = (select auth.uid())
    and from_support = true
    and public.kk_support_conv_dans_mon_org(conversation_user_id)
  );
