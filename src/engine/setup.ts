import { housesData } from "../data/housesData";
import { mapData } from "../data/mapData";
import type { GameState, Track, HouseId, Bot } from "../types/game";

import { session } from "./session";
import { ensureDiplomacy } from "./diplomacy";
export function createGame(
  player: HouseId = "stark",
  bots: Partial<Record<HouseId, Bot>> = {},
  seed = 1,
): GameState {
  const areas: GameState["areas"] = Object.fromEntries(
    mapData.map((r) => [
      r.id,
      {
        units: [],
        controlToken: null,
        garrison: r.houseHome ? r.garrisonStrength : 0,
        neutralForce:
          r.type === "land" && !r.houseHome ? r.garrisonStrength : 0,
      },
    ]),
  );
  const houses = Object.fromEntries(
    housesData.map((h) => {
      for (const stack of h.units)
        for (let n = 0; n < stack.count; n++)
          areas[stack.area].units.push({
            house: h.id,
            type: stack.type,
            routed: false,
          });
      return [
        h.id,
        {
          power: h.power,
          supply: h.supply,
          hand: h.cards.map((c) => c.id),
          discard: [] as string[],
        },
      ];
    }),
  ) as GameState["houses"];
  const order = (track: Track) =>
    [...housesData]
      .sort((a, b) => a.tracks[track] - b.tracks[track])
      .map((h) => h.id);
  return ensureDiplomacy({
    version: 2,
    orders: {},
    ...session(player, bots, seed),
    round: 1,
    phase: "planning",
    oathReputation: 70,
    activePacts: [],
    incomingRavens: [],
    diplomacyLog: [],
    diplomacyProposalsRound: -1,
    wildlingThreat: 2,
    areas,
    houses,
    tracks: {
      ironThrone: order("ironThrone"),
      fiefdoms: order("fiefdoms"),
      kingsCourt: order("kingsCourt"),
    },
  });
}
