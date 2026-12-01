import { test } from "node:test";
import assert from "node:assert/strict";
import { createGame } from "../src/engine/setup";
import { autoResolveCombat } from "../src/engine/combat";
import { legalOrders, occupied, placeOrder } from "../src/engine/planning";
import {
  revealOrders,
  skipRaven,
  pendingOrders,
  ravenWildling,
} from "../src/engine/gameLoop";
import { march, resolvePower, resolveRaid } from "../src/engine/actionPhase";
import {
  advanceWesterosRound,
  resolveClash,
  resolveWesteros,
  resolveWildlingAttack,
} from "../src/engine/westerosPhase";
import type { GameState, HouseId } from "../src/types/game";

function planned() {
  let g = createGame("stark", {}, 77);
  g = { ...g, tracks: { ...g.tracks, kingsCourt: ["stark", ...g.tracks.kingsCourt.filter((house) => house !== "stark")] } };
  for (const area of occupied(g))
    g = placeOrder(g, area, legalOrders(g, area)[0]);
  return g;
}

test("lock orders assigns five bots, reveals all orders, and opens the Raven step", () => {
  const g = revealOrders(planned());
  assert.equal(g.phase, "raven");
  assert.equal(Object.keys(g.bots).length, 5);
  assert.equal(Object.keys(g.orderOwners).length, Object.keys(g.orders).length);
  assert.equal(g.raven?.holder, g.tracks.kingsCourt[0]);
  assert.ok(pendingOrders(g, "march").length > 0);
  assert.equal(skipRaven(g).phase, "raids");
});

test("Raven may inspect and move the Wildling top card to the bottom", () => {
  const g = revealOrders(planned());
  const top = g.decks.wildling[0];
  const result = ravenWildling(g, true);
  assert.equal(result.peeked, top);
  assert.equal(result.state.decks.wildling.at(-1), top);
  assert.equal(result.state.phase, "raids");
});

test("marching moves units and captures a weak neutral territory", () => {
  const g0 = createGame();
  const g: GameState = {
    ...g0,
    phase: "marches",
    orders: { winterfell: "marchStar" },
    orderOwners: { winterfell: "stark" },
    turn: {
      resolvedRaids: [],
      resolvedMarches: [],
      resolvedPower: [],
      combatUsed: [],
    },
    areas: {
      ...g0.areas,
      "the-stony-shore": { ...g0.areas["the-stony-shore"], neutralForce: 2 },
    },
  };
  const next = autoResolveCombat(
    march(g, "winterfell", "the-stony-shore", undefined, false),
  );
  assert.equal(
    next.areas.winterfell.units.filter((u) => u.house === "stark").length,
    0,
  );
  assert.equal(next.areas["the-stony-shore"].controlToken, "stark");
  assert.equal(next.areas["the-stony-shore"].neutralForce, 0);
  assert.equal(
    next.areas["the-stony-shore"].units.filter((u) => u.house === "stark")
      .length,
    2,
  );
});

test("Raid on enemy Consolidate Power steals one Power from each house", () => {
  const g0 = createGame();
  const g: GameState = {
    ...g0,
    phase: "raids",
    orders: { "ironmans-bay": "raid", "the-golden-sound": "consolidate" },
    orderOwners: { "ironmans-bay": "greyjoy", "the-golden-sound": "lannister" },
    turn: {
      resolvedRaids: [],
      resolvedMarches: [],
      resolvedPower: [],
      combatUsed: [],
    },
  };
  const next = resolveRaid(g, "ironmans-bay", "the-golden-sound");
  assert.equal(next.houses.greyjoy.power, g.houses.greyjoy.power + 1);
  assert.equal(next.houses.lannister.power, g.houses.lannister.power - 1);
  assert.equal(next.orders["the-golden-sound"], undefined);
});

test("land Consolidate Power applies one plus crowns and advances to the Westeros draw", () => {
  const g0 = createGame();
  const g: GameState = {
    ...g0,
    phase: "power",
    orders: { winterfell: "consolidate" },
    orderOwners: { winterfell: "stark" },
    turn: {
      resolvedRaids: [],
      resolvedMarches: [],
      resolvedPower: [],
      combatUsed: [],
    },
  };
  const next = resolvePower(g, "winterfell");
  assert.equal(next.houses.stark.power, g.houses.stark.power + 2);
  assert.equal(next.phase, "westeros");
  assert.equal(next.round, 2);
  assert.equal(next.revealed?.length, 3);
});

test("Clash bids independently rank tracks, break ties by Iron Throne, and spend Power", () => {
  const base = createGame();
  const g = {
    ...base,
    houses: {
      ...base.houses,
      stark: { ...base.houses.stark, power: 20 },
      lannister: { ...base.houses.lannister, power: 20 },
    },
  };
  const next = resolveClash(g, {
    ironThrone: { stark: 2, lannister: 1 },
    fiefdoms: { lannister: 3, stark: 1 },
    kingsCourt: { stark: 2, lannister: 2 },
  });
  assert.equal(next.tracks.ironThrone[0], "stark");
  assert.equal(next.tracks.fiefdoms[0], "lannister");
  assert.ok(
    next.tracks.kingsCourt.indexOf("lannister") <
      next.tracks.kingsCourt.indexOf("stark"),
  );
  assert.equal(next.houses.stark.power, g.houses.stark.power - 5);
  assert.equal(next.houses.lannister.power, g.houses.lannister.power - 6);
});

test("Westeros reveal enforces choices, applies order bans, and returns to planning", () => {
  const round = advanceWesterosRound(createGame());
  const g = { ...round, tracks: { ...round.tracks, fiefdoms: ["stark", ...round.tracks.fiefdoms.filter((house) => house !== "stark")] } };
  assert.equal(g.phase, "westeros");
  const putToSword: GameState = {
    ...g,
    revealed: [{ deck: "III", card: "put-to-the-sword" }],
  };
  assert.equal(resolveWesteros(putToSword).phase, "westeros");
  const resolved = resolveWesteros(putToSword, {
    choices: { "put-to-the-sword": "no-defense" },
    bids: {},
  });
  assert.equal(resolved.phase, "planning");
  assert.ok(resolved.restrictions?.includes("defense"));
  assert.ok(resolved.restrictions?.includes("defenseStar"));
  assert.ok(
    !legalOrders({ ...resolved, player: "stark" }, "winterfell").includes(
      "defense",
    ),
  );
});

test("all nine Wildling cards are drawn, discarded, and the attack bids are paid", () => {
  const ids = [
    "silence-at-the-wall",
    "preemptive-raid",
    "rattleshirts-raiders",
    "massing-on-the-milkwater",
    "a-king-beyond-the-wall",
    "mammoth-riders",
    "crow-killers",
    "the-horde-descends",
    "skinchanger-scout",
  ];
  for (const id of ids) {
    const base = createGame();
    const g: GameState = {
      ...base,
      wildlingThreat: 2,
      decks: {
        ...base.decks,
        wildling: [id, ...base.decks.wildling.filter((x) => x !== id)],
      },
    };
    const bids: Partial<Record<HouseId, number>> = {
      stark: 1,
      lannister: 1,
      baratheon: 0,
      greyjoy: 0,
      tyrell: 0,
      martell: 0,
    };
    const next = resolveWildlingAttack(g, bids);
    assert.equal(next.wildlingCard, id);
    assert.ok(next.discards?.wildling.includes(id));
    assert.equal(
      next.houses.stark.power,
      g.houses.stark.power - 1,
      `${id}: bid is spent`,
    );
    assert.equal(
      next.houses.lannister.power,
      g.houses.lannister.power - (id === "skinchanger-scout" ? 0 : 1),
      `${id}: bid is paid or refunded by the card`,
    );
  }
});

test("Wildling victories apply highest-bid reward and return the Skinchanger bid", () => {
  const base = createGame();
  const g: GameState = {
    ...base,
    wildlingThreat: 2,
    decks: {
      ...base.decks,
      wildling: [
        "skinchanger-scout",
        ...base.decks.wildling.filter((x) => x !== "skinchanger-scout"),
      ],
    },
  };
  const next = resolveWildlingAttack(g, { stark: 2 });
  assert.equal(next.wildlingThreat, 0);
  assert.equal(next.houses.stark.power, g.houses.stark.power);
});
