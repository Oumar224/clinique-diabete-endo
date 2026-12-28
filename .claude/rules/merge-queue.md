# Merge queue

La fusion dans `main` passe par la merge queue, jamais par un merge manuel.

- Une PR prête (checks CI verts + revue faite) reçoit le label `queue` : `gh pr edit <n> --add-label queue`.
- Un correctif prioritaire, y compris quand `main` est rouge, reçoit `queue:hotfix`.
- Attendre la fusion avec `node scripts/merge-queue/merge-queue.mjs wait <n>` (jamais `gh pr checks --watch` ou `gh run watch` avec un intervalle court).
- Ne jamais annuler un workflow sauf urgence : label `queue:hotfix` puis `TASKDESK_EMERGENCY=1 gh run cancel <id>  # <raison>`.
- Si la queue sort la PR (`queue:blocked`), lire son commentaire, corriger la branche, pousser, puis remettre le label `queue`.
- Contrôle : variable GitHub `MERGE_QUEUE` (`pause <raison>` / `force`) ou labels `merge-queue:pause` / `merge-queue:force` sur l'issue de statut.

Détails : `scripts/merge-queue/README.md`.
