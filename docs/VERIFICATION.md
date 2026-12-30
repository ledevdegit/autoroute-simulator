# Vérification du simulateur

## Contrôles automatiques

- `npm run check` : validation de la syntaxe des modules JavaScript.
- `npm run build` : compilation de production Vite.
- Le build produit un avertissement de taille de chunk Three.js supérieur à 500 kB ; il ne s’agit pas d’une erreur de compilation.

## Scénarios navigateur exécutés

Les tests ont été exécutés dans Chromium headless avec WebGL :

- initialisation de la scène 3D sans erreur JavaScript ;
- accélération du véhicule joueur et changement de rapport automatique ;
- bascule entre les caméras cockpit et extérieur ;
- création des 17 modèles de véhicules, dont les poids lourds, la moto et les véhicules de secours ;
- simulation prolongée avec accidents et arrivée des services de secours ;
- pause et reprise de la simulation.

## Contrôles manuels recommandés

- Tester le jeu dans Firefox et Chrome sur la configuration cible.
- Vérifier le confort de conduite, le rendu et les performances dans chaque niveau graphique.
- Tester le plein à une station-service avec `E`.
- Vérifier le son après le premier clic sur le bouton de démarrage, conformément aux restrictions audio des navigateurs.

## Limites connues

- Les véhicules et l’environnement sont générés procéduralement ; le niveau de photoréalisme reste inférieur à celui de modèles 3D et textures externes.
- Les échangeurs sont actuellement des éléments visuels de l’environnement et ne constituent pas un réseau routier praticable distinct.
- Le prototype ne comprend pas de sauvegarde de partie ni de multijoueur.
