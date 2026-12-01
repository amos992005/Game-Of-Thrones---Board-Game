import { test } from "node:test";
import assert from "node:assert/strict";
import { mapData } from "../src/data/mapData";
import { housesData } from "../src/data/housesData";
import { createGame } from "../src/engine/setup";
import { decodeSave } from "../src/services/supabase";
const graph = new Map(mapData.map((r) => [r.id, r]));
test("complete, reciprocal board with exactly two typed links per port", () => {
  assert.equal(graph.size, 58);
  assert.deepEqual(
    ["land", "sea", "port"].map(
      (t) => mapData.filter((r) => r.type === t).length,
    ),
    [38, 12, 8],
  );
  for (const r of mapData) {
    assert.equal(new Set(r.adjacentTo).size, r.adjacentTo.length);
    for (const n of r.adjacentTo) {
      assert.notEqual(n, r.id);
      assert.ok(graph.get(n)?.adjacentTo.includes(r.id));
    }
    if (r.type === "port") {
      assert.equal(graph.get(r.parentLand)?.type, "land");
      assert.equal(graph.get(r.connectedSea)?.type, "sea");
      assert.deepEqual(
        new Set(r.adjacentTo),
        new Set([r.parentLand, r.connectedSea]),
      );
    }
  }
});
test("bridges and unbridged rivers are distinct", () => {
  const adjacent = (a: string, b: string) =>
    graph.get(a)!.adjacentTo.includes(b);
  assert.ok(adjacent("seagard", "the-twins"));
  assert.ok(adjacent("crackclaw-point", "the-mountains-of-the-moon"));
  assert.ok(!adjacent("riverrun", "the-twins"));
  assert.ok(!adjacent("three-towers", "starfall"));
});
test("six complete printed hands and ordered tracks", () => {
  for (const h of housesData) {
    assert.deepEqual(
      h.cards.map((c) => c.combatStrength).sort(),
      [0, 1, 1, 2, 2, 3, 4],
    );
    for (const c of h.cards)
      assert.equal(Boolean(c.abilityId), Boolean(c.textAbility));
  }
  assert.equal(
    new Set(housesData.flatMap((h) => h.cards.map((c) => c.id))).size,
    42,
  );
  for (const track of ["ironThrone", "fiefdoms", "kingsCourt"] as const)
    assert.deepEqual(
      housesData.map((h) => h.tracks[track]).sort(),
      [1, 2, 3, 4, 5, 6],
    );
});
test("independent serializable openings include neutral forces and printed-screen deployment", () => {
  const a = createGame(),
    b = createGame();
  assert.deepEqual(a, b);
  assert.deepEqual(decodeSave(JSON.parse(JSON.stringify(a))), a);
  assert.equal(a.areas["port-of-lannisport"].units.length, 0);
  assert.equal(a.areas["kings-landing"].neutralForce, 5);
  assert.equal(a.areas["the-eyrie"].neutralForce, 6);
  assert.equal(a.areas.winterfell.garrison, 2);
  assert.equal(a.areas.winterfell.controlToken, null);
  a.houses.stark.hand.pop();
  assert.equal(b.houses.stark.hand.length, 7);
  assert.throws(() => decodeSave(a));
  delete b.areas.winterfell;
  assert.throws(() => decodeSave(b));
});
