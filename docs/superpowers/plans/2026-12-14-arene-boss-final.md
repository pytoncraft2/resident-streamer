# Arène du boss final — plan de mise en œuvre

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Déplacer le combat du boss final dans une arène de 2 × 2 salles au-dessus de l'étage, entièrement visible à l'écran, sans changer le combat.

**Architecture:** La géométrie de l'arène (zone, sol, plateformes) devient un module pur partagé `src/shared/arene.ts`, lu par la carte serveur (`domain/carte.ts`), par la physique (`hall.ts`) et par le client (décor, caméra). Le boss garde son arbre de comportement ; seules sa zone et ses hauteurs changent. Côté client, la caméra dézoome dans l'arène et l'interface est compensée pour rester à taille et position fixes.

**Tech Stack:** TypeScript 6 strict, Phaser 4 (serveur HEADLESS, client), Colyseus 0.18, mocha + ts-node.

**Spec:** `docs/superpowers/specs/2026-12-14-arene-boss-final-design.md`

## Global Constraints

- Contrats réseau inchangés (`RoomState`, messages, `etats.ts`) : aucun nouveau message ; `ETAGE_OK` reste le signal de révélation.
- Combat inchangé : seuls `yVol`, `rage.yPluie`, `rage.dureePluie`, la zone et l'apparition du boss bougent.
- Ne pas modifier le bloc `START OF COMPILED CODE … END OF COMPILED CODE` de `Jeu.ts` ni `Jeu.scene` : tout ajout client va dans la zone `START-USER-CODE`.
- `src/shared/` reste pur (aucun import Phaser, Colyseus ou Node).
- Pas de `any` ni `@ts-ignore` dans le nouveau code.
- Git (consignes utilisateur) : branche locale `feat/arene-boss-final` ; **aucun commit sans demande explicite** — les étapes « Commit » ci-dessous proposent le message et attendent l'accord.
- Valeurs de géométrie (repère Phaser, y vers le bas) :
  - hauteur d'un niveau : `HAUTEUR_NIVEAU = 1006` (sols à 940 et -66) ;
  - `PLANCHER_ARENE = PLANCHER_ETAGE - HAUTEUR_NIVEAU = -1255` (ligne où se tiennent les personnages) ;
  - arène : x de 783 à 4809, plafond y = -3080 ;
  - sol de l'arène (rectangle physique, même épaisseur que les sols existants) : x 783, y -1072, largeur 4026 ;
  - plateformes (haut du rectangle) : (1300, -1522, 1000), (3300, -1522, 1000), (2300, -1972, 1000) — `x` gauche, `y`, `largeur` ;
  - zoom caméra dans l'arène : `min(1920 / 4026, 1080 / 2008)` ≈ 0,477.

## Review Focus

1. **manette vole jusqu'à ses coins (y = -950), juste sous le nouveau sol de l'arène (-1072)** : son corps ne doit pas buter dessus et rester bloqué. Attendu : `ia-boss.test.ts` (manette) reste vert ; vérifier aussi à l'œil en recette.
2. **Joueur dans l'antichambre** (salle centrale de l'étage) : le boss ne le prend pas pour cible et ne lui lance pas de PC. Test unitaire en tâche 2.
3. **Monter depuis la salle du troll ou de manette** : sous l'arène (783 < x < 4809), on atterrit dans l'arène ; hors de cette bande, on retombe à l'étage. Test unitaire de zone en tâche 1 ; recette en tâche 5.
4. **Interface (barre de vie, touches, barre du haut) sous le dézoom** : elle garde sa taille et sa place, aussi pendant la transition. Test de la compensation en tâche 4 ; recette navigateur.
5. **Trône** : décalé d'un niveau, il repose sur le sol de l'arène et les rangées tombent comme avant. Couvert par `boss-final.test.ts` (tâche 3).

---

### Task 0: Branche

- [ ] `git switch -c feat/arene-boss-final` depuis `main` propre.

### Task 1: Géométrie partagée de l'arène et carte

**Files:**
- Create: `src/shared/arene.ts`
- Modify: `src/server/domain/carte.ts`
- Test: `test/unit/carte.test.ts`

**Interfaces:**
- Produces (`src/shared/arene.ts`) :
  - `export const HAUTEUR_NIVEAU = 1006;`
  - `export const ARENE = { gauche: 783, droite: 4809, plafond: -3080, sol: -1072 } as const;` (`sol` = haut du sol physique)
  - `export interface Plateforme { readonly x: number; readonly y: number; readonly largeur: number }`
  - `export const SOL_ARENE: Plateforme` = `{ x: 783, y: -1072, largeur: 4026 }`
  - `export const PLATEFORMES_ARENE: readonly Plateforme[]` (les 3 plateformes ci-dessus, sans le sol)
- Produces (`carte.ts`) :
  - `export const PLANCHER_ARENE = PLANCHER_ETAGE - HAUTEUR_NIVEAU;` (-1255)
  - `NomPiece` gagne `"antichambre"` ; `NomBossCarte = Exclude<NomPiece, "hall" | "antichambre">`
  - `PIECES.super_boss = { xMin: ARENE.gauche, xMax: ARENE.droite, yMax: PLANCHER_ARENE }`
  - `PIECES.antichambre = { xMin: MURS.gauche, xMax: MURS.droite, yMin: PLANCHER_ARENE, yMax: PLANCHER_ETAGE }`
  - `PIECES.troll` / `PIECES.manette` gagnent `yMin: PLANCHER_ARENE`
  - `APPARITIONS_BOSS.super_boss = { x: 2830, y: PLANCHER_ARENE - 650 }` (même hauteur relative qu'avant)
  - commentaire d'en-tête : schéma à trois niveaux (arène au-dessus, antichambre au centre de l'étage)

- [ ] **Step 1: Adapter les tests de `carte.test.ts`**
  - boucle « exactement une pièce » : y de -1240 à 960 (inchangé en x) ; nouvelle boucle sur l'arène, x de `ARENE.gauche + 1` à `ARENE.droite - 1`, y de -3000 à -1260 : `["super_boss"]` ;
  - `piecesDe({ x: 2830, y: PLANCHER_ARENE })` → `[]` (borne stricte) ;
  - disposition de l'étage : `[500, 2830, 5000]` à y = -600 → `[["troll"], ["antichambre"], ["manette"]]` ;
  - au-dessus de l'étage hors de l'arène : `piecesDe({ x: 500, y: -1500 })` et `piecesDe({ x: 5200, y: -1500 })` → `[]` ;
  - sous l'arène depuis la salle du troll : `piecesDe({ x: 1000, y: -1500 })` → `["super_boss"]` ;
  - le test « chaque boss apparaît dans sa pièce » reste tel quel (il couvre la nouvelle apparition).
- [ ] **Step 2:** `npx mocha test/unit/carte.test.ts` (via la config du dépôt) → échecs attendus sur `antichambre` et l'arène.
- [ ] **Step 3:** Créer `src/shared/arene.ts` et modifier `carte.ts` selon les interfaces.
- [ ] **Step 4:** `npm run build:server && npx mocha test/unit/carte.test.ts` → vert ; `npx tsc -p test/tsconfig.json` sans erreur (les `Record<NomBossCarte, …>` existants doivent rester complets).
- [ ] **Step 5: Commit (sur accord)** — `✨ géométrie de l'arène du boss final`

### Task 2: Zone et hauteurs du boss final (IA)

**Files:**
- Modify: `src/server/ia/bosses/super_boss.ts`
- Test: `test/unit/ia.test.ts`

**Interfaces:**
- Consumes : `PIECES.super_boss`, `PLANCHER_ARENE` (tâche 1).
- Produces : `REGLAGES_BOSS_FINAL.yVol = -2350` (au-dessus de la plateforme haute, dont les personnages se tiennent vers -2155) ; `rage.yPluie = -3000` ; `rage.dureePluie = 4000` (1745 px à 450 px/s ≈ 3,9 s : traverse l'arène sans atteindre l'étage). Commentaires de ces réglages mis à jour (sol de l'arène, plus « sol de l'étage »). `PIECE_BOSS_FINAL` inchangé dans sa définition (pointe vers la nouvelle zone).

- [ ] **Step 1: Adapter les tests « boss final » de `ia.test.ts`**
  - `SIEGE = { x: 3000, y: PLANCHER_ARENE - 631 }`, `DANS_LA_PIECE = { x: 2830, y: PLANCHER_ARENE - 1 }`, `CIBLE = { x: 2500, y: PLANCHER_ARENE - 1 }` ;
  - nouveau cas dans « ne tire pas sur une cible hors de la pièce centrale » : antichambre `{ x: 2830, y: -250 }` → `[]` ;
  - test « plane sans sortir » : cibles `{ x: 700, y: PLANCHER_ARENE - 1 }` → `plane(983)` et `{ x: 4900, y: PLANCHER_ARENE - 1 }` → `plane(4609)` ; titre : « sans sortir de l'arène (200 px des bords) ».
- [ ] **Step 2:** lancer `test/unit/ia.test.ts` → échecs sur les cibles dans l'arène tant que les réglages ne sont pas faits (les tests de zone passent déjà grâce à la tâche 1 : vérifier qu'au moins le nouveau cas « antichambre » aurait échoué avant la tâche 1 en lisant le diff).
- [ ] **Step 3:** Modifier les réglages et commentaires.
- [ ] **Step 4:** `test/unit/ia.test.ts` et `test/unit/ia-trace.test.ts` → verts.
- [ ] **Step 5: Commit (sur accord)** — `✨ boss final calé sur l'arène`

### Task 3: Physique de l'arène et trône

**Files:**
- Modify: `src/server/game/scenes/hall.ts` (sol et plateformes)
- Modify: `src/server/game/scenes/Aptitudes/super_boss.ts` (trône décalé d'un niveau)
- Modify: `src/server/game/scenes/class/elements/TroneClass.ts` (abscisse lue en paramètre plutôt que 3000 en dur, si nécessaire)
- Test: `test/integration/boss-final.test.ts`

**Interfaces:**
- Consumes : `SOL_ARENE`, `PLATEFORMES_ARENE`, `HAUTEUR_NIVEAU` (tâche 1).
- Produces : rectangles statiques créés comme les sols existants (`add.rectangle(x, y, largeur, 11)`, origine `(0, 0.5)`, `physics.add.existing(r, true)`), ajoutés au même `collider` que les sols actuels (joueurs et ennemis). Rangées et siège du trône : ordonnées actuelles (-100 … -880) moins `HAUTEUR_NIVEAU`.

- [ ] **Step 1: Adapter `boss-final.test.ts`**
  - renommer `partieALEtage` en `partieDansLArene` : après la pose à l'étage (code actuel), renvoyer `up`, attendre `y < -1200`, relâcher, puis attendre deux relevés espacés avec `|y - PLANCHER_ARENE| < 20` (message « joueur posé dans l'arène ») ;
  - « boss visible, en vol » : `y < -1500` ; « piqué jusqu'au sol » : `y > -1400` ;
  - toute autre ordonnée en dur du fichier décalée de `-HAUTEUR_NIVEAU` ;
  - en-tête : « pièce centrale de l'étage » → « arène ».
- [ ] **Step 2:** `npm test -- --grep "boss final"` (ou la commande ciblée du dépôt) → échec « joueur posé dans l'arène ».
- [ ] **Step 3:** Ajouter le sol et les plateformes dans `hall.ts` (boucle sur `[SOL_ARENE, ...PLATEFORMES_ARENE]`), décaler le trône.
- [ ] **Step 4:** `npm test` complet → vert, en particulier `boss-final`, `ia-boss` (manette, Review Focus 1), `rooms`, `fusion`. Contrôler le journal serveur : aucune nouvelle erreur.
- [ ] **Step 5: Commit (sur accord)** — `✨ arène physique du boss final`

### Task 4: Client — décor, cache, caméra

**Files:**
- Create: `src/client/utils/zoomInterface.ts`
- Modify: `src/client/scenes/Jeu.ts` (zone `START-USER-CODE` uniquement)
- Test: `test/unit/zoomInterface.test.ts`

**Interfaces:**
- Consumes : `ARENE`, `SOL_ARENE`, `PLATEFORMES_ARENE` (tâche 1).
- Produces (`zoomInterface.ts`, pur) :
  - `export function zoomPourCadrer(largeur: number, hauteur: number, ecran: { largeur: number; hauteur: number }): number` → `min(ecran.largeur / largeur, ecran.hauteur / hauteur)`
  - `export function placementInterface(position: { x: number; y: number }, zoom: number, centre: { x: number; y: number }): { x: number; y: number; echelle: number }` → `{ x: c.x + (p.x - c.x) / zoom, y: c.y + (p.y - c.y) / zoom, echelle: 1 / zoom }` (inverse du zoom caméra appliqué aux objets à `scrollFactor` 0).

- [ ] **Step 1: Écrire `test/unit/zoomInterface.test.ts`**
  - `zoomPourCadrer(4026, 2008, { largeur: 1920, hauteur: 1080 })` ≈ 0,4769 (à 1e-4) ;
  - `placementInterface({ x: 541, y: 973 }, 1, { x: 960, y: 540 })` → `{ x: 541, y: 973, echelle: 1 }` ;
  - `placementInterface({ x: 0, y: 0 }, 0.5, { x: 960, y: 540 })` → `{ x: -960, y: -540, echelle: 2 }`.
- [ ] **Step 2:** lancer le test → échec (module absent).
- [ ] **Step 3:** Implémenter `zoomInterface.ts`.
- [ ] **Step 4:** test → vert.
- [ ] **Step 5: Intégrer dans `Jeu.ts` (zone utilisateur, dans `create()` après `editorCreate()`)**
  - décor provisoire : `mapbossfinal` centré sur l'arène, étiré à 4026 × 2008 (`setDisplaySize`) ;
  - sol et plateformes visibles : rectangles pleins aux coordonnées partagées, couleur des sols existants (`10563832`) ;
  - cache de l'arène (rectangle opaque noir couvrant l'arène, au-dessus du décor) effacé en fondu dans l'écoute `ETAGE_OK` existante, comme `hall_1` ;
  - caméra : nouvelle méthode `cadrerArene(joueur)` appelée avec les `cameraDeplacement` du joueur local : joueur dans `ARENE` (test `y + 100`, comme les autres salles) → `pan` vers le centre de l'arène et `zoomTo(zoomArene, 240)` ; dès qu'il en sort → `zoomTo(1, 240)` (les `cameraDeplacement` existants gèrent le `pan`) ;
  - `update()` : à chaque image, appliquer `placementInterface` à `interface_joueur` et `barreHautContainer` à partir de leur position d'origine (mémorisée à la création) et de `cameras.main.zoom`.
- [ ] **Step 6:** `npm run build` → vert.
- [ ] **Step 7: Commit (sur accord)** — `✨ arène du boss final côté client`

### Task 5: Documentation et recette

**Files:**
- Modify: `docs/conception/intentions.md` (§1 : la révélation ouvre l'antichambre et l'arène au-dessus ; §3 : le boss final combat dans l'arène, 2 × 2 salles, arène entière à l'écran)
- Modify: `AGENTS.md` (carte du dépôt : `src/shared/arene.ts`)
- Modify: `docs/superpowers/specs/2026-12-14-arene-boss-final-design.md` (statut : validé ; `yVol` -2350 au lieu de ≈ -1900, à cause de la plateforme haute)

- [ ] **Step 1:** Mettre à jour les trois documents.
- [ ] **Step 2:** `npm test` et `npm run build` → verts.
- [ ] **Step 3: Recette navigateur** (`BOSS_FINAL_DIRECT=1 npm start`, 2 onglets) : monter étage → arène ; caméra dézoomée, interface intacte ; plateformes atteignables avec haut ; trône, piqués, pluie de PC (forcer la rage) ; redescendre avec bas, caméra revenue à 1 ; monter depuis les salles du troll et de manette ; partie sans `BOSS_FINAL_DIRECT` : arène cachée jusqu'aux 4 boss.
- [ ] **Step 4: Commit (sur accord)** — `📝 arène du boss final dans les intentions`
