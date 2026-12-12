/**
 * Pas de simulation (ADR-006), règles pures : facteur d'accélération des tests et heure virtuelle
 * des boucles de jeu. L'installation dans Phaser HEADLESS est dans `game/horlogeSimulation.ts`.
 */

/** Durée d'une image de simulation, en ms (60 images par seconde, comme le pont). */
export const PAS_SIMULATION = 1000 / 60;

/** Au-delà, une image coûte plus que le délai réel entre deux images : la simulation décrocherait. */
export const ACCELERATION_MAX = 16;

type Env = Readonly<Record<string, string | undefined>>;

/**
 * Facteur d'accélération lu dans `ACCELERATION_SIMULATION` : 1 par défaut. Une valeur invalide ou
 * une accélération en production (`NODE_ENV=production`) empêche le démarrage plutôt que de fausser
 * silencieusement le chronomètre des parties.
 */
export function accelerationSimulation(env: Env = process.env): number {
  const brut = env.ACCELERATION_SIMULATION;
  if (brut === undefined || brut === "") return 1;
  const facteur = Number(brut);
  if (!Number.isInteger(facteur) || facteur < 1 || facteur > ACCELERATION_MAX) {
    throw new Error(`ACCELERATION_SIMULATION invalide : ${brut} (entier de 1 à ${ACCELERATION_MAX})`);
  }
  if (facteur > 1 && env.NODE_ENV === "production") {
    throw new Error("ACCELERATION_SIMULATION est réservée aux tests : interdite avec NODE_ENV=production");
  }
  return facteur;
}

/** Délai réel d'une durée de simulation réglée hors de Phaser (ex. horloge Colyseus). */
export function dureeReelle(msSimulation: number, acceleration: number): number {
  return msSimulation / acceleration;
}

/**
 * Heure virtuelle de chaque boucle de jeu (une par `Phaser.Game`, reconnue à sa fonction de rappel,
 * redemandée à chaque image) : elle part de l'heure réelle et avance d'exactement une image par appel,
 * pour que Phaser voie toujours un delta de `PAS_SIMULATION`, quelle que soit l'accélération.
 */
export class HorlogeVirtuelle {
  private readonly temps = new WeakMap<object, number>();

  constructor(private readonly maintenant: () => number) {}

  /** Heure à transmettre à la prochaine image de la boucle `boucle`. */
  prochaineImage(boucle: object): number {
    const t = (this.temps.get(boucle) ?? this.maintenant()) + PAS_SIMULATION;
    this.temps.set(boucle, t);
    return t;
  }
}
