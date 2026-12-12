import { strict as assert } from "assert";
import { incarnerBoss, personnageAccepte } from "../../src/server/domain/incarnation";
import { BOSS_PRINCIPAUX } from "../../src/server/domain/progression";
import { BOSS_INCARNABLES, PERSONNAGES_JOUABLES } from "../../src/shared/personnages";

describe("domain/incarnation · INCARNER_BOSS (raccourci de développement)", function () {
  it("inactif par défaut, actif seulement avec INCARNER_BOSS=1", function () {
    assert.equal(incarnerBoss({}), false);
    assert.equal(incarnerBoss({ INCARNER_BOSS: "1" }), true);
    assert.equal(incarnerBoss({ INCARNER_BOSS: "true" }), false);
  });

  it("les boss incarnables sont les 4 boss principaux (super_boss exclu)", function () {
    assert.deepEqual([...BOSS_INCARNABLES].sort(), [...BOSS_PRINCIPAUX].sort());
  });

  it("par défaut : seulement les personnages jouables", function () {
    for (const nom of PERSONNAGES_JOUABLES) assert.equal(personnageAccepte(nom, {}), true);
    for (const nom of [...BOSS_INCARNABLES, "super_boss", "inconnu", "", undefined]) assert.equal(personnageAccepte(nom, {}), false);
  });

  it("avec INCARNER_BOSS=1 : jouables et boss principaux, jamais super_boss ni un inconnu", function () {
    const env = { INCARNER_BOSS: "1" };
    for (const nom of [...PERSONNAGES_JOUABLES, ...BOSS_INCARNABLES]) assert.equal(personnageAccepte(nom, env), true, nom);
    for (const nom of ["super_boss", "inconnu", "", null]) assert.equal(personnageAccepte(nom, env), false);
  });
});
