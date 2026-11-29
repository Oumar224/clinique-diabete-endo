#!/bin/bash
# Script pour compiler et lancer le serveur Express

cd /home/oumar-zenithblox/projects/clinique-diabete-endo/electron

# Compiler les fichiers nécessaires en CommonJS
tsc --module commonjs --target ES2020 \
   --resolveJsonModule \
   --esModuleInterop \
   main.server.ts \
   middleware/auth-middleware.ts \
   routes/labo-factures.ts \
   database/db.ts

# Lancer le serveur compilé
node main.server.js
