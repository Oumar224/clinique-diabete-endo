---
paths:
  - "package.json"
  - "package-lock.json"
  - "electron-builder.json5"
  - "scripts/**"
  - ".github/**"
---

# Release Windows et packaging

- L'application est packagée pour Windows avec **electron-builder** en NSIS (`electron-builder.json5`, cible `nsis`).
- La version de release est portée par `package.json` ; mettre à jour aussi `package-lock.json` si nécessaire.
- `npm run build` et `npm run build:release` publient sur GitHub (`--publish always`). `build:release` exige explicitement `CDE_ALLOW_PUBLISH=1` et un `GH_TOKEN` valide ; ne jamais publier de version, tag ou release sans demande explicite.
- Ne jamais committer `.env`, un token, un certificat ou un secret de signature. Les secrets restent dans l'environnement ou le coffre local.
- Une release doit inclure les artefacts Windows attendus (installateur `.exe`, `.blockmap`, `latest.yml`) et être vérifiée après publication (release GitHub, assets, notes de version).
- En cas de doute sur une release, demander avant de lancer le packaging ou de déplacer un tag.
