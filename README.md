# hockey
Suivi hockey Rouen / canadiens

## Mise à jour automatique

Le workflow `.github/workflows/update-data.yml` contrôle les matchs toutes les 30 minutes. À partir de six heures après le début d’un match, `scripts/update-data.mjs` récupère les résultats et prépare la mise à jour de `index.html`.

Sources utilisées : API publique de la LNH, API WordPress de Planète Hockey pour les résultats de Rouen, et Hockey Factory pour le prochain match Magnus.

Le workflow ouvre une **PR de validation** et ne fusionne jamais automatiquement. Après revue et fusion, GitHub Pages publie la nouvelle version. Une branche déterministe par match évite les PR en double.

Tests : `node --test tests/update-data.test.mjs`.
