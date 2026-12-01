import { mapData } from "../data/mapData";
import { housesData } from "../data/housesData";
import { westerosDecks, wildlings } from "../data/westerosData";
import type { GameState, HouseId, Track, Unit } from "../types/game";
import { orderIds, orderSet, type OrderId } from "./planning";
import { musterUnits } from "./actionPhase";
import { startPlanning } from "./gameLoop";
import { finishRoundTen } from "./victory";
import { choosePowerDecision, chooseWesterosChoice, eventDecisionMaker } from "./ai";

const allHouses = housesData.map((h) => h.id);
const eventById = new Map(
  [...westerosDecks.I, ...westerosDecks.II, ...westerosDecks.III].map((c) => [
    c.id,
    c,
  ]),
);
const limitTable = [
  [2, 2],
  [3, 2],
  [3, 2, 2],
  [3, 2, 2, 2],
  [3, 3, 2, 2],
  [4, 3, 2, 2],
  [4, 3, 2, 2, 2],
];
const areaOwner = (g: GameState, id: string) => {
  const area = g.areas[id];
  const region = mapData.find((r) => r.id === id);
  return (
    area?.units[0]?.house ??
    area?.controlToken ??
    (region?.type === "land" ? region.houseHome : undefined)
  );
};
function shuffle<T>(input: T[], seed: number) {
  const a = [...input];
  let x = seed >>> 0;
  for (let i = a.length - 1; i > 0; i--) {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    const j = x % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function take(deck: "I" | "II" | "III", g: GameState) {
  let pile = [...g.decks[deck]],
    discards = [...(g.discards?.[deck] ?? [])];
  let drawn = pile.shift();
  if (!drawn) {
    pile = shuffle(discards, g.round * 101 + deck.charCodeAt(0));
    discards = [];
    drawn = pile.shift();
  }
  if (drawn === "winter-is-coming") {
    pile = shuffle(
      [...pile, ...discards, drawn],
      g.round * 977 + deck.charCodeAt(0),
    );
    discards = [];
    drawn = pile.shift();
  }
  return {
    pile,
    discards: drawn ? [...discards, drawn] : discards,
    drawn: drawn ?? null,
  };
}

/** Reveal the three Westeros cards at the beginning of rounds 2–10. */
export function advanceWesterosRound(g: GameState): GameState {
  const cleaned: GameState = {
    ...g,
    decisionAnnouncement: undefined,
    valyrianBladeExhausted: false,
    areas: Object.fromEntries(
      Object.entries(g.areas).map(([id, area]) => [
        id,
        {
          ...area,
          units: area.units.map((unit) =>
            unit.routed ? { ...unit, routed: false } : unit,
          ),
        },
      ]),
    ),
  };
  if (g.round >= 10) return finishRoundTen(cleaned);
  g = cleaned;
  const round = g.round + 1;
  const decks = { ...g.decks };
  const discards = {
    I: [...(g.discards?.I ?? [])],
    II: [...(g.discards?.II ?? [])],
    III: [...(g.discards?.III ?? [])],
    wildling: [...(g.discards?.wildling ?? [])],
  };
  const revealed: { deck: "I" | "II" | "III"; card: string }[] = [];
  for (const deck of ["I", "II", "III"] as const) {
    const result = take(deck, { ...g, round, decks, discards });
    decks[deck] = result.pile;
    discards[deck] = result.discards;
    if (result.drawn) revealed.push({ deck, card: result.drawn });
  }
  const icons = revealed.reduce(
    (n, item) => n + (eventById.get(item.card)?.wildlingIcons ?? 0),
    0,
  );
  return {
    ...g,
    round,
    phase: "westeros",
    decks,
    discards,
    revealed,
    wildlingThreat: Math.min(12, g.wildlingThreat + icons * 2),
  };
}

/** Resolve automatic event effects and explicit holder choices/bids, then return to Planning. */
export function resolveWesteros(
  g: GameState,
  options: {
    choices?: Record<string, string>;
    bids?: Partial<Record<HouseId, number>>;
    clashBids?: Partial<Record<Track, Partial<Record<HouseId, number>>>>;
    tieOrders?: Partial<Record<Track, HouseId[]>>;
  } = {},
): GameState {
  if (g.phase !== "westeros") throw new Error("Westeros phase is not active");
  const revealed = g.revealed ?? [];
  const choices = { ...(options.choices ?? {}) };
  let decisionAnnouncement: GameState["decisionAnnouncement"];
  for (const { card } of revealed) {
    const holder = eventDecisionMaker(g, card);
    if (!holder) continue;
    if (holder !== g.player && g.bots[holder]) choices[card] = chooseWesterosChoice(g, holder, card);
    else if (!choices[card]) return g;
    if (!choices[card]) return g;
    if (holder === g.player) continue;
    const choice = choices[card];
    choices[card] = choice;
    const houseName = housesData.find((house) => house.id === holder)?.name ?? holder;
    const hebrewHouse: Record<HouseId, string> = { stark: "סטארק", lannister: "לאניסטר", greyjoy: "גרייג'וי", baratheon: "באראתיאון", tyrell: "טיירל", martell: "מארטל" };
    const choiceLabels: Record<string, { en: string; he: string }> = {
      supply: { en: "Supply", he: "אספקה" }, mustering: { en: "Mustering", he: "גיוס" }, none: { en: "no additional effect", he: "ללא השפעה נוספת" },
      "clash-of-kings": { en: "Clash of Kings", he: "עימות המלכים" }, "game-of-thrones": { en: "Game of Thrones", he: "משחקי הכס" },
      "no-defense": { en: "no Defense orders this round", he: "אסור להניח פקודות הגנה בסיבוב זה" },
      "no-march-plus-one": { en: "no +1 March orders this round", he: "אסור להניח פקודות צעדה ‎+1 בסיבוב זה" },
    };
    const eventTitle = eventById.get(card)?.title;
    const selected = choiceLabels[choice] ?? choiceLabels.none;
    decisionAnnouncement = {
      en: `${houseName} (holder of the ${card === "a-throne-of-blades" ? "Iron Throne" : card === "dark-wings-dark-words" ? "Messenger Raven" : "Valyrian Steel Blade"}) chose ${eventTitle?.en ?? card}: ${selected.en}.`,
      he: `בית ${hebrewHouse[holder]} (מחזיק ${card === "a-throne-of-blades" ? "כס הברזל" : card === "dark-wings-dark-words" ? "עורב השליח" : "להב הפלדה הוולריאנית"}) בחר בקלף '${eventTitle?.he ?? card}': ${selected.he}.`,
    };
  }
  let next: GameState = { ...g, decisionAnnouncement: decisionAnnouncement ?? g.decisionAnnouncement };
  const supply =
    revealed.some(({ card }) => card === "supply") ||
    revealed.some(
      ({ card }) => card === "a-throne-of-blades" && choices[card] === "supply",
    );
  if (supply) next = recalculateSupply(next);
  const collect =
    revealed.some(({ card }) => card === "game-of-thrones") ||
    revealed.some(
      ({ card }) =>
        card === "dark-wings-dark-words" && choices[card] === "game-of-thrones",
    );
  if (collect) next = collectCrowns(next);
  const clash =
    revealed.some(({ card }) => card === "clash-of-kings") ||
    revealed.some(
      ({ card }) =>
        card === "dark-wings-dark-words" && choices[card] === "clash-of-kings",
    );
  if (clash && !options.clashBids && !options.bids) return next;
  if (clash) next = resolveClash(next, options.clashBids ?? options.bids!, options.tieOrders);
  const restrictions = new Set<OrderId>();
  for (const { card } of revealed) {
    const bannedKind: Record<string, string> = {
      "sea-of-storms": "raid",
      "feast-for-crows": "powerOrder",
      "web-of-lies": "support",
      "storm-of-swords": "defense",
    };
    if (bannedKind[card])
      for (const id of orderIds)
        if (orderSet[id].kind === bannedKind[card]) restrictions.add(id);
    if (card === "rains-of-autumn") restrictions.add("marchStar");
  }
  if (revealed.some(({ card }) => card === "put-to-the-sword")) {
    if (choices["put-to-the-sword"] === "no-defense")
      for (const id of orderIds)
        if (orderSet[id].kind === "defense") restrictions.add(id);
    if (choices["put-to-the-sword"] === "no-march-plus-one")
      restrictions.add("marchStar");
  }
  next = { ...next, restrictions: [...restrictions] };
  const mustering =
    revealed.some(({ card }) => card === "mustering") ||
    revealed.some(
      ({ card }) =>
        card === "a-throne-of-blades" && choices[card] === "mustering",
    );
  if (mustering) next = resolveMustering(next);
  const attack =
    revealed.some(({ card }) => card === "wildlings-attack") ||
    next.wildlingThreat >= 12;
  if (attack) {
    if (!options.bids) return next;
    next = resolveWildlingAttack(next, options.bids);
  }
  return startPlanning({ ...next, phase: "westeros" });
}

export function recalculateSupply(g: GameState): GameState {
  let next: GameState = {
    ...g,
    houses: { ...g.houses },
    areas: { ...g.areas },
  };
  for (const house of allHouses) {
    const barrels = mapData
      .filter((r) => r.type === "land" && areaOwner(g, r.id) === house)
      .reduce((n, r) => n + (r.supplyBarrels ?? 0), 0);
    const supply = Math.max(0, Math.min(6, barrels));
    next.houses[house] = { ...next.houses[house], supply };
    const limits = limitTable[Math.max(0, supply - 1)] ?? [2, 2];
    const stacks = mapData
      .filter((r) => r.type === "land" && areaOwner(next, r.id) === house)
      .map((r) => r.id)
      .sort(
        (a, b) =>
          next.areas[b].units.filter(
            (u) => u.house === house && u.type !== "ship",
          ).length -
          next.areas[a].units.filter(
            (u) => u.house === house && u.type !== "ship",
          ).length,
      );
    stacks.forEach((id, index) => {
      let units = [...next.areas[id].units];
      const armyLimit = limits[index] ?? 0;
      while (
        units.filter((u) => u.house === house && u.type !== "ship").length >
        armyLimit
      ) {
        let i = units.length - 1;
        while (
          i >= 0 &&
          !(units[i].house === house && units[i].type !== "ship")
        )
          i--;
        if (i < 0) break;
        units.splice(i, 1);
      }
      next.areas[id] = { ...next.areas[id], units };
    });
  }
  return next;
}

export function collectCrowns(g: GameState): GameState {
  const houses = { ...g.houses };
  for (const house of allHouses) {
    let gain = mapData
      .filter((r) => r.type === "land" && areaOwner(g, r.id) === house)
      .reduce(
        (n, r) => n + (r.powerCrowns ?? 0) + (r.houseHome === house ? 1 : 0),
        0,
      );
    for (const port of mapData.filter(
      (r) =>
        r.type === "port" &&
        (areaOwner(g, r.id) === house || areaOwner(g, r.parentLand) === house),
    ) as Extract<(typeof mapData)[number], { type: "port" }>[]) {
      const docked = g.areas[port.id].units.some(
        (u) => u.type === "ship" && u.house === house,
      );
      const blocked = g.areas[port.connectedSea].units.some(
        (u) => u.type === "ship" && u.house !== house,
      );
      if (docked && !blocked) gain++;
    }
    if (gain)
      houses[house] = {
        ...houses[house],
        power: Math.min(20, houses[house].power + gain),
      };
  }
  return { ...g, houses };
}

/** Simultaneous bids break ties by a selected tie order, defaulting to the current Iron Throne order. */
export function resolveClash(
  g: GameState,
  bids:
    | Partial<Record<HouseId, number>>
    | Partial<Record<Track, Partial<Record<HouseId, number>>>>,
  tieOrders?: Partial<Record<Track, HouseId[]>>,
): GameState {
  const tracks = { ...g.tracks },
    houses = { ...g.houses },
    ironThroneOrder = [...g.tracks.ironThrone];
  const isByTrack =
    "ironThrone" in bids || "fiefdoms" in bids || "kingsCourt" in bids;
  for (const track of ["ironThrone", "fiefdoms", "kingsCourt"] as const) {
    const trackBids = isByTrack
      ? ((bids as Partial<Record<Track, Partial<Record<HouseId, number>>>>)[
          track
        ] ?? {})
      : (bids as Partial<Record<HouseId, number>>);
    const paid: Partial<Record<HouseId, number>> = {};
    for (const house of allHouses) {
      const bid = Math.max(
        0,
        Math.min(houses[house].power, Math.floor(trackBids[house] ?? 0)),
      );
      paid[house] = bid;
      houses[house] = { ...houses[house], power: houses[house].power - bid };
    }
    const tieOrder = tieOrders?.[track] ?? ironThroneOrder;
    tracks[track] = [...allHouses].sort(
      (a, b) =>
        (paid[b] ?? 0) - (paid[a] ?? 0) ||
        tieOrder.indexOf(a) - tieOrder.indexOf(b),
    );
  }
  return { ...g, houses, tracks };
}

/** Resolve every wildling card's lowest/others/highest hook after simultaneous Power bids. */
export function resolveWildlingAttack(
  g: GameState,
  bids: Partial<Record<HouseId, number>>,
) {
  let pile = [...g.decks.wildling];
  let recycled = [...(g.discards?.wildling ?? [])];
  if (!pile.length && recycled.length) {
    pile = shuffle(recycled, g.round * 313 + g.wildlingThreat);
    recycled = [];
  }
  const cardId = pile.shift() ?? wildlings[0].id;
  const card = wildlings.find((c) => c.id === cardId) ?? wildlings[0];
  const amount = new Map<HouseId, number>();
  let total = 0;
  const houses = { ...g.houses };
  for (const house of allHouses) {
    const bid = Math.max(
      0,
      Math.min(houses[house].power, Math.floor(bids[house] ?? 0)),
    );
    amount.set(house, bid);
    total += bid;
    houses[house] = { ...houses[house], power: houses[house].power - bid };
  }
  const won = total >= g.wildlingThreat;
  const highest = [...allHouses].sort(
    (a, b) =>
      amount.get(b)! - amount.get(a)! ||
      g.tracks.ironThrone.indexOf(a) - g.tracks.ironThrone.indexOf(b),
  )[0];
  const lowest = [...allHouses].sort(
    (a, b) =>
      amount.get(a)! - amount.get(b)! ||
      g.tracks.ironThrone.indexOf(a) - g.tracks.ironThrone.indexOf(b),
  )[0];
  let next: GameState = {
    ...g,
    decks: { ...g.decks, wildling: pile },
    discards: {
      I: g.discards?.I ?? [],
      II: g.discards?.II ?? [],
      III: g.discards?.III ?? [],
      wildling: [...recycled, cardId],
    },
    wildlingCard: cardId,
    wildlingThreat: won ? 0 : 12,
    houses,
  };
  if (won)
    next = applyWildlingOutcome(
      next,
      highest,
      "highest",
      amount.get(highest) ?? 0,
    );
  else {
    next = applyWildlingOutcome(
      next,
      lowest,
      "lowest",
      amount.get(lowest) ?? 0,
    );
    for (const house of g.tracks.ironThrone)
      if (house !== lowest)
        next = applyWildlingOutcome(
          next,
          house,
          "others",
          amount.get(house) ?? 0,
        );
  }
  const affected = won ? highest : lowest;
  const affectedName = housesData.find((house) => house.id === affected)?.name ?? affected;
  const affectedHebrew: Record<HouseId, string> = { stark: "סטארק", lannister: "לאניסטר", greyjoy: "גרייג'וי", baratheon: "באראתיאון", tyrell: "טיירל", martell: "מארטל" };
  const outcomeTitle = card.title;
  next = { ...next, decisionAnnouncement: {
    en: `${affectedName} is the ${won ? "highest bidder and receives" : "lowest bidder and suffers"} the ${outcomeTitle.en} Wildling outcome automatically.`,
    he: `בית ${affectedHebrew[affected]} ${won ? "הוא המציע הגבוה ומקבל" : "הוא המציע הנמוך וסופג"} את תוצאת קלף הפראים '${outcomeTitle.he}' אוטומטית.`,
  } };
  return next;
}
function applyWildlingOutcome(
  g: GameState,
  house: HouseId,
  role: "lowest" | "others" | "highest",
  bid: number,
): GameState {
  const houses = { ...g.houses },
    areas = { ...g.areas };
  const card = g.wildlingCard;
  const allUnits = () =>
    Object.values(areas).flatMap((a) =>
      a.units.filter((u) => u.house === house),
    );
  const removeUnits = (count: number, castlesOnly = false) => {
    let remaining = count;
    const locations = Object.entries(areas).filter(
      ([id]) =>
        !castlesOnly ||
        mapData.some(
          (r) => r.id === id && r.type === "land" && r.castleType !== "none",
        ),
    ).sort(([a], [b]) => {
      const value = (id: string) => {
        const region = mapData.find((r) => r.id === id);
        return (region?.type === "land" && region.castleType !== "none" ? 4 : 0) + (region?.type === "land" ? (region.supplyBarrels ?? 0) * 1.2 + (region.powerCrowns ?? 0) * 0.4 : 0) + (areas[id].controlToken === house ? 1 : 0);
      };
      return value(a) - value(b);
    });
    for (const [id, area] of locations) {
      if (!remaining) break;
      const units = [...area.units];
      const unitCost = (unit: Unit) => unit === "footman" ? 0 : unit === "ship" ? 1 : unit === "siege-engine" ? 1.5 : 2;
      const candidates = units.map((unit, index) => ({ unit, index })).filter(({ unit }) => unit.house === house).sort((a, b) => unitCost(a.unit.type) - unitCost(b.unit.type));
      for (const { index } of candidates.slice(0, remaining).sort((a, b) => b.index - a.index)) {
        units.splice(index, 1);
        remaining--;
      }
      areas[id] = { ...area, units };
    }
    if (remaining)
      for (const [id, area] of Object.entries(areas)) {
        if (!remaining) break;
        const units = [...area.units];
        for (let i = units.length - 1; i >= 0 && remaining > 0; i--)
          if (units[i].house === house) {
            units.splice(i, 1);
            remaining--;
          }
        areas[id] = { ...area, units };
      }
  };
  const changeUnits = (
    from: Unit,
    to: Unit,
    max: number,
    destroyUnreplaced = false,
  ) => {
    let changed = 0;
    const availableTo = Math.max(
      0,
      (to === "footman" ? 10 : to === "knight" ? 5 : to === "ship" ? 6 : 2) -
        allUnits().filter((u) => u.type === to).length,
    );
    const allowance = Math.min(max, availableTo);
    for (const [id, area] of Object.entries(areas)) {
      const units = [...area.units];
      for (let i = 0; i < units.length && changed < allowance; i++)
        if (units[i].house === house && units[i].type === from) {
          units[i] = { ...units[i], type: to };
          changed++;
        }
      areas[id] = { ...area, units };
    }
    if (destroyUnreplaced && changed < max) {
      let remaining = max - changed;
      for (const [id, area] of Object.entries(areas)) {
        const units = [...area.units];
        for (let i = units.length - 1; i >= 0 && remaining > 0; i--)
          if (units[i].house === house && units[i].type === from) {
            units.splice(i, 1);
            remaining--;
          }
        areas[id] = { ...area, units };
      }
    }
  };
  const hand = [...houses[house].hand],
    discard = [...houses[house].discard];
  if (card === "rattleshirts-raiders")
    houses[house] = {
      ...houses[house],
      supply: Math.max(
        0,
        Math.min(
          6,
          houses[house].supply +
            (role === "lowest" ? -2 : role === "others" ? -1 : 1),
        ),
      ),
    };
  if (card === "skinchanger-scout")
    houses[house] = {
      ...houses[house],
      power:
        role === "lowest"
          ? 0
          : role === "others"
            ? Math.max(0, houses[house].power - 2)
            : Math.min(20, houses[house].power + bid),
    };
  if (card === "preemptive-raid" && role === "lowest") removeUnits(2);
  if (card === "mammoth-riders") {
    if (role === "lowest") removeUnits(3);
    if (role === "others") removeUnits(2);
    if (role === "highest" && discard.length)
      houses[house] = {
        ...houses[house],
        hand: [...hand, discard[discard.length - 1]],
        discard: discard.slice(0, -1),
      };
  }
  if (card === "the-horde-descends") {
    if (role === "lowest") removeUnits(2, true);
    if (role === "others") removeUnits(1);
    if (role === "highest") {
      const site = mapData.find(
        (r) =>
          r.type === "land" &&
          r.castleType !== "none" &&
          areaOwner({ ...g, areas }, r.id) === house,
      );
      if (site)
        try {
          return {
            ...musterUnits(
              { ...g, areas, houses },
              house,
              site.id,
              "footman",
              1,
            ),
            wildlingCard: card,
          };
        } catch {
          /* no legal muster available */
        }
    }
  }
  if (card === "massing-on-the-milkwater") {
    const strengths = new Map(
      housesData
        .find((h) => h.id === house)!
        .cards.map((c) => [c.id, c.combatStrength]),
    );
    if (role === "lowest" && hand.length > 1) {
      const max = Math.max(...hand.map((id) => strengths.get(id) ?? 0));
      const tossed = hand.filter((id) => (strengths.get(id) ?? 0) === max);
      houses[house] = {
        ...houses[house],
        hand: hand.filter((id) => !tossed.includes(id)),
        discard: [...discard, ...tossed],
      };
    }
    if (role === "others" && hand.length > 1)
      houses[house] = {
        ...houses[house],
        hand: hand.slice(1),
        discard: [...discard, hand[0]],
      };
    if (role === "highest")
      houses[house] = {
        ...houses[house],
        hand: [...hand, ...discard],
        discard: [],
      };
  }
  if (card === "crow-killers") {
    if (role === "lowest") changeUnits("knight", "footman", 99, true);
    if (role === "others") changeUnits("knight", "footman", 2, true);
    if (role === "highest") changeUnits("footman", "knight", 2);
  }
  if (card === "a-king-beyond-the-wall") {
    const tracks = { ...g.tracks };
    if (role === "lowest")
      for (const track of ["ironThrone", "fiefdoms", "kingsCourt"] as const)
        tracks[track] = [...tracks[track].filter((id) => id !== house), house];
    if (role === "others") {
      const track =
        tracks.fiefdoms.indexOf(house) > tracks.kingsCourt.indexOf(house)
          ? "fiefdoms"
          : "kingsCourt";
      tracks[track] = [...tracks[track].filter((id) => id !== house), house];
    }
    if (role === "highest")
      tracks.ironThrone = [
        house,
        ...tracks.ironThrone.filter((id) => id !== house),
      ];
    return { ...g, areas, houses, tracks };
  }
  return { ...g, areas, houses };
}

/** Mustering event is automatic by Iron Throne priority and respects castle points, Supply and unit pool. */
export function resolveMustering(g: GameState): GameState {
  let next = g;
  for (const house of g.tracks.ironThrone) {
    const sites = mapData.filter(
      (r) =>
        r.type === "land" &&
        r.castleType !== "none" &&
        areaOwner(next, r.id) === house,
    );
    for (const site of sites) {
      let points = site.castleType === "stronghold" ? 2 : 1;
      while (points > 0) {
        const aiView = { ...next, orders: { ...next.orders, [site.id]: "consolidateStar" as const } };
        const decision = choosePowerDecision(aiView, house, site.id);
        if (decision.choice !== "muster") break;
        const localFootmen = next.areas[site.id].units.filter((unit) => unit.house === house && unit.type === "footman").length;
        const upgradeCount = decision.unit === "knight" ? Math.min(localFootmen, decision.count) : 0;
        const cost = decision.unit === "siege-engine" ? decision.count * 2 : decision.unit === "knight" ? upgradeCount + (decision.count - upgradeCount) * 2 : decision.count;
        if (cost > points) break;
        try {
          next = musterUnits(next, house, site.id, decision.unit, decision.count, decision.destination);
          points -= cost;
        } catch {
          break;
        }
      }
    }
  }
  return next;
}

/** Player-driven single-area muster helper. */
export function westerosMuster(
  g: GameState,
  house: HouseId,
  area: string,
  unit: Unit,
  count: number,
  destination?: string,
) {
  if (
    g.phase !== "westeros" ||
    !(g.revealed ?? []).some(
      ({ card }) => card === "mustering" || card === "a-throne-of-blades",
    )
  )
    throw new Error("No active Mustering event");
  return musterUnits(g, house, area, unit, count, destination);
}
