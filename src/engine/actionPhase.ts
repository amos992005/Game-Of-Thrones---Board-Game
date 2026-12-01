import { armyLimits } from "../data/westerosData";
import { mapData } from "../data/mapData";
import type { GameState, HouseId, Unit } from "../types/game";
import { orderSet } from "./planning";
import { advanceActionStep, pendingOrders } from "./gameLoop";
import { checkVictory } from "./victory";
import { beginCombat } from "./combat";
import { chooseMarchDestination } from "./ai";
import { nonAggressionPactFor, recordActionPactViolation, recordBetrayal, recordPactHonored, shouldHonorPact } from "./diplomacy";

const byId = Object.fromEntries(mapData.map((r) => [r.id, r]));
const ownerAt = (g: GameState, area: string) =>
  (g.phase === "raven" ||
  g.phase === "raids" ||
  g.phase === "marches" ||
  g.phase === "power"
    ? g.orderOwners?.[area]
    : undefined) ??
  g.areas[area]?.units[0]?.house ??
  g.areas[area]?.controlToken ??
  (byId[area]?.type === "land" ? byId[area].houseHome : null);
const orderKind = (g: GameState, area: string) =>
  g.orders[area] ? orderSet[g.orders[area]].kind : null;
const withResolved = (
  g: GameState,
  kind: "raid" | "march" | "powerOrder",
  area: string,
): GameState => {
  const key =
    kind === "raid"
      ? "resolvedRaids"
      : kind === "march"
        ? "resolvedMarches"
        : "resolvedPower";
  const turn = g.turn ?? {
    resolvedRaids: [],
    resolvedMarches: [],
    resolvedPower: [],
    combatUsed: [],
  };
  return { ...g, decisionAnnouncement: undefined, turn: { ...turn, [key]: [...new Set([...turn[key], area])] } };
};
const after = (g: GameState) => advanceActionStep(g);
const adjacent = (a: string, b: string) =>
  byId[a]?.adjacentTo.includes(b) ?? false;

function shipBridge(g: GameState, from: string, to: string, house: HouseId) {
  const start = byId[from],
    end = byId[to];
  if (!start || !end || start.type !== "land" || end.type !== "land")
    return false;
  const ships = (id: string) =>
    g.areas[id].units.some((u) => u.house === house && u.type === "ship");
  const seen = new Set(
    start.adjacentTo.filter((id) => byId[id]?.type === "sea" && ships(id)),
  );
  const queue = [...seen];
  while (queue.length) {
    const sea = queue.shift()!;
    if (end.adjacentTo.includes(sea)) return true;
    for (const next of byId[sea].adjacentTo)
      if (byId[next]?.type === "sea" && !seen.has(next) && ships(next)) {
        seen.add(next);
        queue.push(next);
      }
  }
  return false;
}
export function raidTargets(g: GameState, area: string) {
  if (orderKind(g, area) !== "raid") return [];
  const house = g.orderOwners?.[area];
  if (!house) return [];
  const starred = g.orders[area].endsWith("Star");
  return byId[area].adjacentTo.filter((id) => {
    const r = byId[id],
      defender = ownerAt(g, id),
      kind = orderKind(g, id);
    if (!r || !defender || defender === house) return false;
    if (!(
      kind === "raid" ||
      kind === "support" ||
      kind === "powerOrder" ||
      (starred && kind === "defense")
    ))
      return false;
    return byId[area].type === "land"
      ? r.type === "land" || r.type === "port"
      : byId[area].type === "sea"
        ? r.type === "sea" || r.type === "port"
        : r.type === "land" || r.type === "sea";
  });
}
export function resolveRaid(
  g: GameState,
  area: string,
  target?: string,
): GameState {
  if (g.phase !== "raids") throw new Error("Raid resolution is not active");
  if (pendingOrders(g, "raid")[0]?.[0] !== area)
    throw new Error("Resolve Raid orders in Iron Throne order");
  if (target && !raidTargets(g, area).includes(target))
    throw new Error("Illegal raid target");
  const actor = g.orderOwners?.[area];
  if (!actor) throw new Error("Raid order has no owner");
  const victim = target ? ownerAt(g, target) : null;
  const protectedPact = target ? nonAggressionPactFor(g, actor, target) : undefined;
  const approvedBetrayal = !!protectedPact && g.pendingPactDecision?.pactId === protectedPact.id && g.pendingPactDecision.approved;
  if (protectedPact && victim && victim !== actor && actor === g.player && !approvedBetrayal) {
    return { ...g, pendingPactDecision: {
      pactId: protectedPact.id, actor, counterpart: protectedPact.proposer === actor ? protectedPact.recipient : protectedPact.proposer,
      kind: "raid", orderArea: area, targetArea: target!,
    } };
  }
  if (approvedBetrayal) g = { ...g, pendingPactDecision: undefined };
  if (protectedPact && victim && victim !== actor && actor !== g.player && shouldHonorPact(g, protectedPact, actor)) {
    return after(withResolved(recordPactHonored(g, protectedPact, actor, `raid:${target}`), "raid", area));
  }
  let houses = g.houses;
  if (victim && orderKind(g, target!) === "powerOrder")
    houses = {
      ...houses,
      [victim]: {
        ...houses[victim],
        power: Math.max(0, houses[victim].power - 1),
      },
      [actor]: {
        ...houses[actor],
        power: Math.min(20, houses[actor].power + 1),
      },
    };
  let orders = g.orders;
  if (target && victim) {
    orders = { ...g.orders };
    delete orders[target];
  }
  let next = after(withResolved({ ...g, houses, orders }, "raid", area));
  if (target && victim && victim !== actor && actor !== g.player) next = recordActionPactViolation(next, actor, target, "raid");
  return next;
}

export type MarchSelection = Partial<Record<Unit, number>>;
export function marchDestinations(g: GameState, from: string) {
  const house = g.orderOwners?.[from];
  if (
    g.phase !== "marches" ||
    orderKind(g, from) !== "march" ||
    !house ||
    g.turn?.resolvedMarches.includes(from)
  )
    return [];
  const army = g.areas[from].units.some(
    (u) => u.house === house && u.type !== "ship" && !u.routed,
  );
  const ships = g.areas[from].units.some(
    (u) => u.house === house && u.type === "ship" && !u.routed,
  );
  return byId[from].adjacentTo.filter((to) => {
    const type = byId[to]?.type;
    const route = adjacent(from, to) || shipBridge(g, from, to, house);
    if (!route) return false;
    if (type === "land") return army && !ships;
    if (type === "port") return ships && byId[from].type === "sea";
    if (type === "sea") return ships && !army;
    return false;
  });
}
function selectedUnits(
  g: GameState,
  from: string,
  house: HouseId,
  selection?: MarchSelection,
) {
  const available = g.areas[from].units.filter(
    (u) => u.house === house && !u.routed,
  );
  if (!available.length) throw new Error("No unrouted friendly units to march");
  if (!selection) return available;
  const chosen: typeof available = [];
  for (const [type, count] of Object.entries(selection) as [Unit, number][]) {
    if (!Number.isInteger(count) || count < 0)
      throw new Error("Invalid unit count");
    const rows = available.filter((u) => u.type === type).slice(0, count);
    if (rows.length !== count)
      throw new Error("Selected more units than are present");
    chosen.push(...rows);
  }
  if (!chosen.length) throw new Error("Select at least one unit");
  return chosen;
}
export function march(
  g: GameState,
  from: string,
  to: string,
  selection?: MarchSelection,
  leavePowerToken?: boolean,
): GameState {
  if (g.phase !== "marches" || !marchDestinations(g, from).includes(to))
    throw new Error("Illegal march destination");
  if (pendingOrders(g, "march")[0]?.[0] !== from)
    throw new Error("Resolve March orders in Iron Throne order");
  const house = g.orderOwners?.[from];
  if (!house) throw new Error("March order has no owner");
  const units = selectedUnits(g, from, house, selection),
    mover = byId[from],
    target = byId[to];
  if (
    ((mover.type === "land" || target.type === "land") &&
      units.some((u) => u.type === "ship")) ||
    ((target.type === "sea" || target.type === "port") &&
      units.some((u) => u.type !== "ship"))
  )
    throw new Error("Unit type cannot enter that area");
  const source = g.areas[from],
    dest = g.areas[to],
    defender = ownerAt(g, to);
  const combat =
    (!!defender && defender !== house) ||
    dest.neutralForce > 0 ||
    (dest.garrison > 0 && !defender);
  if (combat && g.turn?.combatUsed.includes(from))
    throw new Error("Only one combat is allowed per March order");
  const remaining = source.units.filter((u) => !units.includes(u));
  if (
    combat &&
    mover.type === "land" &&
    remaining.length === 0 &&
    !mover.houseHome &&
    source.controlToken !== house &&
    leavePowerToken === undefined
  )
    throw new Error("Choose whether to leave a Power token behind");
  if (combat && leavePowerToken && g.houses[house].power < 1)
    throw new Error("No Power token available to leave");
  if (combat) {
    const protectedPact = nonAggressionPactFor(g, house, to);
    const approvedBetrayal = !!protectedPact && g.pendingPactDecision?.pactId === protectedPact.id && g.pendingPactDecision.approved;
    if (protectedPact && defender && defender !== house && house === g.player && !approvedBetrayal) {
      return { ...g, pendingPactDecision: {
        pactId: protectedPact.id, actor: house, counterpart: protectedPact.proposer === house ? protectedPact.recipient : protectedPact.proposer,
        kind: "march", orderArea: from, targetArea: to, from, to, selection, leavePowerToken,
      } };
    }
    if (approvedBetrayal) g = { ...g, pendingPactDecision: undefined };
    if (protectedPact && defender && defender !== house && house !== g.player && shouldHonorPact(g, protectedPact, house)) {
      return passMarch(recordPactHonored(g, protectedPact, house, `march:${to}`), from);
    }
    const started = beginCombat(
      g,
      from,
      to,
      house,
      units,
      source.controlToken === house || leavePowerToken === true,
    );
    if (started.combat && leavePowerToken && source.controlToken !== house)
      started.combat.choices.sourcePowerSpent = "yes";
    return house !== g.player ? recordActionPactViolation(started, house, to, "march") : started;
  }
  const areas = {
    ...g.areas,
    [from]: { ...source, units: remaining },
    [to]: { ...dest, units: [...dest.units, ...units] },
  };
  const sourceAfter = areas[from];
  let houses = g.houses;
  if (mover.type === "land" && remaining.length === 0 && !mover.houseHome) {
    if (sourceAfter.controlToken === house) {
      areas[from] = { ...sourceAfter, controlToken: house };
    } else {
      if (leavePowerToken === undefined)
        throw new Error("Choose whether to leave a Power token behind");
      if (leavePowerToken && g.houses[house].power < 1)
        throw new Error("No Power token available to leave");
      if (leavePowerToken) {
        houses = {
          ...houses,
          [house]: { ...houses[house], power: houses[house].power - 1 },
        };
        areas[from] = { ...sourceAfter, controlToken: house };
      } else areas[from] = { ...sourceAfter, controlToken: null };
    }
  }
  if (target.type === "land")
    for (const port of mapData.filter(
      (r) => r.type === "port" && r.parentLand === to,
    )) {
      const dock = areas[port.id];
      if (dock.units.some((u) => u.type === "ship"))
        areas[port.id] = {
          ...dock,
          units: dock.units.map((u) =>
            u.type === "ship" ? { ...u, house } : u,
          ),
        };
    }
  const turn = g.turn ?? {
    resolvedRaids: [],
    resolvedMarches: [],
    resolvedPower: [],
    combatUsed: [],
  };
  let next: GameState = {
    ...g,
    houses,
    areas,
    turn: {
      ...turn,
      combatUsed: turn.combatUsed,
    },
  };
  next = withResolved(next, "march", from);
  if (target.type === "land") next = checkVictory(next, house);
  return next.phase === "gameOver" ? next : after(next);
}

export function passMarch(g: GameState, area: string): GameState {
  if (
    g.phase !== "marches" ||
    orderKind(g, area) !== "march" ||
    pendingOrders(g, "march")[0]?.[0] !== area
  )
    throw new Error("No active March order here");
  return after(withResolved(g, "march", area));
}

const pool: Record<Unit, number> = {
  footman: 10,
  knight: 5,
  ship: 6,
  "siege-engine": 2,
};
export function musterDestinations(
  g: GameState,
  house: HouseId,
  area: string,
  count = 1,
): string[] {
  const site = byId[area];
  if (!site || site.type !== "land" || ownerAt(g, area) !== house || site.castleType === "none") return [];
  const availablePoints = site.castleType === "stronghold" ? 2 : 1;
  if (count > availablePoints) return [];
  const ownedShips = Object.values(g.areas).flatMap((entry) => entry.units).filter((unit) => unit.house === house && unit.type === "ship").length;
  if (!Number.isInteger(count) || count < 1 || ownedShips + count > pool.ship) return [];
  return site.adjacentTo.filter((destination) => {
    const region = byId[destination];
    if (region?.type === "sea")
      return !g.areas[destination].units.some((unit) => unit.house !== house) &&
        (!g.areas[destination].controlToken || g.areas[destination].controlToken === house);
    return count === 1 && region?.type === "port" && region.parentLand === area &&
      !g.areas[destination].units.some((unit) => unit.type === "ship");
  });
}

function muster(
  g: GameState,
  house: HouseId,
  area: string,
  unit: Unit,
  count: number,
  destination?: string,
): GameState {
  const r = byId[area];
  if (!r || r.type !== "land" || ownerAt(g, area) !== house)
    throw new Error("Mustering requires a controlled land area");
  if (!Number.isInteger(count) || count < 1)
    throw new Error("Invalid muster amount");
  const owned = Object.values(g.areas)
    .flatMap((a) => a.units)
    .filter((u) => u.house === house && u.type === unit).length;
  if (owned + count > pool[unit])
    throw new Error("Unit pool limit would be exceeded");
  const points =
    r.castleType === "stronghold" ? 2 : r.castleType === "castle" ? 1 : 0;
  if (!points) throw new Error("Mustering requires a Castle or Stronghold");
  if (unit === "ship") {
    if (count > points) throw new Error("Muster points exceeded");
    const legalDestinations = musterDestinations(g, house, area, count);
    const target = destination ?? legalDestinations[0];
    if (!target || !legalDestinations.includes(target))
      throw new Error("Choose a legal adjacent sea or connected port");
    return {
      ...g,
      areas: {
        ...g.areas,
        [target]: {
          ...g.areas[target],
          units: [
            ...g.areas[target].units,
            ...Array.from({ length: count }, () => ({
              house,
              type: "ship" as const,
              routed: false,
            })),
          ],
        },
      },
    };
  }
  const friendly = g.areas[area].units.filter((u) => u.house === house);
  const upgrades =
    unit === "knight"
      ? Math.min(count, friendly.filter((u) => u.type === "footman").length)
      : 0;
  const cost = upgrades + (count - upgrades) * (unit === "footman" ? 1 : 2);
  if (cost > points) throw new Error("Muster points exceeded");
  const caps = armyLimits[
    Math.max(0, Math.min(6, g.houses[house].supply) - 1)
  ] ?? [2, 2];
  const additional = count - upgrades;
  if (friendly.length + additional > Math.max(...caps))
    throw new Error("Supply limit would be exceeded");
  const units = [...g.areas[area].units];
  for (let n = 0; n < upgrades; n++) {
    const i = units.findIndex((u) => u.house === house && u.type === "footman");
    units[i] = { ...units[i], type: "knight" };
  }
  for (let n = 0; n < additional; n++)
    units.push({ house, type: unit, routed: false });
  return { ...g, areas: { ...g.areas, [area]: { ...g.areas[area], units } } };
}
export function resolvePower(
  g: GameState,
  area: string,
  choice: "power" | "muster" = "power",
  unit?: Unit,
  count = 1,
  destination?: string,
): GameState {
  if (
    g.phase !== "power" ||
    orderKind(g, area) !== "powerOrder" ||
    pendingOrders(g, "powerOrder")[0]?.[0] !== area
  )
    throw new Error("No active Consolidate Power order here");
  const house = g.orderOwners?.[area];
  if (!house) throw new Error("Power order has no owner");
  const r = byId[area];
  let gain = r.type === "land" ? 1 + r.powerCrowns : 0;
  if (
    r.type === "port" &&
    !g.areas[r.connectedSea].units.some(
      (u) => u.type === "ship" && u.house !== house,
    )
  )
    gain = 1;
  if (
    g.orders[area].endsWith("Star") &&
    r.type === "land" &&
    r.castleType !== "none" &&
    choice === "muster"
  ) {
    if (!unit) throw new Error("Choose a unit to muster");
    g = muster(g, house, area, unit, count, destination);
  } else if (gain)
    g = {
      ...g,
      houses: {
        ...g.houses,
        [house]: {
          ...g.houses[house],
          power: Math.min(20, g.houses[house].power + gain),
        },
      },
    };
  return after(withResolved(g, "powerOrder", area));
}
export function musterUnits(
  g: GameState,
  house: HouseId,
  area: string,
  unit: Unit,
  count: number,
  destination?: string,
) {
  return muster(g, house, area, unit, count, destination);
}

/** Deterministic bots seek safe valuable land before passing; only one march order is spent. */
export function resolveBotMarch(g: GameState, from: string): GameState {
  const house = g.orderOwners?.[from];
  if (!house || house === g.player)
    throw new Error("This is not a bot March order");
  const destinations = marchDestinations(g, from);
  const preferred = chooseMarchDestination(g, house, from, destinations);
  const choices = [preferred, ...destinations.filter((id) => id !== preferred)].filter((id): id is string => !!id);
  const sourceRegion = byId[from];
  const hasHeavyThreat = sourceRegion.type === "land" && sourceRegion.castleType !== "none" && sourceRegion.adjacentTo.some((id) => {
    const enemy = ownerAt(g, id);
    if (!enemy || enemy === house || orderKind(g, id) !== "march") return false;
    const enemyStrength = g.areas[id].units.filter((unit) => unit.house === enemy && !unit.routed).reduce((sum, unit) => sum + (unit.type === "knight" ? 2 : 1), 0);
    const garrisonedStrength = g.areas[from].units.filter((unit) => unit.house === house && !unit.routed).reduce((sum, unit) => sum + (unit.type === "knight" ? 2 : 1), 0) + g.areas[from].garrison;
    return enemyStrength >= garrisonedStrength;
  });
  const friendly = g.areas[from].units.filter((unit) => unit.house === house && !unit.routed);
  let selection: MarchSelection | undefined;
  if (hasHeavyThreat && friendly.length > 1) {
    const sent = [...friendly].sort((a, b) => (a.type === "footman" ? -1 : a.type === "knight" ? 1 : 0) - (b.type === "footman" ? -1 : b.type === "knight" ? 1 : 0))[0];
    selection = { [sent.type]: 1 };
  }
  const marchingAll = !selection || friendly.length === 1;
  const needsToken = sourceRegion.type === "land" && marchingAll && !sourceRegion.houseHome && g.areas[from].controlToken !== house;
  const leaveToken = needsToken && g.houses[house].power > 0 && ((sourceRegion.supplyBarrels ?? 0) > 0 || sourceRegion.castleType !== "none" || (sourceRegion.powerCrowns ?? 0) > 0);
  for (const to of choices)
    try {
      return march(g, from, to, selection, leaveToken);
    } catch {
      /* try the next candidate */
    }
  return passMarch(g, from);
}

/** Resolve the player's moment-of-truth choice for a non-aggression pact. */
export function resolvePactDecision(g: GameState, honor: boolean): GameState {
  const decision = g.pendingPactDecision;
  if (!decision || decision.actor !== g.player) throw new Error("No player pact decision is pending");
  const pact = g.activePacts?.find((entry) => entry.id === decision.pactId);
  if (!pact) throw new Error("The pact is no longer active");
  if (honor) {
    const next = recordPactHonored(g, pact, decision.actor, `${decision.kind}:${decision.targetArea}`);
    const cleared = { ...next, pendingPactDecision: undefined };
    return decision.kind === "raid" ? resolveRaid(cleared, decision.orderArea) : passMarch(cleared, decision.orderArea);
  }
  const betrayed = recordBetrayal(g, decision.actor, decision.counterpart, pact, decision.kind === "march" ? "marching into a protected territory" : "raiding a protected territory");
  const approved = { ...betrayed, pendingPactDecision: { ...decision, approved: true } };
  const result = decision.kind === "raid"
    ? resolveRaid(approved, decision.orderArea, decision.targetArea)
    : march(approved, decision.from!, decision.to!, decision.selection, decision.leavePowerToken);
  return { ...result, decisionAnnouncement: betrayed.decisionAnnouncement };
}
