/**
 * Regroupement sémantique des sections des documents cliniques fusionnés
 * (anciens formulaires vierges).
 *
 * Les sections sans rapport entre elles sont placées dans des onglets de
 * navigation distincts ; les sections liées restent ensemble, en
 * sous-sections collapsibles (comme les onglets des formulaires CRH/CRC).
 * Une section absente de cette configuration est isolée dans son propre
 * onglet (aucune perte, aucun mélange forcé).
 */

export interface SectionGroupConfig {
  label: string
  /** Clés des sections du schéma d'origine (ex: `identite`, `grille`). */
  sections: string[]
}

export const SECTION_GROUPS: Record<string, readonly SectionGroupConfig[]> = {
  // Fiche pratique HDJ — identité, Examens du séjour, suivi
  'fiche-pratique-hdj': [
    { label: 'Informations générales', sections: ['identite'] },
    {
      label: 'Examens',
      sections: [
        'holterGlycemique',
        'holterTensionnel',
        'ips',
        'ecg',
        'hypotensionOrthostatique',
        'bilanBiologique',
      ],
    },
    { label: 'Suivi', sections: ['commentaires', 'prochainsRdv'] },
  ],

  // Fiche référence patient — identité, admission, référence (sortie), clôture
  'fiche-reference-patient': [
    { label: 'Admission', sections: ['admission', 'constantesAdmission'] },
    { label: 'Référence', sections: ['constantesReference', 'reference'] },
    { label: 'Clôture', sections: ['suivi', 'signature'] },
  ],

  // Lettre bilan ophtalmologique & cardiologique
  'lettre-bilan-oph-cardio': [
    { label: 'Lettre', sections: ['bilans', 'corps', 'signature'] },
  ],

  // Lettre de demande d'avis
  'lettre-demande-avis': [
    { label: 'Informations générales', sections: ['identite'] },
    { label: 'Demande', sections: ['objet', 'cloture', 'signature'] },
  ],

  // Ordonnance — patients groupés
  'ordo-groupes': [
    { label: 'Informations générales', sections: ['identite'] },
    {
      label: 'Ordonnance',
      sections: ['medicaments', 'quantites', 'protocoleInsulinotherapie', 'insulatard'],
    },
  ],

  // Ordonnance de sortie
  'ordo-sortie': [
    { label: 'Informations générales', sections: ['identite'] },
    { label: 'Ordonnance', sections: ['listes'] },
    { label: 'Clôture', sections: ['suivi', 'signature'] },
  ],

  // Protocole unifié d'insulinothérapie (les anciens codes restent mappés)
  'protocole-insuline': [
    { label: 'Choix du protocole', sections: ['identite'] },
    { label: 'Protocole', sections: ['grille', 'basal', 'regles'] },
  ],
  'protocole-insuline-lente': [
    { label: 'Informations générales', sections: ['identite'] },
    { label: 'Protocole', sections: ['grille', 'basal', 'regles'] },
  ],
  'protocole-insuline-semi-lente': [
    { label: 'Informations générales', sections: ['identite'] },
    { label: 'Protocole', sections: ['grille', 'basal', 'regles'] },
  ],
}