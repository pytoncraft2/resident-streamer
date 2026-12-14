import { strict as assert } from "assert";
import { cadrageDansZone, joueurDansLArene, placementInterface, zoomPourCadrer } from "../../src/client/utils/zoomInterface";

describe("client/utils/zoomInterface · arène entière à l'écran", function () {
  const ECRAN = { largeur: 1920, hauteur: 1080 };
  const CENTRE = { x: 960, y: 540 };

  it("le zoom cadre toute l'arène (4026 × 2008) dans l'écran", function () {
    assert.ok(Math.abs(zoomPourCadrer(4026, 2008, ECRAN) - 0.4769) < 1e-4);
    assert.equal(zoomPourCadrer(1920, 1080, ECRAN), 1);
  });

  it("l'arène est cadrée entre la barre du haut et le panneau du bas : sol au-dessus du panneau", function () {
    const ARENE = { gauche: 783, droite: 4809, haut: -3080, bas: -1072 };
    const ZONE = { haut: 70, bas: 950 };
    const { zoom, centre } = cadrageDansZone(ARENE, ECRAN, ZONE);
    assert.ok(Math.abs(zoom - 880 / 2008) < 1e-9, `zoom ${zoom}`);
    assert.equal(centre.x, 2796);
    const ecranY = (y: number): number => ECRAN.hauteur / 2 + (y - centre.y) * zoom;
    assert.ok(Math.abs(ecranY(ARENE.bas) - ZONE.bas) < 1e-6, `sol à l'écran : ${ecranY(ARENE.bas)}`);
    assert.ok(Math.abs(ecranY(ARENE.haut) - ZONE.haut) < 1e-6, `plafond à l'écran : ${ecranY(ARENE.haut)}`);
  });

  it("au zoom 1, l'interface reste à sa place et à sa taille", function () {
    assert.deepEqual(placementInterface({ x: 541, y: 973 }, 1, CENTRE), { x: 541, y: 973, echelle: 1 });
  });

  it("dézoomée, l'interface est écartée du centre et agrandie de l'inverse du zoom", function () {
    assert.deepEqual(placementInterface({ x: 0, y: 0 }, 0.5, CENTRE), { x: -960, y: -540, echelle: 2 });
  });

  it("cadrage de l'arène : bords tenus debout, sortie par le haut et étage", function () {
    assert.equal(joueurDansLArene({ x: 2800, y: -1255 }), true, "sol de l'arène");
    assert.equal(joueurDansLArene({ x: 4900, y: -1255 }), true, "debout au bord droit (corps sur le sol)");
    assert.equal(joueurDansLArene({ x: 690, y: -1255 }), true, "debout au bord gauche");
    assert.equal(joueurDansLArene({ x: 2800, y: -3455 }), true, "au-dessus du plafond, en sautant depuis la plateforme centrale");
    assert.equal(joueurDansLArene({ x: 2800, y: -249 }), false, "antichambre");
    assert.equal(joueurDansLArene({ x: 2800, y: -1172 }), false, "sous le sol de l'arène (y + 100 = sol)");
    assert.equal(joueurDansLArene({ x: 5200, y: -1500 }), false, "à droite, hors de l'arène");
  });
});
