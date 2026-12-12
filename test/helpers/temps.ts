/**
 * Temps des tests d'intégration (ADR-006) : le serveur de test simule `ACCELERATION` fois plus vite
 * que l'horloge murale. Les durées des tests s'écrivent en temps de jeu et `pause` les convertit.
 * `ACCELERATION_SIMULATION=1 npm test` rejoue la suite en temps réel (diagnostic d'un test instable).
 */
import { accelerationSimulation } from "../../src/server/domain/simulation";

/** Accélération par défaut des tests : ×8 (mesures dans docs/adr/006-pas-de-simulation.md). */
const PAR_DEFAUT = "8";

export const ACCELERATION = accelerationSimulation({
  ACCELERATION_SIMULATION: process.env.ACCELERATION_SIMULATION || PAR_DEFAUT,
});

/** Attend `msJeu` ms de temps de jeu. */
export const pause = (msJeu: number): Promise<void> => new Promise((r) => setTimeout(r, msJeu / ACCELERATION));
