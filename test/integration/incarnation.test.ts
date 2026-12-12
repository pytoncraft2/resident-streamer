/**
 * Raccourci de développement `INCARNER_BOSS=1` (domain/incarnation.ts) : un joueur incarne un boss
 * principal (`/<salon>?p=twitchman`) pour tester ses aptitudes à la main. Refusé sans la variable
 * (test/integration/rooms.test.ts).
 */
import { strict as assert } from "assert";
import { Client, Room } from "@colyseus/sdk";
import { attendre, demarrerServeur, ServeurDeTest } from "../helpers/serveur";
import { ClavierEnvoye, OptionsJeu } from "../../src/shared/messages";
import { EtatPresence } from "../../src/shared/etats";
import { BOSS_INCARNABLES } from "../../src/shared/personnages";

interface EtatJeu {
  readonly presences?: { get(cle: string): EtatPresence | undefined; values(): IterableIterator<EtatPresence> };
}

const AU_REPOS: ClavierEnvoye = {
  a: false, z: false, e: false, r: false, space: false, right: false, left: false, up: false, down: false, tab: false,
  a_fin: false, z_fin: false, space_fin: false, right_fin: false, left_fin: false, right_debut: false, left_debut: false, tab_fin: false,
};
const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

describe("incarnation d'un boss (INCARNER_BOSS=1, intégration)", function () {
  this.timeout(60000);
  let serveur: ServeurDeTest;

  before(async function () {
    serveur = await demarrerServeur({ env: { INCARNER_BOSS: "1" } });
  });

  after(async function () {
    await serveur?.arreter();
  });

  async function rejoindre(sprite: OptionsJeu["sprite"]): Promise<{ room: Room<unknown, EtatJeu>; historique: EtatPresence[] }> {
    const options: OptionsJeu = { salon: `incarnation-${sprite}-${Date.now()}`, sprite };
    const room = await new Client(serveur.wsUrl).joinOrCreate<EtatJeu>("game_instance", options);
    room.onMessage("*", () => undefined);
    const historique: EtatPresence[] = [];
    room.onStateChange(() => {
      const p = room.state.presences?.get(room.sessionId);
      if (p) historique.push({ ...p, commandes: p.commandes ? { ...p.commandes } : undefined });
    });
    return { room, historique };
  }

  it("accepte chaque boss principal et publie ses commandes au joueur", async function () {
    for (const sprite of BOSS_INCARNABLES) {
      const { room, historique } = await rejoindre(sprite);
      try {
        await attendre(() => historique.some((p) => p.sprite === sprite), 4000, `présence de ${sprite}`);
        await attendre(() => historique.some((p) => p.commandes !== undefined && Object.keys(p.commandes).length > 0), 4000, `commandes de ${sprite}`);
      } finally {
        await room.leave();
      }
    }
  });

  it("twitchman incarné : ses aptitudes (punch sur A) et son envol (Espace) répondent au joueur", async function () {
    const { room, historique } = await rejoindre("twitchman");
    try {
      await attendre(() => historique.some((p) => p.commandes?.A === "punch"), 4000, "commandes de twitchman");
      // onJoin démarre avec Espace enfoncée : twitchman s'envole jusqu'au premier clavier reçu. Le poser d'abord.
      room.send("inputs", AU_REPOS);
      await pause(2000);
      const moi = (): EtatPresence | undefined => room.state.presences?.get(room.sessionId);
      const yAuSol = moi()?.y ?? 0;
      room.send("inputs", { ...AU_REPOS, space: true });
      await attendre(() => (moi()?.y ?? yAuSol) < yAuSol - 20, 2000, "envol");
      room.send("inputs", AU_REPOS);
      await pause(200);
      room.send("inputs", { ...AU_REPOS, a: true });
      await attendre(() => historique.some((p) => p.anim?.startsWith("twitchmanpunch") === true), 2000, "punch");
      room.send("inputs", AU_REPOS);
      // Le boss de la partie (IA) reste présent à côté du joueur qui l'incarne.
      const twitchmen = Array.from(room.state.presences?.values() ?? []).filter((p) => p.sprite === "twitchman");
      assert.ok(twitchmen.length >= 2, "le boss piloté par l'IA a disparu");
      assert.doesNotMatch(serveur.journal(), /TypeError|Error/, "erreur dans le journal du serveur");
    } finally {
      await room.leave();
    }
  });
});
