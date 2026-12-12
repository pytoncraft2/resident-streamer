/**
 * Entrées des joueurs, calculées par le serveur (autorité serveur) : le client n'envoie un message
 * `inputs` que lorsque l'état d'une touche change, mais il renvoie alors l'état complet ; une touche
 * maintenue réapparaît donc à `true` à chaque changement d'une autre touche. Le front montant permet
 * de déclencher une aptitude une seule fois par appui (anomalie B7).
 */

/** Touches d'action pour lesquelles un front montant `<touche>_debut` est calculé. */
export const TOUCHES_ACTION = ["a", "z", "e", "r", "tab"] as const;
export type ToucheAction = (typeof TOUCHES_ACTION)[number];

export type FrontsMontants = Record<`${ToucheAction}_debut`, boolean>;

/** État des touches tel que reçu ; les valeurs non booléennes comptent comme relâchées. */
export type EtatTouches = Readonly<Partial<Record<string, unknown>>>;

/**
 * `<touche>_debut` vaut `true` si la touche est enfoncée dans `actuel` sans l'être dans `precedent`.
 * Sans état précédent (premier message), toute touche enfoncée est un nouvel appui.
 */
export function frontsMontants(precedent: EtatTouches | undefined, actuel: EtatTouches): FrontsMontants {
  const fronts = {} as FrontsMontants;
  for (const touche of TOUCHES_ACTION) {
    fronts[`${touche}_debut`] = actuel[touche] === true && precedent?.[touche] !== true;
  }
  return fronts;
}

/** Touches dont un appui doit être vu par au moins une image, même relâchées avant elle. */
const TOUCHES_RETENUES = ["a", "z", "e", "r", "tab", "left", "right", "up", "down", "space"] as const;

/** Touches dont le client envoie le relâchement (`<touche>_fin`, contrat `ClavierEnvoye`). */
const RELACHEMENTS_CLIENT: readonly string[] = ["a", "z", "space", "right", "left", "tab"];

/** Marqueurs internes du clavier serveur (jamais envoyés par le client, écrasés à chaque message). */
const IMAGE_VUE = "imageVue";
const RELACHEMENTS_DIFFERES = "relachementsDifferes";

const estFront = (cle: string): boolean => cle.endsWith("_debut") || cle.endsWith("_fin");

/**
 * Clavier d'un joueur après réception d'un message : l'état reçu, complété par les fronts montants
 * calculés ici. Les éventuels `<touche>_debut` envoyés par le client sont écrasés.
 *
 * Si aucune image du serveur n'a encore vu le clavier `courant` (deux messages entre deux images :
 * tap très court, paquets regroupés par la latence), ce qu'il contenait n'est pas perdu : ses fronts
 * restent vrais, et une touche appuyée puis déjà relâchée reste enfoncée jusqu'à la fin de la
 * prochaine image (`terminerImage` la relâche alors, avec son `<touche>_fin`).
 */
export function clavierRecu(precedent: EtatTouches | undefined, recu: EtatTouches, courant?: EtatTouches): Record<string, unknown> {
  const clavier: Record<string, unknown> = { ...recu, ...frontsMontants(precedent, recu), [IMAGE_VUE]: false, [RELACHEMENTS_DIFFERES]: [] };
  if (courant === undefined || courant[IMAGE_VUE] !== false) return clavier;

  const differes: string[] = [];
  for (const touche of TOUCHES_RETENUES) {
    if (courant[touche] === true && recu[touche] !== true) {
      clavier[touche] = true;
      differes.push(touche);
    }
  }
  for (const [cle, valeur] of Object.entries(courant)) {
    if (valeur === true && estFront(cle)) clavier[cle] = true;
  }
  // Le relâchement d'une touche retenue n'arrive qu'à l'image suivante, comme un vrai relâchement.
  for (const touche of differes) if (RELACHEMENTS_CLIENT.includes(touche)) clavier[`${touche}_fin`] = false;
  clavier[RELACHEMENTS_DIFFERES] = differes;
  return clavier;
}

/**
 * Fin d'une image du serveur pour ce clavier, après l'appel des aptitudes : consomme les fronts
 * `aConsommer` (lus avant les appels, `frontsAConsommer`), relâche les touches retenues par
 * `clavierRecu` et note que l'image a vu le clavier.
 */
export function terminerImage(clavier: Record<string, unknown>, aConsommer: readonly string[]): void {
  for (const front of aConsommer) clavier[front] = false;
  const differes = clavier[RELACHEMENTS_DIFFERES];
  if (Array.isArray(differes)) {
    for (const touche of differes) {
      if (typeof touche !== "string") continue;
      clavier[touche] = false;
      if (RELACHEMENTS_CLIENT.includes(touche)) clavier[`${touche}_fin`] = true;
    }
  }
  clavier[RELACHEMENTS_DIFFERES] = [];
  clavier[IMAGE_VUE] = true;
}

/** Clé du registre des aptitudes appelée pour une touche (action ou déplacement). */
export type CleDeclenchee = "A" | "Z" | "E" | "R" | "TAB" | "toucheGauche" | "toucheDroite" | "toucheHaut" | "toucheBas" | "toucheEspace";

/**
 * Conditions de déclenchement, dans l'ordre historique de `PlayerClass.preUpdate` : une touche
 * enfoncée, ou son relâchement (`<touche>_fin`) pour les aptitudes qui agissent au relâchement
 * (A, Z, TAB) et la marche (arrêt). Valeurs évaluées comme vraies ou fausses, comme avant.
 */
const DECLENCHEURS: readonly (readonly [CleDeclenchee, readonly string[]])[] = [
  ["A", ["a", "a_fin"]],
  ["Z", ["z", "z_fin"]],
  ["E", ["e"]],
  ["R", ["r"]],
  ["TAB", ["tab", "tab_fin"]],
  ["toucheGauche", ["left", "left_fin"]],
  ["toucheDroite", ["right", "right_fin"]],
  ["toucheHaut", ["up"]],
  ["toucheBas", ["down"]],
  ["toucheEspace", ["space"]],
];

/** Clés du registre à appeler pour ce clavier, dans l'ordre. */
export function touchesDeclenchees(clavier: EtatTouches): CleDeclenchee[] {
  return DECLENCHEURS.filter(([, touches]) => touches.some((t) => Boolean(clavier[t]))).map(([cle]) => cle);
}

/**
 * Fronts consommés après l'appel des aptitudes : remis à `false` pour ne pas être traités deux fois
 * (le client ne renvoie un message qu'au changement suivant). Liste historique, à l'identique.
 */
const FRONTS_CONSOMMES = ["left_fin", "z_fin", "right_fin", "space_fin", "right_debut", "left_debut", "tab_fin"] as const;

/** Fronts présents dans ce clavier, à remettre à `false` une fois les aptitudes appelées. */
export function frontsAConsommer(clavier: EtatTouches): string[] {
  return FRONTS_CONSOMMES.filter((front) => Boolean(clavier[front]));
}
