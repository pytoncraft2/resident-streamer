/**
 * Boss final. Le raccourci BOSS_FINAL_DIRECT=1 l'active dès le début de la partie (sans lui, il
 * n'apparaît qu'après les 4 boss : voir rooms.test.ts, où il est absent).
 * Phase « Trône » : 6 rangées de PC + siège (« tronehautv2 », boss assis) ; le boss, invisible et
 * invulnérable, lance des PC sur un joueur de l'arène (au-dessus de l'étage) ; chaque coup (corps à
 * corps, kunaï, boule, bombe…) fait tomber une rangée ; trône détruit → le siège disparaît,
 * boss visible et vulnérable.
 * Phase « Envol » : le boss plane, pique sur le joueur (impact qui blesse), reste un moment au sol où
 * il peut être frappé, et contre-attaque quand on le frappe.
 * Phase « Rage » (à mi-vie) : même combat, plus rapide, avec une pluie de PC autour du joueur.
 */
import { strict as assert } from "assert";
import { Client, Room } from "@colyseus/sdk";
import { attendre, demarrerServeur, ServeurDeTest } from "../helpers/serveur";
import { pause } from "../helpers/temps";
import { PLANCHER_ARENE, PLANCHER_ETAGE } from "../../src/server/domain/carte";

interface PresenceVue {
  readonly x?: number;
  readonly y?: number;
  readonly sprite?: string;
  readonly alpha?: number;
  readonly vie?: number;
  readonly anim?: string;
}
interface ProjectileVue {
  readonly sprite?: string;
  readonly _frame?: string;
  readonly anim?: string;
}
interface MapVue<T> {
  get(cle: string): T | undefined;
  keys(): IterableIterator<string>;
  values(): IterableIterator<T>;
}
interface EtatJeu {
  readonly presences?: MapVue<PresenceVue>;
  readonly projectiles?: MapVue<ProjectileVue>;
}

const AU_REPOS = { up: false, right: false, down: false, left: false, space: false, a: false, a_fin: false, z: false, e: false, r: false };

describe("boss final (intégration)", function () {
  this.timeout(90000);
  let serveur: ServeurDeTest;

  before(async function () {
    serveur = await demarrerServeur({ env: { BOSS_FINAL_DIRECT: "1" } });
  });

  after(async function () {
    await serveur?.arreter();
  });

  /** Monte d'un niveau (touche haut) et attend d'être posé à la hauteur `plancher`. */
  async function monterJusqua(room: Room<unknown, EtatJeu>, plancher: number, nom: string): Promise<void> {
    const y = (): number => room.state.presences?.get(room.sessionId)?.y ?? 0;
    room.send("inputs", { ...AU_REPOS, up: true });
    await attendre(() => y() < plancher + 50, 4000, `joueur monté : ${nom}`);
    room.send("inputs", AU_REPOS);
    // Posé = à hauteur du plancher sur deux relevés espacés : la montée traverse cette hauteur avant de retomber.
    const pose = (): boolean => Math.abs(y() - plancher) < 20;
    await attendre(async () => pose() && (await pause(150), pose()), 4000, `joueur posé : ${nom}`);
  }

  /** Rejoint une partie dédiée et monte jusqu'à l'arène, par l'antichambre (x = 2830). */
  async function partieDansLArene(sprite: string, messages: string[] = []): Promise<Room<unknown, EtatJeu>> {
    const room = await new Client(serveur.wsUrl).joinOrCreate<EtatJeu>("game_instance", { salon: `boss-final-${sprite}-${Date.now()}`, sprite });
    room.onMessage("*", (type: string | number) => void messages.push(String(type)));
    await attendre(() => bossFinal(room) !== undefined, 6000, "présence du boss final");
    await monterJusqua(room, PLANCHER_ETAGE, "étage");
    await monterJusqua(room, PLANCHER_ARENE, "arène");
    return room;
  }

  const bossFinal = (room: Room<unknown, EtatJeu>): PresenceVue | undefined =>
    Array.from(room.state.presences?.values() ?? []).find((p) => p.sprite === "super_boss");
  const elementsDuTrone = (room: Room<unknown, EtatJeu>): ProjectileVue[] =>
    Array.from(room.state.projectiles?.values() ?? []).filter((p) => p.sprite === "super_boss" && p._frame !== "pc");

  describe("raccourci et phase « Trône »", function () {
    let room: Room<unknown, EtatJeu>;
    const messages: string[] = [];

    before(async function () {
      room = await partieDansLArene("osmosiscoop", messages);
    });

    after(async function () {
      await room?.leave();
    });

    it("le boss final est actif dès le début et l'arène est révélée", function () {
      assert.ok(messages.includes("RDC_OK") && messages.includes("ETAGE_OK"), `messages reçus : ${messages.join(", ")}`);
    });

    it("le trône est complet (6 rangées + siège avec le boss assis) et le boss est invisible", function () {
      const trone = elementsDuTrone(room);
      assert.equal(trone.length, 7);
      assert.ok(trone.some((t) => t.anim === "tronehautv2"), "siège avec le boss assis");
      assert.equal(bossFinal(room)?.alpha, 0);
    });

    it("lance des PC sur un joueur de l'arène, qui perd de la vie", async function () {
      const vieAvant = room.state.presences?.get(room.sessionId)?.vie ?? 0;
      await attendre(() => (room.state.presences?.get(room.sessionId)?.vie ?? 0) < vieAvant, 6000, "joueur touché par un PC");
    });
  });

  describe("destruction du trône", function () {
    it("les attaques à distance (kunaïs de huzounet) font aussi tomber les rangées", async function () {
      const room = await partieDansLArene("huzounet");
      try {
        const avant = elementsDuTrone(room).length;
        for (let k = 0; k < 2; k++) {
          room.send("inputs", { ...AU_REPOS, z: true });
          await pause(100);
          room.send("inputs", AU_REPOS);
          await pause(700);
        }
        await attendre(() => elementsDuTrone(room).length <= avant - 2, 3000, "deux rangées tombées sous les kunaïs");
      } finally {
        await room.leave();
      }
    });

    it("la bombe d'akhizonah se pose sur le sol de l'arène et fait tomber une rangée", async function () {
      const room = await partieDansLArene("akhizonah");
      try {
        const avant = elementsDuTrone(room).length;
        room.send("inputs", { ...AU_REPOS, z: true });
        await pause(100);
        room.send("inputs", AU_REPOS);
        await attendre(() => elementsDuTrone(room).length < avant, 4000, "rangée tombée sous la bombe");
      } finally {
        await room.leave();
      }
    });

    it("six coups font tomber les rangées ; le boss apparaît en vol, pique, puis peut être frappé au sol et contre-attaque", async function () {
      const room = await partieDansLArene("fakhear");
      const frapper = async (): Promise<void> => {
        room.send("inputs", { ...AU_REPOS, a: true });
        await pause(150);
        room.send("inputs", AU_REPOS);
      };
      try {
        for (let coup = 0; coup < 12 && elementsDuTrone(room).length > 1; coup++) {
          await frapper();
          await pause(600);
        }
        // Plus de trône du tout : le siège disparaît avec la dernière rangée (pas de siège vide).
        await attendre(() => elementsDuTrone(room).length === 0, 2000, "trône entièrement disparu");
        await attendre(() => bossFinal(room)?.alpha === 1 && (bossFinal(room)?.y ?? 0) < -1500, 3000, "boss visible, en vol");

        // Piqué : le boss descend jusqu'au joueur, dont la vie baisse à l'impact.
        const vieJoueur = room.state.presences?.get(room.sessionId)?.vie ?? 0;
        await attendre(() => (bossFinal(room)?.y ?? -Infinity) > -1400, 6000, "piqué jusqu'au sol");
        await attendre(() => (room.state.presences?.get(room.sessionId)?.vie ?? vieJoueur) < vieJoueur, 2000, "joueur blessé par l'impact");

        // Au sol : frappé, il perd de la vie puis contre-attaque.
        const vieBoss = bossFinal(room)?.vie ?? 0;
        await frapper();
        await attendre(() => (bossFinal(room)?.vie ?? vieBoss) < vieBoss, 2000, "boss blessé au sol : il est vulnérable");
        await attendre(() => (bossFinal(room)?.anim ?? "").startsWith("contreattaque"), 2000, "contre-attaque");
      } finally {
        await room.leave();
      }
    });
  });

  describe("phase « Rage »", function () {
    it("à mi-vie, le boss fait pleuvoir des PC autour du joueur", async function () {
      const room = await partieDansLArene("fakhear");
      const horsDeLArene = (): boolean => (room.state.presences?.get(room.sessionId)?.y ?? 0) > PLANCHER_ARENE + 100;
      try {
        // Frapper sans relâche ; un joueur tué réapparaît au rez-de-chaussée : il remonte (un niveau par tour).
        const debut = Date.now();
        while ((bossFinal(room)?.vie ?? 0) > 15) {
          assert.ok(Date.now() - debut < 50000, `boss pas encore à mi-vie : ${bossFinal(room)?.vie}`);
          if (horsDeLArene()) {
            room.send("inputs", { ...AU_REPOS, up: true });
            await pause(100);
            room.send("inputs", AU_REPOS);
            await pause(1500);
          }
          room.send("inputs", { ...AU_REPOS, a: true });
          await pause(100);
          room.send("inputs", AU_REPOS);
          await pause(400);
        }
        while (horsDeLArene()) {
          assert.ok(Date.now() - debut < 60000, "joueur pas remonté dans l'arène");
          room.send("inputs", { ...AU_REPOS, up: true });
          await pause(100);
          room.send("inputs", AU_REPOS);
          await pause(1500);
        }
        const pcs = (): number => Array.from(room.state.projectiles?.values() ?? []).filter((p) => p._frame === "pc").length;
        await attendre(() => pcs() >= 4, 8000, "pluie de PC (4 PC à la fois)");
      } finally {
        await room.leave();
      }
    });
  });
});
