import { housesData } from "../data/housesData";
import { mapData } from "../data/mapData";
import type { GameState, HouseId } from "../types/game";
import { legalOrders, orderSet, type OrderId } from "./planning";
import { choosePlanningOrder, chooseRavenDecision } from "./ai";
import { advanceWesterosRound } from "./westerosPhase";
import { prepareDiplomacyRound } from "./diplomacy";

const houses = housesData.map((h) => h.id);

/** Begin a fresh planning step while preserving event restrictions for that round. */
export function startPlanning(g: GameState): GameState {
  if (g.round > 10) return { ...g, phase: "gameOver" };
  g = prepareDiplomacyRound(g);
  return {
    ...g,
    phase: "planning",
    orders: {},
    orderOwners: {},
    raven: undefined,
    turn: undefined,
  };
}
const occupiedBy = (g: GameState, house: HouseId) =>
  Object.keys(g.areas).filter((id) =>
    g.areas[id].units.some((u) => u.house === house),
  );
function botChoice(g: GameState, house: HouseId, area: string) {
  return choosePlanningOrder(g, house, area);
}

/** Lock the player's complete plan, fill each bot's legal printed order pool, reveal, then open the Raven step. */
export function revealOrders(g: GameState): GameState {
  if (g.phase !== "planning")
    throw new Error("Orders can only be revealed from Planning");
  for (const area of occupiedBy(g, g.player))
    if (!g.orders[area]) throw new Error(`Missing order at ${area}`);
  const orders = { ...g.orders };
  let next = { ...g, orders };
  for (const house of houses) {
    if (house === g.player) continue;
    for (const area of occupiedBy(next, house)) {
      const id = botChoice(next, house, area);
      if (!id) throw new Error(`No legal bot order for ${house} at ${area}`);
      orders[area] = id;
      next = { ...next, orders: { ...orders } };
    }
  }
  const holder = g.tracks.kingsCourt[0];
  let revealed: GameState = {
    ...next,
    orders,
    phase: "raven",
    raven: { holder, used: false },
    orderOwners: Object.fromEntries(
      Object.keys(orders).map((area) => [
        area,
        houses.find((house) =>
          next.areas[area].units.some((u) => u.house === house),
        )!,
      ]),
    ),
    turn: {
      resolvedRaids: [],
      resolvedMarches: [],
      resolvedPower: [],
      combatUsed: [],
    },
  };
  if (holder !== g.player && g.bots[holder]) {
    const decision = chooseRavenDecision(revealed, holder);
    const name = housesData.find((house) => house.id === holder)?.name ?? holder;
    const hebrewHouse: Record<HouseId, string> = { stark: "סטארק", lannister: "לאניסטר", greyjoy: "גרייג'וי", baratheon: "באראתיאון", tyrell: "טיירל", martell: "מארטל" };
    if (decision.kind === "swap") revealed = ravenSwap(revealed, decision.area, decision.replacement);
    else if (decision.kind === "peek") revealed = ravenWildling(revealed, decision.moveToBottom).state;
    else revealed = skipRaven(revealed);
    const description = decision.kind === "swap" ? `swapped an order at ${decision.area}` : decision.kind === "peek" ? "inspected the top Wildling card" : "kept the revealed orders unchanged";
    const hebrewDescription = decision.kind === "swap" ? `החליף פקודה באזור ${decision.area}` : decision.kind === "peek" ? "בדק את קלף הפראים העליון" : "השאיר את הפקודות שנחשפו ללא שינוי";
    revealed = { ...revealed, decisionAnnouncement: { en: `${name} (Messenger Raven holder) ${description}.`, he: `בית ${hebrewHouse[holder]} (מחזיק עורב השליח) ${hebrewDescription}.` } };
  }
  return revealed;
}

/** Replace one Raven-holder order with a legal, unused token from that house's pool. */
export function ravenSwap(
  g: GameState,
  area: string,
  replacement: OrderId,
): GameState {
  if (g.phase !== "raven" || !g.raven || g.raven.used)
    throw new Error("Messenger Raven is not available");
  if (g.orderOwners?.[area] !== g.raven.holder)
    throw new Error("That order is not controlled by the Raven holder");
  const legal = legalOrders(
    { ...g, player: g.raven.holder, phase: "planning" },
    area,
  );
  if (replacement === g.orders[area] || !legal.includes(replacement))
    throw new Error("Replacement order is not unused and legal");
  return {
    ...g,
    orders: { ...g.orders, [area]: replacement },
    raven: { ...g.raven, used: true },
    phase: "raids",
  };
}

export function ravenWildling(
  g: GameState,
  moveToBottom: boolean,
): { state: GameState; peeked: string | null } {
  if (g.phase !== "raven" || !g.raven || g.raven.used)
    throw new Error("Messenger Raven is not available");
  let pile = [...g.decks.wildling];
  let discards = [...(g.discards?.wildling ?? [])];
  if (!pile.length && discards.length) {
    pile = [...discards];
    discards = [];
  }
  const peeked = pile[0] ?? null;
  if (moveToBottom && peeked) pile.push(pile.shift()!);
  return {
    state: {
      ...g,
      decks: { ...g.decks, wildling: pile },
      discards: {
        I: g.discards?.I ?? [],
        II: g.discards?.II ?? [],
        III: g.discards?.III ?? [],
        wildling: discards,
      },
      raven: { ...g.raven, used: true },
      phase: "raids",
    },
    peeked,
  };
}

export function skipRaven(g: GameState): GameState {
  if (g.phase !== "raven") throw new Error("Not the Messenger Raven step");
  return {
    ...g,
    phase: "raids",
    raven: g.raven ? { ...g.raven, used: true } : undefined,
  };
}

export function pendingOrders(
  g: GameState,
  kind: "raid" | "march" | "powerOrder",
) {
  const resolved =
    kind === "raid"
      ? g.turn?.resolvedRaids
      : kind === "march"
        ? g.turn?.resolvedMarches
        : g.turn?.resolvedPower;
  return Object.entries(g.orders)
    .filter(
      ([area, id]) =>
        !resolved?.includes(area) &&
        orderSet[id].kind === kind &&
        !!g.orderOwners?.[area],
    )
    .sort(
      (a, b) =>
        g.tracks.ironThrone.indexOf(g.orderOwners![a[0]]) -
        g.tracks.ironThrone.indexOf(g.orderOwners![b[0]]),
    );
}

/** Advance through the Iron Throne-ordered action steps once all orders of that type are resolved. */
export function advanceActionStep(g: GameState): GameState {
  if (g.phase === "raids" && !pendingOrders(g, "raid").length)
    return { ...g, phase: "marches" };
  if (g.phase === "marches" && !pendingOrders(g, "march").length)
    return { ...g, phase: "power" };
  if (g.phase === "power" && !pendingOrders(g, "powerOrder").length)
    return advanceWesterosRound(g);
  return g;
}
