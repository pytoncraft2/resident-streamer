/**
 * Arène du boss final : 2 salles de large sur 2 de haut, au-dessus de l'étage, centrée sur la
 * colonne centrale. Géométrie partagée par la carte serveur (`domain/carte.ts`), la physique
 * (`game/scenes/hall.ts`) et le client (décor, caméra). Repère Phaser : y vers le bas.
 */

/** Écart vertical entre deux niveaux (sols physiques du rez-de-chaussée à 940, de l'étage à -66). */
export const HAUTEUR_NIVEAU = 1006;

/** Bornes de l'arène ; `sol` est le haut du sol physique (plafond de l'étage). */
export const ARENE = { gauche: 783, droite: 4809, plafond: -3080, sol: -1072 } as const;

/** Rectangle physique horizontal sur lequel on se tient : `x` à gauche, `y` en son milieu. */
export interface Plateforme {
  readonly x: number;
  readonly y: number;
  readonly largeur: number;
}

/** Sol de l'arène, sur toute sa largeur. */
export const SOL_ARENE: Plateforme = { x: ARENE.gauche, y: ARENE.sol, largeur: ARENE.droite - ARENE.gauche };

/**
 * Plateformes de l'arène, atteintes avec la touche haut (montée d'environ 1300 px sans collision) :
 * deux à 450 px au-dessus du sol, une au centre à 900 px.
 */
export const PLATEFORMES_ARENE: readonly Plateforme[] = [
  { x: 1300, y: ARENE.sol - 450, largeur: 1000 },
  { x: 3300, y: ARENE.sol - 450, largeur: 1000 },
  { x: 2300, y: ARENE.sol - 900, largeur: 1000 },
];
