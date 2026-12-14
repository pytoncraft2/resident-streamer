# Arène du boss final — conception courte

Date : 2026-12-14. Statut : validé le 2026-12-14, mis en œuvre (branche `feat/arene-boss-final`).

## Intention
Donner de la place aux phases en vol du boss final (piqués, pluie de PC) pour que l'équipe puisse se déplacer et esquiver. Première étape d'une refonte possible du boss final (collecte de morceaux de PC, robot piloté par l'équipe : idées non décidées, hors périmètre ici). Le combat lui-même ne change pas.

## Objectifs
- Une **arène de 2 salles de large sur 2 de haut** (≈ 4026 × 2010 px), au-dessus de l'étage, centrée sur la colonne centrale : x ≈ 783 → 4809, sol à y ≈ -1072 (plafond actuel de l'étage), plafond à y ≈ -3080.
- **Arène entière à l'écran** : quand le joueur local est dans l'arène, la caméra la cadre entre la barre du haut et le panneau du bas de l'interface (zoom ≈ 0,44) ; zoom 1 partout ailleurs. *(Décidé par l'utilisateur.)*
- 2 ou 3 **plateformes** dans l'arène, pour atteindre les hauteurs.
- Le boss final (trône compris) apparaît et combat dans l'arène ; ses limites de vol, sa pluie de PC et sa perception « cible dans la pièce » suivent la nouvelle zone.
- La salle centrale de l'étage devient l'**antichambre** : plus de boss, on y monte vers l'arène avec la touche haut.

## Non-objectifs
- Aucun changement des phases, dégâts, cadences ou vie du boss (hormis les hauteurs liées à la géométrie).
- Pas de nouvelle mécanique (collecte, robot).
- Pas d'image de fond définitive.

## Anti-objectifs
- Casser l'accès aux autres salles, la révélation après les 4 boss ou la fin de partie.
- Modifier à la main le bloc généré par Phaser Editor dans `Jeu.ts`.

## Contraintes relevées
- Le monde est ouvert en haut (`setBoundsCollision(true, true, false, true)`) : rien à changer aux limites.
- Changement d'étage = saut sans collision (`Stats/Defaut.ts` : haut -2600 px/s pendant 1 s ≈ 1300 px de montée ; bas 900 px/s pendant 0,5 s) : suffit pour un étage, donc pour entrer et sortir de l'arène.
- Caméra actuelle : une salle à la fois (`cameraDeplacement`), écran 1920 × 1080.
- Géographie : source unique `src/server/domain/carte.ts` (ADR-003) ; contrats réseau inchangés.

## Approches considérées
1. **Arène au-dessus de l'étage** — retenue : le monde est déjà ouvert en haut, l'accès réutilise la touche haut, la carte existante ne bouge pas.
2. Arène à côté de la carte (x > 5627) : écartée, il faudrait repousser les limites du monde et téléporter les joueurs.
3. Agrandir la salle centrale sur place : écartée, elle empiéterait sur les salles du troll et de manette.

Caméra : « arène entière à l'écran » retenue plutôt qu'une caméra qui suit (on voit boss, pluie et coéquipiers ; personnages deux fois plus petits).

## Choix laissés au constructeur (signalés comme les miens)
- **Sol de l'arène toujours présent**, l'arène est **masquée** par un cache jusqu'à la révélation (comme `hall_1` aujourd'hui) : le boss inactif y tombe dès sa création. Conséquence : un joueur peut monter dans l'arène vide avant la révélation (cohérent avec « déplacement libre »).
- Le sol de l'arène couvre aussi le plafond des salles du troll et de manette : on peut y monter depuis ces salles.
- Hauteurs du boss recalculées sur l'arène : `yVol` = -2350 (au-dessus de la plateforme haute ; ≈ -1900 initialement prévu), `yPluie` au plafond (≈ -3000), `dureePluie` allongée pour traverser l'arène (4000 ms) ; apparition du boss au-dessus du sol de l'arène.
- Fond provisoire : `mapbossfinal` étiré, ajouté dans la zone utilisateur de `Jeu.ts` (pas dans le bloc généré) ; plateformes visibles côté client aux mêmes coordonnées que côté serveur.
- Minicarte : étendue à l'arène si c'est simple, sinon laissée telle quelle.
- `intentions.md` mis à jour (pièce révélée = antichambre + arène).

## Vérification
- Tests unitaires de la carte (pièce de l'arène, antichambre) et de l'IA du boss final (cible dans l'arène).
- Test d'intégration `boss-final` : monter deux fois (étage, puis arène) et combattre comme avant.
- `npm test`, `npm run build`, recette navigateur à 2 joueurs (`BOSS_FINAL_DIRECT=1`) : caméra, plateformes, piqués, pluie.
