/**
 * Catalogue des personnages jouables, partagé par le client (lobby) et le serveur (validation à la
 * connexion, registre des aptitudes). Module pur, sans dépendance : voir ADR-002.
 *
 * Le nom d'un personnage est aussi la clé de ses ressources : atlas `<nom>_atlas` (asset pack du
 * client), icône `icon_<nom>` (`icons_atlas`), fichier `src/server/game/scenes/Aptitudes/<nom>.ts`.
 */

/** Personnages jouables, dans l'ordre de défilement du lobby. */
export const PERSONNAGES_JOUABLES = ["fakhear", "akhizonah", "huzounet", "osmosiscoop"] as const;

export type PersonnageJouable = (typeof PERSONNAGES_JOUABLES)[number];

export function estPersonnageJouable(nom: unknown): nom is PersonnageJouable {
  return typeof nom === "string" && (PERSONNAGES_JOUABLES as readonly string[]).includes(nom);
}

/**
 * Boss qu'un joueur peut incarner avec le raccourci de développement `INCARNER_BOSS=1`
 * (`/<salon>?p=<boss>`), pour tester leurs aptitudes à la main. Le serveur les refuse par défaut.
 * Incarné, `super_boss` n'a pas de trône : il joue directement sa forme en vol.
 */
export const BOSS_INCARNABLES = ["twitchman", "boss_1", "troll", "manette", "super_boss"] as const;

export type BossIncarnable = (typeof BOSS_INCARNABLES)[number];

/** Personnage demandé à la connexion : jouable, ou boss incarné en développement. */
export type PersonnageIncarnable = PersonnageJouable | BossIncarnable;

export function estBossIncarnable(nom: unknown): nom is BossIncarnable {
  return typeof nom === "string" && (BOSS_INCARNABLES as readonly string[]).includes(nom);
}

export function estPersonnageIncarnable(nom: unknown): nom is PersonnageIncarnable {
  return estPersonnageJouable(nom) || estBossIncarnable(nom);
}
