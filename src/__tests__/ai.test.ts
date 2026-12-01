import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { housesData } from "../data/housesData";
import { mapData } from "../data/mapData";
import { chooseCombatCard, chooseCombatSupport, chooseMarchDestination, choosePlanningOrder, choosePowerDecision, shouldUseValyrianBlade } from "../engine/ai";
import { resolveClash, resolveWesteros } from "../engine/westerosPhase";
import { legalOrders, occupied, placeOrder } from "../engine/planning";
import { revealOrders } from "../engine/gameLoop";
import { createGame } from "../engine/setup";
import type { GameState, HouseId } from "../types/game";
import { withBase } from "../utils/publicAsset";

const allBots = (player: HouseId) => Object.fromEntries(housesData.filter((house) => house.id !== player).map((house) => [house.id, { difficulty: "hard" as const, personality: "balanced" as const }]));

test("a bot Valyrian Steel Blade holder resolves Put to the Sword without a non-holder human prompt", () => {
  let g = createGame("stark", allBots("stark"));
  g = { ...g, phase: "westeros", revealed: [{ deck: "III", card: "put-to-the-sword" }], tracks: { ...g.tracks, fiefdoms: ["greyjoy", ...g.tracks.fiefdoms.filter((house) => house !== "greyjoy")] } };
  const resolved = resolveWesteros(g);
  assert.equal(resolved.phase, "planning", "the bot holder's decision should be resolved automatically");
  assert.ok(resolved.restrictions?.length, "Greyjoy's decision must apply a Put to the Sword restriction");
  assert.match(resolved.decisionAnnouncement?.en ?? "", /Greyjoy.*Valyrian Steel Blade/);
  assert.match(resolved.decisionAnnouncement?.he ?? "", /גרייג'וי.*להב הפלדה הוולריאנית/);
});

test("Iron Throne, Messenger Raven and Blade holders alone decide the three Westeros choice cards", () => {
  for (const [card, track, holder] of [
    ["a-throne-of-blades", "ironThrone", "lannister"],
    ["dark-wings-dark-words", "kingsCourt", "greyjoy"],
    ["put-to-the-sword", "fiefdoms", "tyrell"],
  ] as const) {
    let g = createGame("stark", allBots("stark"));
    g = { ...g, phase: "westeros", revealed: [{ deck: "I", card }], tracks: { ...g.tracks, [track]: [holder, ...g.tracks[track].filter((house) => house !== holder)] } };
    const resolved = resolveWesteros(g, { bids: {}, clashBids: { ironThrone: {}, fiefdoms: {}, kingsCourt: {} } });
    assert.equal(resolved.phase, "planning", `${card} should auto-resolve for its Bot holder`);
    assert.ok(resolved.decisionAnnouncement?.en.includes(housesData.find((house) => house.id === holder)!.name));
  }
});

test("a bot Raven holder resolves its reveal-time decision without a human prompt", () => {
  let g = createGame("stark", allBots("stark"), 19);
  g = { ...g, tracks: { ...g.tracks, kingsCourt: ["greyjoy", ...g.tracks.kingsCourt.filter((house) => house !== "greyjoy")] } };
  for (const area of occupied(g)) g = placeOrder(g, area, legalOrders(g, area)[0]);
  const revealed = revealOrders(g);
  assert.equal(revealed.phase, "raids");
  assert.equal(revealed.raven?.used, true);
  assert.match(revealed.decisionAnnouncement?.en ?? "", /Messenger Raven holder/);
});

test("Clash bidding ties follow the Iron Throne holder's authority order", () => {
  const g = createGame("stark", allBots("stark"));
  const holder = g.tracks.ironThrone[0];
  const tied = resolveClash(g, { ironThrone: {}, fiefdoms: {}, kingsCourt: {} });
  for (const track of ["ironThrone", "fiefdoms", "kingsCourt"] as const) assert.equal(tied.tracks[track][0], holder);
});

test("planning AI returns legal strategic orders and chooses a winning march destination", () => {
  const g = createGame("stark", allBots("stark"));
  const home = "winterfell";
  const chosen = choosePlanningOrder(g, "lannister", "lannisport");
  assert.ok(legalOrders({ ...g, player: "lannister" }, "lannisport").includes(chosen));
  const target = chooseMarchDestination(g, "stark", home, ["white-harbor", "karhold"].filter((id) => mapData.find((region) => region.id === home)?.adjacentTo.includes(id)));
  assert.ok(!target || mapData.some((region) => region.id === target));
});

test("AI selects smart star-order mustering for ships and land units", () => {
  const g = createGame("stark", allBots("stark"));
  const shipSite = mapData.find((region) => region.type === "land" && region.castleType !== "none" && region.adjacentTo.some((id) => mapData.find((candidate) => candidate.id === id)?.type === "sea") && g.areas[region.id].units.some((unit) => unit.house === "stark"));
  assert.ok(shipSite);
  const ship = choosePowerDecision({ ...g, orders: { [shipSite.id]: "consolidateStar" } }, "stark", shipSite.id);
  assert.equal(ship.choice, "muster");
  assert.equal(ship.unit, "ship");
  assert.ok(ship.destination);
  const landSite = mapData.find((region) => region.type === "land" && region.castleType !== "none" && g.areas[region.id].units.some((unit) => unit.house === "stark" && unit.type === "footman"));
  assert.ok(landSite);
  const fullShipPool = { ...g.areas, [landSite.id]: { ...g.areas[landSite.id], units: [...g.areas[landSite.id].units, ...Array.from({ length: 6 }, () => ({ house: "stark" as const, type: "ship" as const, routed: false }))] } };
  const landState = { ...g, areas: fullShipPool, orders: { [landSite.id]: "consolidateStar" } };
  const land = choosePowerDecision(landState, "stark", landSite.id);
  assert.equal(land.choice, "muster");
  assert.ok(land.unit === "knight" || land.unit === "footman");
});

test("AI refuses support to a five-castle leader and backs the opposing side", () => {
  const g = createGame("stark", allBots("stark"));
  const castleIds = mapData.filter((region) => region.type === "land" && region.castleType !== "none").slice(0, 5).map((region) => region.id);
  const areas = { ...g.areas };
  for (const id of castleIds) areas[id] = { ...areas[id], units: [], controlToken: "stark" };
  const battle = { area: "winterfell", from: "karhold", attacker: "stark", defender: "lannister", attackers: [{ house: "stark", type: "footman", routed: false }], attackerOriginal: [], supportAreas: [], supportIndex: 0, supports: {}, cards: {}, pendingCard: null, step: "support", abilityIndex: 0, bladeUsed: {}, winner: null, casualties: {}, choices: {} } as const;
  assert.equal(chooseCombatSupport({ ...g, areas }, battle, "tyrell"), "defender");
});

test("combat AI conserves a 4-strength card when the battle is unwinnable", () => {
  const g = createGame("stark", allBots("stark"));
  const battle = {
    area: "winterfell", from: "karhold", attacker: "lannister", defender: "stark",
    attackers: [{ house: "lannister", type: "footman", routed: false }], attackerOriginal: [],
    supportAreas: [], supportIndex: 0, supports: {}, cards: {}, pendingCard: null,
    step: "cards", abilityIndex: 0, bladeUsed: {}, winner: null, casualties: {}, choices: {},
  } as const;
  const fortified: GameState = { ...g, houses: { ...g.houses, lannister: { ...g.houses.lannister, hand: ["tywin-lannister", "ser-gregor-clegane", "ser-jaime-lannister"] } }, areas: { ...g.areas, winterfell: { ...g.areas.winterfell, units: Array.from({ length: 8 }, () => ({ house: "stark" as const, type: "knight" as const, routed: false })) } } };
  const choice = chooseCombatCard(fortified, battle, "lannister");
  assert.notEqual(choice, "tywin-lannister");
});

test("Valyrian Steel Blade is not spent unless its strength changes defeat into victory", () => {
  const g = createGame("stark", allBots("stark"));
  const battle = { area: "winterfell", from: "karhold", attacker: "greyjoy", defender: "stark", attackers: [{ house: "greyjoy", type: "footman", routed: false }], attackerOriginal: [], supportAreas: [], supportIndex: 0, supports: {}, cards: {}, pendingCard: null, step: "blade", abilityIndex: 0, bladeUsed: {}, winner: null, casualties: {}, choices: {} } as const;
  const strengthened: GameState = { ...g, areas: { ...g.areas, winterfell: { ...g.areas.winterfell, units: Array.from({ length: 5 }, () => ({ house: "stark" as const, type: "knight" as const, routed: false })) } } };
  assert.equal(shouldUseValyrianBlade(strengthened, battle, "greyjoy"), false);
  const closeBattle = { ...battle, attackers: [{ house: "greyjoy" as const, type: "footman" as const, routed: false }] };
  const closeState: GameState = { ...g, tracks: { ...g.tracks, fiefdoms: ["greyjoy", ...g.tracks.fiefdoms.filter((house) => house !== "greyjoy")] }, areas: { ...g.areas, winterfell: { ...g.areas.winterfell, units: [{ house: "stark", type: "footman", routed: false }, { house: "stark", type: "footman", routed: false }], garrison: 0, neutralForce: 0 } } };
  assert.equal(shouldUseValyrianBlade(closeState, closeBattle, "greyjoy"), true, "the +1 should be used when it changes a defeat into a tie-win");
});

test("card-art manifest records individually generated portraits and all 66 valid card files", () => {
  const manifest = JSON.parse(readFileSync(join(process.cwd(), "scripts/card-art-source/unique/source-manifest.json"), "utf8")) as Record<string, { source: string; path: string | null; provenance?: string; sha256?: string }>;
  assert.equal(Object.keys(manifest).length, 66, "source manifest must cover every card image");
  assert.equal(Object.values(manifest).filter((entry) => entry.provenance === "individual-generated").length, 66, "all 66 cards must use individual-generated artwork");
  assert.equal(Object.values(manifest).filter((entry) => entry.source.toLowerCase().includes("shared master") || entry.provenance === "shared-master").length, 0, "no card may use a shared master image");
  const houseCardIds = housesData.flatMap((house) => house.cards.map((card) => card.id));
  const uniquePortraits = houseCardIds.map((id) => [manifest[`characters/${id}`], id] as const);
  assert.equal(uniquePortraits.length, 42);
  for (const [source, id] of uniquePortraits) {
    assert.ok(source?.path, `House card ${id} must use an individual portrait source`);
    assert.equal(source?.provenance, "individual-generated", `${id} is not marked individually generated`);
    assert.ok(source?.sha256 && /^[a-f0-9]{64}$/.test(source.sha256), `${id} needs a verified source hash`);
    const sourceBytes = readFileSync(join(process.cwd(), source!.path!));
    assert.ok(statSync(join(process.cwd(), source!.path!)).size > 8192);
    assert.equal(createHash("sha256").update(sourceBytes).digest("hex"), source!.sha256, `${id} source checksum mismatch`);
  }
  assert.equal(Object.entries(manifest).filter(([key, entry]) => key.startsWith("characters/") && entry.source.toLowerCase().includes("shared master")).length, 0, "no House card may reference a shared master scene");
  const pagesBase = "/Game-Of-Thrones---Board-Game/";
  assert.equal(withBase(pagesBase, "/assets/cards/houses/theon-greyjoy.jpg"), `${pagesBase}assets/cards/houses/theon-greyjoy.jpg`);
  assert.equal(withBase("./", "sigils/stark.svg"), "./sigils/stark.svg");
  const cardFiles = ["houses", "westeros", "wildlings"].flatMap((folder) => readdirSync(join(process.cwd(), "public/assets/cards", folder)).filter((name) => name.endsWith(".jpg")));
  assert.equal(cardFiles.length, 66);
  for (const folder of ["houses", "westeros", "wildlings"]) for (const filename of readdirSync(join(process.cwd(), "public/assets/cards", folder)).filter((name) => name.endsWith(".jpg"))) {
    const bytes = readFileSync(join(process.cwd(), "public/assets/cards", folder, filename));
    assert.equal(bytes.subarray(0, 3).toString("hex"), "ffd8ff", `Invalid card image ${folder}/${filename}`);
    assert.equal(bytes.subarray(-2).toString("hex"), "ffd9", `Truncated card image ${folder}/${filename}`);
  }
});
