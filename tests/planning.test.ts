import { test } from "node:test";
import assert from "node:assert/strict";
import { mapData } from "../src/data/mapData";
import { heAreas, theBite } from "../src/i18n/names";
import { createGame } from "../src/engine/setup";
import { decodeSave, exportJSON, importJSON } from "../src/services/supabase";
import {
  legalOrders,
  missingOrders,
  occupied,
  orderIds,
  placeOrder,
  planningDecision,
  validPlan,
} from "../src/engine/planning";

/** The mandatory Hebrew glossary supplied for the printed board. */
const glossary: Record<string, string> = {
  // 38 land areas
  "castle-black": "טירת השחור",
  karhold: "קארהולד",
  winterfell: "ווינטרפל",
  "the-stony-shore": "חוף הסלעים",
  "white-harbor": "נמל לבן",
  "widows-watch": "מצפה האלמנה",
  "flints-finger": "אצבע פלינט",
  "greywater-watch": "גרייווטר ווץ'",
  "moat-cailin": "חפיר קיילין",
  seagard: "סיגארד",
  "the-twins": "התאומים",
  "the-fingers": "האצבעות",
  "the-mountains-of-the-moon": "הרי הירח",
  "the-eyrie": "קן הנשרים",
  pyke: "פייק",
  riverrun: "נהרן",
  lannisport: "לאניספורט",
  "stoney-sept": "סטוני ספט",
  harrenhal: "הארנהול",
  "crackclaw-point": "קראקקלו פוינט",
  dragonstone: "דרגונסטון",
  "searoad-marches": "ספר הדרך לים",
  blackwater: "בלאקווטר",
  "kings-landing": "מעלה מלך",
  kingswood: "יער המלך",
  highgarden: "רמות גנים",
  "the-reach": "הריץ'",
  "dornish-marches": "ספר דורן",
  "the-boneway": "דרך העצמות",
  "storms-end": "קץ סופה",
  oldtown: "אולדטאון",
  "three-towers": "שלושה מגדלים",
  "princes-pass": "מעבר הנסיך",
  yronwood: "איירונווד",
  sunspear: "סאנספיר",
  starfall: "סטארפול",
  "salt-shore": "חוף המלח",
  "the-arbor": "הארבור",
  // 12 sea areas
  "bay-of-ice": "מפרץ הקרח",
  "the-shivering-sea": "הים הרועד",
  "ironmans-bay": "מפרץ אנשי הברזל",
  "sunset-sea": "ים השקיעה",
  "the-golden-sound": "מצר הזהב",
  "the-narrow-sea": "הים הצר",
  "blackwater-bay": "מפרץ הבלאקווטר",
  "shipbreaker-bay": "מפרץ שוברי הספינות",
  "redwyne-straights": "מצרי רדוויין",
  "sea-of-dorne": "ים דורן",
  "east-summer-sea": "ים הקיץ המזרחי",
  "west-summer-sea": "ים הקיץ המערבי",
  // 8 ports
  "port-of-winterfell": "נמל ווינטרפל",
  "port-of-white-harbor": "נמל לבן (נמל)",
  "port-of-pyke": "נמל פייק",
  "port-of-lannisport": "נמל לאניספורט",
  "port-of-dragonstone": "נמל דרגונסטון",
  "port-of-storms-end": "נמל קץ סופה",
  "port-of-oldtown": "נמל אולדטאון",
  "port-of-sunspear": "נמל סאנספיר",
};

test("every board area carries its mandated Hebrew name and no stray ones", () => {
  const ids = mapData.map((r) => r.id).sort();
  assert.deepEqual(ids, Object.keys(glossary).sort());
  for (const r of mapData) {
    assert.equal(r.nameHe, glossary[r.id], r.id);
    assert.equal(heAreas[r.id], glossary[r.id], r.id);
  }
  assert.equal(Object.keys(glossary).length, 58);
  assert.deepEqual(theBite, { en: "The Bite", he: "הנגיסה" });
});

test("Stark begins planning with three occupied areas and no orders", () => {
  const g = createGame();
  assert.deepEqual(occupied(g).sort(), [
    "the-shivering-sea",
    "white-harbor",
    "winterfell",
  ]);
  assert.deepEqual(missingOrders(g).sort(), occupied(g).sort());
  assert.deepEqual(planningDecision(g), {
    kind: "plan",
    areas: missingOrders(g),
  });
  assert.equal(validPlan(g), true);
});

test("orders are limited to owned areas and to the ten printed tokens", () => {
  const g = createGame();
  assert.deepEqual(legalOrders(g, "the-stony-shore"), []);
  assert.equal(orderIds.length, 11);
  assert.ok(legalOrders(g, "winterfell").includes("defense"));

  const first = placeOrder(g, "winterfell", "defense");
  const second = placeOrder(first, "white-harbor", "defense");
  assert.ok(!legalOrders(second, "the-shivering-sea").includes("defense"));
  assert.ok(legalOrders(second, "the-shivering-sea").includes("raid"));
});

test("placing an order is immutable and rejects illegal tokens", () => {
  const g = createGame();
  const next = placeOrder(g, "winterfell", "marchStar");
  assert.notEqual(next, g);
  assert.deepEqual(g.orders, {});
  assert.equal(next.orders.winterfell, "marchStar");
  assert.equal(
    g.areas.winterfell.units.length,
    next.areas.winterfell.units.length,
  );
  assert.throws(() => placeOrder(g, "the-stony-shore", "raid"), /Illegal/);
});

test("a house with no King's Court stars may not use starred tokens", () => {
  const g = createGame();
  const noStars = {
    ...g,
    tracks: {
      ...g.tracks,
      kingsCourt: [
        ...g.tracks.kingsCourt.filter((h) => h !== g.player),
        g.player,
      ],
    },
  };
  for (const area of occupied(noStars)) {
    assert.ok(legalOrders(noStars, area).every((id) => !id.endsWith("Star")));
  }
});

test("orders survive save encoding but illegal plans are rejected", () => {
  const g = placeOrder(createGame(), "winterfell", "consolidate");
  const text = exportJSON(g);
  assert.deepEqual(importJSON(text).orders, { winterfell: "consolidate" });
  assert.deepEqual(decodeSave(JSON.parse(text)).orders, g.orders);
  const broken = JSON.parse(text);
  broken.orders["the-stony-shore"] = "raid";
  assert.throws(() => decodeSave(broken));
});
