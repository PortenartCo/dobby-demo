# DOBBY V7 · Livraison privée et découverte

La version applicative et la démo utilisent deux origines. `dobby.dobby-famille.workers.dev` garde Cloudflare Access sur tout le trafic. `dobby-decouverte.dobby-famille.workers.dev` sert exclusivement les données fictives du scénario `launch`. Le relais de session et l’icône PWA restent associés à l’origine familiale.

## Assembler la version familiale

1. Fixer le SHA applicatif complet et relire la version Cloudflare actuellement active. Le dernier point de retour déjà vérifié avant cette mission est `6cc9215a-b4a8-419e-a0c0-aa3c339a6f85`. Conserver sa configuration Access et le reçu de son inventaire.
2. Vérifier le générateur V7 et `node scripts/build-dobby-v7-pwa.cjs --check` sur le SHA figé. Préparer une destination neuve hors Git, sur un volume de l’opérateur. L’archive privée d’entrée est celle de la recette privée vérifiée du 27 novembre, SHA-256 `dcd66868ca056acd07993edb6fb7dcc44b3e10c5640482256f2455e4d783ab29`.
3. Construire avec `python scripts/build-dobby-private-runtime.py --commit SHA_COMPLET --archive ARCHIVE_PRIVEE --editorial-correction VISA_PRIVE --output DESTINATION_HORS_GIT --suffix cf-access-final`. L’assembleur lit les blobs Git, reprend uniquement le registre et les 2 105 WebP approuvés dans l’archive, vérifie les liens de manifeste et fixe la politique du cache Access. Le visa privé précise les bases de poids confirmées par la préparation, sans changer le libellé utilisé dans les Courses ni les quantités. L’inventaire supplémentaire Git est explicite. Le manifeste `livraison.json` reste à côté des actifs servis.
4. Exécuter `python scripts/build-dobby-private-runtime.py --verify --output DESTINATION_HORS_GIT`. Répéter l’assemblage dans une seconde destination et comparer les deux manifestes. Les secrets, l’archive privée et les preuves éditoriales restent hors Git et hors du répertoire servi.
5. Vérifier la configuration avec le mode opérateur Wrangler puis `wrangler deploy --dry-run --config DESTINATION/wrangler.jsonc`. Avant l’activation d’une version, vérifier que les requêtes anonymes à la racine, au manifeste, au worker et aux médias éditoriaux sont bloquées par la politique Access attendue.
6. Déployer avec le même fichier de configuration après les contrôles. Consigner le commit, le SHA-256 du manifeste, l’identifiant de version et son allocation, le résultat des sondes Access et les attestations des ressources servies. Rejouer le contrôle des sondes après le changement. Une anomalie de protection ou un relais invalide demande de rétablir la version de retour sans modifier l’accès du foyer.

## Découverte

L’origine Découverte reçoit seulement le paquet synthétique construit par le générateur de la PR #53. Le lancement se fait depuis l’accueil ou les Paramètres avec une indication d’origine d’entrée `welcome` ou `settings`. Le retour vaut uniquement pour l’origine familiale inscrite à la construction. Conserver les deux manifestes d’isolation, le reçu du rejeu avec foyer témoin et les captures Parent et Enfant. Vérifier l’accès direct à la démo et sa sortie depuis le lien d’accueil.

Pour préparer l’origine de découverte, copier `scripts/cloudflare/wrangler-discovery.jsonc` et `scripts/review/discovery-worker.mjs` à côté du répertoire `assets` produit avec la commande [du guide Découverte](../demo-rejouable/DECOUVERTE.md). Exécuter d’abord le mode à blanc avec cette configuration. Vérifier ensuite que la racine et les écrans portent la politique de contenu attendue et que le Worker refuse une méthode écrivant des données ou l’installation d’un service worker.

## Recette familiale unique

À l’issue de la livraison technique, utiliser les appareils réels et des espaces de navigation propres. Vérifier d’abord la découverte et l’installation, puis les deux nouvelles inscriptions, confirmations et récupérations depuis les navigateurs d’origine. Après la création du foyer, rattacher le second parent par invitation native et contrôler un document et un WebP de recette relus par les deux parents. Tester un repas et ses courses hors ligne puis au retour réseau.

Suivre ensuite les contrôles et les ouvertures autorisées du [dossier Supabase](supabase.md) pour les comptes Enfants et pour Missions/Runes. Pendant la finalisation technique, Supabase reste vierge et les quatre validations restent fermées. Le lot Médias avec garde Enfants est déjà installé. Santé, Cuisine vocale et accès à des foyers tiers restent hors lancement familial.
