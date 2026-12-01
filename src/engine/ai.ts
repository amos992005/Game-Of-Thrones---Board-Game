import { housesData } from "../data/housesData";
import { mapData } from "../data/mapData";
import { armyLimits } from "../data/westerosData";
import type { CombatState, GameState, HouseId, HouseCard, Track, Unit } from "../types/game";
import { legalOrders, orderSet, type OrderId } from "./planning";

const regions = new Map(mapData.map((region) => [region.id, region]));
const cards = new Map(housesData.flatMap((house) => house.cards.map((card) => [card.id, card] as const)));
const houses = housesData.map(({ id }) => id);
const territoryOwner = (g: GameState, id: string): HouseId | null =>
  g.orderOwners?.[id] ?? g.areas[id]?.units[0]?.house ?? g.areas[id]?.controlToken ??
  (regions.get(id)?.type === "land" ? regions.get(id)?.houseHome ?? null : null);
const activeUnits = (g: GameState, id: string, house: HouseId) => g.areas[id]?.units.filter((unit) => unit.house === house && !unit.routed) ?? [];
const cardFor = (id: string): HouseCard | undefined => cards.get(id);
const cardStrength = (id: string) => cardFor(id)?.combatStrength ?? 0;
const difficulty = (g: GameState, house: HouseId) => g.bots[house]?.difficulty ?? "medium";

/** Strategic order ranking shared by planning and tactics; all outputs remain engine-validated. */
export function choosePlanningOrder(g: GameState, house: HouseId, area: string): OrderId {
  const legal = legalOrders({ ...g, player: house }, area);
  if (!legal.length) throw new Error(`No legal AI orders for ${house} at ${area}`);
  const region = regions.get(area)!;
  const myUnits = activeUnits(g, area, house);
  const nearby = mapData.filter((other) => region.adjacentTo.includes(other.id));
  const enemyOrders = nearby.filter((other) => {
    const owner = territoryOwner(g, other.id);
    return owner && owner !== house && g.orders[other.id];
  });
  const contestedAssets = nearby.filter((other) => other.type === "land" && other.castleType !== "none" && territoryOwner(g, other.id) !== house);
  const threatened = region.type === "land" && region.castleType !== "none" && nearby.some((other) => territoryOwner(g, other.id) !== house && activeUnits(g, other.id, territoryOwner(g, other.id) ?? house).length >= myUnits.length);
  const score = (id: OrderId) => {
    const order = orderSet[id];
    const star = order.star ? 1 : 0;
    let value = 0;
    if (order.kind === "powerOrder") {
      value += region.type === "land" ? 1 + (region.powerCrowns ?? 0) : 0;
      if (id === "consolidateStar" && region.type === "land" && region.castleType !== "none") value += 5;
      if (g.houses[house].power < 5) value += 2;
      if (region.type === "land" && region.castleType === "stronghold") value += 1;
    }
    if (order.kind === "march") {
      value += contestedAssets.length * 2.4;
      if (myUnits.length > 1) value += 1.5;
      if (region.type === "sea" && nearby.some((other) => other.type === "land" && other.castleType !== "none")) value += 4;
      value += Number(order.modifier.replace("+", "").replace("−", "-")) * 1.4;
      if (threatened && myUnits.length <= 2) value -= 5;
    }
    if (order.kind === "defense") value += threatened ? 8 + star * 2 : region.type === "land" && region.castleType !== "none" ? 1.4 : -1;
    if (order.kind === "support") value += nearby.some((other) => other.type === "land" && other.castleType !== "none") ? 3 : 1;
    if (order.kind === "raid") {
      value += enemyOrders.filter((other) => {
        const target = orderSet[g.orders[other.id]]?.kind;
        return target === "powerOrder" || target === "support" || target === "defense";
      }).length * 4;
      if (id.endsWith("Star")) value += 0.5;
    }
    // Easy intentionally varies its preference without compromising legality.
    if (difficulty(g, house) === "easy" && ["march", "consolidate", "support"].includes(order.kind)) value += (area.length + id.length) % 3;
    if (difficulty(g, house) === "hard") value += (order.kind === "march" && contestedAssets.some((target) => target.castleType === "stronghold") ? 2 : 0);
    return value;
  };
  return [...legal].sort((a, b) => score(b) - score(a) || a.localeCompare(b))[0];
}

export function chooseRaidTarget(g: GameState, house: HouseId, legalTargets: readonly string[]): string | undefined {
  return [...legalTargets].sort((a, b) => raidScore(g, house, b) - raidScore(g, house, a))[0];
}
function raidScore(g: GameState, house: HouseId, target: string) {
  const kind = g.orders[target] ? orderSet[g.orders[target]].kind : "";
  const victim = territoryOwner(g, target);
  const leader = victim ? mapData.filter((region) => region.type === "land" && region.castleType !== "none" && territoryOwner(g, region.id) === victim).length : 0;
  return (kind === "powerOrder" ? 10 : kind === "defense" ? 8 : kind === "support" ? 7 : 2) + (victim !== house && leader > 4 ? 2 : 0);
}

const unitPower = (unit: Unit) => unit === "knight" ? 2 : unit === "siege-engine" ? 3 : 1;
export function chooseMarchDestination(g: GameState, house: HouseId, from: string, legalDestinations: readonly string[]): string | undefined {
  const source = regions.get(from)!;
  const troops = activeUnits(g, from, house);
  const modifier = Number(orderSet[g.orders[from]]?.modifier.replace("+", "").replace("−", "-")) || 0;
  const homeThreat = source.type === "land" && source.houseHome === house;
  const score = (id: string) => {
    const area = g.areas[id], region = regions.get(id)!;
    const defender = territoryOwner(g, id);
    const defenders = area.units.filter((unit) => unit.house !== house && !unit.routed);
    const force = troops.reduce((sum, unit) => sum + unitPower(unit.type), 0) + modifier;
    const defense = defenders.reduce((sum, unit) => sum + unitPower(unit.type), 0) + area.garrison + area.neutralForce + (defender && g.houses[defender].hand.length ? 2 : 0);
    const contest = defenders.length || area.garrison + area.neutralForce > 0;
    const odds = force - defense;
    if (contest && odds < (difficulty(g, house) === "hard" ? 2 : 0)) return -100;
    let value = region.type === "land" ? (region.castleType === "stronghold" ? 15 : region.castleType === "castle" ? 10 : 0) + (region.supplyBarrels ?? 0) * 3 + (region.powerCrowns ?? 0) * 1.5 : region.type === "sea" ? 2 : 0;
    if (contest) value += 3 + Math.min(4, odds);
    if (homeThreat && troops.length === g.areas[from].units.filter((unit) => unit.house === house).length && troops.length <= 2) value -= 8;
    if (region.type === "land" && defender && defender !== house && g.houses[defender].hand.length === 0) value += 3;
    if (difficulty(g, house) === "easy") value -= contest ? 2 : 0;
    return value;
  };
  return [...legalDestinations].sort((a, b) => score(b) - score(a) || a.localeCompare(b))[0];
}

export function chooseRetreatDestination(g: GameState, house: HouseId, legalAreas: readonly string[]): string | undefined {
  const score = (id: string) => {
    const region = regions.get(id)!;
    const own = territoryOwner(g, id) === house;
    const strength = activeUnits(g, id, house).reduce((sum, unit) => sum + unitPower(unit.type), 0);
    const hostileNeighbors = mapData.filter((other) => region.adjacentTo.includes(other.id) && territoryOwner(g, other.id) !== house && territoryOwner(g, other.id) !== null).length;
    const asset = region.type === "land" ? (region.castleType === "stronghold" ? 7 : region.castleType === "castle" ? 5 : 0) + (region.supplyBarrels ?? 0) * 2 : 0;
    return (own ? 4 : 0) + asset + Math.min(4, strength) - hostileNeighbors * 2;
  };
  return [...legalAreas].sort((a, b) => score(b) - score(a))[0];
}
export function chooseDoranTrack(g: GameState, opponent: HouseId): Track {
  return (["ironThrone", "fiefdoms", "kingsCourt"] as Track[]).sort((a, b) => g.tracks[a].indexOf(opponent) - g.tracks[b].indexOf(opponent))[0];
}
export function chooseCardToDiscard(g: GameState, house: HouseId): string | undefined {
  return [...g.houses[house].hand].sort((a, b) => cardStrength(b) - cardStrength(a))[0];
}
export function chooseDisruptiveOrder(g: GameState, legalTargets: readonly string[]): string | undefined {
  const value = (id: string) => {
    const order = g.orders[id];
    if (!order) return 0;
    return order === "consolidateStar" || order === "marchStar" || order === "defenseStar" ? 5 : orderSet[order].kind === "powerOrder" ? 4 : orderSet[order].kind === "march" ? 3 : orderSet[order].kind === "defense" || orderSet[order].kind === "support" ? 2 : 1;
  };
  return [...legalTargets].sort((a, b) => value(b) - value(a))[0];
}

export type PowerDecision = { choice: "power" } | { choice: "muster"; unit: Unit; count: number; destination?: string };
export function choosePowerDecision(g: GameState, house: HouseId, area: string): PowerDecision {
  const region = regions.get(area);
  if (!region || region.type !== "land" || !g.orders[area]?.endsWith("Star") || region.castleType === "none") return { choice: "power" };
  const owned = Object.values(g.areas).flatMap((entry) => entry.units).filter((unit) => unit.house === house);
  const ships = owned.filter((unit) => unit.type === "ship").length;
  const shipLimit = region.castleType === "stronghold" ? 2 : 1;
  const shipCount = Math.min(shipLimit, 6 - ships);
  const shipDestination = region.adjacentTo.find((id) => {
    const target = regions.get(id);
    if (target?.type === "sea") return !g.areas[id].units.some((unit) => unit.type === "ship" && unit.house !== house) && (!g.areas[id].controlToken || g.areas[id].controlToken === house);
    if (target?.type === "port") return shipCount === 1 && target.parentLand === area && !g.areas[id].units.some((unit) => unit.type === "ship");
    return false;
  });
  if (shipDestination && ships < 6 && (g.houses[house].supply >= 4 || ships < 2)) return { choice: "muster", unit: "ship", count: shipCount, destination: shipDestination };
  const local = g.areas[area].units.filter((unit) => unit.house === house);
  const totalNonShips = owned.filter((unit) => unit.type !== "ship").length;
  const supplyCap = Math.max(...(armyLimits[Math.max(0, g.houses[house].supply - 1)] ?? [2, 2]));
  const knights = owned.filter((unit) => unit.type === "knight").length;
  if (local.some((unit) => unit.type === "footman") && knights < 5 && g.houses[house].supply >= 2) return { choice: "muster", unit: "knight", count: 1 };
  if (totalNonShips < supplyCap && owned.filter((unit) => unit.type === "footman").length < 10) return { choice: "muster", unit: "footman", count: 1 };
  if (local.length && knights < 5 && local.some((unit) => unit.type === "footman")) return { choice: "muster", unit: "knight", count: 1 };
  return { choice: "power" };
}

export function chooseWesterosChoice(g: GameState, house: HouseId, card: string): string {
  if (card === "a-throne-of-blades") {
    const landCastles = mapData.filter((region) => region.type === "land" && region.castleType !== "none" && territoryOwner(g, region.id) === house);
    const musters = landCastles.some((region) => choosePowerDecision({ ...g, orders: { ...g.orders, [region.id]: "consolidateStar" } }, house, region.id).choice === "muster");
    if (musters) return "mustering";
    const barrels = mapData.filter((region) => region.type === "land" && territoryOwner(g, region.id) === house).reduce((sum, region) => sum + (region.supplyBarrels ?? 0), 0);
    return barrels !== g.houses[house].supply ? "supply" : "none";
  }
  if (card === "dark-wings-dark-words") {
    const crowns = mapData.filter((region) => region.type === "land" && territoryOwner(g, region.id) === house).reduce((sum, region) => sum + (region.powerCrowns ?? 0), 0);
    const inNeed = g.houses[house].power < 4 || crowns >= 3;
    return inNeed ? "game-of-thrones" : "clash-of-kings";
  }
  if (card === "put-to-the-sword") {
    const enemyOrders = Object.entries(g.orders).filter(([id]) => territoryOwner(g, id) !== house);
    const def = enemyOrders.filter(([, order]) => orderSet[order].kind === "defense").length;
    const march = enemyOrders.filter(([, order]) => orderSet[order].kind === "march").length;
    return def > march ? "no-defense" : "no-march-plus-one";
  }
  return "none";
}

export function eventDecisionMaker(g: GameState, card: string): HouseId | undefined {
  if (card === "a-throne-of-blades") return g.tracks.ironThrone[0];
  if (card === "dark-wings-dark-words") return g.tracks.kingsCourt[0];
  if (card === "put-to-the-sword") return g.tracks.fiefdoms[0];
  return undefined;
}

export type RavenDecision = { kind: "swap"; area: string; replacement: OrderId } | { kind: "peek"; moveToBottom: boolean } | { kind: "skip" };
export function chooseRavenDecision(g: GameState, house: HouseId): RavenDecision {
  const top = g.decks.wildling[0];
  if (g.wildlingThreat >= 6 && top && (top === "wildlings-attack" || g.wildlingThreat >= 10)) return { kind: "peek", moveToBottom: top === "wildlings-attack" };
  const castles = mapData.filter((region) => region.type === "land" && region.castleType !== "none" && activeUnits(g, region.id, house).length > 0);
  for (const castle of castles) {
    const attackers = mapData.filter((region) => castle.adjacentTo.includes(region.id) && territoryOwner(g, region.id) !== house && g.orders[region.id] && orderSet[g.orders[region.id]].kind === "march");
    const defenders = activeUnits(g, castle.id, house).reduce((sum, unit) => sum + unitPower(unit.type), 0);
    const likelyAttack = attackers.some((region) => activeUnits(g, region.id, territoryOwner(g, region.id)!).reduce((sum, unit) => sum + unitPower(unit.type), 0) >= defenders);
    if (!likelyAttack) continue;
    const legal = legalOrders({ ...g, phase: "planning", player: house }, castle.id).filter((order) => order !== g.orders[castle.id]);
    const replacement = legal.find((order) => orderSet[order].kind === "defense") ?? legal.find((order) => orderSet[order].kind === "support");
    if (replacement) return { kind: "swap", area: castle.id, replacement };
  }
  return { kind: "skip" };
}
export function chooseClashBids(g: GameState, house: HouseId): Partial<Record<Track, number>> {
  const bot = difficulty(g, house);
  const reserve = g.wildlingThreat >= 8 ? (bot === "hard" ? 3 : 2) : 0;
  const power = g.houses[house].power;
  const strengthOfNeed = (track: Track) => {
    const rank = g.tracks[track].indexOf(house);
    const enemyAtTop = g.tracks[track][0] !== house;
    const weight = track === "ironThrone" ? 4 : track === "fiefdoms" ? 3 : 2;
    return Math.max(0, (enemyAtTop ? weight + 2 : weight) - rank);
  };
  const wants = (["ironThrone", "fiefdoms", "kingsCourt"] as Track[]).map((track) => ({ track, need: strengthOfNeed(track) }));
  let budget = Math.max(0, power - reserve), result: Partial<Record<Track, number>> = {};
  for (const { track, need } of wants) {
    const target = Math.max(0, Math.min(bot === "hard" ? 4 : bot === "medium" ? 3 : 2, Math.ceil(need / (bot === "easy" ? 2.5 : 1.5))));
    const bid = Math.min(budget, target);
    result[track] = bid; budget -= bid;
  }
  return result;
}
export function chooseWildlingBid(g: GameState, house: HouseId, alreadyBid = 0): number {
  const bot = difficulty(g, house), power = g.houses[house].power;
  const others = houses.filter((id) => id !== house).reduce((sum, id) => sum + Math.min(g.houses[id].power, bot === "hard" ? 2 : 1), 0);
  const gap = Math.max(0, g.wildlingThreat - others);
  const desired = g.wildlingThreat >= 8 ? Math.max(gap, bot === "hard" ? 2 : 1) : gap;
  return Math.min(power, desired, bot === "easy" ? Math.ceil(desired * 0.65) : desired);
}

function unitStrength(unit: { type: Unit }, cardId: string, house: HouseId, defending: boolean, area: string, shipPenalty = false) {
  if (unit.type === "knight") return 2;
  if (unit.type === "siege-engine") return !defending && ["castle", "stronghold"].includes(regions.get(area)?.castleType ?? "") ? 4 : 0;
  if (unit.type === "ship") return shipPenalty && house !== "baratheon" ? 0 : cardId === "victarion-greyjoy" && !defending ? 2 : 1;
  return cardId === "ser-kevan-lannister" && !defending ? 2 : 1;
}
function estimatedStrength(g: GameState, battle: CombatState, house: HouseId, cardId: string) {
  const defending = house === battle.defender;
  const units = defending ? g.areas[battle.area].units.filter((unit) => unit.house === house && !unit.routed) : battle.attackers.filter((unit) => unit.house === house && !unit.routed);
  const shipPenalty = [battle.attacker, ...(battle.defender ? [battle.defender] : [])].some((side) => {
    const card = cardFor(battle.cards[side] ?? (side === house ? cardId : ""));
    const sideName = side === battle.attacker ? "attacker" : "defender";
    return card?.abilityId === "salladhor-saan" && Object.values(battle.supports).includes(sideName);
  });
  let total = units.reduce((sum, unit) => sum + unitStrength(unit, cardId, house, defending, battle.area, shipPenalty), 0) + cardStrength(cardId);
  const order = g.orders[defending ? battle.area : battle.from];
  if (order) {
    const modifier = Number(orderSet[order].modifier.replace("+", "").replace("−", "-")) || 0;
    total += defending && orderSet[order].kind === "defense" && cardId === "catelyn-stark" ? modifier * 2 : modifier;
  }
  if (defending) total += g.areas[battle.area].garrison + g.areas[battle.area].neutralForce;
  total += Object.entries(battle.supports).filter(([, side]) => side === (defending ? "defender" : "attacker")).flatMap(([id]) => {
    const owner = territoryOwner(g, id);
    const supportOrder = g.orders[id];
    const modifier = supportOrder?.endsWith("Star") ? 1 : 0;
    return g.areas[id].units.filter((unit) => !unit.routed && unit.house === owner).map((unit) => unitStrength(unit, cardId, owner ?? house, defending, battle.area, shipPenalty) + modifier);
  }).reduce((sum, value) => sum + value, 0);
  const opponent = house === battle.attacker ? battle.defender : battle.attacker;
  if (cardId === "stannis-baratheon" && opponent && g.tracks.ironThrone.indexOf(opponent) < g.tracks.ironThrone.indexOf(house)) total++;
  if (cardId === "ser-davos-seaworth" && g.houses[house].discard.includes("stannis-baratheon")) total++;
  if (cardId === "theon-greyjoy" && defending && ["castle", "stronghold"].includes(regions.get(battle.area)?.castleType ?? "")) total++;
  if (opponent && cardFor(battle.cards[opponent] ?? "")?.abilityId === "balon-greyjoy") total -= cardStrength(cardId);
  return total;
}
export function chooseCombatSupport(g: GameState, battle: CombatState, house: HouseId): "attacker" | "defender" | "none" {
  if (house === battle.attacker) return "attacker";
  if (house === battle.defender) return "defender";
  const castles = (id: HouseId) => mapData.filter((region) => region.type === "land" && region.castleType !== "none" && territoryOwner(g, region.id) === id).length;
  const leader = houses.map((id) => ({ id, count: castles(id) })).sort((a, b) => b.count - a.count)[0];
  const attacking = estimatedStrength(g, battle, battle.attacker, battle.cards[battle.attacker] ?? "");
  const defending = battle.defender ? estimatedStrength(g, battle, battle.defender, battle.cards[battle.defender] ?? "") : g.areas[battle.area].garrison + g.areas[battle.area].neutralForce;
  const attackerValue = attacking + battle.attackers.filter((unit) => unit.house === house).reduce((sum, unit) => sum + unitPower(unit.type), 0);
  const defenderValue = defending + Object.values(g.areas).flatMap((area) => area.units).filter((unit) => unit.house === house).reduce((sum, unit) => sum + unitPower(unit.type), 0);
  if (leader && leader.count >= 5 && (leader.id === battle.attacker || leader.id === battle.defender)) {
    const leaderSide = leader.id === battle.attacker ? "attacker" : "defender";
    const otherSide = leaderSide === "attacker" ? "defender" : "attacker";
    return otherSide === "attacker" ? "attacker" : "defender";
  }
  if (Math.abs(attackerValue - defenderValue) <= 1) return "none";
  return attackerValue < defenderValue ? "attacker" : "defender";
}

export function chooseCombatCard(g: GameState, battle: CombatState, house: HouseId): string {
  const opponent = house === battle.attacker ? battle.defender : battle.attacker;
  const enemyCard = opponent ? battle.cards[opponent] : undefined;
  const enemyOptions = opponent ? (enemyCard ? [enemyCard] : g.houses[opponent].hand) : [];
  const enemyScore = opponent
    ? Math.max(...enemyOptions.map((id) => estimatedStrength(g, battle, opponent, id)), estimatedStrength(g, battle, opponent, ""))
    : g.areas[battle.area].neutralForce + g.areas[battle.area].garrison;
  const choices = g.houses[house].hand.map((id) => {
    const card = cardFor(id)!;
    const own = estimatedStrength(g, battle, house, id) + (card.abilityId === "balon-greyjoy" && enemyCard ? cardStrength(enemyCard) : 0);
    const wins = own > enemyScore || (own === enemyScore && g.tracks.fiefdoms.indexOf(house) < (opponent ? g.tracks.fiefdoms.indexOf(opponent) : 99));
    const required = Math.max(0, enemyScore - (own - card.combatStrength));
    let utility = (wins ? 100 : 0) + Math.min(20, own - enemyScore) - card.combatStrength * (difficulty(g, house) === "hard" ? 2.5 : 1.1);
    if (card.abilityId === "ser-loras-tyrell" && house === battle.attacker) utility += 10;
    if (card.abilityId === "arianne-martell" && battle.defender === house) utility += 9;
    if (card.abilityId === "catelyn-stark" && battle.defender === house) utility += 8;
    if (card.abilityId === "roose-bolton" && !wins) utility += 8;
    if (card.abilityId === "patchface" && !wins && opponent) utility += 4;
    if (card.abilityId === "mace-tyrell" && opponent && g.areas[battle.area].units.some((unit) => unit.house === opponent && unit.type === "footman")) utility += 7;
    if (card.abilityId === "salladhor-saan" && battle.attackers.some((unit) => unit.type === "ship")) utility += 7;
    if (card.abilityId === "balon-greyjoy" && enemyCard) utility += 5;
    return { id, utility, required, wins, strength: card.combatStrength };
  }).sort((a, b) => b.utility - a.utility || a.strength - b.strength);
  if (!choices.length) return "";
  const best = choices[0];
  // A 4-strength card is held when even its use cannot turn the battle.
  if (!best.wins && best.strength >= 3 && choices.some((choice) => !choice.wins && choice.strength < best.strength)) return choices.find((choice) => choice.strength < best.strength)!.id;
  return best.id;
}
export function shouldUseValyrianBlade(g: GameState, battle: CombatState, house: HouseId): boolean {
  if (g.valyrianBladeExhausted || battle.bladeUsed[house]) return false;
  const opponent = house === battle.attacker ? battle.defender : battle.attacker;
  const mine = estimatedStrength(g, battle, house, battle.cards[house] ?? "") + (battle.choices.bladeBonus === house ? 1 : 0);
  const theirs = opponent ? estimatedStrength(g, battle, opponent, battle.cards[opponent] ?? "") + (battle.choices.bladeBonus === opponent ? 1 : 0) : g.areas[battle.area].neutralForce + g.areas[battle.area].garrison;
  const winsBefore = mine > theirs || (mine === theirs && opponent !== null && g.tracks.fiefdoms.indexOf(house) < g.tracks.fiefdoms.indexOf(opponent));
  const winsAfter = mine + 1 > theirs || (mine + 1 === theirs && opponent !== null && g.tracks.fiefdoms.indexOf(house) < g.tracks.fiefdoms.indexOf(opponent));
  return !winsBefore && winsAfter;
}
