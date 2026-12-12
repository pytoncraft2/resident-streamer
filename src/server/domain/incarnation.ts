/**
 * Personnage accepté à la connexion (`Hall_01.onAuth`, autorité serveur) : un personnage jouable du
 * catalogue partagé ; un boss (boss final compris) seulement avec le raccourci de développement `INCARNER_BOSS=1`.
 */
import { estBossIncarnable, estPersonnageJouable, PersonnageIncarnable } from "../../shared/personnages";

/** Raccourci de développement : `INCARNER_BOSS=1` permet d'incarner un boss. Inactif par défaut. */
export function incarnerBoss(env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  return env.INCARNER_BOSS === "1";
}

export function personnageAccepte(
  nom: unknown,
  env: Readonly<Record<string, string | undefined>> = process.env,
): nom is PersonnageIncarnable {
  return estPersonnageJouable(nom) || (incarnerBoss(env) && estBossIncarnable(nom));
}
