# Découvrir DOBBY avant l’inscription

La découverte ouvre les écrans natifs de la démonstration globale #53. Les parcours Parent et Enfant s’appuient sur le même foyer fictif et sur les mêmes formulaires. Les observateurs du guide lisent les vues ou les écritures simulées. La récompense d’initiation reste dans la progression locale.

Le bandeau propose **Découverte**. Il ouvre le changement de personnage, la reprise de l’initiation, l’exploration libre, le reset et la sortie. **Passer** saute l’action courante. **Pause** laisse explorer les écrans et conserve la progression. Au redémarrage, **Reprendre l’initiation** retrouve l’étape du profil fictif. La remise à zéro efface l’état et la progression du scénario #53.

## Construire sur un commit identifié

```sh
node scripts/build-dobby-global-review.cjs --scenario launch \
  --discovery-origin https://dobby-decouverte.dobby-famille.workers.dev \
  --discovery-app-origin https://dobby.dobby-famille.workers.dev \
  --output /chemin/nouveau/dobby-decouverte
```

Le manifeste du bundle identifie le SHA source, les transformations et les empreintes. Le dossier généré contient les deux recettes fictives, les quatre profils fictifs et les actifs nécessaires aux écrans. Les médias du catalogue de production et les ressources d’installation PWA sont hors du bundle. Attester l’état `committed` avant diffusion.

## Diffuser sur l’origine dédiée

Créer un Worker de découverte indépendant, sur l’origine HTTPS exacte fournie à la construction. Utiliser `scripts/review/discovery-worker.mjs` comme `main` et le dossier produit comme répertoire du binding `ASSETS`. Avec Wrangler, fixer `assets.run_worker_first` à `true`, `assets.html_handling` et `assets.not_found_handling` à `none`, garder `previews_enabled` à `false` et fixer les deux variables de déploiement aux valeurs de construction. Le Worker sert la racine depuis `index.html` en conservant la requête. Le Worker n’utilise aucun secret, binding SQL, Storage ni Supabase.

| Variable | Valeur d’exemple |
| --- | --- |
| `DISCOVERY_ORIGIN` | `https://dobby-decouverte.dobby-famille.workers.dev` |
| `DOBBY_APP_ORIGIN` | `https://dobby.dobby-famille.workers.dev` |

Activer la protection Access approuvée pour cette origine lorsqu’elle fait partie de la recette privée. Limiter son champ au nouvel hôte. Garder les cookies app et démo distincts et les réponses de découverte sans cache. Le Worker refuse l’origine de l’application, celles des aperçus et les scripts de service worker. Le navigateur vérifie lui aussi son origine avant l’initialisation du transport fictif.

Depuis l’application, ouvrir `/?from=welcome` ou `/?from=settings` sur l’origine de découverte. L’entrée affiche le choix d’initiation. `mode=free`, `mode=parent` ou `mode=child` ouvre directement le mode demandé si utile à la recette. La sortie revient à la racine de l’application réelle ou à `essai-stitch-v7/famille.html#settings`, selon la provenance. Une valeur de provenance inconnue revient à la racine. Les paramètres d’adresse de retour sont ignorés.

## Recette locale sur deux origines

```sh
node scripts/build-dobby-global-review.cjs --scenario launch \
  --discovery-origin http://127.0.0.1:8784 \
  --discovery-app-origin http://127.0.0.1:8785 \
  --output /chemin/nouveau/dobby-decouverte-locale
node scripts/serve-dobby-global-demo.cjs --bundle /chemin/nouveau/dobby-decouverte-locale --port 8784
```

Dans un autre terminal, installer les dépendances de test existantes si nécessaire et lancer la recette. `DOBBY_DISCOVERY_EVIDENCE` désigne le répertoire des captures et du reçu. `CHROMIUM_PATH` permet de choisir un navigateur Chromium installé.

```sh
node --test essai-stitch-v7/tests/discovery-build.test.cjs essai-stitch-v7/tests/discovery-worker.test.mjs
node essai-stitch-v7/tests/discovery-browser.cjs
```

Le foyer témoin est stocké sur le second serveur loopback. La recette compare foyer, session, octets du document, cache et service worker avant/après les parcours, le reset et la sortie volontaire. Les autres requêtes vers cette origine ou vers Internet sont rejetées par le test. Une recette physique iPhone ou Android reste distincte de cette campagne Chromium.
