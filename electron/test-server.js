/**
 * Test du serveur Express - simple Node.js script
 */

const http = require('http');
const express = require('express');
const { db } = require('./database/db');
const authMiddleware = require('./middleware/auth-middleware').default;

// Création d'un serveur Express minimal pour le test
const app = express();
app.use(express.json());

// Middleware de simulation de l'authentification
app.use((req, res, next) => {
  req.context = { actor: { userId: 1, role: 'COMPTABLE', email: 'test@test.com', nom: 'Test User' } };
  next();
});

// Route test simple
app.get('/api/labo/factures', async (req, res) => {
  res.json({ 
    success: true, 
    data: [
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
    ]
  });
});

// Lancement du serveur
const server = app.listen(3002, () => {
  console.log('[TEST-SERVER] Serveur actif sur http://localhost:3002');
  console.log('[TEST-SERVER] Endpoint test: GET /api/labo/factures');
});

// Test via HTTP
const testRequest = async () => {
  try {
    const response = await new Promise((resolve, reject) => {
      const req = http.request('http://localhost:3002/api/labo/factures', { 
        method: 'GET',
        timeout: 5000
      }, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(data) }));
      });
      req.on('error', reject);
      req.end();
    });

    console.log('[TEST-SERVER] Réponse:', response.status, response.body);
  } catch (err) {
    console.error('[TEST-SERVER] Erreur de test:', err.message);
  }
};

// Lancer le test après 1 seconde
setTimeout(testRequest, 1000);
