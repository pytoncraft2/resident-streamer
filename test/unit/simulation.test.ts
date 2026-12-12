import { strict as assert } from "assert";
import { accelerationSimulation, dureeReelle, HorlogeVirtuelle, PAS_SIMULATION } from "../../src/server/domain/simulation";

describe("domain/simulation (ADR-006)", function () {
  it("accélération : 1 par défaut, entier de 1 à 16 sinon refus", function () {
    assert.equal(accelerationSimulation({}), 1);
    assert.equal(accelerationSimulation({ ACCELERATION_SIMULATION: "" }), 1);
    assert.equal(accelerationSimulation({ ACCELERATION_SIMULATION: "8" }), 8);
    for (const brut of ["0", "17", "2.5", "x", "-4"]) {
      assert.throws(() => accelerationSimulation({ ACCELERATION_SIMULATION: brut }), /invalide/, brut);
    }
  });

  it("accélération interdite en production, ×1 toléré", function () {
    assert.throws(() => accelerationSimulation({ ACCELERATION_SIMULATION: "4", NODE_ENV: "production" }), /production/);
    assert.equal(accelerationSimulation({ ACCELERATION_SIMULATION: "1", NODE_ENV: "production" }), 1);
  });

  it("dureeReelle : une durée de simulation divisée par l'accélération", function () {
    assert.equal(dureeReelle(7000, 1), 7000);
    assert.equal(dureeReelle(7000, 8), 875);
  });

  it("chaque boucle avance d'une image exactement par appel, depuis l'heure réelle de sa première image", function () {
    let reel = 1000;
    const horloge = new HorlogeVirtuelle(() => reel);
    const boucleA = (): void => undefined;
    const boucleB = (): void => undefined;
    assert.equal(horloge.prochaineImage(boucleA), 1000 + PAS_SIMULATION);
    reel = 1001; // l'heure réelle n'influence plus une boucle déjà commencée
    assert.equal(horloge.prochaineImage(boucleA), 1000 + 2 * PAS_SIMULATION);
    assert.equal(horloge.prochaineImage(boucleB), 1001 + PAS_SIMULATION, "boucles indépendantes (une par room)");
    assert.equal(horloge.prochaineImage(boucleA), 1000 + 3 * PAS_SIMULATION);
  });
});
