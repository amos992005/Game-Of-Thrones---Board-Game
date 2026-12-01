import test from "node:test";
import assert from "node:assert/strict";
import { createGame } from "../src/engine/setup";
import { musterDestinations, resolvePower } from "../src/engine/actionPhase";
import type { GameState } from "../src/types/game";

function winterfellStarredPower(): GameState {
  const base = createGame("stark");
  return {
    ...base,
    phase: "power",
    orders: { winterfell: "consolidateStar" },
    orderOwners: { winterfell: "stark" },
    turn: { resolvedRaids: [], resolvedMarches: [], resolvedPower: [], combatUsed: [] },
  };
}

test("Stark's Winterfell Consolidate Power star offers adjacent seas and its port for a Ship", () => {
  const game = winterfellStarredPower();
  assert.deepEqual(
    musterDestinations(game, "stark", "winterfell").sort(),
    ["bay-of-ice", "port-of-winterfell", "the-shivering-sea"].sort(),
  );
  for (const destination of ["the-shivering-sea", "bay-of-ice", "port-of-winterfell"]) {
    const beforeCount = game.areas[destination].units.filter((unit) => unit.house === "stark" && unit.type === "ship").length;
    const resolved = resolvePower(game, "winterfell", "muster", "ship", 1, destination);
    assert.equal(
      resolved.areas[destination].units.filter((unit) => unit.house === "stark" && unit.type === "ship").length,
      beforeCount + 1,
      `Expected a newly mustered Stark Ship at ${destination}`,
    );
  }
});

test("ship mustering excludes enemy-occupied seas and rejects destinations outside the source castle", () => {
  const game = winterfellStarredPower();
  game.areas["the-shivering-sea"].units.push({ house: "greyjoy", type: "ship", routed: false });
  assert.ok(!musterDestinations(game, "stark", "winterfell").includes("the-shivering-sea"));
  assert.throws(
    () => resolvePower(game, "winterfell", "muster", "ship", 1, "the-shivering-sea"),
    /legal adjacent sea or connected port/,
  );
});
