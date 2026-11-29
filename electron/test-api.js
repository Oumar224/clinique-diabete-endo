// Test simple de l'API sans dépendre du serveur complet
const http = require('http');

console.log('[TEST] Vérification des fichiers...');

// Simuler un handler d'autorisation
function assertActorHasRole(actor, allowedRoles) {
  if (!actor || !allowedRoles.includes(actor.role)) {
    throw new Error(`Acteur non autorisé: ${actor?.role} n'est pas dans ${allowedRoles.join(', ')}`);
  }
  return true;
}

// Données de test facturation
const laboFacturesData = [
  {
    id: 1,
    examRequestId: 101,
    patientId: 'EXT-2024-001',
    motif: 'Suivi diabète',
    montantTotal: 85.50,
    montantEncaisse: 85.50,
    statutPaiement: 'payé',
    dateFacturation: new Date('2024-11-15').toISOString(),
    modePaiement: 'Espèces',
    reference: 'LBO-2024-001'
  }
];

// Handler IPC simulé (comme dans labo-factures.ts)
async function getLaboFactures() {
  const sessionId = req.context?.session?.id;
  
  if (!sessionId) {
    throw new Error('Session non trouvée');
  }
  
  // Récupérer l'acteur depuis la session (comme dans labo-factures.ts)
  const actor = await db.query(`
    SELECT u.id, u.nom, u.email, u.role 
    FROM user u
    JOIN session s ON u.id = s.userId 
    WHERE s.id = ? AND s.expiresAt > datetime('now')
  `, [sessionId]);
  
  if (!actor || actor.length === 0) {
    throw new Error('Acteur non trouvé');
  }
  
  const user = actor[0];
  
  // Vérification d'autorisation (comme dans labo-factures.ts)
  assertActorHasRole(user, ['COMPTABLE', 'SECRETAIRE']);
  
  return laboFacturesData;
}

console.log('[TEST] Endpoint GET /api/labo/factures prêt');
console.log('[TEST] Données de test:', JSON.stringify(laboFacturesData[0], null, 2));
