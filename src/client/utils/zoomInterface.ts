/**
 * Caméra dézoomée dans l'arène du boss final : calculs purs (sans Phaser), testés unitairement.
 * Le zoom d'une caméra Phaser s'applique aussi aux objets à `scrollFactor` 0 (interface), autour
 * du centre de l'écran ; `placementInterface` en donne l'inverse pour garder l'interface fixe.
 */
import { ARENE } from "../../shared/arene";

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Zoom qui fait tenir un rectangle `largeur` × `hauteur` dans l'écran. */
export function zoomPourCadrer(largeur: number, hauteur: number, ecran: { readonly largeur: number; readonly hauteur: number }): number {
  return Math.min(ecran.largeur / largeur, ecran.hauteur / hauteur);
}

/**
 * Position et échelle à donner à un élément d'interface placé en `position` (au zoom 1) pour qu'il
 * apparaisse au même endroit et à la même taille sous une caméra de zoom `zoom` centrée en `centre`.
 */
export function placementInterface(position: Point, zoom: number, centre: Point): Point & { readonly echelle: number } {
  return {
    x: centre.x + (position.x - centre.x) / zoom,
    y: centre.y + (position.y - centre.y) / zoom,
    echelle: 1 / zoom,
  };
}

/** Rectangle du monde à cadrer (repère Phaser : `haut` < `bas`). */
export interface Cadre {
  readonly gauche: number;
  readonly droite: number;
  readonly haut: number;
  readonly bas: number;
}

/**
 * Zoom et centre de caméra qui font tenir `cadre` dans la bande d'écran libre entre `zone.haut` et
 * `zone.bas` (hors de la barre du haut et du panneau du bas de l'interface), centré horizontalement.
 */
export function cadrageDansZone(
  cadre: Cadre,
  ecran: { readonly largeur: number; readonly hauteur: number },
  zone: { readonly haut: number; readonly bas: number },
): { readonly zoom: number; readonly centre: Point } {
  const zoom = zoomPourCadrer(cadre.droite - cadre.gauche, cadre.bas - cadre.haut, { largeur: ecran.largeur, hauteur: zone.bas - zone.haut });
  return {
    zoom,
    centre: {
      x: (cadre.gauche + cadre.droite) / 2,
      y: (cadre.haut + cadre.bas) / 2 + (ecran.hauteur / 2 - (zone.haut + zone.bas) / 2) / zoom,
    },
  };
}

/** Marge horizontale : un personnage tient debout au bord du sol avec son centre au-delà (corps ≈ 200 px). */
const MARGE_BORDS_ARENE = 150;

/**
 * Vrai si la caméra doit cadrer l'arène pour un joueur en `position` (centre du sprite, test à
 * `y + 100` comme pour les autres salles) : au-dessus du sol de l'arène, sans borne haute (saut
 * depuis la plateforme centrale), bords élargis de `MARGE_BORDS_ARENE`.
 */
export function joueurDansLArene(position: Point): boolean {
  return (
    position.x > ARENE.gauche - MARGE_BORDS_ARENE &&
    position.x < ARENE.droite + MARGE_BORDS_ARENE &&
    position.y + 100 < ARENE.sol
  );
}
