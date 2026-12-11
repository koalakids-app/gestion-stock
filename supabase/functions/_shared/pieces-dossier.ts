// Pièces du dossier d'inscription demandées aux familles : liste et calcul de ce qui manque.
// RECOPIÉ de PIECES_ADMIN (js/enfants/02-part.js) et de js/pages/pieces.js : à garder en phase
// (même choix assumé que pour les autres copies de cette liste).
// Une pièce est « reçue » quand enfants_documents_admin contient un fichier avec sa piece_key
// (dépôt par pieces.html, import par la crèche, ou dépôt de l'Espace famille avec une pièce choisie).
// Le dossier n'est évalué que si la crèche l'a demandé en ligne (une ligne dans dossiers_pieces
// non annulée) : sinon les enfants dont le dossier est papier seraient tous « incomplets ».
// deno-lint-ignore-file no-explicit-any

export const PIECES_DOSSIER: { key: string; label: string; optionnel?: boolean }[] = [
  { key: "livret_famille", label: "Copie du livret de famille" },
  { key: "piece_identite_parents", label: "Copie de la pièce d'identité des parents" },
  { key: "justificatif_domicile", label: "Justificatif de domicile de moins de trois mois" },
  { key: "acte_naissance", label: "Copie intégrale de l'acte de naissance de l'enfant" },
  { key: "attestation_vitale", label: "Attestation de la carte vitale" },
  { key: "caf_allocataire", label: "Récépissé de l'attestation du n° allocataire CAF" },
  { key: "attestation_rc", label: "Attestation de responsabilité civile pour l'année en cours" },
  { key: "autorite_parentale", label: "Justificatif de l'autorité parentale (couples séparés/divorcés)", optionnel: true },
  { key: "avis_imposition", label: "Copie du dernier avis d'imposition" },
  { key: "bulletin_salaire", label: "Dernier bulletin de salaire ou attestation Pôle Emploi" },
  { key: "rib", label: "Relevé d'identité bancaire" },
];

export function libellePiece(key: string): string | null {
  return PIECES_DOSSIER.find((p) => p.key === key)?.label ?? null;
}

/** null = dossier non demandé en ligne (rien à signaler) ; sinon pièces obligatoires manquantes. */
export async function piecesManquantes(sb: any, enfantId: string):
  Promise<{ manquantes: { key: string; label: string }[]; total: number } | null> {
  try {
    const { data: dossiers, error: dErr } = await sb.from("dossiers_pieces")
      .select("statut").eq("enfant_id", enfantId);
    if (dErr) { console.error("[pieces-dossier] dossiers", dErr); return null; }
    if (!(dossiers || []).some((d: any) => d.statut !== "annule")) return null;

    const { data: recues, error: rErr } = await sb.from("enfants_documents_admin")
      .select("piece_key").eq("enfant_id", enfantId).not("piece_key", "is", null);
    if (rErr) { console.error("[pieces-dossier] pièces", rErr); return null; }
    const cles = new Set((recues || []).map((r: any) => r.piece_key));
    const requises = PIECES_DOSSIER.filter((p) => !p.optionnel);
    return {
      manquantes: requises.filter((p) => !cles.has(p.key)).map((p) => ({ key: p.key, label: p.label })),
      total: requises.length,
    };
  } catch (e) {
    console.error("[pieces-dossier]", e);
    return null;
  }
}
