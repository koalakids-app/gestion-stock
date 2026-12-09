-- Suppression d'un compte de connexion (auth.users) : « Database error deleting user ».
-- Cause : des clés étrangères vers auth.users sans « on delete » (NO ACTION) bloquent la
-- suppression, notamment employes.user_id (l'edge function supprime le compte AVANT la fiche)
-- et les journaux (acces_documents.user_id, album_photos.user_id, created_by…).
-- Correctif : ces clés passent en « on delete set null » (l'historique reste, sans l'identité).
-- À APPLIQUER À LA MAIN dans le SQL Editor, UNE PARTIE À LA FOIS (exécuter, vérifier, passer à la suivante).

-- ============ PARTIE 1 — Diagnostic (lecture seule) ============
-- Liste les clés étrangères de `public` vers auth.users qui bloquent la suppression.
select c.conrelid::regclass as "table", a.attname as colonne, a.attnotnull as obligatoire, c.conname
from pg_constraint c
join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
join pg_namespace n on n.oid = c.connamespace
where c.contype = 'f'
  and c.confrelid = 'auth.users'::regclass
  and c.confdeltype in ('a', 'r')
  and n.nspname = 'public'
order by 1, 2;

-- ============ PARTIE 2 — Correctif ============
-- Pour chacune : colonne rendue facultative si besoin, puis clé recréée en ON DELETE SET NULL.
do $$
declare r record;
begin
  for r in
    select c.conrelid::regclass as tbl, c.conname, a.attname, a.attnotnull
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    join pg_namespace n on n.oid = c.connamespace
    where c.contype = 'f'
      and c.confrelid = 'auth.users'::regclass
      and c.confdeltype in ('a', 'r')
      and array_length(c.conkey, 1) = 1
      and n.nspname = 'public'
  loop
    if r.attnotnull then
      execute format('alter table %s alter column %I drop not null', r.tbl, r.attname);
    end if;
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
    execute format('alter table %s add constraint %I foreign key (%I) references auth.users(id) on delete set null',
                   r.tbl, r.conname, r.attname);
    raise notice 'corrigé : %.%', r.tbl, r.attname;
  end loop;
end $$;

-- ============ PARTIE 3 — Vérification ============
-- Doit renvoyer 0 ligne.
select c.conrelid::regclass as "table", a.attname as colonne
from pg_constraint c
join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
join pg_namespace n on n.oid = c.connamespace
where c.contype = 'f' and c.confrelid = 'auth.users'::regclass
  and c.confdeltype in ('a', 'r') and n.nspname = 'public';
