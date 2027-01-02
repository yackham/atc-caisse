# Buvette ATC — caisse de l'Autruche Tennis Club

App web installable (PWA) pour la buvette du club : loto, tournois, TMC. iPhone et tablette Android.
Suivre le skill `dev-appli-studio` (règles de Yann). Ce fichier ne garde que ce qui est propre à cette app.

## Principes
- Aucun serveur. Chaque vente est écrite tout de suite dans l'appareil (`localStorage`), hors connexion compris.
- Un seul calcul : tout montant, total, monnaie, bilan et fusion passe par `js/engine.js` (pur, testé). Montants en centimes.
- Une vente garde nom et prix du moment, l'appareil qui l'a saisie (`device`) et son événement.
- Plusieurs appareils : export `.json` (Bilan › Envoyer les ventes), import avec aperçu (`planMerge`) :
  identifiants de vente préfixés par l'appareil, jamais de doublon, événement rattaché par nom + date,
  annulation reprise si plus récente (`updatedAt`).
- Pas d'éco-cup (décision de Yann, 01/01/2027). La caisse suit les 8 tickets imprimés du club (choix de Yann, 02/01/2027) : Sandwich 3 €, Chips 1 €, Crêpe 2,50 €, Gâteau 1 €, Boisson 2 €, Bière 2,50 €, Eau 1 €, Café 1 €. Le détail (quel sandwich, quel soda) se fait à la buvette. Plus le Hot-dog 3 € et, en fin de liste (rubrique « Le loto »), Carton supplémentaire 2 € et Carton partie spéciale 5 €. Hot-dog (pas de ticket, gardé à la demande de Yann, 02/01/2027). Les anciens appareils passent au catalogue par `migrateCatalog`.
- Après « Enregistrer », le récap en gros sert à la personne qui remet les tickets : ne pas le retirer.

## Événements
- La caisse enregistre toujours dans l'événement en cours (`S.current`, puce de la Caisse). Ventes et Bilan consultent n'importe quel événement via la feuille Historique (`ui.view`) sans changer celui de la caisse.

## Fichiers
- `index.html` : coquille + dessins des produits (symboles SVG `i-*`).
- `css/app.css` : thèmes Nuit (défaut) et Sable, variables de couleur, mise en page tablette dès 900 px.
- `js/engine.js` : calculs. `js/store.js` : stockage. `js/app.js` : écrans et feuilles.
- `sw.js` : cache hors connexion. **Monter `VERSION` à chaque livraison**, avec `APP_VERSION` (`js/app.js`, affichée dans Articles) et `version` de `package.json`.
- Mise en ligne : GitHub Pages par `.github/workflows/pages.yml` à chaque fusion dans `main` (chemins relatifs obligatoires).

## Vérifier
- `npm test` (moteur).
- Servir le dossier (`python3 -m http.server`) et vérifier à 390×844, 320×640 et 1280×800, en Nuit et en Sable.

## Adresse partagée
L'app est servie sous `yackham.github.io/atc-caisse/`, la même origine que les autres sites GitHub Pages de Yann.
- Clés de stockage toujours préfixées `atc.` ; caches toujours préfixés `atc-caisse-`, et le service worker ne supprime que ceux-là.
- Le service worker n'intercepte que les adresses sous `/atc-caisse/`.
- Ne jamais conseiller d'effacer les données du site « github.io » dans Safari : cela efface aussi les autres sites.
