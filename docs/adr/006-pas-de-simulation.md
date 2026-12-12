# ADR-006 — Pas de simulation piloté et accélération des tests d'intégration

- **Statut :** Proposé
- **Date :** 2026-12-12

## Contexte
La suite `npm test` prenait **4 min** (281 tests, mesuré le 2026-12-12). Le temps se passe presque entièrement dans les tests d'intégration : chacun démarre le serveur compilé, puis **attend en temps réel** ce que fait la simulation Phaser HEADLESS. Un boss apparaît au bout de 1 à 7 s, un appui maintenu dure 1,5 s, une IA décide toutes les 500 ms. Changer de lanceur (mocha → `node:test`, Vitest) n'y changerait rien.

Les sources de temps du serveur, relevées dans le code :
- **La boucle Phaser.** Le pont `@geckos.io/phaser-on-nodejs` remplace `requestAnimationFrame` par un `setTimeout` de 16,7 ms et lui transmet `performance.now()`. Le `TimeStep` de Phaser en tire le delta de chaque image. Ce delta pilote la physique Arcade, les minuteurs (`scene.time`), dont l'IA (`ia/pilote.ts`) et le chronomètre de partie (`hall.ts`), ainsi que les animations.
- **Le `TweenManager` de Phaser.** C'est l'exception : il ignore le delta de la boucle et mesure son propre temps avec `Date.now()` (`TweenManager.getDelta`).
- **L'horloge Colyseus.** Elle ne sert qu'à l'apparition des boss (`Hall_01.ts`, `this.clock.setTimeout`).
- **Les envois d'état.** `patchRate = 1` dans `Hall_01` : un envoi par tour d'événements, indépendant du rythme de jeu.

## Options étudiées
### Option A — Changer de lanceur de tests
Sans effet sur la durée, qui vient des attentes en temps réel. Rejetée.

### Option B — Lancer les fichiers en parallèle (`mocha --parallel`)
Gain de l'ordre du nombre de cœurs. Les tests mesurent des durées en temps réel, et la charge CPU d'un lancement en parallèle les rendrait instables. Le gain reste borné. Non retenue pour l'instant, mais compatible avec l'option C.

### Option C — Piloter le pas de simulation et l'accélérer en test
Chaque image reste une image de 16,7 ms pour Phaser, avec le même delta qu'en production, mais elle est exécutée toutes les 16,7 / k ms réelles. La simulation tourne alors k fois plus vite que l'horloge murale, sans changer la taille du pas. La physique se comporte donc comme en jeu : les sauts, la gravité et les collisions ne sont pas faussés par de grands deltas.

### Option D — Agrandir le delta (`timeScale` de la physique, des minuteurs et des tweens)
Des deltas de k × 16,7 ms faussent les collisions Arcade (traversées). Le lissage du `TimeStep` (`smoothStep`) borne aussi le delta à 16,7 ms. Rejetée.

## Décision
**Option C**, activée par la variable `ACCELERATION_SIMULATION=k` (entier de 1 à 16, défaut 1) :
- `domain/simulation.ts` (pur, testé) : lecture du facteur, avec refus d'une valeur invalide et refus de toute accélération si `NODE_ENV=production`. On y trouve aussi `dureeReelle` et `HorlogeVirtuelle`, qui fait avancer l'heure de chaque boucle de jeu d'exactement une image par appel. Il y a une boucle par `Phaser.Game`, donc une par room.
- `game/horlogeSimulation.ts` (adaptateur), installé au chargement de `Hall_01` et **seulement si k > 1** :
  - remplace le `requestAnimationFrame` du pont ;
  - fait avancer les tweens du delta de la boucle (`caleTweensSurLaBoucle`). Sans cela, le dash de fakhear (tween de 300 ms) durait k fois trop longtemps : 2 667 px au lieu d'environ 500 px en ×8.
- `Hall_01` : les délais d'apparition des boss passent par `dureeReelle`.
- Les tests d'intégration écrivent leurs durées en **temps de jeu** : `pause` de `test/helpers/temps.ts`, ×8 par défaut. `demarrerServeur` transmet le facteur au serveur. Les `attendre(…, delaiMs)` restent des plafonds en temps réel : ils ne ralentissent pas un test qui passe.
- Le débit mesuré par `etats.test.ts` est ramené à la seconde de jeu.

## Conséquences
- **Durée de la suite :** voir « Mesures ».
- **Production inchangée.** Avec k = 1 (défaut), rien n'est installé : on garde le `requestAnimationFrame` du pont et les tweens en `Date.now()`. Le protocole réseau n'est pas modifié.
- **Écart accepté entre test et production.** En accéléré, les tweens reçoivent le delta régulier de la boucle au lieu de l'horloge murale lissée. Si le processus ne tient pas le rythme, la simulation ralentit au lieu de sauter des images. Les tests sont alors plus lents, pas faux.
- **Dette.** `caleTweensSurLaBoucle` remplace deux méthodes internes du `TweenManager` de Phaser 4. Comme `phaserHeadless.ts`, il faut le réévaluer à chaque montée de Phaser ou du pont (contrainte 2 d'`AGENTS.md`).
- **Diagnostic d'un test instable.** `ACCELERATION_SIMULATION=1 npm test` rejoue la suite en temps réel.

## Mesures
Suite complète (`npm test`, compilation du serveur comprise), même machine, 2026-12-12 :

| Accélération | Durée | Résultat |
|---|---|---|
| ×1 (avant l'ADR) | 4 min (242 s) | 281 verts |
| ×8, version finale | 61 à 66 s | 285 verts, **5 passages sur 5** |
| ×16, premier essai | 65 s | 4 échecs : aucun gain, la machine ne tient plus le rythme |

Le facteur ×8 est retenu par défaut. Au-delà, le temps fixe domine (compilation, ts-node, démarrage d'un serveur par fichier), et le processus du serveur décroche.

L'accélération a révélé trois fragilités dans les tests. Elles ont été corrigées sans changer le jeu :
- **`attendre` ne vérifiait l'état que toutes les 100 ms réelles**, soit 800 ms de jeu en ×8. Le joueur dépassait l'endroit voulu (`ia-boss`, boss_1). L'intervalle vaut désormais 100 ms de jeu.
- **L'appui « bref » de 30 ms** (`aptitudes`) pouvait arriver, relâchement compris, entre deux images du serveur. `clavierRecu` remplace alors le clavier et le front montant est perdu. Ce défaut existait aussi en jeu (tap très court, paquets regroupés par la latence). Il est **corrigé dans `domain/entrees.ts`** : un clavier qu'aucune image n'a vu garde ses fronts, et une touche déjà relâchée reste enfoncée une image (test d'intégration en temps réel dans `aptitudes.test.ts`). Le test garde donc son appui de 30 ms.
- **« Joueur posé à l'étage »** (`boss-final`) était déjà vrai pendant la montée, quand le joueur traverse cette hauteur. Le test exige maintenant deux relevés à la bonne hauteur.

## Plan de retour arrière
Mettre `ACCELERATION_SIMULATION=1` par défaut dans `test/helpers/temps.ts` : la suite repasse en temps réel, sans toucher au serveur. Pour retirer complètement le mécanisme, supprimer l'appel à `installerHorlogeSimulation` et `dureeReelle` dans `Hall_01`, ainsi que les deux modules. Les `pause` des tests redeviennent alors des millisecondes réelles.
