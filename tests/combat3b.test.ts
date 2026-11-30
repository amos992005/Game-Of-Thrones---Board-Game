import test from "node:test";
import assert from "node:assert/strict";
import { createGame } from "../src/engine/setup";
import {
  answerCombatChoice,
  autoResolveCombat,
  beginCombat,
  chooseCasualtiesForCombat,
  chooseHouseCard,
  chooseRetreat,
  chooseRetreatCasualtiesForCombat,
  chooseSupport,
  combatTotals,
  retreatOptions,
  useValyrianBlade,
} from "../src/engine/combat";
import {
  checkVictory,
  finishRoundTen,
  standings,
  winnerAtRoundEnd,
} from "../src/engine/victory";
import { advanceWesterosRound } from "../src/engine/westerosPhase";
import { housesData } from "../src/data/housesData";
import { mapData } from "../src/data/mapData";
import type { GameState, HouseId, Unit } from "../src/types/game";

type Setup = {
  attacker?: HouseId;
  defender?: HouseId;
  player?: HouseId;
  from?: string;
  area?: string;
  attackUnits?: number;
  defendUnits?: number;
  support?: {
    area: string;
    house: HouseId;
    unit: Unit;
    order?: "support" | "supportStar";
  };
};
function duel(config: Setup = {}): GameState {
  const attacker = config.attacker ?? "lannister",
    defender = config.defender ?? "stark";
  const from =
    config.from ??
    (attacker === "tyrell"
      ? "highgarden"
      : attacker === "martell"
        ? "salt-shore"
        : attacker === "greyjoy"
          ? "seagard"
          : attacker === "stark"
            ? "winterfell"
            : "lannisport");
  const area = config.area ?? "riverrun",
    base = createGame(config.player ?? attacker);
  const areas = Object.fromEntries(
    Object.entries(base.areas).map(([id, state]) => [
      id,
      { ...state, units: [], controlToken: null, garrison: 0, neutralForce: 0 },
    ]),
  ) as GameState["areas"];
  areas[from].units = Array.from({ length: config.attackUnits ?? 3 }, () => ({
    house: attacker,
    type: "footman" as const,
    routed: false,
  }));
  areas[area].units = Array.from({ length: config.defendUnits ?? 3 }, () => ({
    house: defender,
    type: "footman" as const,
    routed: false,
  }));
  const orders: GameState["orders"] = { [from]: "march" },
    orderOwners: NonNullable<GameState["orderOwners"]> = { [from]: attacker };
  if (config.support) {
    areas[config.support.area].units = [
      { house: config.support.house, type: config.support.unit, routed: false },
    ];
    orders[config.support.area] = config.support.order ?? "support";
    orderOwners[config.support.area] = config.support.house;
  }
  const g: GameState = {
    ...base,
    phase: "marches",
    areas,
    orders,
    orderOwners,
    turn: {
      resolvedRaids: [],
      resolvedMarches: [],
      resolvedPower: [],
      combatUsed: [],
    },
    tracks: {
      ...base.tracks,
      fiefdoms: [
        "greyjoy",
        ...base.tracks.fiefdoms.filter((h) => h !== "greyjoy"),
      ],
    },
  };
  return beginCombat(g, from, area, attacker, areas[from].units);
}
function selectCards(g: GameState, attackerCard: string, defenderCard: string) {
  const b = g.combat!;
  const selected = {
    [b.attacker]: attackerCard,
    [b.defender!]: defenderCard,
  };
  const human = [b.attacker, b.defender!].find((house) => house === g.player);
  const cards = { ...b.cards };
  for (const house of [b.attacker, b.defender!])
    if (house !== human) cards[house] = selected[house];
  const prepared = {
    ...g,
    combat: { ...b, cards, pendingCard: human ?? null },
  };
  if (!human) return autoResolveCombat(prepared);
  return chooseHouseCard(prepared, human, selected[human]);
}
function winBattle(g: GameState, attackerCard: string, defenderCard: string) {
  let next = selectCards(g, attackerCard, defenderCard);
  if (next.combat?.step === "blade") {
    const holder = next.tracks.fiefdoms[0];
    if ([next.combat.attacker, next.combat.defender].includes(holder))
      next = useValyrianBlade(next, holder, false);
  }
  return autoResolveCombat(next);
}

test("six-step battle resolves support, cards, Blade, casualties, and routed retreat", () => {
  let g = duel({
    player: "stark",
    support: { area: "ironmans-bay", house: "lannister", unit: "ship" },
  });
  assert.equal(g.combat?.step, "cards");
  g.orders.lannisport = "marchStar";
  g.tracks.fiefdoms = [
    "stark",
    ...g.tracks.fiefdoms.filter((h) => h !== "stark"),
  ];
  g.combat = {
    ...g.combat!,
    cards: { ...g.combat!.cards, lannister: "ser-gregor-clegane" },
  };
  g = chooseHouseCard(g, "stark", "ser-rodrick-cassel");
  assert.equal(combatTotals(g)?.attacker, 8); // Three Footmen, March +1, support Ship, Gregor +3.
  assert.equal(g.combat?.step, "blade");
  g = useValyrianBlade(g, "stark", true);
  assert.equal(g.combat?.step, "casualties");
  assert.equal(g.combat?.winner, "lannister");
  assert.equal(g.combat?.casualties.stark, 1);
  g = chooseCasualtiesForCombat(g, "stark", ["footman:stark"]);
  assert.equal(g.combat?.step, "retreat");
  const target = retreatOptions(g)[0];
  assert.ok(target);
  g = chooseRetreat(g, "stark", target);
  assert.equal(g.combat, undefined);
  assert.equal(
    g.areas[target].units.filter((u) => u.house === "stark" && u.routed).length,
    2,
  );
  assert.equal(
    g.areas.lannisport.units.filter((u) => u.house === "lannister").length,
    0,
  );
  assert.equal(
    g.areas.riverrun.units.filter((u) => u.house === "lannister").length,
    3,
  );
});

test("an exactly equal neutral force attack succeeds without House cards", () => {
  const base = createGame("stark");
  const areas = {
    ...base.areas,
    winterfell: {
      ...base.areas.winterfell,
      units: [
        { house: "stark" as const, type: "footman" as const, routed: false },
      ],
    },
    "the-stony-shore": {
      ...base.areas["the-stony-shore"],
      units: [],
      neutralForce: 2,
      garrison: 0,
    },
  };
  const g: GameState = {
    ...base,
    phase: "marches",
    areas,
    orders: { winterfell: "marchStar" },
    orderOwners: { winterfell: "stark" },
    turn: {
      resolvedRaids: [],
      resolvedMarches: [],
      resolvedPower: [],
      combatUsed: [],
    },
  };
  const result = beginCombat(
    g,
    "winterfell",
    "the-stony-shore",
    "stark",
    areas.winterfell.units,
  );
  assert.equal(result.combat, undefined);
  assert.equal(result.areas["the-stony-shore"].neutralForce, 0);
  assert.equal(
    result.areas["the-stony-shore"].units.filter((u) => u.house === "stark")
      .length,
    1,
  );
});

test("support is declared by an uninvolved House, and opposing support raises the neutral threshold", () => {
  const base = createGame("lannister");
  const areas = {
    ...base.areas,
    winterfell: {
      ...base.areas.winterfell,
      units: [
        { house: "stark" as const, type: "footman" as const, routed: false },
      ],
    },
    "the-stony-shore": {
      ...base.areas["the-stony-shore"],
      units: [],
      neutralForce: 2,
      garrison: 0,
    },
    "bay-of-ice": {
      ...base.areas["bay-of-ice"],
      units: [
        { house: "lannister" as const, type: "ship" as const, routed: false },
      ],
    },
  };
  const g: GameState = {
    ...base,
    phase: "marches",
    areas,
    orders: { winterfell: "marchStar", "bay-of-ice": "support" },
    orderOwners: { winterfell: "stark", "bay-of-ice": "lannister" },
    turn: {
      resolvedRaids: [],
      resolvedMarches: [],
      resolvedPower: [],
      combatUsed: [],
    },
  };
  let combat = beginCombat(
    g,
    "winterfell",
    "the-stony-shore",
    "stark",
    areas.winterfell.units,
  );
  assert.equal(combat.combat?.step, "support");
  combat = chooseSupport(combat, "lannister", "defender");
  assert.equal(combat.areas["the-stony-shore"].neutralForce, 2);
  assert.equal(
    combat.areas.winterfell.units.filter((u) => u.house === "stark").length,
    1,
  );
});

test("Tyrion cancels the opposing reveal and forces a different card", () => {
  let g = selectCards(
    duel({ player: "stark" }),
    "tyrion-lannister",
    "eddard-stark",
  );
  assert.equal(g.combat?.pendingCard, "stark");
  assert.equal(g.combat?.choices.cancelCard, "eddard-stark");
  assert.throws(() => answerCombatChoice(g, "stark", "eddard-stark"));
  g = chooseHouseCard(g, "stark", "greatjon-umber");
  assert.equal(
    g.combat?.cards.stark ?? g.houses.stark.discard.at(-1),
    "greatjon-umber",
  );
});

test("Doran moves the opponent to a chosen Influence track bottom", () => {
  let g = selectCards(
    duel({ attacker: "martell", player: "martell" }),
    "doran-martell",
    "eddard-stark",
  );
  assert.equal(g.combat?.choices.activeAbility, "doran-martell:martell");
  g = answerCombatChoice(g, "martell", "fiefdoms");
  assert.equal(g.tracks.fiefdoms.at(-1), "stark");
});

test("Queen of Thorns removes an adjacent participating Support order", () => {
  let g = duel({
    attacker: "tyrell",
    defender: "lannister",
    player: "tyrell",
    support: { area: "ironmans-bay", house: "lannister", unit: "ship" },
  });
  g = selectCards(g, "queen-of-thorns", "the-hound");
  assert.equal(g.combat?.choices.activeAbility, "queen-of-thorns:tyrell");
  g = answerCombatChoice(g, "tyrell", "ironmans-bay");
  assert.equal(g.orders["ironmans-bay"], undefined);
  assert.equal(g.combat?.supports["ironmans-bay"], undefined);
});

test("Blackfish prevents all Sword casualties", () => {
  const g = winBattle(
    duel({ player: "stark", attackUnits: 5, defendUnits: 2 }),
    "ser-gregor-clegane",
    "the-blackfish",
  );
  assert.equal(g.combat?.winner, "lannister");
  assert.equal(g.combat?.casualties.stark, 0);
});

test("defenders may retreat by ship transport through friendly seas", () => {
  let g = duel({
    player: "stark",
    attackUnits: 5,
    defendUnits: 2,
  });
  g.areas["ironmans-bay"].units = [
    { house: "stark", type: "ship", routed: false },
  ];
  g = winBattle(g, "tywin-lannister", "catelyn-stark");
  if (g.combat?.step === "casualties")
    g = chooseCasualtiesForCombat(g, "stark", []);
  assert.equal(g.combat?.step, "retreat");
  assert.equal(retreatOptions(g).includes("greywater-watch"), true);
});

test("Arianne blocks attacker entry but still routes the retreating defender", () => {
  let g = selectCards(
    duel({
      attacker: "lannister",
      defender: "martell",
      player: "martell",
      attackUnits: 5,
      defendUnits: 6,
    }),
    "ser-gregor-clegane",
    "arianne-martell",
  );
  g = autoResolveCombat(g);
  if (g.combat?.step === "casualties")
    g = chooseCasualtiesForCombat(g, "martell", [
      "footman:martell",
      "footman:martell",
      "footman:martell",
    ]);
  assert.equal(g.combat?.step, "retreat");
  const to = retreatOptions(g)[0];
  g = chooseRetreat(g, "martell", to);
  assert.equal(
    g.areas.riverrun.units.some((u) => u.house === "lannister"),
    false,
  );
  assert.equal(
    g.areas[to].units.filter((u) => u.house === "martell" && u.routed).length,
    3,
  );
});

test("Roose returns the full discard pile; playing the seventh card refreshes the other six", () => {
  let g = duel({ player: "lannister", attackUnits: 7, defendUnits: 1 });
  g.houses.stark.discard = [
    "eddard-stark",
    "robb-stark",
    "greatjon-umber",
    "ser-rodrick-cassel",
    "the-blackfish",
    "catelyn-stark",
  ];
  g.houses.stark.hand = ["roose-bolton"];
  g = winBattle(g, "ser-gregor-clegane", "roose-bolton");
  assert.equal(g.combat, undefined);
  assert.equal(g.houses.stark.hand.length, 7);
  assert.deepEqual(g.houses.stark.discard, []);
  let seventh = duel({ player: "lannister", attackUnits: 1, defendUnits: 9 });
  seventh.houses.stark.hand = ["the-blackfish"];
  seventh.houses.stark.discard = housesData
    .find((h) => h.id === "stark")!
    .cards.map((c) => c.id)
    .filter((id) => id !== "the-blackfish");
  seventh = winBattle(seventh, "tywin-lannister", "the-blackfish");
  if (seventh.combat?.step === "casualties")
    seventh = chooseCasualtiesForCombat(seventh, "lannister", []);
  assert.equal(seventh.combat, undefined);
  assert.equal(seventh.houses.stark.hand.length, 6);
  assert.deepEqual(seventh.houses.stark.discard, ["the-blackfish"]);
});

test("Robb chooses the retreat; Loras carries the March order into the conquered area", () => {
  let g = winBattle(
    duel({
      attacker: "stark",
      defender: "lannister",
      player: "stark",
      attackUnits: 6,
      defendUnits: 3,
    }),
    "robb-stark",
    "the-hound",
  );
  assert.equal(g.combat?.step, "retreat");
  assert.equal(g.combat?.retreatChooser, "stark");
  assert.equal(retreatOptions(g).includes(g.combat!.from), false);
  const retreat = retreatOptions(g)[0];
  g = chooseRetreat(g, "stark", retreat);
  assert.equal(
    g.areas[retreat].units.some((u) => u.house === "lannister" && u.routed),
    true,
  );
  let loras = winBattle(
    duel({
      attacker: "tyrell",
      defender: "lannister",
      player: "tyrell",
      attackUnits: 7,
      defendUnits: 1,
    }),
    "ser-loras-tyrell",
    "cersei-lannister",
  );
  assert.equal(loras.orders.highgarden, undefined);
  assert.equal(loras.orders.riverrun, "march");
  assert.equal(loras.orderOwners?.riverrun, "tyrell");
});

test("Robb can choose the loser's non-origin retreat when defending", () => {
  let g = winBattle(
    duel({
      attacker: "lannister",
      defender: "stark",
      player: "stark",
      from: "lannisport",
      area: "riverrun",
      attackUnits: 2,
      defendUnits: 8,
    }),
    "the-hound",
    "robb-stark",
  );
  assert.equal(g.combat?.step, "retreat");
  assert.equal(g.combat?.retreatingHouse, "lannister");
  assert.equal(g.combat?.retreatChooser, "stark");
  const legal = retreatOptions(g, g.combat!, "lannister");
  assert.equal(legal.includes("lannisport"), true);
  assert.equal(legal.includes("harrenhal"), true);
  g = chooseRetreat(g, "stark", "harrenhal");
  assert.equal(g.combat, undefined);
  assert.equal(
    g.areas.harrenhal.units.filter((u) => u.house === "lannister" && u.routed)
      .length,
    2,
  );
});

test("Mace destroys one unrouted enemy Footman before combat strength resolves", () => {
  let g = selectCards(
    duel({
      attacker: "tyrell",
      defender: "lannister",
      player: "lannister",
      from: "highgarden",
      area: "riverrun",
      attackUnits: 3,
      defendUnits: 3,
    }),
    "mace-tyrell",
    "ser-gregor-clegane",
  );
  g = autoResolveCombat(g);
  assert.equal(g.combat?.step, "casualties");
  assert.equal(
    g.areas.riverrun.units.filter((unit) => unit.house === "lannister").length,
    2,
  );
});

test("Renly exposes an optional upgrade choice and upgrades the selected Footman", () => {
  let g = winBattle(
    duel({
      attacker: "baratheon",
      defender: "lannister",
      player: "baratheon",
      from: "dragonstone",
      area: "riverrun",
      attackUnits: 4,
      defendUnits: 1,
    }),
    "renly-baratheon",
    "cersei-lannister",
  );
  assert.equal(g.combat?.step, "aftermath");
  assert.equal(g.combat?.choices.postEffect, "renly");
  g = answerCombatChoice(g, "baratheon", "riverrun");
  assert.equal(g.combat, undefined);
  assert.equal(
    g.areas.riverrun.units.some(
      (unit) => unit.house === "baratheon" && unit.type === "knight",
    ),
    true,
  );
});

test("Balon zeros opposing printed card strength, not opposing unit strength", () => {
  const g = selectCards(
    duel({ attacker: "greyjoy", defender: "stark", player: "greyjoy" }),
    "balon-greyjoy",
    "eddard-stark",
  );
  assert.equal(combatTotals(g)?.defender, 3);
});

test("Cersei and Patchface expose post-combat choices", () => {
  let cersei = duel({ player: "lannister", attackUnits: 10, defendUnits: 1 });
  cersei.orders["the-twins"] = "raid";
  cersei.orderOwners!["the-twins"] = "stark";
  cersei.orders.seagard = "support";
  cersei.orderOwners!.seagard = "stark";
  cersei.areas.seagard.units = [
    { house: "stark", type: "footman", routed: false },
  ];
  cersei = winBattle(cersei, "cersei-lannister", "ser-rodrick-cassel");
  assert.equal(cersei.combat?.step, "aftermath");
  assert.equal(cersei.combat?.choices.postEffect, "cersei");
  cersei = answerCombatChoice(cersei, "lannister", "the-twins");
  assert.equal(cersei.orders["the-twins"], undefined);
  assert.equal(cersei.orders.seagard, "support");

  let patchface = duel({
    attacker: "lannister",
    defender: "baratheon",
    player: "baratheon",
    attackUnits: 1,
    defendUnits: 8,
  });
  patchface = winBattle(patchface, "tywin-lannister", "patchface");
  assert.equal(patchface.combat?.step, "aftermath");
  assert.equal(patchface.combat?.choices.postEffect, "patchface");
  patchface = answerCombatChoice(patchface, "baratheon", "tyrion-lannister");
  assert.equal(
    patchface.houses.lannister.hand.includes("tyrion-lannister"),
    false,
  );
  assert.equal(
    patchface.houses.lannister.discard.includes("tyrion-lannister"),
    true,
  );
});

test("attacker losses return surviving troops routed", () => {
  let g = selectCards(
    duel({ player: "lannister", attackUnits: 3, defendUnits: 9 }),
    "cersei-lannister",
    "eddard-stark",
  );
  g = autoResolveCombat(g);
  if (g.combat?.step === "casualties")
    g = chooseCasualtiesForCombat(g, "lannister", [
      "footman:lannister",
      "footman:lannister",
    ]);
  assert.equal(g.combat, undefined);
  assert.equal(
    g.areas.lannisport.units.filter((u) => u.house === "lannister" && u.routed)
      .length,
    1,
  );
  assert.equal(
    g.areas.lannisport.units.some((u) => u.house === "lannister" && !u.routed),
    false,
  );
});

test("defending retreat enforces supply and allows only the required supply casualties", () => {
  let g = duel({
    attacker: "lannister",
    defender: "stark",
    player: "stark",
    from: "lannisport",
    area: "riverrun",
    attackUnits: 10,
    defendUnits: 3,
  });
  g.areas.harrenhal.units = Array.from({ length: 2 }, () => ({
    house: "stark",
    type: "footman" as const,
    routed: false,
  }));
  g.areas.seagard.units = [
    {
      house: "lannister",
      type: "footman",
      routed: false,
    },
  ];
  g.areas["stoney-sept"].units = [
    {
      house: "lannister",
      type: "footman",
      routed: false,
    },
  ];
  g = winBattle(g, "tywin-lannister", "eddard-stark");
  if (g.combat?.step === "casualties")
    g = chooseCasualtiesForCombat(g, "stark", []);
  assert.equal(g.combat?.step, "retreat");
  assert.equal(retreatOptions(g).includes("lannisport"), false);
  g = chooseRetreat(g, "stark", "harrenhal");
  assert.equal(g.combat?.step, "retreatCasualties");
  assert.equal(g.combat?.retreatLosses, 3);
  g = chooseRetreatCasualtiesForCombat(g, "stark", [
    "footman:stark",
    "footman:stark",
    "footman:stark",
  ]);
  assert.equal(g.combat, undefined);
  assert.equal(
    g.areas.harrenhal.units.filter((u) => u.house === "stark").length,
    2,
  );
  assert.equal(
    g.areas.riverrun.units.some((u) => u.house === "stark"),
    false,
  );
});

test("routed defenders stand up at the end-of-round cleanup", () => {
  const base = createGame();
  const g: GameState = {
    ...base,
    round: 4,
    phase: "power",
    areas: {
      ...base.areas,
      harrenhal: {
        ...base.areas.harrenhal,
        units: [{ house: "stark", type: "footman", routed: true }],
      },
    },
  };
  const next = advanceWesterosRound(g);
  assert.equal(next.areas.harrenhal.units[0].routed, false);
  assert.equal(next.round, 5);
});

test("official victory checks resolve seven-castle wins and every round-ten tie-breaker", () => {
  const base = createGame();
  const castleAreas = mapData.filter(
    (r) => r.type === "land" && r.castleType !== "none",
  );
  const cleared = {
    ...base,
    areas: Object.fromEntries(
      Object.entries(base.areas).map(([id, a]) => [
        id,
        { ...a, units: [], controlToken: null },
      ]),
    ),
  } as GameState;
  for (const area of castleAreas.slice(0, 7))
    cleared.areas[area.id].controlToken = "stark";
  const immediate = checkVictory(cleared, "stark");
  assert.equal(immediate.phase, "gameOver");
  assert.equal(immediate.winner, "stark");
  assert.equal(immediate.victoryReason, "seven-castles");
  const state = { ...cleared, phase: "marches" as const };
  const strongholds = castleAreas.filter(
    (r) => r.type === "land" && r.castleType === "stronghold",
  );
  const castles = castleAreas.filter(
    (r) => r.type === "land" && r.castleType === "castle",
  );
  for (const area of strongholds.slice(0, 6))
    state.areas[area.id].controlToken = "lannister";
  for (const area of strongholds.slice(6))
    state.areas[area.id].controlToken = "stark";
  for (const area of castles.slice(0, 4))
    state.areas[area.id].controlToken = "lannister";
  for (const area of castles.slice(4))
    state.areas[area.id].controlToken = "stark";
  assert.equal(winnerAtRoundEnd(state), "lannister"); // Strongholds precede supply.
  state.areas[strongholds[5].id].controlToken = "stark";
  state.areas[castles[4].id].controlToken = "lannister";
  state.houses.stark.supply = 6;
  state.houses.lannister.supply = 2;
  assert.equal(winnerAtRoundEnd(state), "stark");
  state.houses.lannister.supply = 6;
  state.houses.stark.power = 2;
  state.houses.lannister.power = 5;
  assert.equal(winnerAtRoundEnd(state), "lannister");
  state.houses.stark.power = 5;
  state.tracks.ironThrone = [
    "lannister",
    ...state.tracks.ironThrone.filter((h) => h !== "lannister"),
  ];
  assert.equal(winnerAtRoundEnd(state), "lannister");
  assert.equal(finishRoundTen(state).phase, "gameOver");
  assert.equal(standings(state)[0].house, "lannister");
});
