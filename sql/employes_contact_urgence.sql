-- ============================================================================
-- Personne à contacter en cas d'urgence (hors secours) pour un(e) collaborateur/trice
-- ============================================================================
-- Saisie dans Demandes > Collaborateurs/trices > fiche > Identité.
-- À exécuter dans l'éditeur SQL de Supabase (une seule instruction).
-- Sans effet sur les données existantes : les colonnes restent vides.
-- ============================================================================

alter table public.employes
  add column if not exists urgence_nom text,
  add column if not exists urgence_telephone text;
