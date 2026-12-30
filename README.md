# Autoroute France Simulator 3D

Prototype de simulateur de conduite 3D dans le navigateur, construit avec Three.js, JavaScript, HTML5 et CSS. L’environnement et les véhicules sont générés localement : aucune image, aucun modèle externe et aucune connexion réseau ne sont nécessaires après l’installation des dépendances.

## Lancement

```bash
npm install
npm run dev
```

Ouvrir l’adresse affichée par Vite dans Firefox ou Chrome. Pour une version de production :

```bash
npm run build
npm run preview
```

## Commandes

- `W` ou flèche haut : accélérer
- `S` ou flèche bas : freiner / marche arrière
- `A` / `D` ou flèches gauche/droite : diriger
- `Espace` : frein de parking
- `C` : caméra cockpit / troisième personne
- `H` : klaxon
- `L` : phares
- `E` : faire le plein à une station-service, véhicule immobile à proximité
- `P` ou `Échap` : pause
- `M` : couper/activer le son
- `R` : replacer le véhicule sur la chaussée

## Fonctionnalités du prototype

- Autoroute de 12 km avec trois voies par sens, bande d’arrêt d’urgence, barrières, panneaux français, ponts, tunnels et échangeurs.
- Aires de repos, stations-service, paysage, arbres, collines, bâtiments et nuages.
- Circulation dans les deux sens avec citadines, berlines, SUV, breaks, sportives, utilitaires, camions, semi-remorques, citernes, bus, autocars et motos.
- Conduite indépendante des véhicules : distances de sécurité, freinage, changements de voie et ralentissements.
- Collisions, sorties de route, véhicules immobilisés, carambolages, incendies, fumée et débris.
- Gendarmerie, police, pompiers et SAMU en intervention avec gyrophares et sirènes génératives.
- Physique de conduite avec boîte automatique, carburant, distance, collisions et suspension visuelle.
- Caméra cockpit avec tableau de bord et caméra extérieure.
- Cycle jour/nuit, pluie, ombres, reflets, phares et feux arrière.
- HUD, minimap, informations trafic, trois niveaux graphiques et culling des véhicules lointains.

## Vérifications

```bash
npm run check
npm run build
```

Consulter le [rapport de vérification et les scénarios navigateur](docs/VERIFICATION.md).

Les modèles sont des constructions procédurales détaillées plutôt que des assets photoréalistes externes. Le prototype privilégie une scène réellement interactive et une architecture extensible.
