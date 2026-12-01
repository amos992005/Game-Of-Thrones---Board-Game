import { housesData } from "../data/housesData";
import { mapData } from "../data/mapData";
import { armyLimits } from "../data/westerosData";
import type {
  CombatState,
  CombatSide,
  GameState,
  HouseCard,
  HouseId,
  Track,
  Unit,
} from "../types/game";
import { orderSet } from "./planning";
import { advanceActionStep } from "./gameLoop";
import { checkVictory } from "./victory";
import { chooseCardToDiscard, chooseCombatCard, chooseCombatSupport, chooseDisruptiveOrder, chooseDoranTrack, chooseRetreatDestination, shouldUseValyrianBlade } from "./ai";
import { recordBetrayal, recordPactHonored, shouldHonorPact, supportPactFor } from "./diplomacy";

const regions = Object.fromEntries(mapData.map((r) => [r.id, r]));
const cardById = new Map(
  housesData.flatMap((h) => h.cards.map((c) => [c.id, c] as const)),
);
const armyStrength = (
  u: { type: Unit },
  h: HouseId,
  c?: HouseCard,
  defending = false,
  area = "",
  allShipsZero = false,
) => {
  if (u.type === "ship")
    return allShipsZero && h !== "baratheon"
      ? 0
      : c?.abilityId === "victarion-greyjoy" && !defending && h === "greyjoy"
        ? 2
        : 1;
  if (u.type === "knight") return 2;
  if (u.type === "siege-engine")
    return !defending &&
      regions[area]?.type === "land" &&
      ["castle", "stronghold"].includes(regions[area].castleType ?? "")
      ? 4
      : 0;
  return c?.abilityId === "ser-kevan-lannister" &&
    !defending &&
    h === "lannister"
    ? 2
    : 1;
};
const owner = (g: GameState, id: string) =>
  g.orderOwners?.[id] ??
  g.areas[id]?.units[0]?.house ??
  g.areas[id]?.controlToken ??
  (regions[id]?.type === "land" ? regions[id].houseHome : null) ??
  null;
const trackIndex = (g: GameState, track: Track, h: HouseId) =>
  g.tracks[track].indexOf(h);
const supportValue = (
  g: GameState,
  battle: CombatState,
  orderArea: string,
  side: CombatSide,
  combatant?: HouseId,
) => {
  const ownerId = owner(g, orderArea);
  if (!ownerId || side === "none") return 0;
  const units = g.areas[orderArea].units.filter(
    (u) => u.house === ownerId && !u.routed,
  );
  const card = cardById.get(battle.cards[combatant ?? ownerId] ?? "");
  const supported = battle.supportAreas.some(
    (id) => battle.supports[id] === side,
  );
  const shipsZero = card?.abilityId === "salladhor-saan" && supported;
  return (
    units.reduce(
      (n, u) =>
        n +
        armyStrength(
          u,
          ownerId,
          card,
          side === "defender",
          battle.area,
          shipsZero,
        ),
      0,
    ) + (g.orders[orderArea]?.endsWith("Star") ? 1 : 0)
  );
};
function supportingAreas(g: GameState, area: string) {
  return mapData
    .filter(
      (r) =>
        r.type !== "port" &&
        r.adjacentTo.includes(area) &&
        g.orders[r.id] &&
        orderSet[g.orders[r.id]].kind === "support" &&
        g.areas[r.id].units.some((u) => !u.routed),
    )
    .map((r) => r.id);
}
function supportCan(g: GameState, battle: CombatState, id: string) {
  const kind = regions[id]?.type,
    target = regions[battle.area]?.type;
  if (!kind || kind === "port") return false;
  const units = g.areas[id].units.filter((u) => !u.routed);
  if (!units.length) return false;
  if (target === "sea") return units.every((u) => u.type === "ship");
  if (target === "land")
    return (
      units.some((u) => u.type !== "ship") ||
      units.some((u) => u.type === "ship")
    );
  return false;
}
function supportActors(g: GameState, battle: CombatState) {
  return [
    ...new Set(
      battle.supportAreas
        .map((id) => owner(g, id))
        .filter((h): h is HouseId => !!h),
    ),
  ].sort(
    (a, b) => trackIndex(g, "ironThrone", a) - trackIndex(g, "ironThrone", b),
  );
}
function cloneBattle(b: CombatState): CombatState {
  return {
    ...b,
    attackers: [...b.attackers],
    attackerOriginal: [...b.attackerOriginal],
    supportAreas: [...b.supportAreas],
    supports: { ...b.supports },
    cards: { ...b.cards },
    bladeUsed: { ...b.bladeUsed },
    casualties: { ...b.casualties },
    choices: { ...b.choices },
  };
}
function set(g: GameState, b: CombatState): GameState {
  return { ...g, combat: b, phase: "combat" };
}
function stepToCards(g: GameState, b: CombatState): GameState {
  if (!b.defender) {
    b.step = "blade";
    b.abilityIndex = 0;
    return advanceBlade(g, b);
  }
  const participants = [b.attacker, b.defender];
  for (const h of participants) {
    if (h === g.player) continue;
    const card = chooseCombatCard(g, b, h);
    if (card) b.cards[h] = card;
  }
  const human = participants.find((h) => h === g.player);
  if (human) return set(g, { ...b, step: "cards", pendingCard: human });
  return finishCardSelections(g, b);
}
function advanceSupport(g: GameState, b: CombatState): GameState {
  const actors = supportActors(g, b);
  for (let i = b.supportIndex; i < actors.length; i++) {
    const h = actors[i];
    const eligible = b.supportAreas.filter(
      (id) => owner(g, id) === h && supportCan(g, b, id),
    );
    if (!eligible.length) {
      b.supportIndex = i + 1;
      continue;
    }
    if (h === g.player)
      return set(g, { ...b, supportIndex: i, step: "support" });
    let side: CombatSide = chooseCombatSupport(g, b, h);
    const pledge = supportPactFor(g, h, b.area);
    if (pledge) {
      const beneficiary = pledge.beneficiary ?? pledge.proposer;
      const requested: CombatSide = beneficiary === b.attacker ? "attacker" : beneficiary === b.defender ? "defender" : "none";
      if (shouldHonorPact(g, pledge, h)) side = requested;
      else if (side === requested) side = "none";
      if (side === requested) g = recordPactHonored(g, pledge, h, `support:${b.area}`);
      else g = recordBetrayal(g, h, beneficiary, pledge, "withholding promised combat support");
    }
    for (const id of eligible) b.supports[id] = side;
    b.supportIndex = i + 1;
  }
  b.supportIndex = actors.length;
  return stepToCards(g, b);
}
export function beginCombat(
  g: GameState,
  from: string,
  area: string,
  attacker: HouseId,
  attackers: CombatState["attackers"],
  fromPowerToken = false,
): GameState {
  const defender =
    g.areas[area].units.find((u) => u.house !== attacker)?.house ?? null;
  const supports = supportingAreas(g, area);
  const battle: CombatState = {
    area,
    from,
    attacker,
    defender,
    attackers: [...attackers],
    attackerOriginal: [...attackers],
    supportAreas: supports,
    supportIndex: 0,
    supports: {},
    cards: {},
    pendingCard: null,
    step: "support",
    abilityIndex: 0,
    bladeUsed: {},
    winner: null,
    casualties: {},
    choices: {},
    fromPowerToken,
  };
  return advanceSupport(set(g, battle), battle);
}
export function combatSupportChoices(
  g: GameState,
): { area: string; owner: HouseId; side: CombatSide }[] {
  const b = g.combat!;
  return b.supportAreas
    .filter(
      (id) =>
        supportCan(g, b, id) &&
        owner(g, id) !== b.attacker &&
        owner(g, id) !== b.defender,
    )
    .map((area) => ({
      area,
      owner: owner(g, area)!,
      side: b.supports[area] ?? "none",
    }));
}
export function chooseSupport(
  g: GameState,
  h: HouseId,
  side: CombatSide,
): GameState {
  const current = g.combat;
  if (!current)
    throw new Error("No support decision is pending for this House");
  const b = cloneBattle(current);
  g = set(g, b);
  if (
    b.step !== "support" ||
    supportActors(g, b)[b.supportIndex] !== h ||
    !["attacker", "defender", "none"].includes(side)
  )
    throw new Error("No support decision is pending for this House");
  if (
    (h === b.attacker && side === "defender") ||
    (h === b.defender && side === "attacker")
  )
    throw new Error("A combatant cannot support against itself");
  const eligible = b.supportAreas.filter(
    (id) => owner(g, id) === h && supportCan(g, b, id),
  );
  const pledge = supportPactFor(g, h, b.area);
  if (pledge) {
    const beneficiary = pledge.beneficiary ?? pledge.proposer;
    const requested: CombatSide = beneficiary === b.attacker ? "attacker" : beneficiary === b.defender ? "defender" : "none";
    if (side === requested) g = recordPactHonored(g, pledge, h, `support:${b.area}`);
    else g = recordBetrayal(g, h, beneficiary, pledge, "withholding promised combat support");
  }
  if (!eligible.length && side !== "none")
    throw new Error("This House has no eligible supporting units");
  for (const id of eligible) {
    if (side === "none") delete b.supports[id];
    else b.supports[id] = side;
  }
  b.supportIndex++;
  return advanceSupport(g, b);
}
function handCard(g: GameState, h: HouseId, id: string) {
  return g.houses[h].hand.includes(id) ? cardById.get(id) : undefined;
}
function finishCardSelections(g: GameState, b: CombatState): GameState {
  b.pendingCard = null;
  b.step = "abilities";
  const tyrion = [b.attacker, b.defender!].find(
    (house) =>
      cardById.get(b.cards[house] ?? "")?.abilityId === "tyrion-lannister",
  );
  if (tyrion) {
    const opponent = tyrion === b.attacker ? b.defender! : b.attacker;
    const alternatives = g.houses[opponent].hand.filter(
      (card) => card !== b.cards[opponent],
    );
    if (alternatives.length) {
      if (opponent === g.player) {
        b.step = "cards";
        b.pendingCard = opponent;
        b.choices.tyrionOwner = tyrion;
        b.choices.cancelCard = b.cards[opponent] ?? "";
        return set(g, b);
      }
      b.cards[opponent] = alternatives.sort(
        (a, c) =>
          (cardById.get(c)?.combatStrength ?? 0) -
          (cardById.get(a)?.combatStrength ?? 0),
      )[0];
    } else b.cards[opponent] = "";
  }
  return enterAbilities(g, b);
}
export function chooseHouseCard(
  g: GameState,
  h: HouseId,
  id: string,
): GameState {
  const current = g.combat;
  if (
    !current ||
    current.step !== "cards" ||
    current.pendingCard !== h ||
    !handCard(g, h, id) ||
    (current.choices.aeronHouse === h && id === current.choices.aeronCard)
  )
    throw new Error("That House card cannot be played now");
  const b = cloneBattle(current);
  g = set(g, b);
  if (
    b.step !== "cards" ||
    b.pendingCard !== h ||
    !handCard(g, h, id) ||
    (b.choices.aeronHouse === h && id === b.choices.aeronCard)
  )
    throw new Error("That House card cannot be played now");
  if (b.choices.tyrionOwner && b.pendingCard === h) {
    if (id === b.choices.cancelCard)
      throw new Error("Tyrion requires a different House card");
    b.cards[h] = id;
    b.choices.cancelCard = "";
    b.choices.tyrionOwner = "";
    b.pendingCard = null;
    return enterAbilities(g, b);
  }
  b.cards[h] = id;
  const next = [b.attacker, ...(b.defender ? [b.defender] : [])].find(
    (house) => !b.cards[house],
  );
  if (next) {
    b.pendingCard = next;
    return set(g, b);
  }
  return finishCardSelections(g, b);
}
function enterAbilities(g: GameState, b: CombatState): GameState {
  b.pendingCard = null;
  const immediate: { house: HouseId; card: HouseCard }[] = [];
  for (const house of [b.attacker, ...(b.defender ? [b.defender] : [])]) {
    const card = cardById.get(b.cards[house] ?? "");
    const opponent = house === b.attacker ? b.defender : b.attacker;
    const hasQueenTarget =
      !!opponent &&
      (regions[b.area]?.adjacentTo ?? []).some(
        (id) => id !== b.from && g.orders[id] && owner(g, id) === opponent,
      );
    const hasMaceTarget =
      !!opponent &&
      activeCard(g, b, opponent)?.abilityId !== "the-blackfish" &&
      [b.from, b.area].some((id) =>
        g.areas[id].units.some(
          (unit) =>
            unit.house === opponent && unit.type === "footman" && !unit.routed,
        ),
      );
    if (
      card &&
      (["doran-martell", "aeron-damphair"].includes(card.abilityId ?? "") ||
        (card.abilityId === "queen-of-thorns" && hasQueenTarget) ||
        (card.abilityId === "mace-tyrell" && hasMaceTarget))
    )
      immediate.push({ house, card });
  }
  immediate.sort(
    (a, b) =>
      trackIndex(g, "ironThrone", a.house) -
      trackIndex(g, "ironThrone", b.house),
  );
  for (const { house: h, card } of immediate) {
    const key = `${card.abilityId}:${h}`;
    if (!b.choices[key]) {
      b.choices.activeAbility = key;
      b.choices.abilityHouse = h;
      return set(g, b);
    }
  }
  return afterAbilities(g, b);
}
export function answerCombatChoice(
  g: GameState,
  h: HouseId,
  choice: string,
): GameState {
  const current = g.combat;
  if (!current) throw new Error("No combat is active");
  const b = cloneBattle(current);
  g = set(g, b);
  if (b.step === "aftermath" && b.choices.postHouse === h) {
    const effect = b.choices.postEffect;
    if (effect === "cersei") {
      const legal = JSON.parse(b.choices.postTargets ?? "[]") as string[];
      if (choice !== "decline" && !legal.includes(choice))
        throw new Error("Choose a losing House order to remove");
      if (choice !== "decline") {
        const orders = { ...g.orders },
          orderOwners = { ...g.orderOwners };
        delete orders[choice];
        delete orderOwners[choice];
        g = { ...g, orders, orderOwners };
      }
      b.choices.cerseiResolved = "yes";
    } else if (effect === "patchface") {
      const victim = (b.choices.postVictim ?? "") as HouseId;
      if (choice !== "decline" && !g.houses[victim].hand.includes(choice))
        throw new Error("Choose a card in the opponent's hand");
      if (choice !== "decline")
        g = {
          ...g,
          houses: {
            ...g.houses,
            [victim]: {
              ...g.houses[victim],
              hand: g.houses[victim].hand.filter((id) => id !== choice),
              discard: [...g.houses[victim].discard, choice],
            },
          },
        };
      b.choices.patchfaceResolved = "yes";
    } else if (effect === "renly") {
      const legal = JSON.parse(b.choices.postTargets ?? "[]") as string[];
      if (choice !== "decline" && !legal.includes(choice))
        throw new Error("Choose one of the eligible participating Footmen");
      b.choices.renlyUpgrade = choice;
      b.choices.renlyResolved = "yes";
    }
    b.choices.postEffect = "";
    b.choices.postHouse = "";
    b.choices.postVictim = "";
    b.choices.postTargets = "[]";
    return finishBattle(g, b, b.choices.arianneBlocked === "yes");
  }
  if (b.pendingCard === h && b.choices.tyrionOwner) {
    if (!handCard(g, h, choice) || choice === b.choices.cancelCard)
      throw new Error(
        "Tyrion requires a different card from the opponent's hand",
      );
    b.cards[h] = choice;
    b.choices.cancelCard = "";
    b.choices.tyrionOwner = "";
    b.pendingCard = null;
    return enterAbilities(g, b);
  }
  const active = b.choices.activeAbility;
  if (!active || b.choices.abilityHouse !== h)
    throw new Error("No ability choice is pending for this House");
  const [ability] = active.split(":");
  const targetSide = h === b.attacker ? b.defender : b.attacker;
  if (ability === "doran-martell") {
    if (!["ironThrone", "fiefdoms", "kingsCourt"].includes(choice))
      throw new Error("Choose a valid Influence track");
    const track = choice as Track,
      rows = g.tracks[track].filter((x) => x !== targetSide);
    g = { ...g, tracks: { ...g.tracks, [track]: [...rows, targetSide!] } };
  } else if (ability === "queen-of-thorns") {
    if (choice === "decline") {
      const hasTarget = (regions[b.area]?.adjacentTo ?? []).some(
        (id) => id !== b.from && g.orders[id] && owner(g, id) === targetSide,
      );
      if (hasTarget) throw new Error("Queen of Thorns must remove an order");
    } else {
      const token = g.orders[choice];
      if (
        choice === b.from ||
        !regions[b.area]?.adjacentTo.includes(choice) ||
        !token ||
        owner(g, choice) !== targetSide
      )
        throw new Error(
          "Choose an adjacent enemy order other than the March order",
        );
      const orders = { ...g.orders };
      const orderOwners = { ...g.orderOwners };
      delete orders[choice];
      delete orderOwners[choice];
      g = { ...g, orders, orderOwners };
      delete b.supports[choice];
    }
  } else if (ability === "mace-tyrell") {
    if (choice === "decline") {
      const hasTarget =
        !!targetSide &&
        [b.from, b.area].some((id) =>
          g.areas[id].units.some(
            (unit) =>
              unit.house === targetSide &&
              unit.type === "footman" &&
              !unit.routed,
          ),
        );
      if (hasTarget) throw new Error("Mace Tyrell must destroy a Footman");
      b.choices[active] = "declined";
      b.choices.activeAbility = "";
      b.choices.abilityHouse = "";
      return enterAbilities(g, b);
    }
    const stores = choice.split("/");
    const at = stores[0],
      target = stores[1];
    if (at !== b.from && at !== b.area)
      throw new Error("Choose an attacking or defending battle area");
    if (
      owner(g, at) !== targetSide ||
      !g.areas[at].units.some(
        (u) => u.type === "footman" && u.house === targetSide && !u.routed,
      )
    )
      throw new Error("Mace must destroy an enemy Footman in the combat");
    const protectedCard =
      cardById.get(b.cards[targetSide!] ?? "")?.abilityId === "the-blackfish";
    if (!protectedCard) {
      g = {
        ...g,
        areas: {
          ...g.areas,
          [at]: {
            ...g.areas[at],
            units: removeOne(g.areas[at].units, targetSide!, "footman"),
          },
        },
      };
      if (targetSide === b.attacker && at === b.from) {
        b.attackers = removeOne(b.attackers, targetSide, "footman");
        b.attackerOriginal = removeOne(
          b.attackerOriginal,
          targetSide,
          "footman",
        );
      }
    }
  } else if (ability === "aeron-damphair") {
    if (choice !== "replace") {
      b.choices[active] = "declined";
    } else {
      if (
        g.houses[h].power < 2 ||
        !g.houses[h].hand.some((id) => id !== b.cards[h])
      )
        throw new Error("Aeron needs 2 Power and another card");
      const discardedAeron = b.cards[h]!;
      g = {
        ...g,
        houses: {
          ...g.houses,
          [h]: {
            ...g.houses[h],
            power: g.houses[h].power - 2,
            hand: g.houses[h].hand.filter((id) => id !== discardedAeron),
            discard: [...g.houses[h].discard, discardedAeron],
          },
        },
      };
      b.choices.aeronHouse = h;
      b.choices.aeronCard = discardedAeron;
      b.cards[h] = "";
      b.pendingCard = h;
      b.choices.activeAbility = "";
      b.step = "cards";
      return set(g, b);
    }
  }
  b.choices[active] = choice;
  b.choices.activeAbility = "";
  b.choices.abilityHouse = "";
  return enterAbilities(g, b);
}
function removeOne<T extends { house: HouseId; type: Unit; routed?: boolean }>(
  units: T[],
  h: HouseId,
  type: Unit,
) {
  const i = units.findIndex(
    (u) => u.house === h && u.type === type && !u.routed,
  );
  return i < 0 ? units : units.filter((_, ix) => ix !== i);
}
function afterAbilities(g: GameState, b: CombatState): GameState {
  b.step = "blade";
  b.abilityIndex = 0;
  return advanceBlade(g, b);
}
function activeCard(g: GameState, b: CombatState, h: HouseId) {
  return cardById.get(b.cards[h] ?? "");
}
function renlyUpgradeOptions(g: GameState, b: CombatState) {
  const h = b.winner;
  if (!h || activeCard(g, b, h)?.abilityId !== "renly-baratheon") return [];
  const side = h === b.attacker ? "attacker" : "defender";
  return [
    ...new Set([
      b.area,
      ...b.supportAreas.filter((id) => b.supports[id] === side),
    ]),
  ].filter((id) =>
    id === b.area &&
    h === b.attacker &&
    b.winner === b.attacker &&
    b.choices.arianneBlocked !== "yes"
      ? b.attackers.some((unit) => unit.house === h && unit.type === "footman")
      : g.areas[id].units.some(
          (unit) => unit.house === h && unit.type === "footman",
        ),
  );
}
function baseOrderMod(g: GameState, b: CombatState, h: HouseId) {
  if (h === b.attacker)
    return (
      Number(
        orderSet[g.orders[b.from]]?.modifier
          .replace("+", "")
          .replace("−", "-") ?? 0,
      ) || 0
    );
  const id = g.orders[b.area];
  if (!id || orderSet[id]?.kind !== "defense") return 0;
  const value = Number(orderSet[id].modifier.replace("+", "")) || 1;
  return activeCard(g, b, h)?.abilityId === "catelyn-stark" ? value * 2 : value;
}
function strengthTotal(g: GameState, b: CombatState, h: HouseId) {
  const defending = h === b.defender;
  const card = activeCard(g, b, h);
  const shipPenalty = [b.attacker, ...(b.defender ? [b.defender] : [])].some(
    (side) =>
      activeCard(g, b, side)?.abilityId === "salladhor-saan" &&
      b.supportAreas.some(
        (id) =>
          b.supports[id] === (side === b.attacker ? "attacker" : "defender"),
      ),
  );
  let total = (
    defending
      ? g.areas[b.area].units.filter((u) => u.house === h && !u.routed)
      : b.attackers.filter((u) => u.house === h && !u.routed)
  ).reduce(
    (n, u) => n + armyStrength(u, h, card, defending, b.area, shipPenalty),
    0,
  );
  total += baseOrderMod(g, b, h);
  if (defending)
    total += g.areas[b.area].garrison + g.areas[b.area].neutralForce;
  const printed = card?.combatStrength ?? 0;
  const opponent = h === b.attacker ? b.defender : b.attacker;
  if (
    card?.abilityId === "stannis-baratheon" &&
    opponent &&
    trackIndex(g, "ironThrone", opponent) < trackIndex(g, "ironThrone", h)
  )
    total += 1;
  else if (
    card?.abilityId === "ser-davos-seaworth" &&
    g.houses[h].discard.includes("stannis-baratheon")
  )
    total += 1;
  else if (
    card?.abilityId === "theon-greyjoy" &&
    defending &&
    ["castle", "stronghold"].includes(regions[b.area]?.castleType ?? "")
  )
    total += 1;
  else if (card?.abilityId === "davos") total += 0;
  total += printed;
  for (const id of b.supportAreas)
    if (b.supports[id] === (defending ? "defender" : "attacker"))
      total += supportValue(g, b, id, b.supports[id], h);
  return total;
}
function swords(g: GameState, b: CombatState, h: HouseId) {
  const c = activeCard(g, b, h);
  let total = c?.swords ?? 0;
  if (
    c?.abilityId === "theon-greyjoy" &&
    h === b.defender &&
    ["castle", "stronghold"].includes(regions[b.area]?.castleType ?? "")
  )
    total++;
  if (
    c?.abilityId === "asha-greyjoy" &&
    !b.supportAreas.some(
      (id) => b.supports[id] === (h === b.attacker ? "attacker" : "defender"),
    )
  )
    total += 2;
  if (c?.abilityId === "nymeria-sand" && h === b.attacker) total++;
  if (
    c?.abilityId === "ser-davos-seaworth" &&
    g.houses[h].discard.includes("stannis-baratheon")
  )
    total++;
  return total;
}
function forts(g: GameState, b: CombatState, h: HouseId) {
  const c = activeCard(g, b, h);
  let total = c?.fortifications ?? 0;
  if (
    c?.abilityId === "asha-greyjoy" &&
    !b.supportAreas.some(
      (id) => b.supports[id] === (h === b.attacker ? "attacker" : "defender"),
    )
  )
    total++;
  if (c?.abilityId === "nymeria-sand" && h === b.defender) total++;
  return total;
}
function bladeHolders(g: GameState, b: CombatState) {
  if (g.valyrianBladeExhausted) return [];
  return [b.attacker, ...(b.defender ? [b.defender] : [])].filter(
    (h) => trackIndex(g, "fiefdoms", h) === 0 && !b.bladeUsed[h],
  );
}
function advanceBlade(g: GameState, b: CombatState): GameState {
  const holders = bladeHolders(g, b);
  for (let i = b.abilityIndex; i < holders.length; i++) {
    const h = holders[i];
    if (h === g.player) {
      b.abilityIndex = i;
      return set(g, b);
    }
    const use = shouldUseValyrianBlade(g, b, h);
    b.bladeUsed[h] = true;
    if (use) {
      b.choices.bladeBonus = h;
      g = { ...g, valyrianBladeExhausted: true };
    }
    const englishHouse = housesData.find((house) => house.id === h)?.name ?? h;
    const hebrewHouse: Record<HouseId, string> = { stark: "סטארק", lannister: "לאניסטר", greyjoy: "גרייג'וי", baratheon: "באראתיאון", tyrell: "טיירל", martell: "מארטל" };
    g = { ...g, decisionAnnouncement: { en: `${englishHouse} (Valyrian Steel Blade holder) ${use ? "used" : "saved"} the Blade in combat.`, he: `בית ${hebrewHouse[h]} (מחזיק להב הפלדה הוולריאנית) ${use ? "השתמש" : "שמר"} בלהב בקרב.` } };
    b.abilityIndex = i + 1;
  }
  return resolveBattle(g, b);
}
export function useValyrianBlade(
  g: GameState,
  h: HouseId,
  use: boolean,
): GameState {
  const current = g.combat;
  if (
    !current ||
    current.step !== "blade" ||
    bladeHolders(g, current)[current.abilityIndex] !== h
  )
    throw new Error("No Valyrian Steel Blade decision is pending");
  const b = cloneBattle(current);
  g = set(g, b);
  b.bladeUsed[h] = use;
  b.abilityIndex++;
  if (use) b.choices.bladeBonus = h;
  return advanceBlade(
    { ...g, valyrianBladeExhausted: use ? true : g.valyrianBladeExhausted },
    b,
  );
}
function resolveNeutral(g: GameState, b: CombatState): GameState {
  const attacker =
    strengthTotal(g, b, b.attacker) +
    (b.choices.bladeBonus === b.attacker ? 1 : 0);
  const opposing = b.supportAreas
    .filter((id) => b.supports[id] === "defender")
    .reduce((n, id) => n + supportValue(g, b, id, "defender"), 0);
  const winning =
    attacker >=
    g.areas[b.area].neutralForce + g.areas[b.area].garrison + opposing;
  b.winner = winning ? b.attacker : null;
  b.neutralWon = winning;
  return finishBattle(g, b);
}
function resolveBattle(g: GameState, b: CombatState): GameState {
  if (!b.defender) return resolveNeutral(g, b);
  let a = strengthTotal(g, b, b.attacker),
    d = strengthTotal(g, b, b.defender);
  if (b.choices.bladeBonus === b.attacker) a++;
  if (b.choices.bladeBonus === b.defender) d++;
  if (activeCard(g, b, b.defender)?.abilityId === "balon-greyjoy")
    a -= activeCard(g, b, b.attacker)?.combatStrength ?? 0;
  if (activeCard(g, b, b.attacker)?.abilityId === "balon-greyjoy")
    d -= activeCard(g, b, b.defender)?.combatStrength ?? 0;
  const win =
    a === d
      ? trackIndex(g, "fiefdoms", b.attacker) <
        trackIndex(g, "fiefdoms", b.defender)
        ? b.attacker
        : b.defender
      : a > d
        ? b.attacker
        : b.defender;
  b.winner = win;
  const loser = win === b.attacker ? b.defender : b.attacker;
  const blackfish = activeCard(g, b, loser)?.abilityId === "the-blackfish";
  const unitRows =
    loser === b.defender
      ? g.areas[b.area].units.filter(
          (u) => u.house === loser && u.type !== "siege-engine" && !u.routed,
        )
      : b.attackers.filter(
          (u) => u.house === loser && u.type !== "siege-engine" && !u.routed,
        );
  const casualties = blackfish
    ? 0
    : Math.min(
        unitRows.length,
        Math.max(0, swords(g, b, win) - forts(g, b, loser)),
      );
  b.casualties[loser] = casualties;
  b.step = "casualties";
  if (loser !== g.player)
    return chooseCasualties(g, loser, autoCasualtyUnits(g, b, loser));
  return set(g, b);
}
function autoCasualtyUnits(g: GameState, b: CombatState, h: HouseId): string {
  const defending = h === b.defender;
  const units = defending
    ? g.areas[b.area].units.filter((u) => u.house === h && !u.routed)
    : b.attackers.filter((u) => u.house === h && !u.routed);
  return units
    .filter((u) => u.type !== "siege-engine")
    .sort((a, c) => {
      const value = (type: Unit) => type === "footman" ? 0 : type === "ship" ? 1 : type === "knight" ? 2 : 3;
      return value(a.type) - value(c.type);
    })
    .slice(0, b.casualties[h] ?? 0)
    .map((u) => `${u.type}:${u.house}`)
    .join(",");
}
function adjustCardPiles(g: GameState, b: CombatState): GameState {
  let houses = { ...g.houses };
  for (const h of [b.attacker, ...(b.defender ? [b.defender] : [])]) {
    const id = b.cards[h];
    if (!id) continue;
    const old = houses[h],
      hand = old.hand.filter((x) => x !== id),
      discard = [...old.discard, id];
    houses[h] =
      hand.length === 0
        ? { ...old, hand: old.discard, discard: [id] }
        : { ...old, hand, discard };
  }
  const winner = b.winner;
  if (winner && activeCard(g, b, winner)?.abilityId === "tywin-lannister")
    houses[winner] = {
      ...houses[winner],
      power: Math.min(20, houses[winner].power + 2),
    };
  const loser =
    b.defender && winner
      ? winner === b.attacker
        ? b.defender
        : b.attacker
      : null;
  if (loser && activeCard(g, b, loser)?.abilityId === "roose-bolton")
    houses[loser] = {
      ...houses[loser],
      hand: [...houses[loser].hand, ...houses[loser].discard],
      discard: [],
    };
  return { ...g, houses };
}
function chooseCasualties(
  g: GameState,
  h: HouseId,
  selected: string,
): GameState {
  const b = cloneBattle(g.combat!);
  g = set(g, b);
  const qty = b.casualties[h] ?? 0;
  const rows = selected ? selected.split(",") : [];
  if (rows.length !== qty)
    throw new Error(`Select exactly ${qty} Sword casualties`);
  const defender = h === b.defender;
  const eligible = defender
    ? g.areas[b.area].units.filter(
        (u) => u.house === h && !u.routed && u.type !== "siege-engine",
      )
    : b.attackers.filter(
        (u) => u.house === h && !u.routed && u.type !== "siege-engine",
      );
  for (const key of rows) {
    const type = key.split(":")[0] as Unit;
    const index = eligible.findIndex(
      (u) => u.type === type && u.type !== "siege-engine",
    );
    if (index < 0) throw new Error("A casualty selection is not available");
    eligible.splice(index, 1);
  }
  const destroyed = new Map<string, number>();
  for (const row of rows) destroyed.set(row, (destroyed.get(row) ?? 0) + 1);
  const remove = (u: { type: Unit }) => {
    const k = `${u.type}:${h}`;
    const count = destroyed.get(k) ?? 0;
    if (count > 0) {
      destroyed.set(k, count - 1);
      return false;
    }
    return true;
  };
  let areas = g.areas;
  if (defender)
    areas = {
      ...areas,
      [b.area]: {
        ...areas[b.area],
        units: areas[b.area].units.filter((u) => u.house !== h || remove(u)),
      },
    };
  else b.attackers = b.attackers.filter((u) => u.house !== h || remove(u));
  // Siege engines on the losing side are destroyed automatically and cannot absorb Sword casualties.
  if (defender)
    areas = {
      ...areas,
      [b.area]: {
        ...areas[b.area],
        units: areas[b.area].units.filter(
          (u) => u.house !== h || u.type !== "siege-engine",
        ),
      },
    };
  else
    b.attackers = b.attackers.filter(
      (u) => u.house !== h || u.type !== "siege-engine",
    );
  g = { ...g, areas };
  b.choices.casualtiesDone = "yes";
  return afterCasualties(g, b);
}
function afterCasualties(g: GameState, b: CombatState): GameState {
  const arianne =
    !!b.defender &&
    b.winner === b.attacker &&
    activeCard(g, b, b.defender)?.abilityId === "arianne-martell";
  const defenderLost = !!b.defender && b.winner === b.attacker;
  const robbDefending =
    !!b.defender &&
    b.winner === b.defender &&
    activeCard(g, b, b.defender)?.abilityId === "robb-stark";
  if (defenderLost || robbDefending) {
    b.retreatingHouse = defenderLost ? b.defender! : b.attacker;
    b.retreatChooser = defenderLost
      ? activeCard(g, b, b.attacker)?.abilityId === "robb-stark"
        ? b.attacker
        : b.defender!
      : b.defender!;
    b.choices.arianneBlocked = arianne ? "yes" : "";
    const options = retreatOptions(g, b, b.retreatingHouse);
    if (b.retreatChooser === g.player && options.length) {
      b.step = "retreat";
      return set(g, b);
    }
    b.retreatTo = options[0];
  }
  return finishBattle(g, b, arianne);
}
export function chooseCasualtiesForCombat(
  g: GameState,
  h: HouseId,
  units: string[],
): GameState {
  if (!g.combat || g.combat.step !== "casualties" || h !== g.player)
    throw new Error("No casualty choice is pending");
  return chooseCasualties(g, h, units.join(","));
}
function transportConnects(g: GameState, from: string, to: string, h: HouseId) {
  if (regions[from]?.type !== "land" || regions[to]?.type !== "land")
    return false;
  const hasShips = (id: string) =>
    g.areas[id]?.units.some((unit) => unit.house === h && unit.type === "ship");
  const seen = new Set(
    regions[from].adjacentTo.filter(
      (id) => regions[id]?.type === "sea" && hasShips(id),
    ),
  );
  const queue = [...seen];
  while (queue.length) {
    const sea = queue.shift()!;
    if (regions[to].adjacentTo.includes(sea)) return true;
    for (const next of regions[sea].adjacentTo)
      if (regions[next]?.type === "sea" && !seen.has(next) && hasShips(next)) {
        seen.add(next);
        queue.push(next);
      }
  }
  return false;
}
function retreatingUnits(g: GameState, b: CombatState, h: HouseId) {
  return h === b.defender
    ? g.areas[b.area].units.filter(
        (u) => u.house === h && !u.routed && u.type !== "siege-engine",
      )
    : b.attackers.filter(
        (u) => u.house === h && !u.routed && u.type !== "siege-engine",
      );
}
function withinSupply(g: GameState, h: HouseId, sizes: number[]) {
  const limits = armyLimits[
    Math.max(0, Math.min(6, g.houses[h].supply) - 1)
  ] ?? [2, 2];
  const armies = sizes.filter((size) => size >= 2).sort((a, b) => b - a);
  return (
    armies.length <= limits.length &&
    armies.every((size, i) => size <= limits[i])
  );
}
export function retreatLossesNeeded(
  g: GameState,
  b: CombatState,
  h: HouseId,
  to: string,
): number {
  const groupSize = retreatingUnits(g, b, h).length;
  const ids = mapData
    .filter((region) => region.type === "land" || region.type === "sea")
    .map((region) => region.id)
    .filter((id) => id !== b.area);
  const movingFromCount = h === b.attacker ? b.attackerOriginal.length : 0;
  const existingSizes = ids.map((id) =>
    Math.max(
      0,
      g.areas[id].units.filter((unit) => unit.house === h).length -
        (id === b.from ? movingFromCount : 0),
    ),
  );
  const destinationUnits =
    g.areas[to].units.filter((unit) => unit.house === h).length -
    (to === b.from ? movingFromCount : 0);
  for (let losses = 0; losses <= groupSize; losses++) {
    const sizes = ids.map((id, i) =>
      id === to ? destinationUnits + groupSize - losses : existingSizes[i],
    );
    if (withinSupply(g, h, sizes)) return losses;
  }
  return groupSize;
}
export function retreatOptions(
  g: GameState,
  b = g.combat!,
  h = b.retreatingHouse ?? b.defender!,
): string[] {
  if (!b) return [];
  const territory = regions[b.area],
    units = retreatingUnits(g, b, h),
    unitType = units[0]?.type;
  if (!territory || !unitType) return [];
  const sea = unitType === "ship";
  const robbChoosesAttackerRetreat =
    h === b.attacker &&
    b.retreatChooser === b.defender &&
    !!b.defender &&
    activeCard(g, b, b.defender)?.abilityId === "robb-stark";
  const options = mapData
    .filter((region) => {
      const id = region.id;
      if (sea ? region.type !== "sea" : region.type !== "land") return false;
      if (robbChoosesAttackerRetreat && id === b.from) return true;
      if (id === b.from) return false;
      const direct = territory.adjacentTo.includes(id);
      const transported =
        !sea && region.type === "land" && transportConnects(g, b.area, id, h);
      if (!direct && !transported) return false;
      const area = g.areas[id];
      const areaOwner = owner(g, id);
      if (robbChoosesAttackerRetreat) {
        if (
          area.units.some((unit) => unit.house !== b.attacker) ||
          (areaOwner !== null && areaOwner !== b.attacker)
        )
          return false;
      } else if (
        area.units.some((unit) => unit.house !== h) ||
        (areaOwner !== null && areaOwner !== h)
      )
        return false;
      return true;
    })
    .map((region) => region.id);
  if (!options.length) return [];
  const losses = options.map((id) => retreatLossesNeeded(g, b, h, id));
  const bestLosses = Math.min(...losses);
  return options.filter((_, index) =>
    robbChoosesAttackerRetreat
      ? losses[index] === 0
      : losses[index] === bestLosses,
  );
}
export function chooseRetreat(g: GameState, h: HouseId, to: string): GameState {
  const current = g.combat;
  const chooser = current?.retreatChooser ?? current?.defender;
  const retreatingHouse = current?.retreatingHouse ?? current?.defender;
  if (
    !current ||
    current.step !== "retreat" ||
    h !== g.player ||
    chooser !== h ||
    !retreatingHouse ||
    !retreatOptions(g, current, retreatingHouse).includes(to)
  )
    throw new Error("Choose a legal retreat area");
  const b = cloneBattle(current);
  g = set(g, b);
  b.retreatTo = to;
  b.retreatingHouse = retreatingHouse;
  b.retreatLosses = retreatLossesNeeded(g, b, retreatingHouse, to);
  if (b.retreatLosses > 0) {
    b.step = "retreatCasualties";
    return set(g, b);
  }
  return finishBattle(g, b, b.choices.arianneBlocked === "yes");
}
function applyRetreatCasualties(
  g: GameState,
  b: CombatState,
  h: HouseId,
  units: string[],
): GameState {
  const qty = b.retreatLosses ?? 0;
  if (units.length !== qty)
    throw new Error(`Select exactly ${qty} retreat casualties`);
  const eligible = retreatingUnits(g, b, h).map((u) => ({ ...u }));
  for (const key of units) {
    const type = key.split(":")[0] as Unit;
    const index = eligible.findIndex((u) => u.type === type);
    if (index < 0) throw new Error("A retreat casualty is not available");
    eligible.splice(index, 1);
  }
  const destroyed = new Map<string, number>();
  for (const key of units) destroyed.set(key, (destroyed.get(key) ?? 0) + 1);
  const area = g.areas[b.area];
  const remaining = area.units.filter((unit) => {
    if (unit.house !== h || unit.routed || unit.type === "siege-engine")
      return true;
    const key = `${unit.type}:${h}`;
    const count = destroyed.get(key) ?? 0;
    if (count > 0) {
      destroyed.set(key, count - 1);
      return false;
    }
    return true;
  });
  g = {
    ...g,
    areas: { ...g.areas, [b.area]: { ...area, units: remaining } },
  };
  b.retreatLosses = 0;
  return finishBattle(set(g, b), b, b.choices.arianneBlocked === "yes");
}
export function chooseRetreatCasualtiesForCombat(
  g: GameState,
  h: HouseId,
  units: string[],
): GameState {
  const current = g.combat;
  if (
    !current ||
    current.step !== "retreatCasualties" ||
    current.defender !== h ||
    h !== g.player
  )
    throw new Error("No retreat supply casualties are pending");
  return applyRetreatCasualties(g, cloneBattle(current), h, units);
}
function finishBattle(
  g: GameState,
  b: CombatState,
  arianne = false,
): GameState {
  if (b.choices.pilesAdjusted !== "yes") {
    g = adjustCardPiles(g, b);
    b.choices.pilesAdjusted = "yes";
  }
  const winner = b.winner;
  if (
    winner &&
    activeCard(g, b, winner)?.abilityId === "cersei-lannister" &&
    b.choices.cerseiResolved !== "yes"
  ) {
    const loser = winner === b.attacker ? b.defender : b.attacker;
    const legal = loser
      ? Object.keys(g.orders).filter((id) => g.orderOwners?.[id] === loser)
      : [];
    if (legal.length) {
      if (winner === g.player) {
        b.step = "aftermath";
        b.choices.postEffect = "cersei";
        b.choices.postHouse = winner;
        b.choices.postVictim = loser ?? "";
        b.choices.postTargets = JSON.stringify(legal);
        return set(g, b);
      }
      const orders = { ...g.orders },
        orderOwners = { ...g.orderOwners };
      delete orders[legal[0]];
      delete orderOwners[legal[0]];
      g = { ...g, orders, orderOwners };
    }
    b.choices.cerseiResolved = "yes";
  }
  for (const h of [b.attacker, ...(b.defender ? [b.defender] : [])]) {
    if (
      activeCard(g, b, h)?.abilityId !== "patchface" ||
      b.choices.patchfaceResolved === "yes"
    )
      continue;
    const victim = h === b.attacker ? b.defender : b.attacker;
    if (!victim || !g.houses[victim].hand.length) {
      b.choices.patchfaceResolved = "yes";
      continue;
    }
    if (h === g.player) {
      b.step = "aftermath";
      b.choices.postEffect = "patchface";
      b.choices.postHouse = h;
      b.choices.postVictim = victim;
      b.choices.postTargets = "[]";
      return set(g, b);
    }
    const id = g.houses[victim].hand[0];
    g = {
      ...g,
      houses: {
        ...g.houses,
        [victim]: {
          ...g.houses[victim],
          hand: g.houses[victim].hand.slice(1),
          discard: [...g.houses[victim].discard, id],
        },
      },
    };
    b.choices.patchfaceResolved = "yes";
  }
  if (b.choices.renlyResolved !== "yes") {
    const options = renlyUpgradeOptions(g, b);
    if (options.length && b.winner === g.player) {
      b.step = "aftermath";
      b.choices.postEffect = "renly";
      b.choices.postHouse = b.winner;
      b.choices.postTargets = JSON.stringify(options);
      return set(g, b);
    }
    b.choices.renlyUpgrade = options[0] ?? "decline";
    b.choices.renlyResolved = "yes";
  }
  let areas = { ...g.areas },
    orders = { ...g.orders },
    orderOwners = { ...g.orderOwners },
    turn = {
      ...(g.turn ?? {
        resolvedRaids: [],
        resolvedMarches: [],
        resolvedPower: [],
        combatUsed: [],
      }),
    };
  const source = areas[b.from],
    target = areas[b.area];
  const won = b.winner === b.attacker;
  const originalCounts = new Map<Unit, number>();
  for (const u of b.attackerOriginal)
    originalCounts.set(u.type, (originalCounts.get(u.type) ?? 0) + 1);
  const leftBehind = new Map<Unit, number>();
  for (const [type, count] of originalCounts) {
    const all = source.units.filter(
      (u) => u.house === b.attacker && u.type === type,
    ).length;
    leftBehind.set(type, Math.max(0, all - count));
  }
  let remaining = source.units.filter((u) => {
    if (u.house !== b.attacker || !originalCounts.has(u.type)) return true;
    const keep = leftBehind.get(u.type) ?? 0;
    if (keep > 0) {
      leftBehind.set(u.type, keep - 1);
      return true;
    }
    return false;
  });
  const survivors = b.attackers.filter((u) => u.house === b.attacker);
  const attackerRetreatChosen =
    !won && b.retreatingHouse === b.attacker && !!b.retreatTo;
  if ((!won && !attackerRetreatChosen) || arianne)
    remaining = [
      ...remaining,
      ...survivors.map((unit) => (won ? unit : { ...unit, routed: true })),
    ];
  areas[b.from] = { ...source, units: remaining };
  let houses = g.houses;
  if (
    won &&
    !arianne &&
    remaining.length === 0 &&
    regions[b.from]?.type === "land" &&
    !regions[b.from].houseHome
  ) {
    areas[b.from] = {
      ...areas[b.from],
      controlToken: b.fromPowerToken ? b.attacker : null,
    };
    if (b.choices.sourcePowerSpent === "yes")
      houses = {
        ...houses,
        [b.attacker]: {
          ...houses[b.attacker],
          power: houses[b.attacker].power - 1,
        },
      };
  }
  const defenders = target.units.filter((u) => u.house === b.defender);
  let targetUnits =
    won && b.defender
      ? target.units.filter((u) => u.house !== b.defender)
      : [...target.units];
  if (won && !arianne) targetUnits.push(...survivors);
  if (won && b.defender) {
    const surviving = defenders
      .filter((u) => !u.routed)
      .map((u) => ({ ...u, routed: true }));
    const dest = b.retreatTo;
    if (dest)
      areas[dest] = {
        ...areas[dest],
        units: [...areas[dest].units, ...surviving],
      };
    else targetUnits = targetUnits.filter((u) => u.house !== b.defender);
  }
  if (attackerRetreatChosen && b.retreatTo) {
    areas[b.retreatTo] = {
      ...areas[b.retreatTo],
      units: [
        ...areas[b.retreatTo].units,
        ...survivors.map((unit) => ({ ...unit, routed: true })),
      ],
    };
  }
  areas[b.area] = {
    ...target,
    units: targetUnits,
    ...(won && !arianne
      ? { controlToken: b.attacker, neutralForce: 0, garrison: 0 }
      : {}),
  };
  if (!b.defender && won)
    areas[b.area] = {
      ...areas[b.area],
      controlToken: b.attacker,
      neutralForce: 0,
      garrison: 0,
    };
  if (b.defender && target.garrison > 0 && won && !arianne)
    areas[b.area] = { ...areas[b.area], garrison: 0 };
  if (won && !arianne && regions[b.area]?.type === "land")
    for (const port of mapData.filter(
      (r) => r.type === "port" && r.parentLand === b.area,
    ))
      areas[port.id] = {
        ...areas[port.id],
        units: areas[port.id].units.map((u) =>
          u.type === "ship" ? { ...u, house: b.attacker } : u,
        ),
      };
  if (
    won &&
    !arianne &&
    activeCard(g, b, b.attacker)?.abilityId === "ser-loras-tyrell"
  ) {
    const marchId = orders[b.from];
    delete orders[b.from];
    delete orderOwners[b.from];
    if (marchId) {
      orders[b.area] = marchId;
      orderOwners[b.area] = b.attacker;
      turn.resolvedMarches = turn.resolvedMarches.filter((id) => id !== b.area);
    }
  } else {
    delete orders[b.from];
    delete orderOwners[b.from];
  }
  if (
    b.defender &&
    won &&
    orders[b.area] &&
    orderOwners[b.area] === b.defender
  ) {
    delete orders[b.area];
    delete orderOwners[b.area];
  }
  for (const id of Object.keys(orders))
    if (!areas[id]?.units.length) {
      delete orders[id];
      delete orderOwners[id];
    }
  turn.combatUsed = [...new Set([...turn.combatUsed, b.from])];
  turn.resolvedMarches = [...new Set([...turn.resolvedMarches, b.from])];
  let next: GameState = {
    ...g,
    areas,
    orders,
    orderOwners,
    turn,
    combat: undefined,
    phase: "marches",
  };
  const winHouse = b.winner;
  const upgradeAt = b.choices.renlyUpgrade;
  if (
    winHouse &&
    upgradeAt &&
    upgradeAt !== "decline" &&
    activeCard(g, b, winHouse)?.abilityId === "renly-baratheon"
  ) {
    const units = [...areas[upgradeAt].units];
    const index = units.findIndex(
      (unit) => unit.house === winHouse && unit.type === "footman",
    );
    if (index >= 0) {
      units[index] = { ...units[index], type: "knight" };
      areas[upgradeAt] = { ...areas[upgradeAt], units };
    }
  }
  const checked = checkVictory(next, b.attacker);
  if (checked.phase === "gameOver") return checked;
  return advanceActionStep(next);
}
export function autoResolveCombat(g: GameState): GameState {
  let next = g;
  for (
    let safety = 0;
    safety < 80 && next.combat && next.phase === "combat";
    safety++
  ) {
    const b = cloneBattle(next.combat);
    next = set(next, b);
    if (b.step === "support") {
      const h = supportActors(next, b)[b.supportIndex];
      if (!h) break;
      const eligible = b.supportAreas.filter(
        (id) => owner(next, id) === h && supportCan(next, b, id),
      );
      if (h === next.player && eligible.length) break;
      const side: CombatSide = eligible.length ? chooseCombatSupport(next, b, h) : "none";
      next = chooseSupport(next, h, side);
    } else if (b.step === "cards") {
      const h = b.pendingCard;
      if (!h || h === next.player) break;
      const card = chooseCombatCard(next, b, h);
      if (!card) break;
      next = chooseHouseCard(next, h, card);
      if (
        next.combat?.pendingCard &&
        next.combat.choices.tyrionOwner &&
        next.combat.pendingCard !== next.player
      ) {
        const defender = next.combat.pendingCard;
        const replacementState = { ...next, houses: { ...next.houses, [defender]: { ...next.houses[defender], hand: next.houses[defender].hand.filter((id) => id !== next.combat?.choices.cancelCard) } } };
        const replacement = chooseCombatCard(replacementState, next.combat, defender);
        if (replacement) next = answerCombatChoice(next, defender, replacement);
      }
    } else if (b.step === "abilities") {
      const h = b.choices.abilityHouse as HouseId;
      if (!h || h === next.player) break;
      const active = b.choices.activeAbility;
      if (!active) {
        next = afterAbilities(next, b);
        continue;
      }
      const ability = active.split(":")[0];
      let choice = "decline";
      if (ability === "doran-martell") {
        const opponent = h === b.attacker ? b.defender : b.attacker;
        if (opponent) choice = chooseDoranTrack(next, opponent);
      } else if (ability === "queen-of-thorns") {
        const targets = (mapData.find((region) => region.id === b.area)?.adjacentTo ?? []).filter((id) => id !== b.from && owner(next, id) !== h && next.orders[id]);
        choice = chooseDisruptiveOrder(next, targets) ?? "decline";
      }
      else if (ability === "mace-tyrell") {
        const target = h === b.attacker ? b.defender : b.attacker;
        const at = [b.from, b.area].find(
          (id) =>
            owner(next, id) === target &&
            next.areas[id].units.some(
              (u) => u.house === target && u.type === "footman",
            ),
        );
        choice = at ? `${at}/${target}` : "decline";
      }
      next = answerCombatChoice(next, h, choice);
    } else if (b.step === "blade") {
      const h = bladeHolders(next, b)[b.abilityIndex];
      if (!h) {
        next = resolveBattle(next, b);
        continue;
      }
      if (h === next.player) break;
      next = useValyrianBlade(next, h, shouldUseValyrianBlade(next, b, h));
    } else if (b.step === "casualties") {
      const h = b.winner === b.attacker ? b.defender : b.attacker;
      if (!h || h === next.player) break;
      next = chooseCasualties(next, h, autoCasualtyUnits(next, b, h));
    } else if (b.step === "aftermath") {
      const h = b.choices.postHouse as HouseId;
      if (!h || h === next.player) break;
      const effect = b.choices.postEffect;
      let choice = "decline";
      if (effect === "cersei")
        choice = chooseDisruptiveOrder(next, JSON.parse(b.choices.postTargets ?? "[]") as string[]) ?? "decline";
      if (effect === "patchface")
        choice = chooseCardToDiscard(next, b.choices.postVictim as HouseId) ?? "decline";
      if (effect === "renly")
        choice =
          (JSON.parse(b.choices.postTargets ?? "[]") as string[])[0] ??
          "decline";
      next = answerCombatChoice(next, h, choice);
    } else if (b.step === "retreat") {
      const chooser = b.retreatChooser ?? b.defender!;
      if (chooser === next.player) break;
      const retreatingHouse = b.retreatingHouse ?? b.defender!;
      const to = chooseRetreatDestination(next, retreatingHouse, retreatOptions(next, b, retreatingHouse));
      b.retreatTo = to;
      b.retreatingHouse = retreatingHouse;
      b.retreatLosses = to
        ? retreatLossesNeeded(next, b, retreatingHouse, to)
        : 0;
      if (b.retreatLosses > 0) {
        b.step = "retreatCasualties";
        next = set(next, b);
      } else next = finishBattle(next, b, b.choices.arianneBlocked === "yes");
    } else if (b.step === "retreatCasualties") {
      const h = b.defender!;
      if (h === next.player) break;
      const losses = b.retreatLosses ?? 0;
      const units = retreatingUnits(next, b, h)
        .sort((a, c) => (a.type === "footman" ? 0 : a.type === "ship" ? 1 : a.type === "knight" ? 2 : 3) - (c.type === "footman" ? 0 : c.type === "ship" ? 1 : c.type === "knight" ? 2 : 3))
        .slice(0, losses)
        .map((u) => `${u.type}:${h}`);
      next = applyRetreatCasualties(next, b, h, units);
    }
  }
  return next;
}
export function combatNeedsHumanInput(g: GameState): boolean {
  const b = g.combat;
  if (!b || g.phase !== "combat") return false;
  if (b.step === "support") {
    const h = supportActors(g, b)[b.supportIndex];
    return (
      h === g.player &&
      b.supportAreas.some((id) => owner(g, id) === h && supportCan(g, b, id))
    );
  }
  if (b.step === "cards") return b.pendingCard === g.player;
  if (b.step === "abilities") return b.choices.abilityHouse === g.player;
  if (b.step === "blade")
    return bladeHolders(g, b)[b.abilityIndex] === g.player;
  if (b.step === "casualties")
    return (b.winner === b.attacker ? b.defender : b.attacker) === g.player;
  if (b.step === "aftermath") return b.choices.postHouse === g.player;
  if (b.step === "retreatCasualties") return b.defender === g.player;
  return (b.retreatChooser ?? b.defender) === g.player;
}
export function combatTotals(g: GameState) {
  const b = g.combat;
  if (!b) return null;
  const total = (h: HouseId) =>
    strengthTotal(g, b, h) + (b.choices.bladeBonus === h ? 1 : 0);
  let attacker = total(b.attacker);
  let defender = b.defender
    ? total(b.defender)
    : g.areas[b.area].neutralForce + g.areas[b.area].garrison;
  if (b.defender && activeCard(g, b, b.defender)?.abilityId === "balon-greyjoy")
    attacker -= activeCard(g, b, b.attacker)?.combatStrength ?? 0;
  if (b.defender && activeCard(g, b, b.attacker)?.abilityId === "balon-greyjoy")
    defender -= activeCard(g, b, b.defender)?.combatStrength ?? 0;
  return {
    attacker,
    defender,
    attackerSwords: swords(g, b, b.attacker),
    defenderSwords: b.defender ? swords(g, b, b.defender) : 0,
    attackerFortifications: forts(g, b, b.attacker),
    defenderFortifications: b.defender ? forts(g, b, b.defender) : 0,
  };
}
export function combatHouseCards(h: HouseId) {
  return housesData.find((row) => row.id === h)!.cards;
}
