import { test } from "node:test";
import assert from "node:assert/strict";
import { mapData } from "../src/data/mapData";
import { housesData } from "../src/data/housesData";
import { westerosDecks, wildlings } from "../src/data/westerosData";
import geometry from "../src/data/geometry.json";
import { ability, areaName, cardName } from "../src/i18n";
import { createGame } from "../src/engine/setup";
import {
  importJSON,
  exportJSON,
  loadCloud,
  saveCloud,
} from "../src/services/supabase";
import { armyLimits } from "../src/data/westerosData";
test("printed deployments, home and neutral defenses", () => {
  const s = createGame();
  assert.deepEqual(
    [
      "port-of-lannisport",
      "the-golden-sound",
      "port-of-pyke",
      "ironmans-bay",
      "shipbreaker-bay",
    ].map((id) => s.areas[id].units.map((u) => `${u.house}:${u.type}`)),
    [
      [],
      ["lannister:ship"],
      ["greyjoy:ship"],
      ["greyjoy:ship"],
      ["baratheon:ship", "baratheon:ship"],
    ],
  );
  assert.deepEqual(
    mapData.filter((r) => r.houseHome).map((r) => s.areas[r.id].garrison),
    [2, 2, 2, 2, 2, 2],
  );
  assert.equal(s.areas["kings-landing"].neutralForce, 5);
  assert.equal(s.areas["the-eyrie"].neutralForce, 6);
});
test("physical decks, threat icons and bidder-specific lookup hooks", () => {
  const decks = Object.values(westerosDecks);
  assert.deepEqual(
    decks.map((d) => d.reduce((n, c) => n + c.count, 0)),
    [10, 10, 10],
  );
  assert.deepEqual(
    decks.map((d) => d.reduce((n, c) => n + c.count * c.wildlingIcons, 0)),
    [3, 3, 5],
  );
  assert.equal(wildlings.length, 9);
  assert.equal(
    new Set(
      wildlings.flatMap((c) =>
        [c.lowest, c.others, c.highest].map((e) => e.abilityId),
      ),
    ).size,
    27,
  );
  for (const c of decks.flat()) {
    assert.match(c.title.he, /\p{Script=Hebrew}/u);
    assert.ok(c.description.en && c.description.he);
  }
  for (const c of wildlings) {
    for (const e of [c.lowest, c.others, c.highest])
      assert.ok(e.text.en && e.text.he);
  }
  assert.equal(armyLimits.length, 7);
});
test("every territory has geometry and a Hebrew name, and every printed ability is translated", () => {
  const he = /\p{Script=Hebrew}/u;
  for (const r of mapData) {
    assert.ok(geometry[r.id as keyof typeof geometry].d.startsWith("M"));
    assert.match(areaName("he", r), he);
  }
  for (const c of housesData.flatMap((h) => h.cards)) {
    assert.match(cardName("he", c), he);
    assert.equal(!!ability("he", c), !!c.abilityId);
    if (c.abilityId) assert.match(ability("he", c), he);
  }
});
test("deterministic shuffled snapshot includes exactly five independent bots and all cards", () => {
  const make = () =>
    createGame(
      "martell",
      { tyrell: { difficulty: "hard", personality: "random" } },
      365,
    );
  const g = make();
  assert.deepEqual(g, make());
  assert.equal(g.bots.martell, undefined);
  assert.equal(Object.keys(g.bots).length, 5);
  assert.equal(g.bots.tyrell?.difficulty, "hard");
  assert.notEqual(g.bots.tyrell?.personality, "random");
  assert.deepEqual(importJSON(exportJSON(g)), g);
  assert.notDeepEqual(createGame("martell", {}, 123).decks, g.decks);
  g.decks.I[0] = "unknown";
  assert.throws(() => importJSON(JSON.stringify(g)));
  assert.throws(() => importJSON("{}"));
});
test("cloud adapter is scoped to one public relation and one owner, also on reads", async () => {
  const g = createGame();
  const calls: string[] = [];
  const q = {
    schema: (s: string) => {
      calls.push(s);
      return q;
    },
    from: (s: string) => {
      calls.push(s);
      return q;
    },
    upsert: async (row: any) => {
      assert.deepEqual(row, { owner: "alice", state: g });
      return { error: null };
    },
    select: (s: string) => {
      assert.equal(s, "state");
      return q;
    },
    eq: (k: string, v: string) => {
      assert.deepEqual([k, v], ["owner", "alice"]);
      return q;
    },
    maybeSingle: async () => ({ data: { state: g }, error: null }),
  };
  await saveCloud(q as never, "alice", g);
  assert.deepEqual(await loadCloud(q as never, "alice"), g);
  assert.deepEqual(calls, [
    "public",
    "agot_game_saves",
    "public",
    "agot_game_saves",
  ]);
});
