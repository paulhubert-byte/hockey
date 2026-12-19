# hockey
Suivi hockey Rouen / canadiens

## Mise à jour automatique

Le workflow `.github/workflows/update-data.yml` contrôle les matchs toutes les 30 minutes. À partir de six heures après le début d’un match, `scripts/update-data.mjs` récupère les résultats et prépare la mise à jour de `index.html`.

Sources utilisées : API publique de la LNH, API WordPress de Planète Hockey pour les résultats de Rouen, et Hockey Factory pour le prochain match Magnus.

Le workflow ouvre une PR technique, exécute les tests avant et après la génération de la page, attend que GitHub la déclare fusionnable puis **la fusionne automatiquement**. Aucune action humaine n’est nécessaire. En cas de score non final, de données incomplètes, d’échec des tests ou de conflit, aucune fusion n’a lieu. Une branche déterministe par match évite les PR en double.

La publication automatique est limitée à la Ligue Magnus et à la saison régulière LNH. Les coupes et playoffs sont ignorés sans modification tant que leurs règles ne sont pas automatisées. Après chaque fusion, GitHub Pages publie la nouvelle version.

Tests : `node --test tests/update-data.test.mjs`.
