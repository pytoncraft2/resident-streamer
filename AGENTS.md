# Resident Streamer — consignes pour agents de programmation

## Le projet
Resident Streamer est un jeu de speedrun coopératif en ligne pour 2 à 4 joueurs. L'équipe affronte les boss de plusieurs pièces ; son temps sert au classement. Les quatre personnages jouables ont des aptitudes distinctes.

**Pile (au 11/11/2026) :** TypeScript 6, **Phaser 4** (client et serveur, ADR-001), Colyseus 0.18 (`@colyseus/core`, `@colyseus/schema` 5, client `@colyseus/sdk` ; versions figées par `overrides`, ADR-004), Vite 8 (`vite.config.mjs`), Express 5, **Node 24** (`.nvmrc`, `engines`), scènes éditées avec **Phaser Editor v5 Core** (ADR-005). Historique des décisions : `docs/adr/` ; diagnostic de reprise (anomalies B1 à B8) : `docs/phase0-diagnostic.md` ; modernisation (close) : `docs/roadmap-modernisation.md`.

## Carte du dépôt
- `src/client/index.ts` : création du jeu Phaser et déclaration des scènes.
- `src/client/scenes/` : écrans et jeu (`Jeu.ts`, `Level.ts`, `Lobby.ts`, `Preload.ts`, `Scores.ts`) ; plusieurs fichiers `.ts` sont associés à des fichiers `.scene` de Phaser Editor.
- `src/server/server.ts` : Express, Colyseus, `GET /scores` (lecture seule du classement).
- Classement : **`donnees/scores.json`** (ignoré par git, remplaçable par la variable `SCORES_FICHIER`), créé au premier démarrage depuis `src/server/scores.json`, qui reste le classement initial versionné et n'est jamais modifié (anomalie B4).
- `src/server/game/finDePartie.ts`, `src/server/stockage/fichierScores.ts` : fin de partie décidée par le serveur (temps, nom d'équipe) et enregistrement sérialisé du score ; **aucune route n'accepte de score venant du client** (anomalie B3).
- `src/server/game/Hall_01.ts` : room Colyseus `game_instance`, entrées des joueurs, création des boss et synchronisation.
- `src/server/game/RoomState.ts` : schémas réseau Colyseus ; contrat critique à préserver.
- `src/server/game/phaserHeadless.ts` : contournements indispensables à la destruction des rooms en HEADLESS (anomalie B1) ; à réévaluer à chaque montée de Phaser ou du pont.
- `src/server/game/horlogeSimulation.ts` : pas de simulation accéléré pour les tests (ADR-006), dont le calage des tweens sur la boucle ; même vigilance à chaque montée de Phaser.
- `src/server/game/config.ts`, `src/server/game/scenes/hall.ts` : **Phaser exécuté côté serveur en mode HEADLESS** (via `@geckos.io/phaser-on-nodejs`), physique Arcade et collisions.
- `src/server/domain/carte.ts` : géographie du niveau (murs, plancher de l'étage, pièces, places et apparitions des boss et des joueurs) ; source unique pour l'IA et la création des entités. L'arène du boss final (au-dessus de l'étage : zone, sol, plateformes) est décrite dans `src/shared/arene.ts`, lue aussi par la physique (`hall.ts`) et par le client (décor, caméra dézoomée : `src/client/utils/zoomInterface.ts`).
- `src/server/game/scenes/class/PlayerClass.ts` : logique actuelle mêlant entité, déplacements, attaques, collisions et progression.
- `src/server/game/scenes/Aptitudes/` : capacités par personnage ; chaque fichier exporte une définition typée (`definirPersonnage`, `definition.ts`) listée explicitement dans `base.ts`, qui construit le registre `Aptitudes` (touches, IA des boss, noms des commandes envoyés au client, stats, déplacements propres, animations et image où le coup porte ; valeurs par défaut : `STATS_PAR_DEFAUT`, `Stats/Defaut.ts`, `Animations/communes.ts`). Le registre est partagé par toutes les rooms : ne jamais y écrire en cours de partie. Ajouter un personnage jouable : le catalogue `src/shared/personnages.ts`, son fichier, une ligne dans `PERSONNAGES`, son atlas `<nom>_atlas` dans l'asset pack, son icône `icon_<nom>` et ses images dans l'atlas serveur ; TypeScript et `test/integration/ressources.test.ts` signalent ce qui manque.
- `src/shared/` : modules purs partagés par le client et le serveur (ADR-002) ; `personnages.ts` = catalogue des personnages jouables (lobby, validation à la connexion, registre des aptitudes) ; `messages.ts` = contrats des messages réseau, à envoyer et écouter via `canalJeu` / `canalLobby` (tout nouveau message y est déclaré) ; `etats.ts` = états synchronisés lus par le client, publiés côté serveur uniquement via `src/server/game/publication.ts`. Le serveur compile depuis `src/` : `build/server/` et `build/shared/`.
- `src/client/utils/serveur.ts` : adresse du serveur pour le client — origine de la page en production, même hôte port 3000 sous Vite, ou `VITE_SERVEUR_URL` ; ne jamais réintroduire d'URL en dur (anomalie B6).
- `static/assets/` : ressources utilisées par le jeu ; `static/publicroot` marque la racine web pour Phaser Editor.
- `docs/` : décisions d'architecture (`adr/`), intentions de jeu (`conception/intentions.md`), diagnostic de reprise et historique de la modernisation.

## Contraintes non négociables
1. **Ne pas casser le jeu existant.** Connexion de 2 à 4 joueurs, lobby, mouvements, quatre personnages, aptitudes, boss, dégâts, fin de partie et scores doivent continuer de fonctionner. Écrire des tests de caractérisation avant toute refonte.
2. **Ne jamais monter Phaser ou `@geckos.io/phaser-on-nodejs` à l'aveugle.** Le serveur exécute Phaser en HEADLESS via ce pont (jsdom + `canvas` natif), non documenté officiellement pour Phaser 4 (ADR-001). À chaque montée de version : `npm test` vert, partie longue sans nouvelle erreur dans le journal serveur, puis recette navigateur. Les tests ne couvrent pas tout (ex. tweens détruits à leur fin).
3. **Maintenir l'autorité serveur.** Le client transmet des intentions ; la simulation et les décisions de gameplay critiques sont validées côté serveur. Ne pas faire confiance aux positions, dégâts ou scores annoncés par le client.
4. **Préserver les contrats réseau** (`RoomState`, messages Colyseus, IDs d'entités, création/destruction, input, progression). Documenter les changements de protocole et prévoir la compatibilité de chaque étape.
5. **Ne pas réécrire les zones générées par Phaser Editor sans vérification.** Identifier les blocs générés (`START OF COMPILED CODE` … `END OF COMPILED CODE`) et leurs zones utilisateur (`START-USER-CODE`, `START-USER-IMPORTS`) dans `src/client/scenes/*.ts`, ainsi que les fichiers `.scene`. Après toute session d'édition, relire le `git diff` des `.scene` et des `.ts` générés : un objet déplacé par erreur change le jeu.
6. **Ne pas remplacer un monolithe par de l'abstraction gratuite.** Refactoriser par comportements observables et extractions testables ; pas de migration globale vers ECS, GOAP ou un nouveau framework sans preuve du besoin.

## Principes d'architecture
- Séparer les **données de gameplay** (stats, cooldowns, capacités, états), les **règles** (mouvement, combat, dommages, progression), les **adaptateurs** (Phaser/Colyseus/stockage) et la **présentation cliente**.
- Sortir progressivement les décisions d'IA de `PlayerClass`/`hall.ts` vers des unités indépendantes du moteur, recevant un état du monde explicite et produisant une intention/action (ADR-003). L'exécution et la validation restent côté serveur.
- Comportements simples : machine à états ou arbre de comportement ; **GOAP seulement** pour des ennemis nécessitant une planification de buts/actions avec préconditions et effets. Ne pas mélanger BT et GOAP par défaut.
- Déterminer et documenter le pas de simulation, la gestion du temps, le hasard et la synchronisation avant d'introduire une IA complexe. Favoriser des tests reproductibles sans renderer.
- Pas de `any` ni de `@ts-nocheck` dans le nouveau code ; assainir l'existant progressivement.

## Commandes
- Installer : `npm ci`.
- Client : `npm run dev`.
- Serveur en développement : `npm run serve:server` (terminal séparé).
- Compiler le serveur : `npm run build:server`.
- Vérifier/compiler le client : `npm run build`.
- Documentation de l'API (typedoc) : `npm run doc`, générée dans `doc_client/` et `doc_server/` (non versionnés).
- Recette du boss final : `BOSS_FINAL_DIRECT=1 npm start` l'active dès le début de la partie (raccourci de développement, inactif par défaut).
- Incarner un boss pour tester ses aptitudes : `INCARNER_BOSS=1 npm start` (ou `npm run serve:server`), puis `/<salon>?p=twitchman` (aussi `boss_1`, `troll`, `manette`, `super_boss` — incarné, ce dernier vole d'emblée, sans trône). Raccourci de développement, refusé par le serveur sans la variable.
- Trace des décisions des boss : `IA_TRACE=1 npm start` (tous) ou `IA_TRACE=troll,manette npm start` ; affichée dans le journal serveur quand la décision change.
- Éditeur de scènes : `PHASER_EDITOR=/chemin/vers/PhaserEditor npm run editor` (Phaser Editor v5 Core, licence requise ; `editor-remote` ajoute `-public`).
- Tests : `npm test` (compile le serveur puis lance mocha + ts-node sur `test/**/*.test.ts`, config `.mocharc.cjs`, types stricts `test/tsconfig.json`). Les tests d'intégration démarrent le serveur compilé sur un port libre, **simulé 8 fois plus vite** (`ACCELERATION_SIMULATION`, ADR-006) : leurs durées s'écrivent en temps de jeu avec `pause` (`test/helpers/temps.ts`) ; `ACCELERATION_SIMULATION=1 npm test` rejoue la suite en temps réel.

## Méthode exigée pour chaque intervention
1. Lire le code concerné et les contrats adjacents ; expliquer l'état actuel et le comportement à préserver.
2. Proposer la plus petite modification fonctionnelle ; pour une montée de version, séparer le diagnostic, les corrections et les refactorings.
3. Définir un critère d'acceptation observable et idéalement un test avant de modifier le comportement.
4. Modifier sans déplacer/renommer inutilement les autres modules ; conserver le format des fichiers générés.
5. Exécuter les contrôles disponibles, tester le flux touché avec plusieurs clients si le réseau est impliqué, puis fournir résultats, limites et régressions possibles.
6. Mettre à jour la documentation des décisions d'architecture lorsqu'un choix structurel est acté.

## Documentation de référence
- Compatibilité de `phaser-on-nodejs` : https://github.com/geckosio/phaser-on-nodejs
- MCP Phaser Editor v5 : intégré à l'éditeur (menu AI → MCP Server Configuration) ; utile pour les scènes éditées visuellement, pas un substitut aux tests.
