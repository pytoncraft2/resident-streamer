import { strict as assert } from "assert";
import { action, condition, recharge, selecteur, sequence } from "../../src/server/ia/arbre";
import { contient, decider, distance, PerceptionBoss } from "../../src/server/ia/boss";
import { arbreBoss1, PLACE_BOSS_1 } from "../../src/server/ia/bosses/boss_1";
import { arbreManette, COINS_MANETTE, PLACE_MANETTE } from "../../src/server/ia/bosses/manette";
import { arbreTroll, PLACE_TROLL } from "../../src/server/ia/bosses/troll";
import { arbreTwitchman, COINS_TWITCHMAN, PLACE_TWITCHMAN } from "../../src/server/ia/bosses/twitchman";
import { abscissesPluie, arbreBossFinal, REGLAGES_BOSS_FINAL } from "../../src/server/ia/bosses/super_boss";
import { PLANCHER_ARENE, PLANCHER_ETAGE } from "../../src/server/domain/carte";
import { ARENE, PLATEFORMES_ARENE } from "../../src/shared/arene";

describe("ia/arbre · briques", function () {
  const trace: string[] = [];
  const note = (nom: string) => action<null>(nom, () => void trace.push(nom));
  beforeEach(() => (trace.length = 0));

  it("le sélecteur s'arrête au premier enfant qui réussit", function () {
    const arbre = selecteur<null>("s", condition("non", () => false), note("a"), note("b"));
    assert.equal(arbre.evaluer(null), "succes");
    assert.deepEqual(trace, ["a"]);
  });

  it("le sélecteur échoue si aucun enfant ne réussit", function () {
    assert.equal(selecteur<null>("s", condition("non", () => false)).evaluer(null), "echec");
  });

  it("la séquence s'arrête au premier enfant qui échoue", function () {
    const arbre = sequence<null>("q", note("a"), condition("non", () => false), note("b"));
    assert.equal(arbre.evaluer(null), "echec");
    assert.deepEqual(trace, ["a"]);
  });

  it("la séquence réussit si tous ses enfants réussissent", function () {
    assert.equal(sequence<null>("q", note("a"), note("b")).evaluer(null), "succes");
    assert.deepEqual(trace, ["a", "b"]);
  });
});

describe("ia/boss · contient", function () {
  it("bornes strictes, bornes absentes non limitées", function () {
    const zone = { xMin: 0, xMax: 10, yMin: 0 };
    assert.equal(contient(zone, { x: 5, y: 1000 }), true);
    assert.equal(contient(zone, { x: 0, y: 5 }), false);
    assert.equal(contient(zone, { x: 5, y: 0 }), false);
  });
});

describe("ia/bosses · boss_1 (comportement repris de l'ancien __auto)", function () {
  const percevoir = (boss: { x: number; y: number }, cible?: { x: number; y: number }): PerceptionBoss => ({
    position: boss,
    cible: cible ? { position: cible } : undefined,
  });

  it("joueur le plus proche dans sa pièce → poursuite à vitesse 800", function () {
    assert.deepEqual(decider(arbreBoss1, percevoir(PLACE_BOSS_1, { x: 4500, y: 756 })), [
      { type: "poursuivre", vitesse: 800, animation: "deplacement" },
    ]);
  });

  it("joueur hors de la pièce → retour à sa place (5010, 755) en 500 ms", function () {
    assert.deepEqual(decider(arbreBoss1, percevoir({ x: 4600, y: 756 }, { x: 2830, y: 756 })), [
      { type: "rejoindre", position: { x: 5010, y: 755 }, duree: 500 },
    ]);
  });

  it("joueur hors de la pièce et boss déjà à x = 5010 → rien", function () {
    assert.deepEqual(decider(arbreBoss1, percevoir({ x: 5010, y: 700 }, { x: 2830, y: 756 })), []);
  });

  it("joueur à l'étage, au-dessus de la pièce (y ≤ -249) → pas de poursuite", function () {
    assert.deepEqual(decider(arbreBoss1, percevoir({ x: 4600, y: 756 }, { x: 4500, y: -300 })), [
      { type: "rejoindre", position: { x: 5010, y: 755 }, duree: 500 },
    ]);
  });

  it("bornes de la pièce exclues (x = 3802)", function () {
    assert.equal(decider(arbreBoss1, percevoir({ x: 4600, y: 756 }, { x: 3802, y: 756 }))[0]?.type, "rejoindre");
  });

  it("aucun joueur → aucune intention", function () {
    assert.deepEqual(decider(arbreBoss1, percevoir({ x: 4600, y: 756 })), []);
  });
});

describe("ia/boss · distance", function () {
  it("distance euclidienne", function () {
    assert.equal(distance({ x: 0, y: 0 }, { x: 3, y: 4 }), 5);
  });
});

describe("ia/bosses · manette (comportement repris de l'ancien __auto)", function () {
  const ETAGE = -300;
  const percevoir = (boss: { x: number; y: number }, cible?: { x: number; y: number }): PerceptionBoss => ({
    position: boss,
    cible: cible ? { position: cible } : undefined,
  });
  const types = (p: PerceptionBoss): string[] => decider(arbreManette, p).map((i) => i.type);

  it("cible proche (< 400) à gauche → se tourne, frappe puis s'envole vers le coin gauche (action longue)", function () {
    const intentions = decider(arbreManette, percevoir({ x: 4800, y: ETAGE }, { x: 4500, y: ETAGE }));
    assert.deepEqual(intentions[0], { type: "orienter", versLaGauche: true });
    assert.deepEqual(intentions[1], { type: "animation", nom: "manette_punch" });
    assert.deepEqual(intentions[2], {
      type: "rejoindre", position: COINS_MANETTE.gauche, delai: 500, duree: 1000, courbe: "Sine.inOut", animationAuDepart: "manette_vole", attendreLaFin: true,
    });
  });

  it("cible proche à droite → s'envole vers le coin droit", function () {
    const vol = decider(arbreManette, percevoir({ x: 4800, y: ETAGE }, { x: 5100, y: ETAGE })).find((i) => i.type === "rejoindre");
    assert.deepEqual(vol && "position" in vol ? vol.position : undefined, COINS_MANETTE.droite);
  });

  it("cible à distance moyenne (400 à 900) → se tourne et lance (Z)", function () {
    assert.deepEqual(decider(arbreManette, percevoir({ x: 4800, y: ETAGE }, { x: 4200, y: ETAGE })), [
      { type: "orienter", versLaGauche: true },
      { type: "aptitude", nom: "Z", entree: { z: true } },
    ]);
  });

  it("cible lointaine (> 900) à droite → avance vers elle", function () {
    assert.deepEqual(decider(arbreManette, percevoir({ x: 3900, y: ETAGE }, { x: 5500, y: ETAGE })), [
      { type: "orienter", versLaGauche: false },
      { type: "vitesseX", valeur: 340 },
      { type: "aptitude", nom: "toucheDroite", entree: { right_debut: true } },
    ]);
  });

  it("distances limites : 400 → lance, 900 → avance (l'ancien code cessait de décider)", function () {
    assert.deepEqual(types(percevoir({ x: 4800, y: ETAGE }, { x: 4400, y: ETAGE })), ["orienter", "aptitude"]);
    assert.deepEqual(types(percevoir({ x: 4800, y: ETAGE }, { x: 3900, y: ETAGE })), ["orienter", "vitesseX", "aptitude"]);
  });

  it("cible au rez-de-chaussée (y > -249) → vole jusqu'à sa place (action longue)", function () {
    assert.deepEqual(decider(arbreManette, percevoir({ x: 3970, y: ETAGE }, { x: 4500, y: 756 })), [
      { type: "rejoindre", position: PLACE_MANETTE, duree: 900, animationAuDepart: "manette_vole", attendreLaFin: true },
    ]);
  });

  it("déjà à sa place (x = 4800) et cible hors de la pièce → rien", function () {
    assert.deepEqual(decider(arbreManette, percevoir(PLACE_MANETTE, { x: 2830, y: 756 })), []);
  });

  it("aucun joueur → aucune intention", function () {
    assert.deepEqual(decider(arbreManette, percevoir({ x: 4000, y: ETAGE })), []);
  });
});

describe("ia/bosses · troll (comportement repris de l'ancien __auto)", function () {
  const ETAGE = -300;
  const percevoir = (boss: { x: number; y: number }, cible?: { x: number; y: number }): PerceptionBoss => ({
    position: boss,
    cible: cible ? { position: cible } : undefined,
  });

  it("cible proche (< 400) à droite → se tourne et charge de 1300 px vers elle (action longue)", function () {
    assert.deepEqual(decider(arbreTroll, percevoir({ x: 427, y: ETAGE }, { x: 700, y: ETAGE })), [
      { type: "orienter", versLaGauche: false },
      { type: "charger", decalageX: 1300, delai: 500, duree: 700, animationAuDepart: "troll_run", animationALaFin: "troll_idle" },
    ]);
  });

  it("cible proche à gauche → charge vers la gauche", function () {
    const charge = decider(arbreTroll, percevoir({ x: 1500, y: ETAGE }, { x: 1300, y: ETAGE })).find((i) => i.type === "charger");
    assert.equal(charge && "decalageX" in charge ? charge.decalageX : undefined, -1300);
  });

  it("cible à distance moyenne (400 à 900) → lance une oie (A)", function () {
    assert.deepEqual(decider(arbreTroll, percevoir({ x: 427, y: ETAGE }, { x: 1100, y: ETAGE })), [
      { type: "orienter", versLaGauche: false },
      { type: "aptitude", nom: "A", entree: { a: true } },
    ]);
  });

  it("cible lointaine (> 900) dans la pièce → lance une grenouille (Z)", function () {
    assert.deepEqual(decider(arbreTroll, percevoir({ x: 427, y: ETAGE }, { x: 1600, y: ETAGE })), [
      { type: "orienter", versLaGauche: false },
      { type: "aptitude", nom: "Z", entree: { z: true } },
    ]);
  });

  it("cible hors de la pièce (x ≥ 1789 ou rez-de-chaussée) → retour à sa place s'il n'y est pas", function () {
    const retour = [{ type: "rejoindre", position: PLACE_TROLL, duree: 900, animationAuDepart: "troll_idle", attendreLaFin: true }];
    assert.deepEqual(decider(arbreTroll, percevoir({ x: 1200, y: ETAGE }, { x: 1881, y: ETAGE })), retour);
    assert.deepEqual(decider(arbreTroll, percevoir({ x: 1200, y: ETAGE }, { x: 1000, y: 756 })), retour);
    assert.deepEqual(decider(arbreTroll, percevoir(PLACE_TROLL, { x: 1881, y: ETAGE })), []);
  });
});

describe("ia/bosses · twitchman (comportement repris de l'ancien __auto)", function () {
  const SOL = 756;
  const percevoir = (boss: { x: number; y: number }, cible?: { x: number; y: number }): PerceptionBoss => ({
    position: boss,
    cible: cible ? { position: cible } : undefined,
  });

  it("cible exactement à sa hauteur dans sa pièce → se tourne, charge (Z) et la percute 500 ms", function () {
    assert.deepEqual(decider(arbreTwitchman, percevoir({ x: 510, y: SOL }, { x: 1640, y: SOL })), [
      { type: "orienter", versLaGauche: false },
      { type: "aptitude", nom: "Z", entree: { z: true } },
      { type: "collisionTemporaire", duree: 500 },
    ]);
  });

  it("cible proche (< 400), hauteur différente, à gauche → frappe puis s'envole vers (0, 0)", function () {
    const intentions = decider(arbreTwitchman, percevoir({ x: 900, y: SOL }, { x: 700, y: SOL - 100 }));
    assert.deepEqual(intentions.slice(0, 2), [{ type: "orienter", versLaGauche: true }, { type: "animation", nom: "twitchman_punch" }]);
    const vol = intentions[2];
    assert.deepEqual(vol && "position" in vol ? vol.position : undefined, COINS_TWITCHMAN.gauche);
  });

  it("distance moyenne, cible à gauche → charge (Z)", function () {
    assert.deepEqual(decider(arbreTwitchman, percevoir({ x: 1600, y: SOL }, { x: 1000, y: SOL - 100 })), [
      { type: "orienter", versLaGauche: true },
      { type: "aptitude", nom: "Z", entree: { z: true } },
    ]);
  });

  it("distance moyenne, cible à droite → s'élève (40 px à gauche, y = 0) puis tire le laser (E)", function () {
    assert.deepEqual(decider(arbreTwitchman, percevoir({ x: 500, y: SOL }, { x: 1100, y: SOL - 100 })), [
      { type: "orienter", versLaGauche: false },
      {
        type: "rejoindre", position: { x: -40, y: 0 }, relatifX: true, duree: 1000, courbe: "Sine.inOut",
        animationAuDepart: "twitchman_vole", attendreLaFin: true, ensuite: [{ type: "aptitude", nom: "E", entree: { e: true } }],
      },
    ]);
  });

  it("cible lointaine (> 900), hauteur différente → avance vers elle", function () {
    assert.deepEqual(decider(arbreTwitchman, percevoir({ x: 100, y: SOL }, { x: 1700, y: SOL - 100 })), [
      { type: "orienter", versLaGauche: false },
      { type: "vitesseX", valeur: 340 },
      { type: "aptitude", nom: "toucheDroite", entree: { right_debut: true } },
    ]);
  });

  it("cible hors de la pièce → vole jusqu'à sa place (427, 755), sauf s'il y est", function () {
    assert.deepEqual(decider(arbreTwitchman, percevoir({ x: 1500, y: SOL }, { x: 5635, y: SOL })), [
      { type: "rejoindre", position: PLACE_TWITCHMAN, duree: 900, animationAuDepart: "twitchman_vole", attendreLaFin: true },
    ]);
    assert.deepEqual(decider(arbreTwitchman, percevoir({ x: 427, y: SOL }, { x: 5635, y: SOL })), []);
  });
});

describe("ia/arbre · recharge", function () {
  const contexte = (temps: number, memoire: Map<string, number>) => ({ temps, memoire, n: { v: 0 } });
  const compteur = action<{ temps: number; memoire: Map<string, number>; n: { v: number } }>("compter", (c) => void c.n.v++);

  it("évalue l'enfant, puis le bloque pendant la durée de recharge", function () {
    const noeud = recharge("r", 1000, compteur);
    const memoire = new Map<string, number>();
    const c0 = contexte(0, memoire);
    assert.equal(noeud.evaluer(c0), "succes");
    assert.equal(noeud.evaluer(contexte(500, memoire)), "echec");
    const c2 = contexte(1000, memoire);
    assert.equal(noeud.evaluer(c2), "succes");
    assert.equal(c0.n.v + c2.n.v, 2);
  });

  it("ne mémorise pas un échec de l'enfant", function () {
    const memoire = new Map<string, number>();
    const noeud = recharge("r", 1000, condition("non", () => false));
    assert.equal(noeud.evaluer(contexte(0, memoire)), "echec");
    assert.equal(memoire.has("r"), false);
  });

  it("la mémoire est propre à chaque entité", function () {
    const noeud = recharge("r", 1000, compteur);
    assert.equal(noeud.evaluer(contexte(0, new Map())), "succes");
    assert.equal(noeud.evaluer(contexte(10, new Map())), "succes");
  });
});

describe("ia/bosses · boss final, phase « Trône »", function () {
  const SIEGE = { x: 3000, y: PLANCHER_ARENE - 631 };
  const DANS_LA_PIECE = { x: 2830, y: PLANCHER_ARENE - 1 };
  const percevoir = (temps: number, tronesRestants: number, cible?: { x: number; y: number }): PerceptionBoss => ({
    position: SIEGE, temps, tronesRestants, cible: cible ? { position: cible } : undefined,
  });

  it("lance un PC (Z) vers une cible dans l'arène, au plus une fois par recharge", function () {
    const memoire = new Map<string, number>();
    const tir = [{ type: "aptitude", nom: "Z", entree: { z: true } }];
    assert.deepEqual(decider(arbreBossFinal, percevoir(1000, 6, DANS_LA_PIECE), memoire), tir);
    assert.deepEqual(decider(arbreBossFinal, percevoir(1000 + REGLAGES_BOSS_FINAL.rechargePc - 1, 6, DANS_LA_PIECE), memoire), []);
    assert.deepEqual(decider(arbreBossFinal, percevoir(1000 + REGLAGES_BOSS_FINAL.rechargePc, 6, DANS_LA_PIECE), memoire), tir);
  });

  it("ne tire pas sur une cible hors de l'arène (antichambre, étage, rez-de-chaussée)", function () {
    assert.deepEqual(decider(arbreBossFinal, percevoir(0, 6, { x: 2830, y: -250 })), []);
    assert.deepEqual(decider(arbreBossFinal, percevoir(0, 6, { x: 4500, y: -250 })), []);
    assert.deepEqual(decider(arbreBossFinal, percevoir(0, 6, { x: 2830, y: 756 })), []);
  });

  it("ne tire plus de PC une fois le trône détruit", function () {
    const intentions = decider(arbreBossFinal, percevoir(0, 0, DANS_LA_PIECE));
    assert.ok(!intentions.some((i) => i.type === "aptitude" && i.nom === "Z"), JSON.stringify(intentions));
  });
});

describe("ia/bosses · boss final, phase « Envol »", function () {
  const R = REGLAGES_BOSS_FINAL;
  const EN_VOL = { x: 3000, y: R.yVol };
  const CIBLE = { x: 2500, y: PLANCHER_ARENE - 1 };
  const percevoir = (temps: number, extra: Partial<PerceptionBoss> = {}): PerceptionBoss => ({
    position: EN_VOL, temps, tronesRestants: 0, cible: { position: CIBLE }, ...extra,
  });
  const vers = (versLaGauche: boolean) => ({ type: "orienter", versLaGauche });
  const pique = {
    type: "rejoindre", position: { x: CIBLE.x + R.ecartPique, y: CIBLE.y }, duree: R.dureePique, courbe: "Quad.in", animationAuDepart: "super_boss_vole",
    attendreLaFin: true, ensuite: [{ type: "aptitude", nom: "A", entree: { a: true } }],
  };
  const plane = (x: number) => ({
    type: "rejoindre", position: { x, y: R.yVol }, duree: R.dureePlane, courbe: "Sine.inOut", animationAuDepart: "super_boss_vole", attendreLaFin: true,
  });

  it("pique sur la cible (impact A à l'arrivée), puis reste au sol, puis plane au-dessus d'elle", function () {
    const memoire = new Map<string, number>();
    assert.deepEqual(decider(arbreBossFinal, percevoir(1000), memoire), [vers(true), pique]);
    assert.deepEqual(decider(arbreBossFinal, percevoir(1000 + R.dureePique + R.pauseAuSol - 1), memoire), [vers(true)]);
    assert.deepEqual(decider(arbreBossFinal, percevoir(1000 + R.dureePique + R.pauseAuSol), memoire), [vers(true), plane(CIBLE.x)]);
    assert.deepEqual(decider(arbreBossFinal, percevoir(1000 + R.rechargePique), memoire), [vers(true), pique]);
  });

  it("atterrit devant la cible, du côté d'où il vient", function () {
    const aGauche = decider(arbreBossFinal, percevoir(0, { position: { x: 2000, y: R.yVol } }))[1];
    assert.deepEqual(aGauche?.type === "rejoindre" && aGauche.position, { x: CIBLE.x - R.ecartPique, y: CIBLE.y });
    const aLaVerticale = decider(arbreBossFinal, percevoir(0, { position: { x: CIBLE.x, y: R.yVol } }))[1];
    assert.deepEqual(aLaVerticale?.type === "rejoindre" && aLaVerticale.position, { x: CIBLE.x + R.ecartPique, y: CIBLE.y });
  });

  it("plane sans sortir de l'arène (200 px des bords)", function () {
    const memoire = new Map<string, number>([["piquer sur la cible", 0]]);
    const temps = R.dureePique + R.pauseAuSol;
    assert.deepEqual(decider(arbreBossFinal, percevoir(temps, { cible: { position: { x: 800, y: PLANCHER_ARENE - 1 } } }), memoire)[1], plane(983));
    assert.deepEqual(decider(arbreBossFinal, percevoir(temps, { cible: { position: { x: 4800, y: PLANCHER_ARENE - 1 } } }), memoire)[1], plane(4609));
  });

  it("contre-attaque (E) juste après un coup reçu, au plus une fois par recharge", function () {
    const memoire = new Map<string, number>([["piquer sur la cible", 0]]);
    const contre = [vers(true), { type: "aptitude", nom: "E", entree: { e: true } }];
    assert.deepEqual(decider(arbreBossFinal, percevoir(1000, { dernierCoup: 900 }), memoire), contre);
    assert.notDeepEqual(decider(arbreBossFinal, percevoir(1500, { dernierCoup: 1400 }), memoire), contre);
    assert.deepEqual(decider(arbreBossFinal, percevoir(1000 + R.rechargeContreAttaque, { dernierCoup: 2900 }), memoire), contre);
  });

  it("ne contre-attaque pas un coup ancien", function () {
    const intentions = decider(arbreBossFinal, percevoir(5000, { dernierCoup: 5000 - R.reactionContreAttaque }));
    assert.deepEqual(intentions, [vers(true), pique]);
  });

  it("ne fait rien si la cible n'est pas dans l'arène", function () {
    assert.deepEqual(decider(arbreBossFinal, percevoir(0, { cible: { position: { x: 2830, y: -250 } } })), []);
    assert.deepEqual(decider(arbreBossFinal, percevoir(0, { cible: { position: { x: 4500, y: -250 } } })), []);
  });
});

describe("ia/bosses · boss final, hauteurs dans l'arène", function () {
  const R = REGLAGES_BOSS_FINAL;
  /** Ordonnée où se tient un personnage sur un rectangle dont le milieu est à `y` (comme l'étage : -66 → -249). */
  const debout = (y: number): number => y + (PLANCHER_ARENE - ARENE.sol);

  it("vole sous le plafond de l'arène, hors d'atteinte des personnages debout sur la plateforme la plus haute", function () {
    const plusHaute = Math.min(...PLATEFORMES_ARENE.map((p) => debout(p.y)));
    // Même écart qu'à l'origine entre l'étage et le vol (-249 → -650) : hors d'atteinte depuis la plateforme.
    assert.ok(R.yVol > ARENE.plafond && plusHaute - R.yVol >= 400, `yVol = ${R.yVol}, plateforme la plus haute : ${plusHaute}`);
  });

  it("la pluie part du plafond de l'arène, la traverse jusqu'au sol mais n'atteint pas l'étage", function () {
    const { yPluie, vitessePluie, dureePluie } = R.rage;
    assert.ok(yPluie > ARENE.plafond && yPluie < ARENE.plafond + 200, `yPluie = ${yPluie}`);
    const arrivee = yPluie + (vitessePluie * dureePluie) / 1000;
    assert.ok(arrivee > PLANCHER_ARENE && arrivee < PLANCHER_ETAGE, `arrivée de la pluie : ${arrivee}`);
  });
});

describe("ia/bosses · boss final, phase « Rage »", function () {
  const R = REGLAGES_BOSS_FINAL;
  const CIBLE = { x: 2500, y: PLANCHER_ARENE - 1 };
  const percevoir = (temps: number, vie: number, extra: Partial<PerceptionBoss> = {}): PerceptionBoss => ({
    position: { x: 3000, y: R.yVol }, temps, tronesRestants: 0, vie, cible: { position: CIBLE }, ...extra,
  });
  const pluie = { type: "aptitude", nom: "R", entree: { r: true } };
  const typesEtNoms = (temps: number, vie: number, memoire: Map<string, number>, extra: Partial<PerceptionBoss> = {}) =>
    decider(arbreBossFinal, percevoir(temps, vie, extra), memoire).map((i) => (i.type === "aptitude" ? `aptitude ${i.nom}` : i.type));

  it("au-dessus du seuil de vie : pas de pluie (phase « Envol »)", function () {
    const intentions = decider(arbreBossFinal, percevoir(0, R.rage.seuilVie + 1));
    assert.ok(!intentions.some((i) => i.type === "aptitude" && i.nom === "R"), JSON.stringify(intentions));
  });

  it("à mi-vie : pluie de PC, puis piqué plus rapide, au plus une pluie par recharge", function () {
    const memoire = new Map<string, number>();
    assert.deepEqual(decider(arbreBossFinal, percevoir(1000, R.rage.seuilVie), memoire), [{ type: "orienter", versLaGauche: true }, pluie]);
    const pique = decider(arbreBossFinal, percevoir(1500, R.rage.seuilVie), memoire)[1];
    assert.ok(pique?.type === "rejoindre" && pique.duree === R.rage.dureePique, JSON.stringify(pique));
    assert.deepEqual(typesEtNoms(1000 + R.rage.rechargePluie - 1, R.rage.seuilVie, memoire), ["orienter", "rejoindre"]);
    assert.deepEqual(typesEtNoms(1000 + R.rage.rechargePluie, R.rage.seuilVie, memoire), ["orienter", "aptitude R"]);
  });

  it("au sol moins longtemps et piqués plus fréquents qu'en phase « Envol »", function () {
    const memoire = new Map<string, number>([["pluie de PC", 0], ["piquer sur la cible", 0]]);
    const vie = R.rage.seuilVie;
    assert.deepEqual(typesEtNoms(R.rage.dureePique + R.rage.pauseAuSol - 1, vie, memoire), ["orienter"]);
    assert.deepEqual(typesEtNoms(R.rage.dureePique + R.rage.pauseAuSol, vie, memoire), ["orienter", "rejoindre"]);
    const replique = decider(arbreBossFinal, percevoir(R.rage.rechargePique, vie), memoire)[1];
    assert.ok(replique?.type === "rejoindre" && replique.ensuite !== undefined, "nouveau piqué après rage.rechargePique");
    assert.ok(R.rage.rechargePique < R.rechargePique && R.rage.pauseAuSol < R.pauseAuSol);
  });

  it("la contre-attaque reste prioritaire sur la pluie", function () {
    assert.deepEqual(typesEtNoms(1000, R.rage.seuilVie, new Map(), { dernierCoup: 900 }), ["orienter", "aptitude E"]);
  });

  it("la pluie tombe autour de la cible sans sortir de l'arène", function () {
    assert.deepEqual(abscissesPluie(2800), [2350, 2650, 2950, 3250]);
    assert.deepEqual(abscissesPluie(1000), [983, 983, 1150, 1450]);
  });
});
