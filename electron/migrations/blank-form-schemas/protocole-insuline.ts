/** Schéma v2 du protocole unifié : le rendu est délégué au widget dédié. */
export const PROTOCOLE_INSULINE_UNIFIED_SCHEMA = {
  version: 2,
  tabs: [
    {
      key: 'protocole',
      title: 'Protocole insulinothérapie',
      sections: [{
        key: 'protocoleSection',
        title: 'Protocole insulinothérapie',
        widget: 'ProtocoleInsulineForm',
        fields: [],
      }],
    },
  ],
  customFields: [],
} as const
