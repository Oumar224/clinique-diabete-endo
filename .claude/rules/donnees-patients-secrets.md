---
paths:
  - "**/*"
---

# Données patients, secrets et confidentialité

- **Aucune donnée patient réelle** dans le dépôt, les tests, fixtures, migrations, seeds, exemples, captures, vidéos, issues, PR, commits ou noms de branches. Utiliser uniquement des données fictives/démo (noms, dates, identifiants inventés).
- Les documents de référence locaux (PDF/DOCX de patients réels) servent seulement de modèle visuel sur la machine locale ; ne jamais les ajouter au dépôt ni recopier leur contenu dans les fixtures.
- **Aucun secret** (token, mot de passe, clé API, chaîne de connexion, certificat) dans le dépôt ou l'historique git. `.env` est ignoré ; ne jamais l'ajouter, l'afficher ou le citer dans une PR/issue.
- Pas de chemins personnels, noms de machines, IP privées, e-mails de personnel ou identifiants internes dans le code, les commits, branches, issues, PR ou captures ; utiliser des placeholders neutres.
- Les logs et messages d'erreur affichés à l'utilisateur ne doivent pas exposer de données patient ou de secret.
- Pas d'attribution IA dans les commits ou les PR ; rester factuel et concis.
