/**
 * Pas de simulation du serveur (ADR-006). Phaser HEADLESS avance par images de 1000/60 ms : le pont
 * `@geckos.io/phaser-on-nodejs` appelle la boucle toutes les 16,7 ms réelles avec l'heure réelle.
 *
 * Avec `ACCELERATION_SIMULATION=k` (tests seulement), chaque image reste une image de 16,7 ms pour
 * Phaser (physique, minuteurs, IA, animations, chronomètre : mêmes deltas qu'en production), mais
 * elle est exécutée toutes les 16,7 / k ms réelles. La simulation va k fois plus vite que l'horloge
 * murale ; seuls les délais réglés hors de Phaser (horloge Colyseus de `Hall_01`) sont à diviser
 * par `k` (`dureeReelle`).
 *
 * Exception de Phaser : le `TweenManager` mesure son temps avec `Date.now()` et non avec la boucle
 * (`getDelta`). En accéléré, il reçoit le delta de la boucle (`caleTweensSurLaBoucle`) ; sinon un
 * tween de 300 ms (dash de fakhear) durerait k fois trop longtemps en temps de jeu.
 */
import Phaser from "phaser";

import { HorlogeVirtuelle, PAS_SIMULATION } from "../domain/simulation";

/** Champs internes du TweenManager de Phaser 4 lus ou remplacés ici (src/tweens/TweenManager.js). */
interface TweenManagerInterne {
  paused: boolean;
  time: number;
  step(tick: boolean): void;
  update(time: number, delta: number): void;
  getDelta(tick: boolean): number;
  deltaBoucle?: number;
}

/**
 * Fait avancer les tweens du delta de la boucle de jeu (événement `UPDATE` de la scène) au lieu de
 * l'horloge murale. À réévaluer à chaque montée de Phaser (ADR-006), comme `phaserHeadless.ts`.
 */
export function caleTweensSurLaBoucle(): void {
  const prototype = Phaser.Tweens.TweenManager.prototype as unknown as TweenManagerInterne;
  prototype.update = function (this: TweenManagerInterne, _time: number, delta: number): void {
    if (this.paused) return;
    this.deltaBoucle = delta;
    this.step(false);
  };
  prototype.getDelta = function (this: TweenManagerInterne): number {
    const delta = this.deltaBoucle ?? 0;
    this.deltaBoucle = 0;
    this.time += delta / 1000;
    return delta;
  };
}

interface FenetreAnimee {
  requestAnimationFrame?: (rappel: (temps: number) => void) => number;
}

/**
 * Remplace le `requestAnimationFrame` du pont quand `acceleration > 1` ; sans effet sinon (production
 * inchangée). À appeler avant la création des jeux Phaser (chargement de `Hall_01`).
 */
export function installerHorlogeSimulation(acceleration: number): void {
  if (acceleration === 1) return;
  const fenetre = (globalThis as unknown as { window?: FenetreAnimee }).window;
  if (!fenetre) throw new Error("installerHorlogeSimulation : le pont phaser-on-nodejs doit être chargé avant");
  caleTweensSurLaBoucle();
  const horloge = new HorlogeVirtuelle(() => performance.now());
  const delai = PAS_SIMULATION / acceleration;
  fenetre.requestAnimationFrame = (rappel) => {
    if (typeof rappel !== "function") return 0;
    const temps = horloge.prochaineImage(rappel);
    setTimeout(() => rappel(temps), delai);
    return 0;
  };
  console.log(`Simulation accélérée ×${acceleration} (ACCELERATION_SIMULATION, tests seulement)`);
}
