# hockey
Suivi hockey Rouen / canadiens

## Mise à jour automatique

Le workflow `.github/workflows/update-data.yml` contrôle les matchs toutes les 5 minutes. Douze heures après le début de chaque match de Rouen ou de Montréal, `scripts/update-data.mjs` récupère le résultat et met à jour la section correspondante de `index.html`.

Les deux sections sont indépendantes : si une source est en échec, l’autre peut tout de même être publiée. La section en échec conserve son prochain match et est réessayée au contrôle suivant.

Sources utilisées : API publique de la LNH, API WordPress de Planète Hockey pour les résultats de Rouen, et Hockey Factory pour le prochain match Magnus. En l’absence d’article exploitable sur Planète Hockey au moment du contrôle, le résultat du match de Rouen est récupéré par repli via l’API Hockey Factory ; le classement n’est alors pas modifié.

Le workflow exécute les tests avant et après la génération de la page, puis **pousse directement sur `main`**. Il vérifie que le `main` distant n’a pas avancé entre-temps ; dans ce cas, il termine ce run sans erreur ni forcer et réessaiera au contrôle suivant. Aucune PR ni action humaine n’est nécessaire. En cas de score non final ou de données incomplètes, la section concernée reste en attente. En cas d’échec des tests, aucun push n’a lieu. Une étape compare ensuite le dernier build Pages à `main` et demande une reconstruction si nécessaire, sans dépendre d’un événement push déclenché par `GITHUB_TOKEN`.

La publication automatique est limitée à la Ligue Magnus et à la saison régulière LNH. Les coupes et playoffs sont ignorés sans modification tant que leurs règles ne sont pas automatisées.

Tests : `node --test tests/update-data.test.mjs`.
