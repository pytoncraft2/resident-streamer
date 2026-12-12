# Tutoriel — comprendre Resident Streamer, modifier et ajouter personnages et boss

Ce document explique comment le jeu fonctionne de bout en bout, puis donne des recettes pas à pas pour
modifier ou ajouter un **personnage jouable** ou un **boss**. Il complète `AGENTS.md` (carte du dépôt,
contraintes) et les ADR de `docs/adr/`.

---

## 1. Vue d'ensemble

```
 Navigateur (client Phaser 4)                       Serveur Node 24
 ┌─────────────────────────────┐                   ┌──────────────────────────────────────────┐
 │ Lobby.ts  → choix du perso  │ ── joinOrCreate ─▶│ Hall_01.ts (room Colyseus game_instance) │
 │ Jeu.ts    → affiche l'état  │                   │   onAuth : perso du catalogue ?          │
 │            envoie "inputs"  │ ── clavier ─────▶ │   onMessage("inputs") → donnes[id].clavier│
 │            joue les sons    │                   │                                          │
 │                             │ ◀── RoomState ─── │ hall.ts (Phaser HEADLESS, physique Arcade)│
 └─────────────────────────────┘   (presences,     │   PlayerClass = joueur OU boss           │
                                    projectiles…)  │   Aptitudes (registre) + IA des boss     │
                                                   └──────────────────────────────────────────┘
```

Points clés :

- **Le serveur fait tourner le vrai jeu.** Phaser s'exécute côté serveur sans rendu (`config.ts`,
  `phaserHeadless.ts`) : physique, collisions, dégâts, IA, fin de partie. Le client ne fait
  qu'**envoyer des intentions** (touches) et **afficher** ce que le serveur publie.
- **Joueurs et boss sont la même classe** : `PlayerClass` (`src/server/game/scenes/class/PlayerClass.ts`).
  Un joueur est piloté par le clavier reçu du client ; un boss est piloté par son IA, qui écrit dans
  un clavier virtuel ou applique des « intentions ».
- **Le nom du personnage est une clé partout** : `fakhear` désigne à la fois l'entrée du registre
  `Aptitudes`, le fichier `Aptitudes/fakhear.ts`, l'atlas client `fakhear_atlas`, l'icône `icon_fakhear`.

### 1.1 Le cycle d'une image côté serveur

À chaque image, `PlayerClass.preUpdate` :

1. lit le clavier de l'entité : `room.donnes[ClientID].clavier` ;
2. calcule les touches déclenchées (`touchesDeclenchees`, `src/server/domain/entrees.ts`) et appelle
   pour chacune l'action du registre : `Aptitudes[sprite][touche](personnage, clavier)` ;
3. si `vie <= 0` : boss → `animationBossVaincu()` (progression, fin de partie) ; joueur → `respawn()` ;
4. publie son état (`publierPresence`, `src/server/game/publication.ts`) : position, image d'animation
   courante, `flipX`, vie, son à jouer…

Le client (`Jeu.ts`) reçoit ces présences, crée un sprite `${sprite}_atlas`, lui applique le **nom
d'image** publié (`setFrame(anim)`) et joue `son` s'il est défini.

> Conséquence importante : les animations tournent **côté serveur**, sur un atlas unique et miniature
> (`fakhear_atlas.json` / `fakhear_atlas_serveur.png`, chargé sous la clé `atlas` par `hall.ts`) qui
> contient les noms d'images de *tous* les personnages. Le client se contente d'afficher l'image du
> même nom dans l'atlas du personnage (`<nom>_atlas`) : c'est là qu'est le vrai dessin. Les noms doivent donc
> correspondre dans les deux atlas — `test/integration/ressources.test.ts` le vérifie.

### 1.2 Entrées et touches

- Touches de déplacement (`TOUCHES_DEPLACEMENT`, `definition.ts`) : `toucheGauche`, `toucheDroite`,
  `toucheHaut`, `toucheBas`, `toucheEspace`. Comportement par défaut : `Stats/Defaut.ts` (marche à
  `vitesse`, saut, changement d'étage).
- Touches d'action (`TOUCHES_COMMANDE`, `src/shared/touches.ts`) : `A`, `Z`, `E`, `R`, `TAB`.
- Dans le clavier reçu par une action, on trouve l'état brut (`a`, `z`, `right`…) et des **fronts
  calculés par le serveur** : `e_debut` (appui), `right_fin` (relâchement), etc. Une action consomme
  souvent son appui en remettant la clé à `false` (`input.a = false`) pour ne se déclencher qu'une fois.

### 1.3 Le combat en bref

Chaque entité a une **zone d'attaque** (`zoneInteraction`, rectangle placé à ±150 px devant elle).
Elle ne blesse qu'au moment où l'animation en cours atteint son `imageQuiBlesse` (ex. `cross4`). La
règle de contact (camps, invulnérabilité, soin) est dans `src/server/domain/combat.ts`. Les projectiles
(oie, grenouille, kunai, laser…) sont des classes de `class/elements/` qui portent leurs propres dégâts
(`setData({ degat })`).

### 1.4 Progression d'une partie

`src/server/domain/progression.ts` :

- `BOSS_PRINCIPAUX = ["twitchman", "boss_1", "troll", "manette"]` ;
- les 4 vaincus → révélation du boss final `super_boss` (`bossFinal.ts`) ;
- boss final vaincu → `partieGagnee` → `terminerPartie` enregistre le score côté serveur.

La géographie (pièces, murs, places et apparitions des boss) est dans `src/server/domain/carte.ts` :

```
étage (y < -249)            troll      | super_boss (centre)  | manette
rez-de-chaussée (y > -249)  twitchman  | hall (départ)        | boss_1
                            x < 1789     1789 < x < 3802        3802 < x < 5627
```

---

## 2. Anatomie d'un personnage

Chaque personnage (jouable **ou** boss) est un fichier `src/server/game/scenes/Aptitudes/<nom>.ts`
qui exporte par défaut une définition typée (`definition.ts`) :

```ts
export default definirPersonnage<TJoueur>({
  stats: { vie: 10, degat: 2, vitesse: 600 },   // partiel : complété par STATS_PAR_DEFAUT
  touches: {                                     // aptitudes : nom affiché + action
    A: { nom: "cross", action: cross },
    TAB: aptitudeFusion,                         // fusion commune aux jouables
  },
  deplacements: { toucheEspace: () => undefined }, // optionnel : remplace un déplacement par défaut
  initialiser: (personnage, registre) => { … },  // optionnel : réglages à la création
  auto,                                          // boss uniquement : démarre l'IA
  animations: ANIMATIONS,                        // animations propres (en plus des communes)
});
```

| Champ | Rôle | Défaut |
|---|---|---|
| `stats` | vie, dégâts du corps à corps, vitesse de marche (px/s) | `{ vie: 10, degat: 1, vitesse: 600 }` |
| `touches` | aptitudes `A`/`Z`/`E`/`R`/`TAB` ; `nom` est envoyé au client pour l'interface | aucune |
| `deplacements` | remplace marche/saut/étage (ex. course du troll) | `Stats/Defaut.ts` |
| `initialiser` | code lancé à la création (ex. `personnage.cible_courante = "players"` pour un boss) | rien |
| `auto` | IA d'un boss, appelée une fois à la création | — |
| `animations` | `{ cle, prefixe, images, frameRate, repeat?, yoyo?, imageQuiBlesse? }` | `[]` |

Une animation `{ cle: "cross", prefixe: "cross", images: { debut: 0, fin: 5 } }` utilise les images
`cross0` … `cross5` de l'atlas. Si l'atlas a des trous, listez-les : `images: [0, 1]`.

`base.ts` liste explicitement toutes les définitions dans `PERSONNAGES` et construit le registre
`Aptitudes` **une seule fois au chargement**. Ce registre est partagé par toutes les rooms : **n'y
écrivez jamais en cours de partie** ; l'état propre à une entité va sur l'entité elle-même
(`personnage.animation_dash`, `personnage.son`…).

---

## 3. Recettes : personnages jouables

### 3.1 Modifier les stats d'un personnage

Dans `Aptitudes/<nom>.ts`, changez `stats`. Exemple, fakhear plus rapide :

```ts
stats: { degat: 2, vitesse: 750 },
```

Vérification : `npm test` (les tests `registre-aptitudes` lisent les stats), puis une partie.

### 3.2 Modifier une aptitude existante

Modifiez la fonction d'action. Modèle typique (`fakhear.ts`, `cross`) :

```ts
export function cross(fakhear: any, input: any) {
  if (input.a) {
    input.a = false            // consommer l'appui : un appui = un coup
    fakhear.son = 'quick-punch' // clé d'un son de l'asset pack client
    fakhear.setVelocityX(0)
    setAnimation(fakhear, 'cross')
  }
}
```

- Pour qu'un coup **blesse**, son animation doit déclarer `imageQuiBlesse`.
- Pour un effet dans le temps, utilisez l'horloge/tweens de la scène (`personnage.scene.time`,
  `personnage.scene.tweens`) ; pensez à `persist: true` si vous réutilisez un tween (`restart()`).
- Un projectile : inspirez-vous de `troll.ts` (`OieClass`) ou des classes de `class/elements/`.

### 3.3 Ajouter une aptitude à une touche libre

1. Écrivez l'action dans le fichier du personnage.
2. Ajoutez-la dans `touches` : `R: { nom: "uppercut", action: uppercut }`.
3. Si elle a une animation : ajoutez-la à `ANIMATIONS` **et** vérifiez que ses images existent dans
   l'atlas serveur (`static/assets/fakhear_atlas.json`) et dans l'atlas client du personnage.
4. `npm test` : `ressources.test.ts` signale toute image manquante.

Le nom (`"uppercut"`) apparaît automatiquement dans l'interface du joueur (publication de `commandes`
par `changeInterfaceClient`).

### 3.4 Ajouter un personnage jouable

Exemple : `ninja`.

1. **Catalogue partagé** — `src/shared/personnages.ts` :
   ```ts
   export const PERSONNAGES_JOUABLES = ["fakhear", "akhizonah", "huzounet", "osmosiscoop", "ninja"] as const;
   ```
   Le lobby le propose alors, et `Hall_01.onAuth` l'accepte.
2. **Définition** — créez `src/server/game/scenes/Aptitudes/ninja.ts` :
   ```ts
   import TJoueur from "../types/Joueur";
   import { AnimationPersonnage, definirPersonnage } from "./definition";
   import { aptitudeFusion } from "./_utilitaire/fusion";

   export function shuriken(ninja: any, input: any) {
     if (!input.a) return;
     input.a = false;
     ninja.setVelocityX(0);
     ninja.play("ninja_lancer");
   }

   const ANIMATIONS: readonly AnimationPersonnage[] = [
     { cle: "ninja_lancer", prefixe: "ninjalancer", images: { debut: 0, fin: 3 }, frameRate: 15, repeat: 0, imageQuiBlesse: "ninjalancer2" },
   ];

   export default definirPersonnage<TJoueur>({
     stats: { vitesse: 700 },
     touches: { A: { nom: "shuriken", action: shuriken }, TAB: aptitudeFusion },
     animations: ANIMATIONS,
   });
   ```
3. **Registre** — `Aptitudes/base.ts` : importez `ninja` et ajoutez-le à `PERSONNAGES`. TypeScript
   refuse de compiler tant que c'est oublié.
4. **Images serveur** — ajoutez les images propres (`ninjalancer0`…`3`) dans l'atlas serveur
   `static/assets/fakhear_atlas.json` / `fakhear_atlas_serveur.png`. Les animations communes
   (`Animations/communes.ts`, ex. `walk` = `marche1`…`marche7`) utilisent des noms d'images partagés
   par tous les personnages : ils y sont déjà.
5. **Images client** — créez `static/assets/ninja_atlas.json` + `.png` avec **les mêmes noms
   d'images** (`ninjalancer0`…`3`, et au minimum `marche0`…`marche7` dessinés pour le ninja), et
   déclarez-le dans `static/assets/asset-pack.json` avec la clé `ninja_atlas` (de préférence via
   Phaser Editor).
6. **Icône** — ajoutez l'image `icon_ninja` dans `icons_atlas`.
7. **Sons** éventuels (`ninja.son = 'shuriken'`) : déclarez le fichier audio dans l'asset pack.
8. `npm test`, puis recette dans le navigateur avec 2 clients (lobby, mouvements, aptitudes, fusion).

---

## 4. Recettes : boss

Un boss, c'est **deux fichiers** :

- `src/server/game/scenes/Aptitudes/<boss>.ts` : sa définition (aptitudes, déplacements, animations,
  `initialiser` qui met `cible_courante = "players"`, et `auto` qui démarre son IA) ;
- `src/server/ia/bosses/<boss>.ts` : son **arbre de comportement** (ADR-003), pur TypeScript, sans
  Phaser, donc testable unitairement.

### 4.1 Comment pense un boss

Le pilote (`src/server/game/ia/pilote.ts`) fait, toutes les `periode` ms :

1. construit une **perception** : position du boss, joueur le plus proche (`cible`), heure, vie… ;
2. évalue l'arbre (`decider`, `src/server/ia/boss.ts`) qui produit une liste d'**intentions** ;
3. applique ces intentions avec Phaser, dans l'ordre ;
4. s'arrête définitivement quand le boss est vaincu.

Briques de l'arbre (`src/server/ia/arbre.ts`) :

| Brique | Effet |
|---|---|
| `selecteur(nom, …enfants)` | essaie les enfants dans l'ordre, s'arrête au premier qui réussit (« OU ») |
| `sequence(nom, …enfants)` | exécute les enfants dans l'ordre, s'arrête au premier qui échoue (« ET ») |
| `condition(nom, test)` | réussit si `test(contexte)` est vrai |
| `action(nom, faire)` | ajoute des intentions, réussit toujours |
| `recharge(nom, ms, enfant)` | n'autorise l'enfant qu'une fois toutes les `ms` (cooldown) |

Intentions disponibles (`Intention`, `src/server/ia/boss.ts`) :

| Intention | Effet |
|---|---|
| `{ type: "aptitude", nom: "A", entree: { a: true } }` | utilise une aptitude du registre du boss |
| `{ type: "orienter", versLaGauche }` | se retourne |
| `{ type: "poursuivre", vitesse, animation }` | fonce vers la cible |
| `{ type: "rejoindre", position, duree, attendreLaFin?, ensuite?… }` | déplacement interpolé (tween) |
| `{ type: "charger", decalageX, duree, delai?… }` | charge horizontale, action longue |
| `{ type: "collisionTemporaire", duree }` | entre en collision avec la cible (projection) |
| `{ type: "vitesseX", valeur }` / `{ type: "animation", nom }` | réglages directs |

Exemple réel, le troll (`src/server/ia/bosses/troll.ts`), résumé :

```
troll : sélecteur
  ├─ combattre : séquence
  │    [cible dans ma pièce ?] → se tourner vers elle →
  │    sélecteur selon la distance
  │      ├─ [< 400] charger de 1300 px vers elle
  │      ├─ [< 900] lancer une oie (aptitude A)
  │      └─ lancer une grenouille (aptitude Z)
  └─ rentrer : [une cible existe et je ne suis pas à ma place] → rejoindre ma place
```

Et son branchement côté définition (`Aptitudes/troll.ts`) :

```ts
export function auto(troll: TJoueur, _input: any, aptitudes: any) {
  demarrerIA(troll as any, arbreTroll, { periode: 800, aptitudes });
}
```

### 4.2 Modifier un boss existant

- **Plus ou moins de vie / dégâts** : `stats` dans `Aptitudes/<boss>.ts`.
- **Rythme de décision** : `periode` dans `auto` (ex. 800 ms pour le troll).
- **Comportement** : modifiez l'arbre dans `ia/bosses/<boss>.ts`. Exemple, le troll ne lance une
  grenouille qu'une fois toutes les 3 s :
  ```ts
  recharge("grenouille", 3000,
    action("lancer une grenouille", (c) => c.intentions.push({ type: "aptitude", nom: "Z", entree: { z: true } })),
  ),
  ```
- **Une nouvelle attaque** : écrivez l'aptitude dans `Aptitudes/<boss>.ts` (touche libre `E`, `R`…),
  puis déclenchez-la depuis l'arbre avec une intention `aptitude`.
- **Tester** : ajoutez un cas dans `test/unit/ia.test.ts` — on donne une perception fictive à
  `decider(arbre, perception)` et on vérifie les intentions produites, sans serveur :
  ```ts
  const intentions = decider(arbreTroll, { position: PLACE_TROLL, cible: { position: { x: 1000, y: -249 } } });
  ```
- **Observer en jeu** : `IA_TRACE=troll npm start` affiche dans le journal serveur chaque nouvelle
  décision et les nœuds évalués (✔ / ✘ / ⏳).

### 4.3 Ajouter un boss

C'est l'opération la plus lourde : la liste des boss est encore figée à plusieurs endroits. Exemple :
`golem`.

1. **IA** — `src/server/ia/bosses/golem.ts` : exportez `arbreGolem: ArbreBoss` (partez d'une copie de
   `troll.ts`) et, si besoin, sa pièce et sa place depuis `carte.ts`.
2. **Définition** — `src/server/game/scenes/Aptitudes/golem.ts` : `initialiser` avec
   `personnage.cible_courante = "players"`, ses aptitudes, ses animations, son `auto` qui appelle
   `demarrerIA(golem, arbreGolem, { periode, aptitudes })`.
3. **Progression** — `src/server/domain/progression.ts` : ajoutez `"golem"` à `BOSS_PRINCIPAUX`.
   ⚠️ Cela le rend **obligatoire** pour débloquer le boss final. Le type `NomPersonnage` de `base.ts`
   en dépend : sans cet ajout (ou une extension de ce type), TypeScript refusera `golem` dans
   `PERSONNAGES`.
4. **Registre** — `Aptitudes/base.ts` : import + ajout dans `PERSONNAGES`.
5. **Carte** — `src/server/domain/carte.ts` : les six pièces sont déjà occupées. Il faut soit agrandir
   la carte (nouvelle pièce dans `NomPiece`/`PIECES`, murs), soit partager une pièce ; puis ajouter
   sa `PLACE` et son `APPARITIONS_BOSS`. `test/unit/carte.test.ts` garde la cohérence.
6. **Création dans la room** — `src/server/game/Hall_01.ts`, `onCreate` : ajoutez une entrée
   `golem` dans `this.boss` (`temps` = délai d'apparition en ms, position d'apparition, `vaincu: false`,
   `inaccessible: false`).
7. **Ressources** — images dans l'atlas serveur ; `golem_atlas` côté client (asset pack) avec les
   mêmes noms d'images ; une icône `icon_golem` si on doit pouvoir fusionner avec lui ; ses sons.
8. **Décor** — si une nouvelle pièce est créée : fond et plateformes dans la scène client
   (`Jeu.scene`, via Phaser Editor) **et** collisions côté serveur (`scenes/hall.ts`). Relisez le
   `git diff` des fichiers `.scene` et du code généré (contrainte n°5 d'`AGENTS.md`).
9. **Interface** — la barre de vie en haut de l'écran n'existe aujourd'hui que pour `boss_1`
   (`vie_boss_1` dans `Jeu.ts`) ; à ajouter si souhaité.
10. **Vérifier** — `npm test` (`ressources`, `registre-aptitudes`, `ia`, `boss-final`, `multijoueur`),
    puis une partie complète à 2 joueurs : apparition, IA, défaite, fusion, déblocage du boss final.

> Si le nouveau boss ne doit pas compter pour la victoire, il faut un changement de conception
> (type `NomPersonnage`, `bossPrincipauxVaincus`) : à discuter avant, et à documenter dans
> `docs/conception/intentions.md`.

---

## 5. Pièges fréquents

| Symptôme | Cause probable |
|---|---|
| Le personnage est invisible ou figé sur une image | nom d'image absent de l'atlas client ou serveur |
| Un coup ne fait jamais de dégâts | `imageQuiBlesse` absent ou ne correspond à aucune image de l'animation |
| L'aptitude se déclenche en boucle | l'appui n'est pas consommé (`input.a = false`) |
| Un comportement « fuit » d'une partie à l'autre | état écrit dans le registre `Aptitudes` au lieu de l'entité |
| Le boss ne fait plus rien | arbre sans branche qui réussit, ou intention longue (`attendreLaFin`) jamais terminée — `IA_TRACE` |
| Erreur à la connexion « personnage inconnu » | nom absent de `PERSONNAGES_JOUABLES` |
| Son muet | clé du son absente de l'asset pack client |

## 6. Commandes utiles

```bash
npm run dev              # client (Vite)
npm run serve:server     # serveur en développement (autre terminal)
npm test                 # compile le serveur puis lance tous les tests (plusieurs minutes)
IA_TRACE=troll npm start # trace des décisions d'un boss (serveur compilé)
BOSS_FINAL_DIRECT=1 npm start   # boss final actif dès le début (recette)
```
