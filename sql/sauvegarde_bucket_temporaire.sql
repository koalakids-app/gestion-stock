-- ============================================================================
-- Sauvegarde hebdomadaire : bucket de transit (un seul e-mail au lieu de plusieurs)
-- ============================================================================
-- Chaque appel de la fonction `sauvegarde-hebdomadaire` (paramètre `lot`) dépose son morceau
-- compressé dans ce bucket PRIVÉ ; l'appel final (`assembler=1`) les met bout à bout, chiffre
-- l'ensemble et l'envoie en UN SEUL e-mail, puis vide le dossier du lot.
-- Aucune policy : seul le rôle service (la fonction) y accède ; anon et authenticated n'y voient rien.
-- À appliquer à la main sur Supabase : une seule partie. Idempotent.
-- ============================================================================

-- PARTIE 1 : création du bucket privé
insert into storage.buckets (id, name, public, file_size_limit)
values ('sauvegardes-tmp', 'sauvegardes-tmp', false, 52428800)
on conflict (id) do update
  set public = false,
      file_size_limit = 52428800;

-- PARTIE 2 (contrôle, facultatif) : doit renvoyer une ligne avec public = false
-- select id, public from storage.buckets where id = 'sauvegardes-tmp';
