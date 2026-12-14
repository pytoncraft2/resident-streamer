import Phaser from "phaser";
import TJoueur from "../types/Joueur";
import { AnimationPersonnage, ContexteCreation, definirPersonnage, Entree } from "./definition";
import Trone from "../class/elements/TroneClass";
import PcClass from "../class/elements/PcClass";
import { abscissesPluie, arbreBossFinal, PIECE_BOSS_FINAL, REGLAGES_BOSS_FINAL } from "../../../ia/bosses/super_boss";
import { contient } from "../../../ia/boss";
import { demarrerIA } from "../../ia/pilote";
import { HAUTEUR_NIVEAU } from "../../../../shared/arene";

/**
 * Boss final, phase « Trône » (intentions §3) : assis sur un trône de 6 rangées de PC surmonté d'un
 * siège, invisible en tant que sprite (le siège « tronehautv2 » le montre assis) et invulnérable.
 * Chaque coup porté au trône (corps à corps, kunaï, boule, bombe… : tout ce qui blesse un ennemi)
 * fait tomber la rangée du bas et descendre le reste d'un étage.
 * Rangées détruites : le siège disparaît, le boss apparaît, vulnérable, et
 * passe en phase « Envol » : il plane, pique sur les joueurs (A) et contre-attaque quand on le frappe (E).
 * À mi-vie, phase « Rage » : même combat, plus rapide, avec une pluie de PC (R).
 *
 * Incarné par un joueur (`INCARNER_BOSS=1`) : ni trône ni attente de la révélation, il joue
 * directement sa forme en vol, visible et vulnérable (`initialiserIncarne`).
 */
export function initialiser(personnage: TJoueur | any, _Aptitudes: any, contexte: ContexteCreation) {
  if (contexte.piloteParJoueur) return initialiserIncarne(personnage)
  personnage.setActive(false)
  personnage.invulnerable = true
  personnage.setAlpha(0)

  personnage.trones = personnage.scene.physics.add.group({
    runChildUpdate: true,
    collideWorldBounds: false,
    allowGravity: false,
  })

  // Rangées de PC, du bas (la plus large) vers le haut, puis le siège avec le boss assis
  // (ordonnées de l'ancienne pièce centrale de l'étage, montées d'un niveau : `creerTrone`).
  personnage.rangees = [
    creerTrone(personnage, 'tronetest', -100),
    creerTrone(personnage, 'tronetest2', -230),
    creerTrone(personnage, 'tronetest3', -360),
    creerTrone(personnage, 'tronetest4', -490),
    creerTrone(personnage, 'tronetest5', -620),
    creerTrone(personnage, 'tronetest6', -750),
  ]
  personnage.siege = creerTrone(personnage, SIEGE_OCCUPE, -880)
  personnage.trones.addMultiple([...personnage.rangees, personnage.siege]);

  // Le trône encaisse les coups comme un ennemi : chaque élément a une vie et une méthode dommage
  // (appelée par la zone d'attaque, les kunaïs, les boules, les bombes…), qui fait tomber une rangée.
  for (const element of [...personnage.rangees, personnage.siege]) {
    element.vie = 1
    element.dommage = (puissance: number) => {
      if (puissance > 0) coupSurLeTrone(personnage)
    }
  }

  // Appelé par revelerBossFinal (game/bossFinal.ts) : le corps physique n'existe qu'après la création.
  personnage.surRevelation = () => {
    personnage.trones.getChildren().forEach((element: any) => {
      element.setActive(true)
      // Dans le groupe des ennemis pour être touché par toutes les attaques des joueurs ; ce groupe
      // impose ses réglages (gravité), d'où l'immobilité rétablie juste après.
      personnage.scene.enemies.add(element)
      element.body.setAllowGravity(false)
      element.setImmovable(true)
      element.setVelocity(0)
    })
    personnage.body.setAllowGravity(false)
    personnage.setVelocity(0)
    personnage.setPosition(personnage.siege.x, personnage.siege.y)
  }

  personnage.cible_courante = "players"
}

/** Un coup porté au trône : une rangée tombe, au plus une fois par `delaiEntreChutes`. */
function coupSurLeTrone(personnage: any) {
  // Le siège vide survit au boss (détruit après une fusion) et reste touchable par les attaques qui
  // visent tout corps physique (laser de twitchman) : plus rien à faire tomber dans ces cas.
  if (!personnage.scene || personnage.rangees.length === 0) return
  const maintenant = personnage.scene.time.now
  if (personnage.derniereChute !== undefined && maintenant - personnage.derniereChute < REGLAGES_BOSS_FINAL.delaiEntreChutes) return
  personnage.derniereChute = maintenant
  faireTomberRangee(personnage)
}

function faireTomberRangee(personnage: any) {
  const rangee = personnage.rangees.shift()
  if (!rangee) return
  const scene = personnage.scene
  scene.suppressionProjectileDelai(rangee, rangee.id, 0)
  scene.tweens.add({
    targets: [...personnage.rangees, personnage.siege, personnage],
    y: `+=${REGLAGES_BOSS_FINAL.hauteurRangee}`,
    duration: 350,
  })
  if (personnage.rangees.length === 0) finDuTrone(personnage)
}

/** Trône détruit : le siège disparaît ; le boss apparaît, devient vulnérable et s'envole (phase « Envol »). */
function finDuTrone(personnage: any) {
  const scene = personnage.scene
  const siege = personnage.siege
  // Plus de trône : le siège disparaît en fondu pendant que le boss apparaît (descente arrêtée avant).
  scene.tweens.killTweensOf([siege, personnage])
  scene.enemies.remove(siege)
  scene.suppressionProjectileDelai(siege, siege.id, 0, true)
  personnage.invulnerable = false
  personnage.setAlpha(1)
  // La dernière rangée est sous le sol de l'arène : le boss réapparaît en vol au-dessus du siège.
  personnage.setPosition(siege.x, REGLAGES_BOSS_FINAL.yVol)
  recentrerLeCorps(personnage)
  personnage.play('super_boss_vole')
  // Heure du dernier coup reçu, perçue par l'IA pour contre-attaquer.
  const dommage = personnage.dommage.bind(personnage)
  personnage.dommage = (puissance: number) => {
    dommage(puissance)
    if (puissance > 0 && personnage.scene) personnage.dernierCoup = personnage.scene.time.now
  }
}

/**
 * Les frames du vol et de la contre-attaque sont bien plus larges que le boss (jusqu'à 779 px, ailes
 * comprises) : sans recentrage, le corps physique reste décalé de plusieurs centaines de px.
 */
function recentrerLeCorps(personnage: any) {
  const recentrer = () => personnage.body?.setSize(...TAILLE_CORPS_BOSS, true)
  for (const evenement of [Phaser.Animations.Events.ANIMATION_START, Phaser.Animations.Events.ANIMATION_UPDATE, Phaser.Animations.Events.ANIMATION_COMPLETE])
    personnage.on(evenement, recentrer)
  recentrer()
}

/** Boss incarné par un joueur : forme en vol d'emblée, sans trône, visible et vulnérable. */
function initialiserIncarne(personnage: any) {
  personnage.rangees = []
  personnage.invulnerable = false
  personnage.setAlpha(1)
  recentrerLeCorps(personnage)
  personnage.play('super_boss_vole')
}

/** Entités du camp visé par le boss : les joueurs (IA), les boss quand un joueur l'incarne. */
function adversaires(personnage: any): any[] {
  return personnage.scene[personnage.cible_courante].getChildren()
}

/** Adversaires à moins de `rayon` px du boss. */
function joueursProches(personnage: any, rayon: number): any[] {
  return adversaires(personnage).filter((joueur: any) =>
    typeof joueur.dommage === "function" && Math.hypot(joueur.x - personnage.x, joueur.y - personnage.y) < rayon)
}

/**
 * Un appui = une action pour un joueur (B7) : front `<touche>_debut` calculé par le serveur, consommé
 * ici. L'IA, dont l'intention ne porte pas de front (`{ a: true }`), déclenche une action par intention.
 */
function declenche(input: Entree, touche: "a" | "z" | "e" | "r"): boolean {
  const front = `${touche}_debut`
  if (input[front] === undefined) return input[touche] === true
  if (input[front] !== true) return false
  input[front] = false
  return true
}

/** Phase « Envol » : impact du piqué, qui blesse les joueurs proches. */
export function impact(personnage: TJoueur | any, input: Entree) {
  if (!personnage.scene || !declenche(input, "a")) return
  for (const joueur of joueursProches(personnage, REGLAGES_BOSS_FINAL.rayonPique)) joueur.dommage(REGLAGES_BOSS_FINAL.degatPique)
}

/** Phase « Envol » : contre-attaque après un coup reçu, une onde qui blesse les joueurs proches. */
export function contreattaque(personnage: TJoueur | any, input: Entree) {
  const scene = personnage.scene
  if (!scene || !declenche(input, "e")) return
  personnage.play('super_boss_contreattaque')
  scene.time.delayedCall(REGLAGES_BOSS_FINAL.delaiContreAttaque, () => {
    if (!personnage.scene) return
    for (const joueur of joueursProches(personnage, REGLAGES_BOSS_FINAL.rayonContreAttaque)) joueur.dommage(REGLAGES_BOSS_FINAL.degatContreAttaque)
  })
}

/** Phase « Trône » : lance un PC vers le joueur le plus proche, depuis le siège. */
export function pc(personnage: TJoueur | any, input: Entree) {
  const scene = personnage.scene
  if (!scene || !declenche(input, "z")) return
  const cible = scene.physics.closest(personnage, adversaires(personnage))
  if (!cible) return
  new PcClass(scene, personnage.x, personnage.y, `pc-${(Math.random() + 1).toString(36).substring(7)}`, { x: cible.x, y: cible.y },
    REGLAGES_BOSS_FINAL.vitessePc, REGLAGES_BOSS_FINAL.degatPc, REGLAGES_BOSS_FINAL.dureePc, personnage.cible_courante)
}

/** Phase « Rage » : pluie de PC qui tombent du plafond autour du joueur le plus proche. */
export function pluie(personnage: TJoueur | any, input: Entree) {
  const scene = personnage.scene
  if (!scene || !declenche(input, "r")) return
  const cible = scene.physics.closest(personnage, adversaires(personnage))
  if (!cible) return
  const { yPluie, vitessePluie, dureePluie } = REGLAGES_BOSS_FINAL.rage
  for (const x of abscissesPluie(cible.x)) {
    new PcClass(scene, x, yPluie, `pc-${(Math.random() + 1).toString(36).substring(7)}`, { x, y: cible.y },
      vitessePluie, REGLAGES_BOSS_FINAL.degatPc, dureePluie, personnage.cible_courante)
  }
}

/**
 * IA du boss final : arbre de comportement (src/server/ia/bosses/super_boss.ts, ADR-003).
 * Inactive tant que le boss n'est pas révélé (le pilote ignore les boss inactifs).
 */
export function auto(personnage: TJoueur | any, _input: any, aptitudes: any) {
  demarrerIA(personnage, arbreBossFinal, {
    periode: 500,
    aptitudes,
    percevoir: () => ({ tronesRestants: personnage.rangees?.length ?? 0, dernierCoup: personnage.dernierCoup, vie: personnage.vie }),
    // Seuls les joueurs de l'arène : un coéquipier resté dans l'antichambre, juste dessous, ne l'aveugle pas.
    ciblable: (joueur) => contient(PIECE_BOSS_FINAL, joueur),
  });
}

/**
 * Taille de chaque élément du trône dans l'atlas (static/assets/super_boss_atlas.json) : le corps
 * physique correspond à l'image, sans trou entre les rangées (espacées de 130 px, hautes de ~150 px),
 * pour que les projectiles ne passent pas entre deux rangées.
 */
const TAILLES_TRONE: Record<string, readonly [number, number]> = {
  tronetest: [1147, 150],
  tronetest2: [1046, 157],
  tronetest3: [938, 157],
  tronetest4: [832, 157],
  tronetest5: [730, 148],
  tronetest6: [313, 148],
  tronehautv2: [579, 428],
}

/**
 * Image du siège avec le boss assis. Attention : dans l'atlas, « tronehautv2 » est le siège **avec**
 * le boss et « tronehaut » le siège **vide** (inutilisé : le siège disparaît avec le trône).
 */
const SIEGE_OCCUPE = 'tronehautv2'

/** Corps physique du boss hors du trône : la silhouette de la frame « super_boss » (sans les ailes). */
const TAILLE_CORPS_BOSS = [218, 379] as const

function creerTrone(personnage: TJoueur, etageTrone: string, positionY: number) {
  const trone = personnage.scene.add.existing(new Trone(personnage.scene, personnage.flipX ? personnage.x - 180 : personnage.x + 180, -900, "personnage", `${etageTrone}`, etageTrone, positionY - HAUTEUR_NIVEAU).setData({ ClientId: personnage.ClientID, degat: 0.9 }));
  trone.setPushable(false);
  const [largeur, hauteur] = TAILLES_TRONE[etageTrone] ?? [1000, 100]
  trone.setSize(largeur, hauteur)
  trone.setActive(false)

  return personnage.scene.physics.add.existing(trone);
}

/** Animations propres à super_boss (en plus des animations communes, `Animations/communes.ts`). */
const ANIMATIONS: readonly AnimationPersonnage[] = [
  // l'atlas n'a pas bossfly2 et 3 : images listées (B5)
  { cle: "super_boss_vole", prefixe: "bossfly", images: [0, 1, 4, 5], frameRate: 18, repeat: 2, yoyo: true },
  { cle: "super_boss_contreattaque", prefixe: "contreattaque", images: { debut: 0, fin: 2 }, frameRate: 7, repeat: 2, yoyo: true },
];

/**
 * Marche du boss incarné (l'IA ne s'en sert pas) : comme la marche par défaut, mais en vol, faute
 * d'images de marche dans son atlas.
 */
function voler(versLaDroite: boolean) {
  return (personnage: TJoueur | any, input: Entree) => {
    const debut = versLaDroite ? input.right_debut : input.left_debut
    const fin = versLaDroite ? input.right_fin : input.left_fin
    if (debut) {
      personnage.setFlipX(!versLaDroite)
      personnage.play('super_boss_vole', true)
    } else if (fin) personnage.setVelocityX(0)
    else personnage.setVelocityX(versLaDroite ? personnage.vel : -personnage.vel)
  }
}

/** Battement d'ailes du boss incarné (Espace) : il s'élève. */
function battement(personnage: TJoueur | any) {
  personnage.setVelocityY(-700)
  personnage.play('super_boss_vole', true)
}

export default definirPersonnage<TJoueur>({
  initialiser,
  deplacements: { toucheDroite: voler(true), toucheGauche: voler(false), toucheEspace: battement },
  stats: { vie: REGLAGES_BOSS_FINAL.vie },
  touches: {
    A: { nom: "impact", action: impact },
    Z: { nom: "pc", action: pc },
    E: { nom: "contreattaque", action: contreattaque },
    R: { nom: "pluie", action: pluie },
  },
  auto,
  animations: ANIMATIONS,
});
