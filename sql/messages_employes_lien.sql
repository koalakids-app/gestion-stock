-- Messages aux employé·es : lien facultatif (article, vidéo…).
-- À appliquer à la main. Une seule instruction (partie 1/1).

-- PARTIE 1
alter table public.messages_employes
  add column if not exists lien text;
